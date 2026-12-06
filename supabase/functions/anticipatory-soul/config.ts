import type { SoulConfig, StrategyKey } from './types.ts';

const STRATEGIES: StrategyKey[] = ['guidance', 'reassurance', 'progress_summary', 'resource', 'human_help'];
const numberIn = (value: unknown, fallback: number, min: number, max: number) => {
  const parsed = typeof value === 'number' ? value : Number(value);
  return Number.isFinite(parsed) ? Math.min(max, Math.max(min, parsed)) : fallback;
};
const objectIn = (value: unknown): Record<string, unknown> => value && typeof value === 'object' ? value as Record<string, unknown> : {};

export function normalizeSoulConfig(raw: unknown): SoulConfig {
  const cfg = objectIn(raw);
  const mission = objectIn(cfg.mission);
  const constitution = objectIn(cfg.constitution);
  const lab = objectIn(cfg.nudge_lab);
  const governance = objectIn(cfg.director_governance);
  const approved = Array.isArray(lab.approved_strategies)
    ? lab.approved_strategies.filter((v): v is StrategyKey => STRATEGIES.includes(v as StrategyKey))
    : STRATEGIES;
  return {
    enabled: cfg.enabled === true,
    wait_hours: numberIn(cfg.wait_hours, 5, 0.016, 720),
    max_repetitions: Math.round(numberIn(cfg.max_repetitions, 1, 1, 5)),
    repetition_interval_hours: numberIn(cfg.repetition_interval_hours, 5, 1, 720),
    custom_instruction: typeof cfg.custom_instruction === 'string' ? cfg.custom_instruction.trim() || null : null,
    mission: {
      // Fallbacks MUST match the canonical DEFAULT_ANTICIPATORY_SOUL_CONFIG in
      // src/supabase/types/protocols.types.ts (Deno can't import from src/, so
      // keep these literals in sync by hand).
      key: typeof mission.key === 'string' ? mission.key.slice(0, 80) : 'general_guidance',
      purpose: typeof mission.purpose === 'string' ? mission.purpose.slice(0, 1000) : "Help people successfully continue toward this page's goal.",
      success_definition: typeof mission.success_definition === 'string' ? mission.success_definition.slice(0, 1000) : 'The person receives useful help and reaches the next meaningful outcome.',
    },
    constitution: {
      timezone: typeof constitution.timezone === 'string' ? constitution.timezone : 'Africa/Lagos',
      quiet_hours_start: Math.round(numberIn(constitution.quiet_hours_start, 22, 0, 23)),
      quiet_hours_end: Math.round(numberIn(constitution.quiet_hours_end, 8, 0, 23)),
      max_proactive_per_7d: Math.round(numberIn(constitution.max_proactive_per_7d, 2, 1, 10)),
      min_gap_hours: numberIn(constitution.min_gap_hours, 12, 1, 168),
      auto_send_min_confidence: numberIn(constitution.auto_send_min_confidence, 0.75, 0.5, 0.99),
      sensitive_topics: Array.isArray(constitution.sensitive_topics) ? constitution.sensitive_topics.filter(v => typeof v === 'string').slice(0, 30) as string[] : [],
    },
    nudge_lab: {
      enabled: lab.enabled !== false,
      exploration_rate: numberIn(lab.exploration_rate, 0.15, 0, 0.5),
      min_samples: Math.round(numberIn(lab.min_samples, 20, 5, 500)),
      approved_strategies: approved.length ? approved : STRATEGIES,
    },
    director_governance: {
      enabled: governance.enabled !== false,
      min_samples: Math.round(numberIn(governance.min_samples, 20, 5, 500)),
      negative_rate_threshold: numberIn(governance.negative_rate_threshold, 0.2, 0.05, 0.8),
    },
  };
}
