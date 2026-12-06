/**
 * Gap Delete Handler — remove an Auto Learn question from the Owner Inbox
 * ─────────────────────────────────────────────────────────────────────────
 * Auto Learn clarifications are machine-generated; the owner may decide one
 * isn't worth answering. Customer-sourced gaps can NEVER be deleted here —
 * a real customer is waiting on those, so they must be answered instead.
 *
 * Auth: owner JWT → page ownership check → delete (service role bypasses RLS,
 * so the ownership check is the security boundary).
 *
 * Routed via: /api/utils?action=gap-delete (POST { gapId })
 */

import type { VercelRequest } from '@vercel/node';
import { createClient } from '@supabase/supabase-js';

const SUPABASE_URL = process.env.SUPABASE_URL || process.env.VITE_SUPABASE_URL || '';
const SUPABASE_SERVICE_KEY = process.env.SUPABASE_SERVICE_ROLE_KEY || '';

export async function handleGapDelete(req: VercelRequest): Promise<{ status: number; data: any }> {
    const gapId = req.body?.gapId as string;
    if (!gapId || typeof gapId !== 'string') {
        return { status: 400, data: { error: 'Missing gapId' } };
    }

    const authHeader = req.headers.authorization;
    if (!authHeader?.startsWith('Bearer ')) {
        return { status: 401, data: { error: 'Missing Authorization header' } };
    }

    const jwt = authHeader.slice('Bearer '.length).trim();
    const supabaseAnon = createClient(
        SUPABASE_URL,
        process.env.SUPABASE_ANON_KEY || process.env.VITE_SUPABASE_ANON_KEY || '',
        { auth: { persistSession: false } }
    );
    const { data: userData, error: userError } = await supabaseAnon.auth.getUser(jwt);
    if (userError || !userData.user) {
        return { status: 401, data: { error: 'Unauthorized' } };
    }

    const supabase = createClient(SUPABASE_URL, SUPABASE_SERVICE_KEY, { auth: { persistSession: false } });

    const { data: gap, error: gapErr } = await supabase
        .from('knowledge_gaps')
        .select('id, page_id, source, status')
        .eq('id', gapId)
        .single();
    if (gapErr || !gap) {
        return { status: 404, data: { error: 'Question not found' } };
    }

    // Ownership boundary — the caller must own the gap's page.
    const { data: page } = await supabase
        .from('facebook_pages')
        .select('user_id')
        .eq('page_id', gap.page_id)
        .single();
    if (!page || page.user_id !== userData.user.id) {
        return { status: 403, data: { error: 'Forbidden' } };
    }

    if (gap.source !== 'auto_learn') {
        return { status: 400, data: { error: 'Only Auto Learn questions can be deleted — customer questions must be answered.' } };
    }

    const { error: delErr } = await supabase
        .from('knowledge_gaps')
        .delete()
        .eq('id', gap.id)
        .eq('source', 'auto_learn');
    if (delErr) {
        return { status: 500, data: { error: 'Failed to delete the question' } };
    }

    return { status: 200, data: { success: true } };
}
