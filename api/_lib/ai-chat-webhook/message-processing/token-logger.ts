/**
 * Token Usage Logger — upserts into token_usage table (daily accumulation).
 * Called after every generateAIResponse() to track Gemini token consumption.
 * Same user+source+page on the same day accumulates into one row.
 */

import { getSupabaseClient } from '../../services/supabase/client.js';
import type { AIResponse } from '../../services/supabase/types/index.js';

type TokenSource = 'messenger' | 'dashboard_agent' | 'tts' | 'urgent_protocol' | 'comment_bridge';

interface TokenLogParams {
  userId: string;
  pageId?: string | null;
  source: TokenSource;
  response: AIResponse;
  metadata?: Record<string, unknown>;
}

/**
 * Logs token usage from an AIResponse via the upsert_token_usage RPC.
 * Fire-and-forget — errors are logged but never thrown.
 * After logging, checks if usage crosses 80% or 100% of plan limit
 * and dispatches a billing notification if so.
 */
export async function logTokenUsage(params: TokenLogParams): Promise<void> {
  const { userId, pageId, source, response, metadata } = params;
  const usage = response.tokenUsage;

  if (!usage || usage.totalTokens === 0) return;

  try {
    const supabase = getSupabaseClient();
    const { error } = await supabase.rpc('upsert_token_usage', {
      p_user_id: userId,
      p_source: source,
      p_page_id: pageId || null,
      p_input_tokens: usage.inputTokens,
      p_output_tokens: usage.outputTokens,
      p_total_tokens: usage.totalTokens,
      p_metadata: metadata || null,
    });

    if (error) {
      console.warn('[TokenLogger] Upsert failed:', error.message);
      return;
    }

    // Fire-and-forget threshold check — never blocks the main flow
    checkTokenThreshold(supabase, userId).catch(() => { });
  } catch (err) {
    console.warn('[TokenLogger] Exception:', err instanceof Error ? err.message : err);
  }
}

/**
 * Checks if the user's token usage has crossed 80% or 100% of their plan limit.
 * If so, dispatches a billing notification (deduped per billing cycle).
 */
async function checkTokenThreshold(supabase: ReturnType<typeof getSupabaseClient>, userId: string): Promise<void> {
  try {
    const { data: budget, error: budgetErr } = await supabase.rpc('check_token_budget', {
      p_user_id: userId,
    });

    if (budgetErr || !budget?.[0]) return;

    const b = budget[0];
    const limit = Number(b.monthly_limit);
    if (limit <= 0) return; // Unlimited plan — no warnings

    const used = Number(b.used_tokens);
    const percentage = Math.round((used / limit) * 100);
    const cycleEnd = b.billing_cycle_end as string;

    // Determine which threshold was crossed (100% takes priority)
    let warningType: 'token_warning_100' | 'token_warning_80' | null = null;
    if (percentage >= 100) {
      warningType = 'token_warning_100';
    } else if (percentage >= 80) {
      warningType = 'token_warning_80';
    }

    if (!warningType) return;

    // Deduplicate: check if we already sent this exact warning this billing cycle
    const cycleStart = b.billing_cycle_start as string;
    const { count, error: dedupeErr } = await supabase
      .from('notifications')
      .select('*', { count: 'exact', head: true })
      .eq('user_id', userId)
      .eq('type', warningType)
      .gte('created_at', cycleStart);

    if (dedupeErr) {
      console.warn('[TokenLogger] Dedup query failed, skipping to avoid duplicate:', dedupeErr.message);
      return;
    }

    if ((count ?? 0) > 0) return; // Already warned this cycle

    // Lazy-import dispatcher to avoid circular deps
    const { notify } = await import('../../services/notifications/dispatcher.js');

    await notify({
      type: warningType,
      userId,
      templateData: {
        percentage: String(percentage),
        used: Number(used).toLocaleString(),
        limit: Number(limit).toLocaleString(),
        resets: cycleEnd ? new Date(cycleEnd).toLocaleDateString() : '',
      },
    });

    console.log(`[TokenLogger] Fired ${warningType} for user ${userId} (${percentage}%)`);
  } catch (err) {
    // Non-blocking — never throw
    console.warn('[TokenLogger] Threshold check error:', err instanceof Error ? err.message : err);
  }
}

