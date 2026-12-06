import { useState, useEffect } from 'react';
import { supabase } from '../../../../../supabase/core';
import type { ActiveMcpEntry, ActiveSkillEntry } from '../../../../../supabase/types/user_agent_config.types';

/* ─── Types ─────────────────────────────────────────────── */

export interface AutomationPulseStats {
  /** Protocol types enabled on at least one connected page. */
  protocolsEnabled: number;
  protocolsTotal: number;
  /** Distinct MCP tool providers the agent can currently use. */
  toolsEnabled: number;
  /** Distinct agent skills currently active. */
  skillsActive: number;
  /** Knowledge cards live in the AI brain (injected into conversations). */
  knowledgeActive: number;
  /** Auto Learn cards waiting for owner approval. */
  knowledgeReview: number;
  /** Owner-inbox questions still waiting for an answer. */
  inboxPending: number;
}

const EMPTY_PULSE: AutomationPulseStats = {
  protocolsEnabled: 0,
  protocolsTotal: 7,
  toolsEnabled: 0,
  skillsActive: 0,
  knowledgeActive: 0,
  knowledgeReview: 0,
  inboxPending: 0,
};

/** The 7 protocol config columns on the `protocols` row — each carries an `enabled` flag. */
const PROTOCOL_KEYS = [
  'urgence', 'anti_spam', 'engagement', 'voice',
  'anticipatory_soul', 'comment_bridge', 'comment_moderation',
] as const;

/* ─── Module-level cache (same pattern as useOverviewStats) ─ */

let pulseCache: AutomationPulseStats | null = null;

/* ─── Hook ──────────────────────────────────────────────── */

/**
 * Aggregates the "is my automation actually on?" counters across all of the
 * user's pages: enabled protocols, active tool providers, active skills,
 * live brain cards, the Auto Learn review queue, and pending inbox questions.
 */
export function useAutomationPulse() {
  const [stats, setStats] = useState<AutomationPulseStats>(() => {
    if (pulseCache) return pulseCache;
    try {
      const stored = localStorage.getItem('cache:vyxel_automation_pulse');
      if (stored) return JSON.parse(stored);
    } catch { }
    return EMPTY_PULSE;
  });
  const [loading, setLoading] = useState(() => pulseCache === null);

  useEffect(() => {
    let cancelled = false;

    const fetchPulse = async () => {
      try {
        const { data: { user } } = await supabase.auth.getUser();
        if (!user) return;

        const { data: pages } = await supabase
          .from('facebook_pages')
          .select('page_id')
          .eq('user_id', user.id);

        const pageIds = ((pages ?? []) as { page_id: string }[]).map(p => p.page_id);
        if (pageIds.length === 0) {
          if (!cancelled) { setStats(EMPTY_PULSE); setLoading(false); }
          return;
        }

        /* eslint-disable @typescript-eslint/no-explicit-any */
        const [protocolsRes, agentConfigRes, kbActiveRes, kbReviewRes, gapsRes] = await Promise.all([
          (supabase.from('protocols') as any)
            .select(PROTOCOL_KEYS.join(', '))
            .in('page_id', pageIds),
          (supabase.from('user_agent_config') as any)
            .select('active_mcp, active_skills')
            .eq('profile_id', user.id),
          (supabase.from('knowledge_base') as any)
            .select('id', { count: 'exact', head: true })
            .in('page_id', pageIds)
            .eq('is_active', true),
          (supabase.from('knowledge_base') as any)
            .select('id', { count: 'exact', head: true })
            .in('page_id', pageIds)
            .eq('needs_review', true),
          (supabase.from('knowledge_gaps') as any)
            .select('id', { count: 'exact', head: true })
            .in('page_id', pageIds)
            .eq('status', 'pending'),
        ]);
        /* eslint-enable @typescript-eslint/no-explicit-any */

        // Protocols: a type counts as ON if it's enabled on any page
        const enabledTypes = new Set<string>();
        for (const row of (protocolsRes.data ?? []) as Record<string, { enabled?: boolean } | null>[]) {
          for (const key of PROTOCOL_KEYS) {
            if (row[key]?.enabled) enabledTypes.add(key);
          }
        }

        // Tools & skills: distinct across per-page agent configs
        const toolIds = new Set<string>();
        const skillSlugs = new Set<string>();
        for (const row of (agentConfigRes.data ?? []) as { active_mcp: ActiveMcpEntry[] | null; active_skills: ActiveSkillEntry[] | null }[]) {
          for (const mcp of row.active_mcp ?? []) {
            if (mcp.enabled) toolIds.add(mcp.mcp_id);
          }
          for (const skill of row.active_skills ?? []) skillSlugs.add(skill.slug);
        }

        const next: AutomationPulseStats = {
          protocolsEnabled: enabledTypes.size,
          protocolsTotal: PROTOCOL_KEYS.length,
          toolsEnabled: toolIds.size,
          skillsActive: skillSlugs.size,
          knowledgeActive: kbActiveRes.count ?? 0,
          knowledgeReview: kbReviewRes.count ?? 0,
          inboxPending: gapsRes.count ?? 0,
        };

        pulseCache = next;
        try { localStorage.setItem('cache:vyxel_automation_pulse', JSON.stringify(next)); } catch { }
        if (!cancelled) setStats(next);
      } catch (err) {
        console.warn('[useAutomationPulse] fetch failed:', err);
      } finally {
        if (!cancelled) setLoading(false);
      }
    };

    fetchPulse();
    return () => { cancelled = true; };
  }, []);

  return { stats, loading };
}
