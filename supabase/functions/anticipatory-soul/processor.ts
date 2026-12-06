import type { Database, EngagementState, RunCounters, SoulConfig } from './types.ts';
import { normalizeSoulConfig } from './config.ts';
import { computeWaitBackoff, isInsideAutomatedWindow, isQuietHour, nextQuietHoursEnd, requiresOwner } from './policy.ts';
import { generateContinuation, scoreConversation, selectStrategy } from './intelligence.ts';
import { chooseVoiceMode, generateVoice, sendAudio, sendText, typing } from './delivery.ts';
import { applyDirectorGovernance, claimCandidates, contactBudget, createOutcome, createOwnerRecommendation, failOutcome, finalizeSent, isStillWaiting, loadEnabledProtocols, loadHistory, loadPageContext, loadStrategyStats, notifySent, releaseClaim, setTerminal } from './repository.ts';

function masked(value: string): string { return value.length < 8 ? '***' : `${value.slice(0, 3)}…${value.slice(-3)}`; }

export async function runSoul(db: Database, llmKey: string, geminiKey: string | undefined, counters: RunCounters): Promise<void> {
  const protocols = await loadEnabledProtocols(db);
  counters.pages = protocols.length;
  for (const protocol of protocols) {
    // One page's failure (missing token, revoked access, transient DB error)
    // must not abort the whole run for every other page.
    try {
      const config = normalizeSoulConfig(protocol.anticipatory_soul);
      const page = await loadPageContext(db, protocol.page_id);
      const rows = await claimCandidates(db, protocol.page_id, config);
      counters.candidates += rows.length;
      for (const row of rows) await processCandidate(db, row, config, page, protocol.voice ?? {}, llmKey, geminiKey, counters);
      const paused = await applyDirectorGovernance(db, page.ownerId, protocol.page_id, config, protocol.updated_at);
      if (paused.length) console.log(`[Soul] Director paused ${paused.join(',')} on ${protocol.page_id}`);
    } catch (error) {
      counters.errors += 1;
      console.error(`[Soul] page ${protocol.page_id} failed: ${error instanceof Error ? error.message : String(error)}`);
    }
  }
}

async function processCandidate(db: Database, row: EngagementState, config: SoulConfig, page: Awaited<ReturnType<typeof loadPageContext>>, voice: Record<string, unknown>, llmKey: string, geminiKey: string | undefined, counters: RunCounters): Promise<void> {
  let outcomeId: string | null = null;
  try {
    if (!isInsideAutomatedWindow(row.last_message_at)) {
      counters.blocked += 1; await releaseClaim(db, row, null); return;
    }
    if (isQuietHour(config.constitution)) {
      counters.blocked += 1; await releaseClaim(db, row, nextQuietHoursEnd(config.constitution)); return;
    }
    const budget = await contactBudget(db, row.page_id, row.sender_id, 7);
    const minGapMs = config.constitution.min_gap_hours * 3_600_000;
    if (budget.count >= config.constitution.max_proactive_per_7d || (budget.lastAt && Date.now() - new Date(budget.lastAt).getTime() < minGapMs)) {
      counters.blocked += 1; await releaseClaim(db, row, computeWaitBackoff(row.follow_up_count, config.constitution.min_gap_hours)); return;
    }
    const history = await loadHistory(db, row.page_id, row.sender_id);
    if (!history.length || history[0].role !== 'assistant') { await releaseClaim(db, row, null); return; }
    const score = await scoreConversation(history, config, llmKey, geminiKey);
    if (score.decision === 'FINISHED') { await setTerminal(db, row, 'finished', score); return; }
    if (score.decision === 'WAIT') { await releaseClaim(db, row, computeWaitBackoff(row.follow_up_count, config.repetition_interval_hours)); return; }
    const joined = history.map(message => message.content).join('\n');
    if (requiresOwner(score, config.constitution, joined)) {
      await createOwnerRecommendation(db, page.ownerId, row, score); counters.escalated += 1;
      await releaseClaim(db, row, computeWaitBackoff(row.follow_up_count, 12)); return;
    }
    const stats = await loadStrategyStats(db, row.page_id, config.mission.key, score.blocker_key);
    const strategy = selectStrategy(score, config, stats);
    outcomeId = await createOutcome(db, row, config, score, strategy);
    const message = await generateContinuation(history, config, score, strategy, page.preferredLanguage, page.conversationStyle, page.systemPrompt, llmKey, geminiKey);
    if (!message) throw new Error('Generated continuation was empty');
    if (!isInsideAutomatedWindow(row.last_message_at) || !await isStillWaiting(db, row.page_id, row.sender_id, row.last_message_at)) {
      await failOutcome(db, outcomeId, 'Conversation changed before dispatch'); await releaseClaim(db, row, null); return;
    }
    await typing(row.sender_id, page.accessToken, true);
    const voiceEnabled = voice.enabled === true && chooseVoiceMode(String(voice.tts_mode ?? 'text_only'), Number(voice.tts_probability ?? 50), score.emotional_risk >= 0.5);
    const messageId = voiceEnabled && geminiKey
      ? await sendAudio(row.sender_id, await generateVoice(message, String(voice.tts_voice ?? 'Kore'), geminiKey), page.accessToken)
      : await sendText(row.sender_id, message, page.accessToken);
    await typing(row.sender_id, page.accessToken, false);
    await finalizeSent(db, { row, outcomeId, score, strategy, message, messageId });
    await notifySent(db, page.ownerId, row, score, strategy);
    counters.sent += 1;
    console.log(`[Soul] sent ${strategy} to ${masked(row.sender_id)}`);
  } catch (error) {
    counters.errors += 1;
    const message = error instanceof Error ? error.message : String(error);
    console.error(`[Soul] candidate ${masked(row.sender_id)} failed: ${message}`);
    if (outcomeId) await failOutcome(db, outcomeId, message).catch(() => undefined);
    await typing(row.sender_id, page.accessToken, false);
    await releaseClaim(db, row, computeWaitBackoff(row.follow_up_count, 1)).catch(() => undefined);
  }
}
