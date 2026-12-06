/**
 * Knowledge-Base Scan · generate-from-answers flow
 * (routed via /api/utils?action=knowledge-scan-generate)
 * ─────────────────────────────────────────────────────────────────────────
 * Takes the owner's answers to the interview questions and generates
 * final knowledge-base Q&A pairs using the stored summaries + page context.
 *
 * Lives under _lib (a helper, NOT its own serverless function) and is
 * dispatched from api/utils.ts so we stay under Vercel Hobby's 12-function cap.
 *
 * Auth: Bearer <user JWT> — must own the page.
 * Returns: { status, data: { suggestions: KbSuggestion[] } }
 */
import type { VercelRequest } from '@vercel/node';
import { createClient } from '@supabase/supabase-js';
import { getGeminiApiKey, markKeyRateLimited } from '../gemini/key-rotator.js';

const GEMINI_API_BASE = 'https://generativelanguage.googleapis.com/v1beta/models';
const MODEL = 'gemini-3.5-flash-lite';

const supabaseUrl = [
    process.env.SUPABASE_URL,
    process.env.NEXT_PUBLIC_SUPABASE_URL,
    process.env.VITE_SUPABASE_URL,
].find(v => v && v.startsWith('https://')) || '';

const supabaseKey = [
    process.env.SUPABASE_SERVICE_ROLE_KEY,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY,
    process.env.VITE_SUPABASE_ANON_KEY,
].find(v => v && v.length > 20) || '';

export interface KbSuggestion {
    question: string;
    answer: string;
    category: string;
    tags: string[];
}

async function callGemini(
    apiKey: string,
    systemPrompt: string,
    userPrompt: string,
    maxTokens = 8192,
): Promise<string> {
    const url = `${GEMINI_API_BASE}/${MODEL}:generateContent?key=${apiKey}`;
    const body = {
        systemInstruction: { parts: [{ text: systemPrompt }] },
        contents: [{ role: 'user', parts: [{ text: userPrompt }] }],
        generationConfig: {
            temperature: 0.4,
            responseMimeType: 'application/json',
            maxOutputTokens: maxTokens,
        },
    };

    const res = await fetch(url, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
    });

    if (!res.ok) {
        const errText = await res.text().catch(() => '');
        if (res.status === 429) markKeyRateLimited(apiKey);
        throw new Error(`Gemini ${res.status}: ${errText.slice(0, 300)}`);
    }

    const data = await res.json();
    return data?.candidates?.[0]?.content?.parts?.[0]?.text || '';
}

function parseJsonResponse<T>(text: string): T {
    try {
        return JSON.parse(text) as T;
    } catch {
        const match = text.match(/\{[\s\S]*\}/);
        if (!match) throw new Error('No JSON found in response');
        return JSON.parse(match[0]) as T;
    }
}

/**
 * Detect the dominant content language from page fields when preferred_language
 * is "auto". Checks Arabic script first, then French indicators, else English.
 */
function detectLanguageFromContent(...texts: (string | undefined | null)[]): string {
    const combined = texts.filter(Boolean).join(' ').toLowerCase();
    if (!combined) return 'en_US';
    if (/[\u0600-\u06FF]/.test(combined)) return 'ar_DZ';
    if (/\b(bonjour|merci|service|contact|adresse|disponible|ouverture|horaires|bienvenue|rendez-vous|accueil)\b/.test(combined)
        || /[àâäçéèêëîïôöùûü]/.test(combined)) return 'fr_FR';
    return 'en_US';
}

/** Map a preferred_language code to a scan-specific instruction for Gemini. */
function getScanLanguageInstruction(lang: string): string {
    switch (lang) {
        case 'ar_DZ': return 'Write ALL generated questions and answers in Algerian Darija (الدارجة الجزائرية). Use natural, conversational Darija — NOT Modern Standard Arabic.';
        case 'ar_SA': return 'Write ALL generated questions and answers in Modern Standard Arabic (العربية الفصحى).';
        case 'fr_FR': return 'Write ALL generated questions and answers in French (Français).';
        default: return 'Write ALL generated questions and answers in English.';
    }
}

export async function handleKnowledgeScanGenerate(
    req: VercelRequest,
): Promise<{ status: number; data: any }> {
    if (req.method !== 'POST') return { status: 405, data: { error: 'Method not allowed' } };

    const { pageId, answers } = (req.body || {}) as { pageId?: string; answers?: Record<string, string> };
    if (!pageId) return { status: 400, data: { error: 'Missing pageId' } };
    if (!answers || Object.keys(answers).length === 0) return { status: 400, data: { error: 'Missing answers' } };

    // ── Auth ────────────────────────────────────────────────────────────
    const auth = req.headers.authorization || '';
    if (!auth.startsWith('Bearer ')) return { status: 401, data: { error: 'Unauthorized' } };
    const token = auth.slice('Bearer '.length).trim();

    const authClient = createClient(supabaseUrl, supabaseKey, { auth: { persistSession: false } });
    const { data: { user }, error: authErr } = await authClient.auth.getUser(token);
    if (authErr || !user) return { status: 401, data: { error: 'Invalid token' } };

    // ── Load page + verify ownership ────────────────────────────────────
    const supabase = createClient(supabaseUrl, process.env.SUPABASE_SERVICE_ROLE_KEY || supabaseKey, { auth: { persistSession: false } });

    const { data: page, error: pageErr } = await supabase
        .from('facebook_pages')
        .select('*')
        .eq('page_id', pageId)
        .single();

    if (pageErr || !page) return { status: 404, data: { error: 'Page not found' } };
    if (page.user_id !== user.id) return { status: 403, data: { error: 'Forbidden' } };

    // ── Load the stored scan (questions + summaries) ────────────────────
    const { data: scanRow, error: scanErr } = await supabase
        .from('knowledge_scan_suggestions')
        .select('questions, summaries, stats')
        .eq('page_id', pageId)
        .eq('status', 'pending')
        .order('created_at', { ascending: false })
        .limit(1)
        .maybeSingle();

    if (scanErr || !scanRow) {
        return { status: 404, data: { error: 'No pending scan found. Run a scan first.' } };
    }

    const questions = typeof scanRow.questions === 'string' ? JSON.parse(scanRow.questions) : scanRow.questions;
    const summaries = typeof scanRow.summaries === 'string' ? JSON.parse(scanRow.summaries) : (scanRow.summaries || []);

    // ── Build the Q&A from owner answers + summaries + page context ─────
    const pageContext: string[] = [];
    if (page.page_name) pageContext.push(`Page Name: ${page.page_name}`);
    if (page.about) pageContext.push(`About: ${page.about}`);
    if (page.description) pageContext.push(`Description: ${page.description}`);
    if (page.mission) pageContext.push(`Mission: ${page.mission}`);
    if (page.category) pageContext.push(`Category: ${page.category}`);
    if (page.website) pageContext.push(`Website: ${page.website}`);
    if (page.phone) pageContext.push(`Phone: ${page.phone}`);
    if (page.whatsapp_number) pageContext.push(`WhatsApp: ${page.whatsapp_number}`);
    if (page.single_line_address) pageContext.push(`Address: ${page.single_line_address}`);
    if (page.hours) pageContext.push(`Hours: ${JSON.stringify(page.hours)}`);
    if (page.general_info) pageContext.push(`General Info: ${page.general_info}`);
    if (page.company_overview) pageContext.push(`Company Overview: ${page.company_overview}`);

    // Map answers to questions for context
    const answeredQs = (questions as any[])
        .filter((q: any) => answers[q.id] && answers[q.id].trim())
        .map((q: any) => `Q: ${q.question}\nOwner's answer: ${answers[q.id].trim()}`)
        .join('\n\n');

    if (!answeredQs) {
        return { status: 400, data: { error: 'No answers provided. Please answer at least one question.' } };
    }

    // ── Load existing KB to avoid duplicates ────────────────────────────
    const [existingKbResult, existingCatsResult, settingsResult] = await Promise.all([
        supabase.from('knowledge_base').select('question').eq('page_id', pageId),
        supabase.from('knowledge_categories').select('name').eq('page_id', pageId).order('sort_order', { ascending: true }),
        supabase.from('chatbot_settings').select('preferred_language').eq('page_id', pageId).maybeSingle(),
    ]);

    const existingQuestions = (existingKbResult.data || []).map((r: any) => r.question);
    const categoryNames = (existingCatsResult.data || []).map((r: any) => r.name);

    // ── Resolve reply language ───────────────────────────────────────
    const preferredLang = settingsResult.data?.preferred_language || 'auto';
    const effectiveLang = preferredLang === 'auto'
        ? detectLanguageFromContent(page.about, page.description, page.general_info, page.company_overview)
        : preferredLang;
    const langInstruction = getScanLanguageInstruction(effectiveLang);

    const apiKey = getGeminiApiKey();
    if (!apiKey) return { status: 500, data: { error: 'No Gemini API key configured' } };

    const generatePrompt = `You are a knowledge-base architect for a Facebook business page. You will receive:
1. Static page information
2. Business facts extracted from posts, comments, and conversations
3. The owner's answers to interview questions about their business

${langInstruction}

Your job: convert ALL of this into knowledge-base entries (Q&A pairs) that will serve as the AI chatbot's brain.

Rules:
1. Generate as many high-quality Q&A pairs as the information supports. Do NOT limit yourself.
2. For each entry provide:
   - "question": what a customer might ask (natural voice)
   - "answer": the factual, concise answer based on the owner's answers and page content. NEVER invent or estimate figures, availability, or policies that weren't explicitly stated.
   - "category": pick from existing categories if they fit, or create new ones. Good categories: Services, Availability, Policies, Hours, Location, Contact, FAQs, Support.
   - "tags": AT LEAST 5 tags per entry. Mix broad and specific keywords.
3. Do NOT duplicate questions that already exist in the knowledge base.
4. If information is incomplete, still create the entry with a best-effort answer — the owner will review and edit.
5. Merge related information into a single comprehensive answer when it covers the same topic.
6. This applies to EVERY kind of business, not just shops.

Return ONLY a JSON object: { "suggestions": [...] }`;

    const userPrompt = `PAGE INFORMATION:
${pageContext.join('\n') || '(no page info available)'}

BUSINESS FACTS (extracted from posts and conversations):
${summaries.length > 0 ? summaries.map((f: string, i: number) => `${i + 1}. ${f}`).join('\n') : '(none extracted)'}

OWNER'S INTERVIEW ANSWERS:
${answeredQs}

EXISTING CATEGORIES:
${categoryNames.length > 0 ? categoryNames.join(', ') : '(none yet)'}

EXISTING KNOWLEDGE BASE QUESTIONS (do NOT duplicate):
${existingQuestions.length > 0 ? existingQuestions.map((q: string, i: number) => `${i + 1}. ${q}`).join('\n') : '(empty — fresh knowledge base)'}

Generate knowledge-base entries from all the information above. Minimum 5 tags per entry. No limit on count.`;

    try {
        const raw = await callGemini(apiKey, generatePrompt, userPrompt, 16384);
        const parsed = parseJsonResponse<{ suggestions: KbSuggestion[] }>(raw);

        const suggestions = (parsed.suggestions || []).filter((s: KbSuggestion) =>
            s.question && s.answer && Array.isArray(s.tags) && s.tags.length >= 1,
        );

        // ── Store suggestions in the DB row ─────────────────────────────
        await supabase
            .from('knowledge_scan_suggestions')
            .update({
                answers: JSON.stringify(answers),
                suggestions: JSON.stringify(suggestions),
                status: 'answered',
                updated_at: new Date().toISOString(),
            })
            .eq('page_id', pageId)
            .eq('status', 'pending');

        console.log(`[knowledge-scan-generate] Generated ${suggestions.length} suggestions for page ${pageId}`);
        return { status: 200, data: { suggestions } };
    } catch (err) {
        const msg = err instanceof Error ? err.message : 'Unknown error';
        console.error('[knowledge-scan-generate] Fatal:', msg);
        return { status: 502, data: { error: msg } };
    }
}
