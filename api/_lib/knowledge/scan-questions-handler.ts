/**
 * Knowledge-Base Scan · interview-questions flow
 * (routed via /api/utils?action=knowledge-scan-questions)
 * ─────────────────────────────────────────────────────────────────────────
 * Two-phase scan:
 *   Phase 1: Batch-summarize posts + conversations in chunks of 10
 *   Phase 2: Generate INTERVIEW QUESTIONS for the owner (not Q&A directly)
 *
 * The owner answers these questions, then scan-generate-handler.ts produces
 * the final Q&A pairs from those answers.
 *
 * Persistence: Questions + summaries are stored in knowledge_scan_suggestions.
 * Rate limited to 1 scan per 5 minutes.
 *
 * Lives under _lib (a helper, NOT its own serverless function) and is
 * dispatched from api/utils.ts so we stay under Vercel Hobby's 12-function cap.
 *
 * Auth: Bearer <user JWT> — must own the page.
 * Returns: { status, data: { questions: ScanQuestion[], stats: {...} } }
 */
import type { VercelRequest } from '@vercel/node';
import { createClient } from '@supabase/supabase-js';
import { getGeminiApiKey, markKeyRateLimited } from '../gemini/key-rotator.js';

const GEMINI_API_BASE = 'https://generativelanguage.googleapis.com/v1beta/models';
const MODEL = 'gemini-3.5-flash-lite';
const BATCH_SIZE = 10;
const MAX_POSTS = 100;
const MAX_CONVERSATIONS = 100;
const COOLDOWN_MS = 5 * 60 * 1000;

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

export interface ScanQuestion {
    id: string;
    question: string;
    hint: string;
    category: string;
    /** 3–4 short draft answers the owner can one-tap to fill. */
    suggestedAnswers?: string[];
}

/** Call Gemini generateContent and return the text response. */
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

function chunk<T>(arr: T[], size: number): T[][] {
    const chunks: T[][] = [];
    for (let i = 0; i < arr.length; i += size) {
        chunks.push(arr.slice(i, i + size));
    }
    return chunks;
}

/**
 * Detect the dominant content language from page fields when preferred_language
 * is "auto". Checks Arabic script first, then French indicators, else English.
 */
function detectLanguageFromContent(...texts: (string | undefined | null)[]): string {
    const combined = texts.filter(Boolean).join(' ').toLowerCase();
    if (!combined) return 'en_US';
    // Arabic Unicode block
    if (/[\u0600-\u06FF]/.test(combined)) return 'ar_DZ';
    // Common French words / accents
    if (/\b(bonjour|merci|service|contact|adresse|disponible|ouverture|horaires|bienvenue|rendez-vous|accueil)\b/.test(combined)
        || /[àâäçéèêëîïôöùûü]/.test(combined)) return 'fr_FR';
    return 'en_US';
}

/** Map a preferred_language code to a scan-specific instruction for Gemini. */
function getScanLanguageInstruction(lang: string): string {
    switch (lang) {
        case 'ar_DZ': return 'Write ALL content (questions, hints, suggested answers) in Algerian Darija (الدارجة الجزائرية). Use natural, conversational Darija — NOT Modern Standard Arabic.';
        case 'ar_SA': return 'Write ALL content in Modern Standard Arabic (العربية الفصحى). Use clear, universally understood Arabic.';
        case 'fr_FR': return 'Write ALL content in French (Français). Use clear, professional French.';
        default: return 'Write ALL content in English.';
    }
}

export async function handleKnowledgeScanQuestions(
    req: VercelRequest,
): Promise<{ status: number; data: any }> {
    if (req.method !== 'POST') return { status: 405, data: { error: 'Method not allowed' } };

    const { pageId } = (req.body || {}) as { pageId?: string };
    if (!pageId) return { status: 400, data: { error: 'Missing pageId' } };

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

    // ── Rate limit: check last scan time ────────────────────────────────
    const { data: lastScan } = await supabase
        .from('knowledge_scan_suggestions')
        .select('created_at')
        .eq('page_id', pageId)
        .order('created_at', { ascending: false })
        .limit(1)
        .maybeSingle();

    if (lastScan) {
        const elapsed = Date.now() - new Date(lastScan.created_at).getTime();
        if (elapsed < COOLDOWN_MS) {
            const remaining = Math.ceil((COOLDOWN_MS - elapsed) / 1000);
            return {
                status: 429,
                data: {
                    error: `Rate limited. Please wait ${Math.floor(remaining / 60)}m ${remaining % 60}s before scanning again.`,
                    cooldownRemaining: remaining,
                },
            };
        }
    }

    // ── Gather all raw data in parallel ─────────────────────────────────
    const [chatLogs, existingKb, existingCats, settingsRow] = await Promise.all([
        supabase
            .from('chat_logs')
            .select('user_sender_id, message, role, timestamp')
            .eq('page_id', pageId)
            .order('timestamp', { ascending: false })
            .limit(500),
        supabase
            .from('knowledge_base')
            .select('question')
            .eq('page_id', pageId),
        supabase
            .from('knowledge_categories')
            .select('name')
            .eq('page_id', pageId)
            .order('sort_order', { ascending: true }),
        supabase
            .from('chatbot_settings')
            .select('preferred_language')
            .eq('page_id', pageId)
            .maybeSingle(),
    ]);

    // ── Resolve reply language ───────────────────────────────────────
    const preferredLang = settingsRow?.data?.preferred_language || 'auto';
    const effectiveLang = preferredLang === 'auto'
        ? detectLanguageFromContent(page.about, page.description, page.general_info, page.company_overview)
        : preferredLang;
    const langInstruction = getScanLanguageInstruction(effectiveLang);

    const apiKey = getGeminiApiKey();
    if (!apiKey) return { status: 500, data: { error: 'No Gemini API key configured' } };

    // ── Build page context ──────────────────────────────────────────────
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

    // ── Build raw items for batch summarization ─────────────────────────
    const feedCache = page.feed_cache as any;
    const postItems: string[] = [];
    if (feedCache) {
        const allPosts = [...(feedCache.engaging || []), ...(feedCache.latest || [])];
        const seen = new Set<string>();
        for (const p of allPosts) {
            if (p.message && !seen.has(p.id)) {
                seen.add(p.id);
                const topComments = (p.top_comments || []).slice(0, 3).map((c: string) => `  - "${c}"`).join('\n');
                postItems.push(`${p.message}${topComments ? `\nComments:\n${topComments}` : ''}`);
                if (postItems.length >= MAX_POSTS) break;
            }
        }
    }

    const conversationItems: string[] = [];
    if (chatLogs.data && chatLogs.data.length > 0) {
        const logs = chatLogs.data as any[];
        const threads = new Map<string, any[]>();
        for (const log of logs) {
            const key = log.user_sender_id || 'unknown';
            if (!threads.has(key)) threads.set(key, []);
            threads.get(key)!.push(log);
        }
        for (const [, msgs] of threads) {
            if (conversationItems.length >= MAX_CONVERSATIONS) break;
            const thread = msgs.slice(0, 10).map((m: any) =>
                `${m.role === 'user' ? 'Customer' : 'AI'}: ${m.message}`,
            ).join('\n');
            conversationItems.push(thread);
        }
    }

    const existingQuestions = (existingKb.data || []).map((r: any) => r.question);
    const categoryNames = (existingCats.data || []).map((r: any) => r.name);

    console.log(`[knowledge-scan] Page ${pageId}: ${postItems.length} posts, ${conversationItems.length} conversations`);

    // ══ PHASE 1: Batch summarization ══════════════════════════════════════
    const allItems = [
        ...postItems.map(t => ({ type: 'POST/COMMENT', text: t })),
        ...conversationItems.map(t => ({ type: 'CONVERSATION', text: t })),
    ];

    const batches = chunk(allItems, BATCH_SIZE);
    const summaries: string[] = [];

    const summarizePrompt = `You are a business-content analyst. You will receive a batch of ${BATCH_SIZE} items from a Facebook business page (mix of posts, comments, and customer conversations).

${langInstruction}

Extract ONLY concrete business facts, signals, and information that would be useful for an AI chatbot to know. Focus on:
- What the business offers (services, products, programs, plans)
- Availability, timelines, turnaround, scheduling
- Business hours, location, contact methods
- Policies (any commitment, guarantee, or rule the business states)
- FAQs — questions customers repeatedly ask
- Business rules, processes, workflows
- Unique selling points, brand voice hints

This applies to EVERY kind of business, not just shops.

Write a concise bullet-point summary. One fact per line. No fluff. If a batch has no useful facts, return an empty array.

Return JSON: { "facts": ["fact 1", "fact 2", ...] }`;

    console.log(`[knowledge-scan] Phase 1: ${batches.length} batches`);

    for (let i = 0; i < batches.length; i++) {
        const batch = batches[i];
        const batchText = batch.map((item, j) =>
            `[${item.type} ${i * BATCH_SIZE + j + 1}]\n${item.text}`,
        ).join('\n\n---\n\n');

        try {
            const raw = await callGemini(apiKey, summarizePrompt, batchText, 2048);
            const parsed = parseJsonResponse<{ facts: string[] }>(raw);
            if (parsed.facts && parsed.facts.length > 0) {
                summaries.push(...parsed.facts);
            }
        } catch (err) {
            console.warn(`[knowledge-scan] Batch ${i + 1} failed:`, err instanceof Error ? err.message : err);
        }
    }

    console.log(`[knowledge-scan] Phase 1 complete: ${summaries.length} facts extracted`);

    // ══ PHASE 2: Generate interview questions for the owner ════════════════
    const questionPrompt = `You are a knowledge-base analyst for a Facebook business page. You will receive:
1. Static page information (about, description, contact, etc.)
2. A consolidated list of business facts extracted from posts, comments, and customer conversations.

${langInstruction}

Your job: create a set of INTERVIEW QUESTIONS to ask the business owner. These questions will help fill gaps in the knowledge base — things the AI chatbot needs to know but couldn't fully determine from the page content alone.

Rules:
1. Generate as many questions as needed. Each question should target a SPECIFIC piece of information the AI needs.
2. For each question provide:
   - "id": a short unique identifier (e.g. "q1", "q2", etc.)
   - "question": the question to ask the owner in natural conversational style
   - "hint": a brief example or clarification of what kind of answer is expected. Give examples across DIFFERENT industries — never assume a specific business type.
   - "category": a category name for organizing the eventual knowledge entry (e.g. Services, Availability, Policies, Hours, Location, Contact, FAQs, Support)
   - "suggestedAnswers": an array of 3-4 short, realistic draft answers the owner can one-tap to fill. Ground them in the page content where possible. If the page doesn't mention specifics, provide generic plausible templates (e.g. "We're available from X to Y") — NEVER present invented specifics (prices, dates, policies) as confirmed facts.
3. Focus on GAPS — things that are partially mentioned, ambiguous, or commonly asked by customers but not clearly answered on the page.
4. Do NOT ask about things that are already clearly stated in the facts or page info.
5. Do NOT duplicate questions that already exist in the knowledge base.
6. NEVER guess or estimate numbers, figures, availability, or policies. If something is unclear, ask about it.
7. This applies to EVERY kind of business, not just shops.

Return ONLY a JSON object: { "questions": [...] }`;

    const combinedContext = `PAGE INFORMATION:
${pageContext.join('\n') || '(no page info available)'}

CONSOLIDATED BUSINESS FACTS (extracted from ${postItems.length} posts and ${conversationItems.length} conversations):
${summaries.length > 0 ? summaries.map((f, i) => `${i + 1}. ${f}`).join('\n') : '(no extractable facts — use page info only)'}

EXISTING CATEGORIES:
${categoryNames.length > 0 ? categoryNames.join(', ') : '(none yet)'}

EXISTING KNOWLEDGE BASE QUESTIONS (do NOT duplicate these):
${existingQuestions.length > 0 ? existingQuestions.map((q: string, i: number) => `${i + 1}. ${q}`).join('\n') : '(empty — this is a fresh knowledge base)'}

Generate interview questions for the business owner. Focus on gaps and ambiguities.`;

    try {
        const raw = await callGemini(apiKey, questionPrompt, combinedContext, 8192);
        const parsed = parseJsonResponse<{ questions: ScanQuestion[] }>(raw);

        const questions = (parsed.questions || []).filter((q: ScanQuestion) =>
            q.id && q.question,
        );

        const stats = {
            posts: postItems.length,
            conversations: conversationItems.length,
            facts: summaries.length,
            batches: batches.length,
        };

        // ── Persist to DB ────────────────────────────────────────────────
        await supabase
            .from('knowledge_scan_suggestions')
            .update({ status: 'dismissed', updated_at: new Date().toISOString() })
            .eq('page_id', pageId)
            .in('status', ['pending', 'answered']);

        await supabase
            .from('knowledge_scan_suggestions')
            .insert({
                page_id: pageId,
                questions: JSON.stringify(questions),
                summaries: JSON.stringify(summaries),
                stats: JSON.stringify(stats),
                status: 'pending',
            });

        console.log(`[knowledge-scan] Phase 2 complete: ${questions.length} questions for page ${pageId}`);
        return { status: 200, data: { questions, stats } };
    } catch (err) {
        const msg = err instanceof Error ? err.message : 'Unknown error';
        console.error('[knowledge-scan] Phase 2 fatal:', msg);
        return { status: 502, data: { error: msg } };
    }
}
