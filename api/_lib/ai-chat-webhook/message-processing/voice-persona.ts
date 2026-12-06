/**
 * Adaptive Voice Persona — per-customer style fingerprint + delivery overlay.
 * ─────────────────────────────────────────────────────────────────────────
 * The owner's Voice profile (§1–§4) is the BRAND CONTRACT and is never touched.
 * This module maintains a per-(page, customer) *adaptive layer*:
 *
 *   fingerprint : how THIS customer talks (formality, dialect, energy, …)
 *   overlay     : extra DIRECTOR'S NOTES merged into the TTS prompt so the
 *                 voice delivery mirrors that customer — delivery only,
 *                 never the character's identity.
 *
 * Cadence: every ADAPT_EVERY_N_MESSAGES user messages, one cheap
 * gemini-3.5-flash-lite pass re-reads the recent conversation and re-tunes.
 * Stability rule: if the fingerprint didn't meaningfully change, the previous
 * overlay is kept so the persona never flip-flops between chats.
 */

import { getSupabaseClient } from '../../services/supabase/client.js';
import { getGeminiApiKey } from '../../gemini/key-rotator.js';

// ============================================
// CONFIG
// ============================================

/** Re-analyze after this many user messages (≈ every 2–3 short conversations) */
const ADAPT_EVERY_N_MESSAGES = 8;

/** Minimum user messages in history before the first analysis makes sense */
const MIN_USER_MESSAGES_FOR_ANALYSIS = 4;

const ANALYZER_MODEL = 'gemini-3.5-flash-lite';
const API_URL = `https://generativelanguage.googleapis.com/v1beta/models/${ANALYZER_MODEL}:generateContent`;
// Generous — the analyzer is fire-and-forget (never blocks the customer's
// reply). 10s proved too tight in E2E: cold flash-lite calls regularly
// exceeded it and the analysis silently failed until the next cadence.
const ANALYSIS_TIMEOUT_MS = 25000;

// ============================================
// TYPES
// ============================================

export type AdaptiveIntensity = 'subtle' | 'balanced' | 'full';

/**
 * 'append'  — learned notes are layered AFTER the owner's Director's Notes
 * 'replace' — learned notes fully REPLACE them, so they must stand alone
 */
export type AdaptiveMode = 'append' | 'replace';

export interface VoicePersonaFingerprint {
    formality: 'formal' | 'neutral' | 'casual';
    emoji_usage: 'none' | 'light' | 'heavy';
    message_length: 'short' | 'medium' | 'long';
    /** e.g. "Algerian Darija", "French", "Mixed Darija/French", "English" */
    dialect: string;
    energy: 'calm' | 'neutral' | 'energetic';
    patience: 'patient' | 'neutral' | 'impatient';
    /** One-sentence human-readable read of the customer's vibe */
    summary: string;
}

export interface VoicePersonaOverlay {
    /** Adaptive delivery guidance — merged into §3 DIRECTOR'S NOTES */
    director_notes: string;
    /** Adaptive scene — replaces §2 THE SCENE in Replace mode only (empty = keep base) */
    scene?: string;
    /** Adaptive context — replaces §4 SAMPLE CONTEXT in Replace mode only (empty = keep base) */
    sample_context?: string;
}

interface VoicePersonaRow {
    fingerprint: VoicePersonaFingerprint | null;
    overlay: VoicePersonaOverlay | null;
    messages_since_update: number;
    analyzed_message_count: number;
}

// ============================================
// READ — used by the TTS pipeline
// ============================================

/**
 * Fetch the adaptive overlay for a customer (null when none exists yet).
 * Single PK-indexed select — negligible latency on the voice path.
 */
export async function fetchVoicePersonaOverlay(
    pageId: string,
    senderId: string
): Promise<VoicePersonaOverlay | null> {
    try {
        const supabase = getSupabaseClient();
        const { data } = await supabase
            .from('voice_personas')
            .select('overlay')
            .eq('page_id', pageId)
            .eq('user_sender_id', senderId)
            .maybeSingle();
        const overlay = (data as { overlay: VoicePersonaOverlay | null } | null)?.overlay;
        return (overlay?.director_notes || overlay?.scene || overlay?.sample_context) ? overlay : null;
    } catch {
        return null; // Never break the voice pipeline
    }
}

// ============================================
// WRITE — cadence counter + analysis pass
// ============================================

export interface AdaptPersonaParams {
    pageId: string;
    senderId: string;
    /** Conversation history (already capped by CHAT_CONFIG.historyLimit) */
    history: Array<{ role: string; content: string }>;
    /** The user message that triggered this webhook run */
    userMessage: string;
    intensity: AdaptiveIntensity;
    /** How the notes will be merged downstream — shapes how complete they must be */
    mode?: AdaptiveMode;
}

/**
 * Increment the per-customer message counter and, when the cadence threshold
 * is reached, run one style-analysis pass and refresh fingerprint + overlay.
 * All failures are swallowed — adaptation must never break message delivery.
 */
export async function maybeAdaptVoicePersona(params: AdaptPersonaParams): Promise<void> {
    const { pageId, senderId, history, userMessage, intensity, mode = 'append' } = params;

    try {
        const supabase = getSupabaseClient();

        // ── Load (or lazily create) the persona row ──
        const { data: existing } = await supabase
            .from('voice_personas')
            .select('fingerprint, overlay, messages_since_update, analyzed_message_count')
            .eq('page_id', pageId)
            .eq('user_sender_id', senderId)
            .maybeSingle();

        const row = (existing as VoicePersonaRow | null) ?? {
            fingerprint: null,
            overlay: null,
            messages_since_update: 0,
            analyzed_message_count: 0,
        };

        const newCount = row.messages_since_update + 1;

        // ── Not at the threshold yet → just bump the counter ──
        const userMessages = history.filter(m => m.role === 'user');
        const dueForAnalysis =
            newCount >= ADAPT_EVERY_N_MESSAGES &&
            userMessages.length >= MIN_USER_MESSAGES_FOR_ANALYSIS;

        if (!dueForAnalysis) {
            await supabase.from('voice_personas').upsert(
                {
                    page_id: pageId,
                    user_sender_id: senderId,
                    messages_since_update: newCount,
                    updated_at: new Date().toISOString(),
                },
                { onConflict: 'page_id,user_sender_id' }
            );
            return;
        }

        // ── Analysis pass ──
        console.log(`[VoicePersona] 🎭 Analyzing customer style (${senderId.slice(0, 8)}…, ${userMessages.length} msgs)`);
        const result = await analyzeCustomerStyle(userMessages, userMessage, intensity, mode);

        if (!result) {
            // Analysis failed — reset counter anyway so we retry after N more messages
            await supabase.from('voice_personas').upsert(
                {
                    page_id: pageId,
                    user_sender_id: senderId,
                    messages_since_update: 0,
                    updated_at: new Date().toISOString(),
                },
                { onConflict: 'page_id,user_sender_id' }
            );
            return;
        }

        // ── Stability rule: unchanged fingerprint keeps the previous overlay ──
        const fingerprintChanged = !isSameFingerprint(row.fingerprint, result.fingerprint);
        const overlayToSave = fingerprintChanged ? result.overlay : (row.overlay ?? result.overlay);

        await supabase.from('voice_personas').upsert(
            {
                page_id: pageId,
                user_sender_id: senderId,
                fingerprint: result.fingerprint,
                overlay: overlayToSave,
                messages_since_update: 0,
                analyzed_message_count: row.analyzed_message_count + userMessages.length,
                updated_at: new Date().toISOString(),
            },
            { onConflict: 'page_id,user_sender_id' }
        );

        console.log(`[VoicePersona] ✅ Persona ${fingerprintChanged ? 'RE-TUNED' : 'stable (kept)'} — ${result.fingerprint.summary}`);
    } catch (err) {
        console.warn('[VoicePersona] Adaptation error (non-fatal):', err instanceof Error ? err.message : err);
    }
}

// ============================================
// ANALYSIS (Gemini flash-lite, one tiny call)
// ============================================

const INTENSITY_GUIDE: Record<AdaptiveIntensity, string> = {
    subtle:
        'INTENSITY: SUBTLE — only gently adjust pacing and warmth. Keep the delivery close to the brand default; small nudges only.',
    balanced:
        'INTENSITY: BALANCED — noticeably mirror the customer\'s energy, formality and dialect register, while staying professional and on-brand.',
    full:
        'INTENSITY: FULL MIRROR — strongly adapt delivery to match the customer\'s style: their energy, their formality level, their dialect register and rhythm.',
};

const ANALYZER_SYSTEM_INSTRUCTION = `You are a Customer Style Analyst for a Text-to-Speech voice agent.

You receive the recent messages a customer wrote to a business. Analyze HOW this person communicates and produce:
1. A style fingerprint (strict JSON fields below).
2. Adaptive DIRECTOR'S NOTES: 2-4 short imperative lines telling the TTS voice HOW to deliver speech for THIS customer (pace, warmth, formality, dialect register, energy). English only.
3. In REPLACE mode only: an adaptive SCENE and SAMPLE_CONTEXT that re-set the environment and character background to match this customer's vibe. In APPEND mode, omit these fields or leave them empty — only director_notes are needed.

HARD RULES:
- Delivery guidance ONLY. Never invent a persona name, never change the character's §1 identity name.
- Notes must be safe and professional regardless of how the customer talks (no slang dumping, no mimicking rudeness — an impatient customer gets CALM, efficient, reassuring delivery).
- Respond with ONLY a JSON object, no markdown fences:

{
  "fingerprint": {
    "formality": "formal" | "neutral" | "casual",
    "emoji_usage": "none" | "light" | "heavy",
    "message_length": "short" | "medium" | "long",
    "dialect": "<main language/dialect, e.g. 'Algerian Darija', 'French', 'Mixed Darija/French', 'English'>",
    "energy": "calm" | "neutral" | "energetic",
    "patience": "patient" | "neutral" | "impatient",
    "summary": "<one sentence describing this customer's vibe>"
  },
  "director_notes": "<2-4 lines, newline-separated, imperative delivery guidance>",
  "scene": "<REPLACE mode only: a 1-2 sentence scene description matching the customer's energy. APPEND mode: omit or empty>",
  "sample_context": "<REPLACE mode only: a 1-2 sentence character context matching the customer's vibe. APPEND mode: omit or empty>"
}`;

interface AnalysisResult {
    fingerprint: VoicePersonaFingerprint;
    overlay: VoicePersonaOverlay;
}

const MODE_GUIDE: Record<AdaptiveMode, string> = {
    append:
        'MERGE MODE: APPEND — your notes are ADDED after the brand\'s own delivery notes. Keep them short (2-4 lines) and complementary; do not restate baseline delivery basics. Omit scene and sample_context fields — they are not used in APPEND mode.',
    replace:
        'MERGE MODE: REPLACE — your notes fully REPLACE the brand\'s delivery notes for this customer. They must STAND ALONE: cover pace, warmth, formality, dialect register AND energy completely (4-6 lines). You MUST also provide "scene" and "sample_context" fields — these REPLACE the brand\'s scene and context for this customer. The scene should set an environment matching the customer\'s energy and vibe. The sample_context should describe the character\'s adapted background for this customer.',
};

async function analyzeCustomerStyle(
    userMessages: Array<{ role: string; content: string }>,
    latestMessage: string,
    intensity: AdaptiveIntensity,
    mode: AdaptiveMode
): Promise<AnalysisResult | null> {
    const apiKey = getGeminiApiKey();
    if (!apiKey) return null;

    // Last ~15 user messages, trimmed — tiny prompt, tiny cost
    const samples = userMessages
        .slice(-15)
        .map(m => `- "${m.content.slice(0, 220)}"`)
        .join('\n');

    const prompt = `${INTENSITY_GUIDE[intensity]}
${MODE_GUIDE[mode]}

CUSTOMER'S RECENT MESSAGES (oldest → newest):
${samples}
- "${latestMessage.slice(0, 220)}"

Analyze this customer's communication style and return the JSON.`;

    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), ANALYSIS_TIMEOUT_MS);

    try {
        const response = await fetch(API_URL, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json', 'x-goog-api-key': apiKey },
            body: JSON.stringify({
                system_instruction: { parts: [{ text: ANALYZER_SYSTEM_INSTRUCTION }] },
                contents: [{ parts: [{ text: prompt }] }],
                generationConfig: {
                    temperature: 0.3,
                    // Headroom for thinking tokens (counted against this cap on Gemini 3)
                    maxOutputTokens: 1024,
                    responseMimeType: 'application/json',
                    // Classification task — minimal thinking keeps it fast
                    thinkingConfig: { thinkingLevel: 'minimal' },
                },
            }),
            signal: controller.signal,
        });

        if (!response.ok) {
            console.warn(`[VoicePersona] Analyzer API error ${response.status}`);
            return null;
        }

        const data = await response.json();
        // Skip thought-summary parts — only the real JSON answer counts
        const raw = data?.candidates?.[0]?.content?.parts
            ?.find((p: { text?: string; thought?: boolean }) => p.text && !p.thought)?.text;
        if (!raw) return null;

        const parsed = JSON.parse(raw);
        const fp = parsed?.fingerprint;
        const notes = typeof parsed?.director_notes === 'string' ? parsed.director_notes.trim() : '';
        const sceneStr = typeof parsed?.scene === 'string' ? parsed.scene.trim() : '';
        const contextStr = typeof parsed?.sample_context === 'string' ? parsed.sample_context.trim() : '';
        if (!fp || !notes) return null;

        const fingerprint: VoicePersonaFingerprint = {
            formality: pick(fp.formality, ['formal', 'neutral', 'casual'], 'neutral'),
            emoji_usage: pick(fp.emoji_usage, ['none', 'light', 'heavy'], 'none'),
            message_length: pick(fp.message_length, ['short', 'medium', 'long'], 'medium'),
            dialect: typeof fp.dialect === 'string' ? fp.dialect.slice(0, 60) : 'Unknown',
            energy: pick(fp.energy, ['calm', 'neutral', 'energetic'], 'neutral'),
            patience: pick(fp.patience, ['patient', 'neutral', 'impatient'], 'neutral'),
            summary: typeof fp.summary === 'string' ? fp.summary.slice(0, 200) : '',
        };

        // Replace-mode notes stand alone (no base underneath) → allow more room.
        // Replace mode also carries adaptive scene + sample_context that override
        // the brand's §2/§4 for this customer. Append mode never sets these.
        const overlay: VoicePersonaOverlay = {
            director_notes: notes.slice(0, mode === 'replace' ? 900 : 600),
        };
        if (mode === 'replace' && sceneStr) overlay.scene = sceneStr.slice(0, 500);
        if (mode === 'replace' && contextStr) overlay.sample_context = contextStr.slice(0, 500);
        return { fingerprint, overlay };
    } catch (err) {
        if (err instanceof Error && err.name === 'AbortError') {
            console.warn('[VoicePersona] Analyzer timed out');
        }
        return null;
    } finally {
        clearTimeout(timeoutId);
    }
}

// ============================================
// HELPERS
// ============================================

function pick<T extends string>(value: unknown, allowed: readonly T[], fallback: T): T {
    return allowed.includes(value as T) ? (value as T) : fallback;
}

/** Fingerprints are "the same" when every categorical facet matches (summary text ignored). */
function isSameFingerprint(
    a: VoicePersonaFingerprint | null,
    b: VoicePersonaFingerprint
): boolean {
    if (!a) return false;
    return (
        a.formality === b.formality &&
        a.emoji_usage === b.emoji_usage &&
        a.message_length === b.message_length &&
        a.dialect === b.dialect &&
        a.energy === b.energy &&
        a.patience === b.patience
    );
}
