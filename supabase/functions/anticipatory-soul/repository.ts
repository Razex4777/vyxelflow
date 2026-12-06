import type { ChatMessage, Database, EngagementState, PageContext, RunCounters, SoulConfig, SoulScore, StrategyKey, StrategyStat } from './types.ts';

function assertNoError(error: { message: string } | null, operation: string): void {
  if (error) throw new Error(`${operation}: ${error.message}`);
}

// A token-guarded update that matches no row means the lease expired and another
// worker owns this candidate. Postgrest reports that as success, so the caller
// must inspect the returned rows to avoid silently double-sending.
function assertClaimed(result: { error: { message: string } | null; data: unknown[] | null }, operation: string): void {
  assertNoError(result.error, operation);
  if (!result.data?.length) throw new Error(`${operation}: lease token no longer owns this candidate`);
}

export async function loadEnabledProtocols(db: Database): Promise<Array<{ page_id: string; anticipatory_soul: unknown; voice: Record<string, unknown> | null; updated_at: string | null }>> {
  const { data, error } = await db.from('protocols').select('page_id, anticipatory_soul, voice, updated_at').not('anticipatory_soul', 'is', null);
  assertNoError(error, 'load protocols');
  return (data ?? []).filter(row => (row.anticipatory_soul as { enabled?: boolean } | null)?.enabled === true);
}

export async function claimCandidates(db: Database, pageId: string, config: SoulConfig): Promise<EngagementState[]> {
  const { data, error } = await db.rpc('claim_anticipatory_soul_candidates', {
    p_page_id: pageId, p_wait_hours: config.wait_hours, p_max_followups: config.max_repetitions,
    p_limit: 25, p_lease_minutes: 10,
  });
  assertNoError(error, 'claim candidates');
  return (data ?? []) as EngagementState[];
}

export async function releaseClaim(db: Database, row: EngagementState, next: Date | null): Promise<void> {
  const { error } = await db.rpc('release_anticipatory_soul_claim', {
    p_id: row.id, p_token: row.processing_token, p_next_evaluation_at: next?.toISOString() ?? null,
  });
  assertNoError(error, 'release claim');
}

export async function loadPageContext(db: Database, pageId: string): Promise<PageContext> {
  const [page, settings] = await Promise.all([
    db.from('facebook_pages').select('access_token, user_id, page_name').eq('page_id', pageId).single(),
    db.from('chatbot_settings').select('system_prompt_custom, preferred_language, conversation_style').eq('page_id', pageId).maybeSingle(),
  ]);
  assertNoError(page.error, 'load page');
  if (!page.data?.access_token || !page.data?.user_id) throw new Error('Page is missing token or owner');
  return {
    accessToken: page.data.access_token, ownerId: page.data.user_id, pageName: page.data.page_name ?? 'Page',
    systemPrompt: settings.data?.system_prompt_custom ?? null,
    preferredLanguage: settings.data?.preferred_language ?? 'auto',
    conversationStyle: settings.data?.conversation_style ?? 'friendly',
  };
}

export async function loadHistory(db: Database, pageId: string, senderId: string): Promise<ChatMessage[]> {
  const { data, error } = await db.from('chat_logs').select('role, message, timestamp')
    .eq('page_id', pageId).eq('user_sender_id', senderId).order('timestamp', { ascending: false }).limit(20);
  assertNoError(error, 'load history');
  return (data ?? []).map(row => ({ role: row.role, content: row.message, timestamp: row.timestamp }));
}

export async function isStillWaiting(db: Database, pageId: string, senderId: string, expectedLastUserAt: string | null): Promise<boolean> {
  const { data, error } = await db.from('chat_logs').select('role,timestamp').eq('page_id', pageId)
    .eq('user_sender_id', senderId).order('timestamp', { ascending: false }).limit(1);
  assertNoError(error, 'recheck conversation');
  const latest = data?.[0];
  if (!latest || latest.role !== 'assistant') return false;
  if (!expectedLastUserAt) return true;
  const { data: state, error: stateError } = await db.from('messenger_engagement_state').select('last_message_at')
    .eq('page_id', pageId).eq('sender_id', senderId).single();
  assertNoError(stateError, 'recheck user timestamp');
  return state?.last_message_at === expectedLastUserAt;
}

export async function loadStrategyStats(db: Database, pageId: string, mission: string, blocker: string): Promise<StrategyStat[]> {
  const { data, error } = await db.from('soul_strategy_outcomes').select('strategy_key,status')
    .eq('page_id', pageId).eq('mission_key', mission).eq('blocker_key', blocker)
    .gte('created_at', new Date(Date.now() - 90 * 86_400_000).toISOString()).limit(500);
  assertNoError(error, 'load strategy memory');
  const stats = new Map<string, StrategyStat>();
  for (const row of data ?? []) {
    const current = stats.get(row.strategy_key) ?? { strategy: row.strategy_key as StrategyKey, attempts: 0, successes: 0, negatives: 0 };
    current.attempts += 1;
    if (row.status === 'replied' || row.status === 'completed') current.successes += 1;
    if (row.status === 'negative') current.negatives += 1;
    stats.set(row.strategy_key, current);
  }
  return [...stats.values()];
}

export async function contactBudget(db: Database, pageId: string, senderId: string, days: number): Promise<{ count: number; lastAt: string | null }> {
  const { data, error, count } = await db.from('proactive_contact_ledger').select('contacted_at', { count: 'exact' })
    .eq('page_id', pageId).eq('user_sender_id', senderId)
    .gte('contacted_at', new Date(Date.now() - days * 86_400_000).toISOString())
    .order('contacted_at', { ascending: false }).limit(1);
  assertNoError(error, 'load contact budget');
  return { count: count ?? 0, lastAt: data?.[0]?.contacted_at ?? null };
}

export async function createOutcome(db: Database, row: EngagementState, config: SoulConfig, score: SoulScore, strategy: StrategyKey): Promise<string> {
  const { data, error } = await db.from('soul_strategy_outcomes').insert({
    page_id: row.page_id, user_sender_id: row.sender_id, mission_key: config.mission.key,
    blocker_key: score.blocker_key, strategy_key: strategy, score, experiment_arm: strategy,
    status: 'selected', metadata: { reasoning: score.reasoning },
  }).select('id').single();
  assertNoError(error, 'create outcome');
  return data.id;
}

export async function failOutcome(db: Database, outcomeId: string, error: string): Promise<void> {
  const { error: dbError } = await db.from('soul_strategy_outcomes').update({ status: 'failed', metadata: { error: error.slice(0, 500) }, updated_at: new Date().toISOString() }).eq('id', outcomeId);
  assertNoError(dbError, 'fail outcome');
}

export async function finalizeSent(db: Database, args: { row: EngagementState; outcomeId: string; score: SoulScore; strategy: StrategyKey; message: string; messageId: string | null }): Promise<void> {
  const now = new Date().toISOString();
  const { row, outcomeId, score, strategy, message, messageId } = args;
  const writes = await Promise.all([
    db.from('chat_logs').insert({ page_id: row.page_id, user_sender_id: row.sender_id, role: 'assistant', message, message_id: messageId, timestamp: now }),
    db.from('soul_strategy_outcomes').update({ status: 'sent', sent_at: now, message_id: messageId, updated_at: now }).eq('id', outcomeId),
    db.from('proactive_contact_ledger').insert({ page_id: row.page_id, user_sender_id: row.sender_id, protocol_type: 'anticipatory_soul', message_id: messageId, metadata: { strategy } }),
    db.from('protocol_logs').insert({ page_id: row.page_id, sender_id: row.sender_id, protocol_type: 'anticipatory_soul', action_type: 'follow_up_sent', severity: 'info', reason: score.reasoning, metadata: { strategy, confidence: score.confidence } }),
  ]);
  writes.forEach((result, index) => assertNoError(result.error, `finalize send ${index + 1}`));
  const state = await db.from('messenger_engagement_state').update({ conversation_status: 'followed_up', follow_up_count: row.follow_up_count + 1, last_follow_up_at: now, soul_score: score, soul_strategy: strategy, soul_last_decision: score.decision, soul_last_evaluated_at: now, processing_token: null, processing_until: null, next_evaluation_at: null, updated_at: now }).eq('id', row.id).eq('processing_token', row.processing_token).select('id');
  assertClaimed(state, 'finalize engagement state');
}

export async function setTerminal(db: Database, row: EngagementState, status: 'finished' | 'cold', score?: SoulScore): Promise<void> {
  const state = await db.from('messenger_engagement_state').update({ conversation_status: status, soul_score: score ?? null, soul_last_decision: score?.decision ?? status.toUpperCase(), soul_last_evaluated_at: new Date().toISOString(), processing_token: null, processing_until: null, updated_at: new Date().toISOString() }).eq('id', row.id).eq('processing_token', row.processing_token).select('id');
  assertClaimed(state, 'set terminal state');
}

export async function createOwnerRecommendation(db: Database, ownerId: string, row: EngagementState, score: SoulScore): Promise<void> {
  const writes = await Promise.all([
    db.from('notifications').insert({ user_id: ownerId, page_id: row.page_id, type: 'anticipatory_soul_sent', category: 'protocols', severity: 'medium', title: 'Soul needs your judgment', body: `A continuation opportunity was detected (${Math.round(score.confidence * 100)}% confidence): ${score.blocker_summary}`, action_url: '/dashboard/protocols/anticipatory-soul', action_data: { sender_id: row.sender_id, score, recommendation_only: true }, sender_psid: row.sender_id, is_read: false, is_dismissed: false }),
    db.from('soul_strategy_outcomes').insert({ page_id: row.page_id, user_sender_id: row.sender_id, mission_key: 'owner_review', blocker_key: score.blocker_key, strategy_key: 'human_help', score, status: 'escalated', metadata: { reasoning: score.reasoning } }),
  ]);
  writes.forEach((result, index) => assertNoError(result.error, `create owner recommendation ${index + 1}`));
}

export async function notifySent(db: Database, ownerId: string, row: EngagementState, score: SoulScore, strategy: StrategyKey): Promise<void> {
  const { error } = await db.from('notifications').insert({ user_id: ownerId, page_id: row.page_id, type: 'anticipatory_soul_sent', category: 'protocols', severity: 'low', title: 'Anticipatory Soul continued a conversation', body: `${strategy.replaceAll('_', ' ')} · ${Math.round(score.confidence * 100)}% confidence · ${score.blocker_summary}`, action_url: '/dashboard/protocols/anticipatory-soul', action_data: { strategy, score }, sender_psid: row.sender_id, is_read: false, is_dismissed: false });
  assertNoError(error, 'notify owner');
}

export async function applyDirectorGovernance(db: Database, ownerId: string, pageId: string, config: SoulConfig, configLoadedAt: string | null): Promise<string[]> {
  if (!config.director_governance.enabled) return [];
  const { data, error } = await db.from('soul_strategy_outcomes').select('strategy_key,status').eq('page_id', pageId)
    .gte('created_at', new Date(Date.now() - 30 * 86_400_000).toISOString()).limit(500);
  assertNoError(error, 'load governance outcomes');
  const counts = new Map<string, { total: number; negative: number }>();
  for (const row of data ?? []) {
    const count = counts.get(row.strategy_key) ?? { total: 0, negative: 0 };
    count.total += 1; if (row.status === 'negative') count.negative += 1; counts.set(row.strategy_key, count);
  }
  const paused = config.nudge_lab.approved_strategies.filter(strategy => {
    const count = counts.get(strategy); return !!count && count.total >= config.director_governance.min_samples && count.negative / count.total >= config.director_governance.negative_rate_threshold;
  });
  if (!paused.length) return [];
  const approved = config.nudge_lab.approved_strategies.filter(strategy => !paused.includes(strategy));
  if (!approved.length) return [];
  // Patch only the approved_strategies array, guarded by the row version we read.
  // Writing the whole snapshot back would silently revert any owner edit made
  // while this run was scoring candidates.
  const { data: applied, error: applyError } = await db.rpc('apply_soul_approved_strategies', {
    p_page_id: pageId, p_expected_updated_at: configLoadedAt, p_approved_strategies: approved,
  });
  assertNoError(applyError, 'pause harmful strategies');
  if (applied !== true) {
    console.warn(`[Soul] Governance skipped on ${pageId}: config changed during the run`);
    return [];
  }
  const notification = await db.from('notifications').insert({ user_id: ownerId, page_id: pageId, type: 'anticipatory_soul_sent', category: 'protocols', severity: 'high', title: 'Director paused a harmful Soul strategy', body: `Paused: ${paused.join(', ')}. Negative-outcome threshold was exceeded.`, action_url: '/dashboard/protocols/anticipatory-soul', action_data: { paused }, is_read: false, is_dismissed: false });
  assertNoError(notification.error, 'notify governance pause');
  return paused;
}

export async function beginHeartbeat(db: Database, invocationId: string): Promise<void> {
  const { error } = await db.from('soul_run_heartbeats').insert({ invocation_id: invocationId });
  assertNoError(error, 'begin heartbeat');
}
export async function finishHeartbeat(db: Database, invocationId: string, counters: RunCounters, started: number, failure?: string): Promise<void> {
  const { error } = await db.from('soul_run_heartbeats').update({ ...counters, status: failure ? 'failed' : 'completed', duration_ms: Date.now() - started, error_summary: failure?.slice(0, 1000) ?? null, finished_at: new Date().toISOString() }).eq('invocation_id', invocationId);
  assertNoError(error, 'finish heartbeat');
}
