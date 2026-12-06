/**
 * Tool Approval Queue — Supabase Operations
 * Handles inserting pending approval requests and deleting resolved ones.
 * Used by the Vercel webhook (server-side, service role key).
 */

import { getSupabaseClient } from './client.js';
import { notify } from '../notifications/dispatcher.js';

// ═══════════════════════════════════════════════════════════════
// TYPES
// ═══════════════════════════════════════════════════════════════

export interface ToolApprovalRequest {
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

export interface InsertApprovalParams {
    profile_id: string;
    page_id: string;
    sender_psid: string;
    sender_name?: string | null;
    tool_name: string;
    provider_name: string;
    tool_args: Record<string, unknown>;
    ai_reason: string;
}

// ═══════════════════════════════════════════════════════════════
// INSERT — called by webhook when AI hits a requires_approval tool
// ═══════════════════════════════════════════════════════════════

export async function insertToolApprovalRequest(
    params: InsertApprovalParams
): Promise<ToolApprovalRequest | null> {
    const supabase = getSupabaseClient();

    const { data, error } = await supabase
        .from('tool_approval_queue')
        .insert({
            profile_id: params.profile_id,
            page_id: params.page_id,
            sender_psid: params.sender_psid,
            sender_name: params.sender_name || null,
            tool_name: params.tool_name,
            provider_name: params.provider_name,
            tool_args: params.tool_args,
            ai_reason: params.ai_reason,
            status: 'pending',
        })
        .select()
        .single();

    if (error) {
        console.error('[ApprovalQueue] Failed to insert:', error.message);
        return null;
    }

    console.log(`[ApprovalQueue] ✅ Created approval request: ${params.tool_name} (${params.provider_name})`);

    // ─── Notification: Tool Approval Needed ──────────────────────────
    notify({
      type: 'tool_approval_needed',
      userId: params.profile_id,
      pageId: params.page_id,
      severity: 'high',
      title: `Tool Approval Required: ${params.tool_name}`,
      body: `AI wants to use ${params.provider_name}/${params.tool_name}: "${params.ai_reason || 'No reason provided'}"`,
      senderPsid: params.sender_psid,
      senderName: params.sender_name || undefined,
      actionUrl: `/dashboard/insights/facebook/inbox?psid=${params.sender_psid || ''}`,
      actionData: { approval_id: data.id, tool_name: params.tool_name },
      templateData: {
        toolName: params.tool_name,
        providerName: params.provider_name,
        aiReason: params.ai_reason || '',
        psid: params.sender_psid || '',
      },
    }).catch(() => {});

    return data as ToolApprovalRequest;
}

// ═══════════════════════════════════════════════════════════════
// FETCH — get pending requests for an owner
// ═══════════════════════════════════════════════════════════════

export async function fetchPendingApprovals(
    profileId: string
): Promise<ToolApprovalRequest[]> {
    const supabase = getSupabaseClient();

    const { data, error } = await supabase
        .from('tool_approval_queue')
        .select('*')
        .eq('profile_id', profileId)
        .eq('status', 'pending')
        .order('created_at', { ascending: false });

    if (error) {
        console.error('[ApprovalQueue] Failed to fetch:', error.message);
        return [];
    }

    return (data ?? []) as ToolApprovalRequest[];
}

// ═══════════════════════════════════════════════════════════════
// DELETE — remove resolved row (called after approve/reject)
// ═══════════════════════════════════════════════════════════════

export async function deleteApprovalRequest(id: string): Promise<boolean> {
    const supabase = getSupabaseClient();

    const { error } = await supabase
        .from('tool_approval_queue')
        .delete()
        .eq('id', id);

    if (error) {
        console.error('[ApprovalQueue] Failed to delete:', error.message);
        return false;
    }

    console.log(`[ApprovalQueue] 🗑️ Deleted resolved request: ${id}`);
    return true;
}

// ═══════════════════════════════════════════════════════════════
// GET SINGLE — fetch one request by ID (for resolve endpoint)
// ═══════════════════════════════════════════════════════════════

export async function getApprovalRequest(
    id: string
): Promise<ToolApprovalRequest | null> {
    const supabase = getSupabaseClient();

    const { data, error } = await supabase
        .from('tool_approval_queue')
        .select('*')
        .eq('id', id)
        .single();

    if (error) {
        console.error('[ApprovalQueue] Failed to get:', error.message);
        return null;
    }

    return data as ToolApprovalRequest;
}
