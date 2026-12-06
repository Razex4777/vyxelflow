/**
 * Knowledge-Base Scan handler (routed via /api/utils?action=knowledge-scan)
 * ─────────────────────────────────────────────────────────────────────────
 * Scans the page's full content (about, description, posts, comments,
 * conversations) and asks Gemini to generate knowledge-base suggestions
 * (Q&A pairs with category + tags) that the owner can review and save.
 *
 * Two-phase approach for large pages:
 *   Phase 1: Batch-summarize posts + comments + conversations in chunks of 10
 *            (each batch → concise fact-summary via Gemini)
 *   Phase 2: Feed all summaries + page context → generate Q&A pairs
 *
 * Sources gathered:
 *   - Posts + up to 20 comments each (top + normal, deduped) from feed_cache
 *   - Synced DM/comment threads from chat_logs
 *   - LIVE Facebook conversation threads via the Graph API when local logs
 *     are thin (fresh pages whose DMs were never synced)
 *
 * Each stage emits a professional status line (ScanStage) so the UI can show
 * "Reading 142 comments…", "Found 8 live conversations", etc.
 *
 * Lives under _lib (a helper, NOT its own serverless function) and is
 * dispatched from api/utils.ts so we stay under Vercel Hobby's 12-function cap.
 *
 * Auth: Bearer <user JWT> — must own the page.
 * Returns: { status, data: { suggestions, stats, progress: ScanStage[] } }
 */
import type { VercelRequest } from '@vercel/node';
import { createClient } from '@supabase/supabase-js';
import { getGeminiApiKey, markKeyRateLimited } from '../gemini/key-rotator.js';

const GEMINI_API_BASE = 'https://generativelanguage.googleapis.com/v1beta/models';
const MODEL = 'gemini-3.5-flash-lite';
const BATCH_SIZE = 10;
const MAX_POSTS = 100;
const MAX_CONVERSATIONS = 100;
const MAX_COMMENTS_PER_POST = 20;

// ── Facebook Graph API (live conversation fallback) ────────────────────
const FB_GRAPH_BASE = 'https://graph.facebook.com/v20.0';
const FB_FETCH_TIMEOUT_MS = 15_000;
/** Below this many local conversations, top up from the live Graph API. */
const MIN_LOCAL_CONVERSATIONS = 10;
/** How many live threads to pull when the local logs are thin. */
const MAX_LIVE_THREADS = 50;
/** Messages fetched per live thread. */
const LIVE_MESSAGES_PER_THREAD = 20;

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

/** A single human-readable stage in the scan pipeline (rendered in the UI). */
export interface ScanStage {
    /** Stable stage key the UI can map to an icon. */
    stage: 'reading_posts' | 'reading_comments' | 'reading_conversations'
    | 'fetching_live' | 'summarizing' | 'generating' | 'done';
    /** Professional, present-tense status line, e.g. "Reading 142 comments…". */
    label: string;
}

/** Accumulates professional status lines + logs them as they happen. */
class ScanProgress {
    readonly stages: ScanStage[] = [];
    push(stage: ScanStage['stage'], label: string): void {
        this.stages.push({ stage, label });
        console.log(`[knowledge-scan] ${label}`);
    }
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

/** Parse a JSON object from Gemini's text response (with fallback extraction). */
function parseJsonResponse<T>(text: string): T {
    try {
        return JSON.parse(text) as T;
    } catch {
        const match = text.match(/\{[\s\S]*\}/);
        if (!match) throw new Error('No JSON found in response');
        return JSON.parse(match[0]) as T;
    }
}

/** Chunk an array into batches of N. */
function chunk<T>(arr: T[], size: number): T[][] {
    const chunks: T[][] = [];
    for (let i = 0; i < arr.length; i += size) {
        chunks.push(arr.slice(i, i + size));
    }
    return chunks;
}

/** fetch() with an abort-based timeout so a slow Graph call never hangs the scan. */
async function fetchWithTimeout(url: string, ms: number, init?: RequestInit): Promise<Response> {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), ms);
    try {
        return await fetch(url, { ...init, signal: controller.signal });
    } finally {
        clearTimeout(timer);
    }
}

interface FbLiveMessage {
    message?: string;
    from?: { id?: string; name?: string };
    created_time?: string;
}
interface FbConversation {
    id?: string;
    messages?: { data?: FbLiveMessage[] };
}

/**
 * Fetch active conversation threads straight from the Facebook Graph API.
 *
 * Used as a fallback when the local `chat_logs` are thin (e.g. a freshly
 * connected page whose DMs were never synced). Each thread is flattened into
 * the same "Customer/Owner: message" transcript shape the local logs use, so
 * it drops cleanly into `conversationItems`.
 *
 * Best-effort: any failure (missing token, expired token, rate limit,
 * timeout) resolves to an empty array — the scan proceeds on whatever local
 * data it already has.
 */
async function fetchLiveConversations(
    pageId: string,
    pageAccessToken: string,
    progress: ScanProgress,
): Promise<string[]> {
    if (!pageAccessToken) return [];

    const fields = `messages.limit(${LIVE_MESSAGES_PER_THREAD}){message,from,created_time}`;
    // Pass the token via the Authorization header, NOT the query string, so it
    // never leaks into request logs / access logs.
    const url = `${FB_GRAPH_BASE}/${pageId}/conversations`
        + `?fields=${encodeURIComponent(fields)}`
        + `&limit=${MAX_LIVE_THREADS}`;

    try {
        const res = await fetchWithTimeout(url, FB_FETCH_TIMEOUT_MS, {
            headers: { Authorization: `Bearer ${pageAccessToken}` },
        });
        if (!res.ok) {
            const errText = await res.text().catch(() => '');
            console.warn(`[knowledge-scan] Live fetch HTTP ${res.status}: ${errText.slice(0, 200)}`);
            return [];
        }

        const data = await res.json() as { data?: FbConversation[] };
        const conversations = data?.data || [];

        const threads: string[] = [];
        for (const conv of conversations) {
            const msgs = conv?.messages?.data || [];
            if (msgs.length === 0) continue;

            // Graph returns newest-first — reverse so the transcript reads in order.
            const transcript = [...msgs].reverse()
                .filter(m => m.message && m.message.trim())
                .map(m => {
                    // A message authored by the page id is the business/owner side.
                    const isOwner = m.from?.id === pageId;
                    return `${isOwner ? 'Owner' : 'Customer'}: ${m.message!.trim()}`;
                })
                .join('\n');

            if (transcript) threads.push(transcript);
        }

        progress.push('fetching_live', threads.length > 0
            ? `Found ${threads.length} live conversation${threads.length === 1 ? '' : 's'} on Facebook`
            : 'No live conversations found on Facebook');
        return threads;
    } catch (err) {
        console.warn('[knowledge-scan] Live conversation fetch failed:', err instanceof Error ? err.message : err);
        return [];
    }
}

export async function handleKnowledgeScan(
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

    // ── Gather all raw data in parallel ─────────────────────────────────
    const [chatLogs, existingKb, existingCats] = await Promise.all([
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
    ]);

    const apiKey = getGeminiApiKey();
    if (!apiKey) return { status: 500, data: { error: 'No Gemini API key configured' } };

    // ── Build page context (static info — always included) ──────────────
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
    const progress = new ScanProgress();

    // Posts (+ their comments) from feed_cache
    const feedCache = page.feed_cache as any;
    const postItems: string[] = [];
    let totalComments = 0;
    if (feedCache) {
        const allPosts = [...(feedCache.engaging || []), ...(feedCache.latest || [])];
        const seen = new Set<string>();
        for (const p of allPosts) {
            if (p.message && !seen.has(p.id)) {
                seen.add(p.id);
                // Include BOTH top comments and normal comments, deduped, capped at 20.
                const merged = [...(p.top_comments || []), ...(p.comments || [])]
                    .filter((c: unknown): c is string => typeof c === 'string' && c.trim().length > 0);
                const comments = Array.from(new Set(merged)).slice(0, MAX_COMMENTS_PER_POST);
                totalComments += comments.length;
                const commentBlock = comments.map((c: string) => `  - "${c}"`).join('\n');
                postItems.push(`${p.message}${commentBlock ? `\nComments:\n${commentBlock}` : ''}`);
                if (postItems.length >= MAX_POSTS) break;
            }
        }
    }
    progress.push('reading_posts', `Reading ${postItems.length} post${postItems.length === 1 ? '' : 's'}`);
    progress.push('reading_comments', `Reading ${totalComments} comment${totalComments === 1 ? '' : 's'}`);

    // Conversations — group chat_logs by customer (PSID)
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
    progress.push('reading_conversations', `Reading ${conversationItems.length} synced conversation${conversationItems.length === 1 ? '' : 's'}`);

    // Fallback: if local logs are thin, top up from live Facebook threads so we
    // still learn from customers whose DMs were never synced to the DB.
    if (conversationItems.length < MIN_LOCAL_CONVERSATIONS) {
        const pageAccessToken = (page.page_access_token || page.access_token || '') as string;
        progress.push('fetching_live', 'Looking for active conversations on Facebook…');
        const liveThreads = await fetchLiveConversations(pageId, pageAccessToken, progress);
        for (const t of liveThreads) {
            if (conversationItems.length >= MAX_CONVERSATIONS) break;
            conversationItems.push(t);
        }
    }

    const existingQuestions = (existingKb.data || []).map((r: any) => r.question);
    const categoryNames = (existingCats.data || []).map((r: any) => r.name);

    console.log(`[knowledge-scan] Page ${pageId}: ${postItems.length} posts, ${totalComments} comments, ${conversationItems.length} conversations, ${existingQuestions.length} existing KB entries`);

    // ══ PHASE 1: Batch summarization ══════════════════════════════════════
    // Split posts + conversations into batches of 10, summarize each batch
    // into a concise facts-only block. This prevents token blowup on large pages.

    const allItems = [
        ...postItems.map(t => ({ type: 'POST/COMMENT', text: t })),
        ...conversationItems.map(t => ({ type: 'CONVERSATION', text: t })),
    ];

    const batches = chunk(allItems, BATCH_SIZE);
    const summaries: string[] = [];

    const summarizePrompt = `You are a business-content analyst. You will receive a batch of ${BATCH_SIZE} items from a business's page (mix of posts, comments, and customer conversations). This can be ANY kind of business — a service provider, agency, restaurant, clinic, school, software company, shop, etc.

Extract ONLY concrete business facts, signals, and information that would be useful for an AI chatbot to know. Focus on:
- What the business offers (services, products, programs, plans) and any pricing/cost signals
- Availability, timelines, turnaround, or scheduling details
- Location, hours, contact methods
- Policies (refund, return, cancellation, warranty, support)
- FAQs — questions customers repeatedly ask
- Business rules, processes, workflows
- Unique selling points, brand voice hints

Write a concise bullet-point summary. One fact per line. No fluff, no introductions. If a batch has no useful facts, return an empty array.

Return JSON: { "facts": ["fact 1", "fact 2", ...] }`;

    progress.push('summarizing', `Analyzing ${allItems.length} item${allItems.length === 1 ? '' : 's'} in ${batches.length} batch${batches.length === 1 ? '' : 'es'}…`);
    console.log(`[knowledge-scan] Phase 1: ${batches.length} batches of ${BATCH_SIZE}`);

    // Process batches sequentially (avoids rate limits, uses key rotation)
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
            // Non-fatal — continue with remaining batches
        }
    }

    progress.push('summarizing', `Extracted ${summaries.length} business fact${summaries.length === 1 ? '' : 's'}`);
    console.log(`[knowledge-scan] Phase 1 complete: ${summaries.length} facts extracted`);

    // ══ PHASE 2: Q&A generation from combined summaries ═══════════════════

    const generatePrompt = `You are a knowledge-base architect for a business's page. You will receive:
1. Static page information (about, description, contact, etc.)
2. A consolidated list of business facts extracted from posts, comments, and customer conversations.

The business can be ANY type (service provider, agency, restaurant, clinic, school, software, shop, etc.) — do not assume it is an online shop.

Your job: convert these facts into knowledge-base entries (Q&A pairs) that will serve as the AI chatbot's brain.

Rules:
1. Generate as many high-quality Q&A pairs as the facts support. Do NOT limit yourself — every actionable fact should become an entry.
2. For each entry, provide:
   - "question": what a customer might ask (natural voice, e.g. "Do you offer home visits?" or "What are your opening hours?" — not "Availability inquiry")
   - "answer": the factual, concise answer, using ONLY facts present in the input. Never invent numbers, prices, or dates.
   - "category": pick from existing categories if they fit, or create new ones. Good general categories: Pricing, Services, Availability, Policies, Hours, Location, Contact, Products, FAQs, Support.
   - "tags": AT LEAST 5 tags per entry. Mix broad and specific keywords relevant to THIS business.
3. Do NOT duplicate questions that already exist in the knowledge base.
4. If a fact is incomplete, still create the entry with a best-effort answer grounded in the input — the owner will review and edit.
5. Merge related facts into a single comprehensive answer when they cover the same topic.

Return ONLY a JSON object: { "suggestions": [...] }`;

    const combinedContext = `PAGE INFORMATION:
${pageContext.join('\n') || '(no page info available)'}

CONSOLIDATED BUSINESS FACTS (extracted from ${postItems.length} posts and ${conversationItems.length} conversations):
${summaries.length > 0 ? summaries.map((f, i) => `${i + 1}. ${f}`).join('\n') : '(no extractable facts — use page info only)'}

EXISTING CATEGORIES:
${categoryNames.length > 0 ? categoryNames.join(', ') : '(none yet)'}

EXISTING KNOWLEDGE BASE QUESTIONS (do NOT duplicate these):
${existingQuestions.length > 0 ? existingQuestions.map((q: string, i: number) => `${i + 1}. ${q}`).join('\n') : '(empty — this is a fresh knowledge base)'}

Generate knowledge-base entries from the facts above. No limit on count — cover every actionable fact. Minimum 5 tags per entry.`;

    progress.push('generating', 'Generating knowledge-base answers…');

    try {
        const raw = await callGemini(apiKey, generatePrompt, combinedContext, 16384);
        const parsed = parseJsonResponse<{ suggestions: KbSuggestion[] }>(raw);

        const suggestions = (parsed.suggestions || []).filter((s: KbSuggestion) =>
            s.question && s.answer && Array.isArray(s.tags) && s.tags.length >= 1,
        );

        progress.push('done', `Ready — ${suggestions.length} suggestion${suggestions.length === 1 ? '' : 's'} generated`);
        console.log(`[knowledge-scan] Phase 2 complete: ${suggestions.length} suggestions for page ${pageId}`);
        return {
            status: 200,
            data: {
                suggestions,
                stats: {
                    posts: postItems.length,
                    comments: totalComments,
                    conversations: conversationItems.length,
                    facts: summaries.length,
                    batches: batches.length,
                },
                progress: progress.stages,
            },
        };
    } catch (err) {
        const msg = err instanceof Error ? err.message : 'Unknown error';
        console.error('[knowledge-scan] Phase 2 fatal:', msg);
        return { status: 502, data: { error: msg } };
    }
}
