/**
 * useAgentProfile — Handles auth state, profile loading, and token budget checks
 *
 * Extracted from useAgentChat for modularity. Manages:
 * - Supabase auth user retrieval
 * - Profile + plan loading via profilesService
 * - Token budget proactive check on mount
 * - Owner context (name, email, plan)
 */

import { useState, useEffect, useRef, useMemo, useCallback } from 'react';
import { getSupabase } from '../../../../../supabase/core/client';
import { profilesService } from '../../../../../supabase/profiles';
import type { StreamingState, OwnerContext } from '../../types';
import type { Dispatch, SetStateAction } from 'react';

/** Cached userId reader for synchronous access */
export function getCachedUserId(): string | null {
  if (typeof window === 'undefined') return null;
  try {
    const raw = localStorage.getItem('sb-auth-token');
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    return parsed?.user?.id ?? null;
  } catch {
    return null;
  }
}

interface UseAgentProfileReturn {
  profileId: string | null;
  profileIdRef: React.MutableRefObject<string | null>;
  ownerContext: OwnerContext | null;
  supabase: ReturnType<typeof getSupabase>;
}

export function useAgentProfile(
  setStreamingState: Dispatch<SetStateAction<StreamingState>>
): UseAgentProfileReturn {
  const supabase = useMemo(() => getSupabase(), []);

  const [profileId, setProfileId] = useState<string | null>(() => getCachedUserId());
  const [ownerContext, setOwnerContext] = useState<OwnerContext | null>(null);
  const profileIdRef = useRef<string | null>(profileId);

  useEffect(() => {
    let cancelled = false;

    const loadProfile = async () => {
      if (!supabase) return;
      try {
        const { data: { user } } = await supabase.auth.getUser();
        if (!user || cancelled) return;

        setProfileId(user.id);
        profileIdRef.current = user.id;

        const profile = await profilesService.getProfileWithPlan() as any;
        if (profile && !cancelled) {
          setOwnerContext({
            name: profile.full_name || '',
            email: profile.email || '',
            planName: profile.plan?.name || 'Free',
          });
        }

        // Check token budget proactively on load
        const { data, error: budgetErr } = await (supabase as any).rpc('check_token_budget', {
          p_user_id: user.id,
        });
        const budget = data as any[];

        if (!budgetErr && budget?.[0]?.is_exceeded && !cancelled) {
          setStreamingState((prev) => ({
            ...prev,
            status: 'error',
            errorType: 'token_limit_exceeded',
            errorMeta: {
              used: budget[0].used_tokens,
              limit: budget[0].monthly_limit,
              resets_at: budget[0].billing_cycle_end,
              message: `You've reached your monthly token limit (${Number(budget[0].used_tokens).toLocaleString()} / ${Number(budget[0].monthly_limit).toLocaleString()} tokens). Your limit resets on ${budget[0].billing_cycle_end}.`
            }
          }));
        }
      } catch (err) {
        console.error('[useAgentProfile] Failed to load profile:', err);
      }
    };

    loadProfile();
    return () => { cancelled = true; };
  }, []);

  return { profileId, profileIdRef, ownerContext, supabase };
}
