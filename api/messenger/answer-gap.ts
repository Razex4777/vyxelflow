import type { VercelRequest, VercelResponse } from '@vercel/node';
import { createClient } from '@supabase/supabase-js';
import { executeAnswerGap } from '../_lib/knowledge/answer-gap-core.js';

/**
 * ANSWER GAP — HTTP entry point (thin wrapper)
 * ─────────────────────────────────────────────────────────────────────────
 * The owner (Owner Inbox "Send") supplies the answer to a `knowledge_gaps`
 * ticket. All real work lives in _lib/knowledge/answer-gap-core.ts —
 * shared with the Owner Hotline `vyxel_submit_gap_answer` tool (the owner
 * answering directly from his personal Messenger).
 *
 * Auth (either):
 *   • Bearer RESUME_SHARED_SECRET  → internal caller (dashboard agent / worker)
 *   • Bearer <user JWT>            → browser; must own the gap's page
 * Idempotent: an already-resolved gap no-ops with { skipped: true }.
 */

const SUPABASE_URL = process.env.SUPABASE_URL || process.env.VITE_SUPABASE_URL || '';
const SUPABASE_ANON_KEY = process.env.SUPABASE_ANON_KEY || process.env.VITE_SUPABASE_ANON_KEY || '';

interface AnswerGapRequest {
    gapId: string;
    answer: string;
    saveToBrain?: boolean;
    category?: string | null;
    tags?: string[] | null;
}

function isValidRequest(body: unknown): body is AnswerGapRequest {
    if (!body || typeof body !== 'object') return false;
    const o = body as Record<string, unknown>;
    return typeof o.gapId === 'string' && o.gapId.length > 0 &&
        typeof o.answer === 'string' && o.answer.trim().length > 0;
}

/** Resolve the caller: internal shared-secret, or a user JWT we can verify. */
async function authorize(req: VercelRequest): Promise<{ internal: true } | { userId: string } | { error: string; status: number }> {
    const auth = req.headers.authorization || '';
    if (!auth.startsWith('Bearer ')) return { error: 'Missing Authorization header', status: 401 };

    const token = auth.slice('Bearer '.length).trim();
    const sharedSecret = process.env.RESUME_SHARED_SECRET;
    if (sharedSecret && token === sharedSecret) return { internal: true };

    // Otherwise treat as a Supabase user JWT
    const supabase = createClient(SUPABASE_URL, SUPABASE_ANON_KEY, { auth: { persistSession: false } });
    const { data, error } = await supabase.auth.getUser(token);
    if (error || !data.user) return { error: 'Unauthorized', status: 401 };
    return { userId: data.user.id };
}

export default async function handler(req: VercelRequest, res: VercelResponse) {
    console.log('[AnswerGap] Request received:', req.method, 'body keys:', Object.keys(req.body || {}));

    if (req.method !== 'POST') return res.status(405).json({ error: 'Method not allowed' });
    if (!isValidRequest(req.body)) return res.status(400).json({ error: 'Missing or invalid gapId/answer' });

    const caller = await authorize(req);
    if ('error' in caller) {
        console.log('[AnswerGap] Auth failed:', caller.error);
        return res.status(caller.status).json({ error: caller.error });
    }
    console.log('[AnswerGap] Auth OK:', 'internal' in caller ? 'internal' : 'userId:' + caller.userId);

    const { gapId, answer } = req.body;
    const saveToBrain = req.body.saveToBrain !== false; // default ON
    // Normalize: empty string → null so the KnowledgeBaseInsert nullable contract holds.
    const rawCategory = req.body.category !== undefined ? req.body.category : undefined;
    const rawTags = req.body.tags !== undefined ? req.body.tags : undefined;
    const overrideCategory = rawCategory !== undefined
        ? (typeof rawCategory === 'string' && rawCategory.trim() ? rawCategory.trim() : null)
        : undefined;
    const overrideTags = rawTags !== undefined
        ? (Array.isArray(rawTags) && rawTags.length > 0
            ? rawTags.map((t: string) => String(t).trim()).filter(Boolean)
            : null)
        : undefined;

    try {
        const result = await executeAnswerGap({
            gapId,
            answer,
            saveToBrain,
            overrideCategory,
            overrideTags,
            requireOwnerUserId: 'userId' in caller ? caller.userId : null,
        });
        return res.status(result.status).json(result.data);
    } catch (error: unknown) {
        const msg = error instanceof Error ? error.message : 'Unknown error';
        console.error('[AnswerGap] FATAL Error:', msg);
        console.error('[AnswerGap] Stack:', error instanceof Error ? error.stack : '');
        // Generic payload — internal DB/provider details stay in the logs only.
        return res.status(500).json({ error: 'Internal error' });
    }
}
