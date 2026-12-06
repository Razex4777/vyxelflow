import type { ContactConstitution, SoulScore } from './types.ts';

const HOUR_MS = 3_600_000;
export function isInsideAutomatedWindow(lastUserMessageAt: string | null, now = Date.now()): boolean {
  if (!lastUserMessageAt) return false;
  const age = now - new Date(lastUserMessageAt).getTime();
  return Number.isFinite(age) && age >= 0 && age < 24 * HOUR_MS;
}

export function isQuietHour(policy: ContactConstitution, now = new Date()): boolean {
  let hour: number;
  try {
    hour = Number(new Intl.DateTimeFormat('en-US', { timeZone: policy.timezone, hour: 'numeric', hourCycle: 'h23' }).format(now));
  } catch { hour = now.getUTCHours(); }
  const { quiet_hours_start: start, quiet_hours_end: end } = policy;
  return start === end ? false : start < end ? hour >= start && hour < end : hour >= start || hour < end;
}

export function nextQuietHoursEnd(policy: ContactConstitution, now = new Date()): Date {
  const next = new Date(now.getTime() + HOUR_MS);
  for (let i = 0; i < 48 && isQuietHour(policy, next); i++) next.setTime(next.getTime() + HOUR_MS);
  return next;
}

export function containsSensitiveTopic(history: string, topics: string[]): boolean {
  const normalized = history.toLocaleLowerCase();
  return topics.some(topic => topic.trim() && normalized.includes(topic.trim().toLocaleLowerCase()));
}

export function requiresOwner(score: SoulScore, policy: ContactConstitution, history: string): boolean {
  return score.decision === 'ESCALATE' || score.confidence < policy.auto_send_min_confidence ||
    score.emotional_risk >= 0.7 || containsSensitiveTopic(history, policy.sensitive_topics);
}

export function computeWaitBackoff(followUpCount: number, baseHours: number): Date {
  const hours = Math.min(24, Math.max(1, baseHours) * Math.pow(2, Math.min(followUpCount, 3)));
  return new Date(Date.now() + hours * HOUR_MS);
}
