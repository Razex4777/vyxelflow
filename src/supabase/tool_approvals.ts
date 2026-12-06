/**
 * Tool Approval Queue — Frontend Supabase Helpers
 * Uses the authenticated user's session to fetch and resolve approvals.
 */

import { supabase } from './core/client';

// ═══════════════════════════════════════════════════════════════
// TYPES
// ═══════════════════════════════════════════════════════════════

export interface ToolApproval {
    id: string;
    profile_id: string;
    page_id: string;
    sender_psid: string;
    sender_name: string | null;
    tool_name: string;
    provider_name: string;
    tool_args: Record<string, unknown>;
    ai_reason: string;
    status: 'pending';
    created_at: string;
}

export type ApprovalAction = 'approve' | 'reject';

// ═══════════════════════════════════════════════════════════════
// FETCH — get pending approvals for logged-in user
// ═══════════════════════════════════════════════════════════════

export async function fetchPendingApprovals(): Promise<ToolApproval[]> {
    const { data, error } = await supabase
        .from('tool_approval_queue')
        .select('*')
        .eq('status', 'pending')
        .order('created_at', { ascending: false });

    if (error) {
        console.error('[ApprovalQueue] Fetch error:', error.message);
        return [];
    }

    return (data ?? []) as ToolApproval[];
}

// ═══════════════════════════════════════════════════════════════
// RESOLVE — approve or reject via API endpoint
// ═══════════════════════════════════════════════════════════════

export async function resolveApproval(
    id: string,
    action: ApprovalAction,
    note?: string
): Promise<{ success: boolean; error?: string }> {
    const { data: { session } } = await supabase.auth.getSession();
    if (!session?.access_token) {
        return { success: false, error: 'Not authenticated' };
    }

    try {
        const res = await fetch('/api/tool-approvals', {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json',
                'Authorization': `Bearer ${session.access_token}`,
            },
            body: JSON.stringify({ id, action, note }),
        });

        if (!res.ok) {
            let errorText = await res.text();
            let errObj;
            try {
                errObj = JSON.parse(errorText);
            } catch {
                errObj = { error: 'Server returned non-JSON: ' + errorText.substring(0, 100) };
            }
            return { success: false, error: errObj.error || `HTTP ${res.status}` };
        }

        return { success: true };
    } catch (err) {
        return { success: false, error: err instanceof Error ? err.message : 'Network error' };
    }
}
