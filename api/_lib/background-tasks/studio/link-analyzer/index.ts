/**
 * Studio · Link Analyzer
 * ─────────────────────────────────────────────────────────────────────────
 * Runs after a user adds a Link asset to the library. It tries three
 * progressively more expensive strategies until one yields enough info:
 *
 *   1. Direct `fetch(url)` from Vercel and parse HTML metadata
 *      (title, meta description, og:image, og:site_name). Free, ~200ms,
 *      works on any server-rendered page or page with proper OG tags.
 *   2. If step 1 returns no usable text (JS-rendered SPA shell), fall back
 *      to the MCP `vyxel_scrape` tool which runs a real Chromium browser
 *      via Cloudflare Browser Rendering. Costs browser time, ~5-10s.
 *   3. Send whatever we have (title + description + body markdown) to
 *      Gemini for the structured tag/lifecycle/topic JSON output.
 *
 * Result is written back to `studio_assets` and status flips
 * `analyzing → ready`. On total failure the row still flips to `ready`
 * with `analysis_error` set so the user can use it manually.
 *
 * Razex Xelite — keep under 350 lines. Logging is verbose so we can
 * diagnose production failures from Vercel logs without redeploying.
 */

import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import { getGeminiApiKey, markKeyRateLimited } from '../../../gemini/key-rotator.js';
import { GEMINI_MODEL } from '../../../gemini/config.js';
import { routeToolCall } from '../../../mcp/tool-router.js';

// ─── Types ────────────────────────────────────────────────────────────
export interface LinkAnalyzerInput {
    assetId: string;
    userId: string;
    pageId: string;
    linkUrl: string;
    userTitle?: string | null;
}

export interface LinkAnalyzerResult {
    title: string | null;
    description: string;
    topic: string[];
    tone: string[];
    lifecycle: 'one-time' | 'evergreen' | 'seasonal';
    thumbnailUrl: string | null;
    siteName: string | null;
}

// ─── Constants ────────────────────────────────────────────────────────
const FETCH_TIMEOUT_MS = 8_000;
const SCRAPE_TIMEOUT_MS = 25_000;
const ANALYZER_TIMEOUT_MS = 30_000;
const USER_AGENT = 'Mozilla/5.0 (compatible; VyxelFlowBot/1.0; +https://vyxelflow.com)';
const MAX_HTML_BYTES = 1_000_000; // 1 MB cap on raw HTML
const MIN_USEFUL_TEXT_CHARS = 120;
const MAX_PAGE_CHARS = 6_000; // cap markdown shipped to Gemini

// ─── Helpers ──────────────────────────────────────────────────────────
function serviceClient(): SupabaseClient {
    return createClient(
        process.env.SUPABASE_URL || process.env.VITE_SUPABASE_URL || '',
        process.env.SUPABASE_SERVICE_ROLE_KEY || '',
        { auth: { persistSession: false, autoRefreshToken: false } },
    );
}

function decodeHtmlEntities(s: string): string {
    return s
        .replace(/&amp;/g, '&')
        .replace(/&lt;/g, '<')
        .replace(/&gt;/g, '>')
        .replace(/&quot;/g, '"')
        .replace(/&#39;/g, "'")
        .replace(/&nbsp;/g, ' ');
}

function absolutizeUrl(maybeRelative: string, base: string): string {
    try {
        return new URL(maybeRelative, base).toString();
    } catch {
        return maybeRelative;
    }
}

interface PageMeta {
    title: string | null;
    description: string | null;
    siteName: string | null;
    thumbnailUrl: string | null;
    /** Plain-text body excerpt (best-effort) for downstream Gemini tag generation. */
    bodyText: string;
}

function extractMetadata(html: string, baseUrl: string): PageMeta {
    const meta: PageMeta = { title: null, description: null, siteName: null, thumbnailUrl: null, bodyText: '' };

    // ── <title>
    const titleMatch = html.match(/<title[^>]*>([\s\S]*?)<\/title>/i);
    if (titleMatch) meta.title = decodeHtmlEntities(titleMatch[1].trim()).slice(0, 200);

    // ── <meta property="og:*"> / <meta name="...">
    const metaTagRe = /<meta\b[^>]*>/gi;
    let m: RegExpExecArray | null;
    while ((m = metaTagRe.exec(html)) !== null) {
        const tag = m[0];
        const propMatch = tag.match(/(?:property|name)\s*=\s*["']([^"']+)["']/i);
        const contentMatch = tag.match(/content\s*=\s*["']([^"']*)["']/i);
        if (!propMatch || !contentMatch) continue;
        const key = propMatch[1].toLowerCase();
        const value = decodeHtmlEntities(contentMatch[1]).trim();
        if (!value) continue;

        if ((key === 'og:title' || key === 'twitter:title') && !meta.title) {
            meta.title = value.slice(0, 200);
        } else if (key === 'og:description' || key === 'twitter:description' || key === 'description') {
            if (!meta.description || value.length > meta.description.length) {
                meta.description = value.slice(0, 500);
            }
        } else if (key === 'og:site_name') {
            meta.siteName = value.slice(0, 120);
        } else if ((key === 'og:image' || key === 'twitter:image' || key === 'twitter:image:src') && !meta.thumbnailUrl) {
            meta.thumbnailUrl = absolutizeUrl(value, baseUrl).slice(0, 2000);
        }
    }

    // ── Plain-text body excerpt — strip scripts/styles, then tags
    const bodyMatch = html.match(/<body[^>]*>([\s\S]*?)<\/body>/i);
    const bodyHtml = bodyMatch ? bodyMatch[1] : html;
    const stripped = bodyHtml
        .replace(/<script[\s\S]*?<\/script>/gi, ' ')
        .replace(/<style[\s\S]*?<\/style>/gi, ' ')
        .replace(/<noscript[\s\S]*?<\/noscript>/gi, ' ')
        .replace(/<!--[\s\S]*?-->/g, ' ')
        .replace(/<[^>]+>/g, ' ');
    meta.bodyText = decodeHtmlEntities(stripped).replace(/\s+/g, ' ').trim();

    return meta;
}

// ─── Fetch strategies ─────────────────────────────────────────────────
async function directFetch(url: string): Promise<{ html: string; finalUrl: string } | null> {
    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), FETCH_TIMEOUT_MS);

    try {
        console.log('[LinkAnalyzer] direct fetch ▶', url);
        const res = await fetch(url, {
            method: 'GET',
            redirect: 'follow',
            headers: {
                'User-Agent': USER_AGENT,
                Accept: 'text/html,application/xhtml+xml,*/*;q=0.8',
                'Accept-Language': 'en-US,en;q=0.9',
            },
            signal: controller.signal,
        });

        clearTimeout(timeoutId);

        if (!res.ok) {
            console.warn(`[LinkAnalyzer] direct fetch HTTP ${res.status}`);
            return null;
        }

        const reader = res.body?.getReader();
        if (!reader) {
            const text = await res.text();
            return { html: text.slice(0, MAX_HTML_BYTES), finalUrl: res.url };
        }

        const decoder = new TextDecoder();
        let html = '';
        let total = 0;
        while (true) {
            const { value, done } = await reader.read();
            if (done) break;
            total += value.byteLength;
            html += decoder.decode(value, { stream: true });
            if (total >= MAX_HTML_BYTES) break;
        }
        html += decoder.decode();
        console.log(`[LinkAnalyzer] direct fetch ✓ ${html.length} chars from ${res.url}`);
        return { html: html.slice(0, MAX_HTML_BYTES), finalUrl: res.url };
    } catch (err) {
        clearTimeout(timeoutId);
        console.error('[LinkAnalyzer] direct fetch failed:', err instanceof Error ? err.message : err);
        return null;
    }
}

async function browserScrape(url: string, userId: string): Promise<string | null> {
    console.log('[LinkAnalyzer] browser scrape ▶', url);
    try {
        const res = await Promise.race([
            routeToolCall(
                {
                    name: 'vyxel_scrape',
                    args: { url, extraction_type: 'html', main_content_only: false },
                },
                userId,
                { bypassApproval: true },
            ),
            new Promise<null>((resolve) => setTimeout(() => resolve(null), SCRAPE_TIMEOUT_MS)),
        ]);

        if (!res || !res.success || res.isError) {
            console.warn('[LinkAnalyzer] browser scrape failed:', res?.content?.slice(0, 200) || 'timeout');
            return null;
        }

        try {
            const parsed = JSON.parse(res.content) as { content?: string[] };
            const joined = (parsed.content ?? []).join('\n').trim();
            console.log(`[LinkAnalyzer] browser scrape ✓ ${joined.length} chars`);
            return joined.length > 0 ? joined : null;
        } catch {
            return res.content?.trim() || null;
        }
    } catch (err) {
        console.error('[LinkAnalyzer] browser scrape exception:', err instanceof Error ? err.message : err);
        return null;
    }
}

// ─── Gemini call ──────────────────────────────────────────────────────
function getAnalyzerPrompt(): string {
    return `You are a content-library curator analyzing a webpage that a Facebook page owner saved as a "link asset" so the AI scheduler can drop it into posts later.

Return ONLY a single JSON object (no prose, no markdown fences) with this exact shape:
{
  "title":        "concise page title — prefer the actual page title, max 90 chars",
  "description":  "1-2 sentence factual summary of what the page is about",
  "topic":        ["short", "lowercase", "tags"],          // 2-5 items, e.g. ["product", "pricing", "saas"]
  "tone":         ["short", "lowercase", "moods"],          // 2-4 items, e.g. ["professional", "informational"]
  "lifecycle":    "evergreen" | "seasonal" | "one-time",
  "site_name":    "publisher / brand if obvious from the page"
}

Rules:
- "lifecycle" → "evergreen" if reusable any month, "seasonal" if tied to a season/holiday, "one-time" if a specific event/launch.
- If a field cannot be inferred with reasonable confidence, return null for it (or [] for arrays).
- Never copy entire paragraphs. Summarize tightly.
- No commentary outside the JSON.`;
}

interface GeminiResponse {
    candidates?: Array<{ content?: { parts?: Array<{ text?: string }> } }>;
}

async function callGemini(apiKey: string, blob: string) {
    const url = `https://generativelanguage.googleapis.com/v1beta/models/${GEMINI_MODEL}:generateContent`;
    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), ANALYZER_TIMEOUT_MS);

    try {
        const res = await fetch(url, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json', 'x-goog-api-key': apiKey },
            body: JSON.stringify({
                contents: [{ role: 'user', parts: [{ text: blob.slice(0, MAX_PAGE_CHARS) }] }],
                systemInstruction: { parts: [{ text: getAnalyzerPrompt() }] },
                generationConfig: {
                    temperature: 0.4,
                    topP: 0.85,
                    topK: 30,
                    maxOutputTokens: 512,
                    responseMimeType: 'application/json',
                },
            }),
            signal: controller.signal,
        });

        clearTimeout(timeoutId);

        if (res.status === 429 || res.status === 503) {
            markKeyRateLimited(apiKey);
            return { raw: null as string | null, rateLimited: true };
        }
        if (!res.ok) {
            console.error('[LinkAnalyzer] gemini error', res.status, await res.text().catch(() => ''));
            return { raw: null, rateLimited: false };
        }

        const json = (await res.json()) as GeminiResponse;
        const text = json.candidates?.[0]?.content?.parts?.[0]?.text ?? null;
        return { raw: text, rateLimited: false };
    } catch (err) {
        clearTimeout(timeoutId);
        console.error('[LinkAnalyzer] gemini exception', err instanceof Error ? err.message : err);
        return { raw: null, rateLimited: false };
    }
}

function parseAnalyzerResponse(raw: string | null): Partial<LinkAnalyzerResult> | null {
    if (!raw) return null;
    const cleaned = raw.replace(/^```(?:json)?\s*/i, '').replace(/\s*```\s*$/i, '').trim();
    try {
        const parsed = JSON.parse(cleaned) as Record<string, unknown>;
        const title = typeof parsed.title === 'string' ? parsed.title.slice(0, 200) : null;
        const description = typeof parsed.description === 'string' ? parsed.description.slice(0, 500) : '';
        const topic = Array.isArray(parsed.topic) ? parsed.topic.filter((t) => typeof t === 'string').slice(0, 8) : [];
        const tone = Array.isArray(parsed.tone) ? parsed.tone.filter((t) => typeof t === 'string').slice(0, 6) : [];
        const lifecycleRaw = typeof parsed.lifecycle === 'string' ? parsed.lifecycle.toLowerCase() : 'evergreen';
        const lifecycle: 'one-time' | 'evergreen' | 'seasonal' =
            lifecycleRaw === 'one-time' || lifecycleRaw === 'seasonal' ? lifecycleRaw : 'evergreen';
        const siteName = typeof parsed.site_name === 'string' ? parsed.site_name.slice(0, 120) : null;
        return { title, description, topic: topic as string[], tone: tone as string[], lifecycle, siteName };
    } catch (err) {
        console.warn('[LinkAnalyzer] gemini parse failed', err instanceof Error ? err.message : err);
        return null;
    }
}

// ─── Public entry ─────────────────────────────────────────────────────
export async function runLinkAnalyzer(input: LinkAnalyzerInput): Promise<LinkAnalyzerResult | null> {
    const supabase = serviceClient();
    console.log('═══ [LinkAnalyzer] start', input.assetId, input.linkUrl, '═══');

    // ── Stage 1: direct fetch
    const fetched = await directFetch(input.linkUrl);
    let meta: PageMeta = { title: null, description: null, siteName: null, thumbnailUrl: null, bodyText: '' };
    let bodyTextLen = 0;

    if (fetched) {
        meta = extractMetadata(fetched.html, fetched.finalUrl);
        bodyTextLen = meta.bodyText.length;
        console.log(`[LinkAnalyzer] meta from direct fetch: title=${!!meta.title} desc=${!!meta.description} og_image=${!!meta.thumbnailUrl} body=${bodyTextLen} chars`);
    }

    // ── Stage 2: if SPA shell (no real text), fall back to browser scrape
    if (bodyTextLen < MIN_USEFUL_TEXT_CHARS && !meta.description) {
        console.log('[LinkAnalyzer] SPA-like shell detected, attempting browser scrape…');
        const scraped = await browserScrape(input.linkUrl, input.userId);
        if (scraped && scraped.length >= MIN_USEFUL_TEXT_CHARS) {
            // Re-run metadata extraction on the rendered HTML
            const browserMeta = extractMetadata(scraped, fetched?.finalUrl ?? input.linkUrl);
            // Merge: prefer browser-rendered values when previously empty
            meta = {
                title: meta.title || browserMeta.title,
                description: meta.description || browserMeta.description,
                siteName: meta.siteName || browserMeta.siteName,
                thumbnailUrl: meta.thumbnailUrl || browserMeta.thumbnailUrl,
                bodyText: browserMeta.bodyText.length > meta.bodyText.length ? browserMeta.bodyText : meta.bodyText,
            };
            bodyTextLen = meta.bodyText.length;
            console.log(`[LinkAnalyzer] meta after browser scrape: title=${!!meta.title} desc=${!!meta.description} body=${bodyTextLen} chars`);
        }
    }

    // ── Stage 3: ask Gemini for structured tags using whatever we got
    let aiTags: Partial<LinkAnalyzerResult> | null = null;
    const fallbackBlob = [
        `URL: ${input.linkUrl}`,
        input.userTitle ? `User-typed label: ${input.userTitle}` : '',
        meta.title ? `Title: ${meta.title}` : '',
        meta.description ? `Meta description: ${meta.description}` : '',
        meta.siteName ? `Site name: ${meta.siteName}` : '',
        meta.bodyText ? `Page body: ${meta.bodyText.slice(0, 4000)}` : '',
    ]
        .filter(Boolean)
        .join('\n\n');

    const hasAnyContext = !!(meta.title || meta.description || meta.bodyText);

    if (hasAnyContext) {
        for (let attempt = 0; attempt < 3; attempt++) {
            const apiKey = getGeminiApiKey();
            if (!apiKey) break;
            const { raw, rateLimited } = await callGemini(apiKey, fallbackBlob);
            if (rateLimited) continue;
            aiTags = parseAnalyzerResponse(raw);
            if (aiTags) break;
            // parse failure — try again with a fresh key (retry budget = 3).
            // Razex Xelite — used to `break` unconditionally here, which
            // killed a whole transient failure for no reason.
        }
    } else {
        console.warn('[LinkAnalyzer] no context at all to feed Gemini');
    }

    // ── Build final result, blending AI output with raw metadata fallbacks
    const finalResult: LinkAnalyzerResult = {
        title: aiTags?.title || meta.title || null,
        description: aiTags?.description || meta.description || '',
        topic: aiTags?.topic ?? [],
        tone: aiTags?.tone ?? [],
        lifecycle: aiTags?.lifecycle ?? 'evergreen',
        thumbnailUrl: meta.thumbnailUrl ?? null,
        siteName: aiTags?.siteName || meta.siteName || null,
    };

    const hasAnyResult = !!(finalResult.title || finalResult.description || finalResult.thumbnailUrl);

    // ── Persist
    const updatePayload: Record<string, unknown> = { status: 'ready', analysis_error: null };
    if (hasAnyResult) {
        if (finalResult.title) updatePayload.title = finalResult.title;
        updatePayload.description = finalResult.description;
        updatePayload.topic = finalResult.topic;
        updatePayload.tone = finalResult.tone;
        updatePayload.lifecycle = finalResult.lifecycle;
        if (finalResult.thumbnailUrl) updatePayload.thumbnail_url = finalResult.thumbnailUrl;
        updatePayload.link_preview = {
            site_name: finalResult.siteName,
            description: finalResult.description,
            thumbnail_url: finalResult.thumbnailUrl,
            analyzed_at: new Date().toISOString(),
        };
    } else {
        updatePayload.analysis_error = fetched
            ? 'page is JS-rendered with no useful metadata'
            : 'unable to fetch page';
    }

    const { error: updateErr } = await supabase
        .from('studio_assets')
        .update(updatePayload)
        .eq('id', input.assetId);

    if (updateErr) {
        console.error('[LinkAnalyzer] update failed', updateErr);
    } else {
        console.log(`═══ [LinkAnalyzer] done ${input.assetId} hasResult=${hasAnyResult} ═══`);
    }

    return hasAnyResult ? finalResult : null;
}
