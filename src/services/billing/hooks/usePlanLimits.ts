import { useState, useEffect, useCallback, useMemo } from 'react';
import { profilesService } from '../../../supabase/profiles';
import type { ProfileWithPlan } from '../../../supabase/types/profiles.types';

const CACHE_KEY = 'cache:vyxel_profile';
const DEFAULT_PLAN_NAME = 'Starter';

export interface PlanLimits {
  maxProtocols: number | null;
  maxTools: number | null;
  maxIntegrations: number | null;
  maxCustomSkills: number | null;
  maxCustomSkillSizeKb: number | null;
  planName: string;
  loading: boolean;
  canEnableProtocol: (currentActiveCount: number) => boolean;
  canEnableTool: (currentActiveCount: number) => boolean;
  canEnableProviderWithTools: (currentToolCount: number, providerToolCount: number) => boolean;
  canConnectIntegration: (currentConnectedCount: number) => boolean;
}

function extractLimits(plan?: ProfileWithPlan['plan']) {
  // Fail-closed: default to 0 (deny all) when no plan exists,
  // so unauthenticated or plan-less users can't enable anything.
  // Business uses null in DB which means unlimited.
  return {
    maxProtocols: plan ? (plan.max_active_protocols ?? null) : 0,
    maxTools: plan ? (plan.max_active_tools ?? null) : 0,
    maxIntegrations: plan ? (plan.max_integrations ?? null) : 0,
    maxCustomSkills: plan?.agent_skills_limits ? (plan.agent_skills_limits.max_custom_skills === -1 ? null : plan.agent_skills_limits.max_custom_skills) : (plan?.max_active_tools ?? 5),
    maxCustomSkillSizeKb: plan?.agent_skills_limits ? (plan.agent_skills_limits.max_custom_skill_size_kb === -1 ? null : plan.agent_skills_limits.max_custom_skill_size_kb) : 5120,
    planName: plan?.name ?? DEFAULT_PLAN_NAME,
  };
}

function readCachedProfile(): ProfileWithPlan | null {
  try {
    const raw = localStorage.getItem(CACHE_KEY);
    if (!raw) return null;
    return JSON.parse(raw) as ProfileWithPlan;
  } catch {
    return null;
  }
}

export function usePlanLimits(): PlanLimits {
  // Use lazy initializer to call readCachedProfile() only once
  const [state, setState] = useState<{
    maxProtocols: number | null;
    maxTools: number | null;
    maxIntegrations: number | null;
    maxCustomSkills: number | null;
    maxCustomSkillSizeKb: number | null;
    planName: string;
    loading: boolean;
  }>(() => {
    const cached = readCachedProfile();
    const initial = extractLimits(cached?.plan);
    return {
      maxProtocols: initial.maxProtocols,
      maxTools: initial.maxTools,
      maxIntegrations: initial.maxIntegrations,
      maxCustomSkills: initial.maxCustomSkills,
      maxCustomSkillSizeKb: initial.maxCustomSkillSizeKb,
      planName: initial.planName,
      loading: !cached,
    };
  });

  useEffect(() => {
    let cancelled = false;

    async function fetchFreshLimits() {
      try {
        const profile = await profilesService.getProfileWithPlan();
        if (cancelled) return;

        const fresh = extractLimits(
          (profile as ProfileWithPlan | null)?.plan,
        );
        setState(prev => ({
          ...prev,
          maxProtocols: fresh.maxProtocols,
          maxTools: fresh.maxTools,
          maxIntegrations: fresh.maxIntegrations,
          maxCustomSkills: fresh.maxCustomSkills,
          maxCustomSkillSizeKb: fresh.maxCustomSkillSizeKb,
          planName: fresh.planName,
        }));
      } catch (err) {
        console.error('[usePlanLimits] Failed to fetch profile:', err);
      } finally {
        if (!cancelled) setState(prev => ({ ...prev, loading: false }));
      }
    }

    fetchFreshLimits();
    return () => { cancelled = true; };
  }, []);

  const canEnableProtocol = useCallback(
    (currentActiveCount: number) =>
      state.maxProtocols === null || currentActiveCount < state.maxProtocols,
    [state.maxProtocols],
  );

  const canEnableTool = useCallback(
    (currentActiveCount: number) =>
      state.maxTools === null || currentActiveCount < state.maxTools,
    [state.maxTools],
  );

  const canConnectIntegration = useCallback(
    (currentConnectedCount: number) =>
      state.maxIntegrations === null || currentConnectedCount < state.maxIntegrations,
    [state.maxIntegrations],
  );

  const canEnableProviderWithTools = useCallback(
    (currentToolCount: number, providerToolCount: number) =>
      state.maxTools === null || (currentToolCount + providerToolCount) <= state.maxTools,
    [state.maxTools],
  );

  return useMemo(
    () => ({
      maxProtocols: state.maxProtocols,
      maxTools: state.maxTools,
      maxIntegrations: state.maxIntegrations,
      maxCustomSkills: state.maxCustomSkills,
      maxCustomSkillSizeKb: state.maxCustomSkillSizeKb,
      planName: state.planName,
      loading: state.loading,
      canEnableProtocol,
      canEnableTool,
      canEnableProviderWithTools,
      canConnectIntegration,
    }),
    [state, canEnableProtocol, canEnableTool, canConnectIntegration, canEnableProviderWithTools],
  );
}
