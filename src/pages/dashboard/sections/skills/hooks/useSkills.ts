import { useEffect, useState, useCallback, useMemo, useRef } from 'react';
import {
    fetchAllAgentSkills,
    fetchUserActiveSkills,
    fetchUserCustomSkills,
    upsertUserActiveSkills,
    type AgentSkill,
    type UserCustomSkill,
} from '../../../../../supabase/agent_skills';
import type { ActiveSkillEntry } from '../../../../../supabase/types/user_agent_config.types';

export interface UseSkillsReturn {
    platformSkills: AgentSkill[];
    customSkills: UserCustomSkill[];
    activeSkillSlugs: Map<string, 'all' | 'dashboard_agent' | 'outside_agent'>;
    isLoading: boolean;
    isInitialized: boolean;
    isSaving: boolean;
    isDirty: boolean;
    error: string | null;
    toggleSkill: (slug: string, scope?: 'all' | 'dashboard_agent' | 'outside_agent') => void;
    setSkillScope: (slug: string, scope: 'all' | 'dashboard_agent' | 'outside_agent') => void;
    saveChanges: () => Promise<void>;
    discardChanges: () => void;
    refetchCustomSkills: () => Promise<void>;
}

/* ─── Module-level cache ────────────────────────────────── */

let cachedPlatformSkills: AgentSkill[] | null = null;
let cachedCustomSkills: UserCustomSkill[] | null = null;
let cachedSavedSlugs: Map<string, 'all' | 'dashboard_agent' | 'outside_agent'> | null = null;
let skillsCacheLoaded = false;

export function clearSkillsCache() {
    cachedPlatformSkills = null;
    cachedCustomSkills = null;
    cachedSavedSlugs = null;
    skillsCacheLoaded = false;
}

export function useSkills(): UseSkillsReturn {
    const [platformSkills, setPlatformSkills] = useState<AgentSkill[]>(() => {
        if (cachedPlatformSkills) return cachedPlatformSkills;
        try {
            const lsPlatform = localStorage.getItem('vyxel_skills_platform');
            if (lsPlatform) return JSON.parse(lsPlatform);
        } catch {}
        return [];
    });
    const [customSkills, setCustomSkills] = useState<UserCustomSkill[]>(() => {
        if (cachedCustomSkills) return cachedCustomSkills;
        try {
            const lsCustom = localStorage.getItem('vyxel_skills_custom');
            if (lsCustom) return JSON.parse(lsCustom);
        } catch {}
        return [];
    });
    
    // We compute the slugMap from localStorage exactly once naturally during state init
    const getInitialSlugMap = () => {
        if (cachedSavedSlugs) return cachedSavedSlugs;
        const slugMap = new Map<string, 'all' | 'dashboard_agent' | 'outside_agent'>();
        try {
            const lsActive = localStorage.getItem('vyxel_skills_active');
            if (lsActive) {
                const activeParsed = JSON.parse(lsActive);
                activeParsed.forEach((s: ActiveSkillEntry) => slugMap.set(s.slug, s.scope));
            }
        } catch {}
        return slugMap;
    };

    const [savedSlugs, setSavedSlugs] = useState<Map<string, 'all' | 'dashboard_agent' | 'outside_agent'>>(getInitialSlugMap);
    const savedSlugsRef = useRef(savedSlugs);
    const [pendingSlugs, setPendingSlugs] = useState<Map<string, 'all' | 'dashboard_agent' | 'outside_agent'>>(getInitialSlugMap);
    
    // Determine loading state primarily via cachedPlatformSkills as a simple heuristic
    const [isLoading, setIsLoading] = useState(() => {
        return !skillsCacheLoaded && (!cachedPlatformSkills || cachedPlatformSkills.length === 0);
    });
    
    const [isSaving, setIsSaving] = useState(false);
    const [error, setError] = useState<string | null>(null);
    const [isInitialized, setIsInitialized] = useState(skillsCacheLoaded);

    // Derived: has anything changed from saved state?
    const isDirty = useMemo(() => {
        if (pendingSlugs.size !== savedSlugs.size) return true;
        for (const [slug, scope] of pendingSlugs) {
            if (!savedSlugs.has(slug) || savedSlugs.get(slug) !== scope) return true;
        }
        return false;
    }, [pendingSlugs, savedSlugs]);

    // ── Initial load ──────────────────────────────────────────────
    useEffect(() => {
        let cancelled = false;

        (async () => {
            try {
                if (!skillsCacheLoaded) {
                    setIsLoading(true);
                }
                setError(null);

                const [skills, activeSlugArr, custom] = await Promise.all([
                    fetchAllAgentSkills(),
                    fetchUserActiveSkills(),
                    fetchUserCustomSkills(),
                ]);

                if (cancelled) return;

                // Update module-level cache
                cachedPlatformSkills = skills;
                cachedCustomSkills = custom;
                
                setPlatformSkills(skills);
                setCustomSkills(custom);

                const slugMap = new Map<string, 'all' | 'dashboard_agent' | 'outside_agent'>();
                activeSlugArr.forEach((s: ActiveSkillEntry) => slugMap.set(s.slug, s.scope));
                
                cachedSavedSlugs = slugMap;
                skillsCacheLoaded = true;
                setIsInitialized(true);
                
                // Save to localStorage
                try {
                    localStorage.setItem('vyxel_skills_platform', JSON.stringify(skills));
                    localStorage.setItem('vyxel_skills_custom', JSON.stringify(custom));
                    localStorage.setItem('vyxel_skills_active', JSON.stringify(activeSlugArr));
                } catch (e) {
                    console.error('[useSkills] Failed to persist data to localStorage', e);
                }
                
                // Only update pending slugs if not dirty relative to old saved slugs to avoid losing user edits
                // Capture old saved state before overwriting, then update both independently
                const oldSavedSlugs = savedSlugsRef.current;
                
                setPendingSlugs((prev) => {
                    const userMadeChanges = prev.size !== oldSavedSlugs.size || Array.from(prev).some(([slug, scope]) => !oldSavedSlugs.has(slug) || oldSavedSlugs.get(slug) !== scope);
                    return userMadeChanges ? prev : new Map(slugMap);
                });
                
                setSavedSlugs(slugMap);
                savedSlugsRef.current = slugMap;
            } catch (err) {
                if (!cancelled && !skillsCacheLoaded) {
                    console.error('[useSkills]', err);
                    setError('Failed to load skills. Please refresh.');
                }
            } finally {
                if (!cancelled) setIsLoading(false);
            }
        })();

        return () => { cancelled = true; };
    }, []);

    // ── Toggle a skill on/off (local state only) ──────────────────
    const toggleSkill = useCallback((slug: string, scope: 'all' | 'dashboard_agent' | 'outside_agent' = 'all') => {
        setPendingSlugs((prev) => {
            const next = new Map(prev);
            if (next.has(slug)) {
                next.delete(slug);
            } else {
                next.set(slug, scope);
            }
            return next;
        });
    }, []);

    // ── Update scope of an active skill without toggling it off ──────
    const setSkillScope = useCallback((slug: string, scope: 'all' | 'dashboard_agent' | 'outside_agent') => {
        setPendingSlugs((prev) => {
            const next = new Map(prev);
            if (next.has(slug)) {
                next.set(slug, scope);
            }
            return next;
        });
    }, []);

    // ── Persist changes to Supabase ───────────────────────────────
    const saveChanges = useCallback(async () => {
        if (!isDirty || isSaving) return;

        setIsSaving(true);
        try {
            const slugArray: ActiveSkillEntry[] = Array.from(pendingSlugs.entries()).map(([slug, scope]) => ({ slug, scope }));
            await upsertUserActiveSkills(slugArray);
            setSavedSlugs(new Map(pendingSlugs));
        } catch (err) {
            console.error('[useSkills] Save failed:', err);
            setError('Failed to save. Please try again.');
        } finally {
            setIsSaving(false);
        }
    }, [isDirty, isSaving, pendingSlugs]);

    // ── Discard: reset pending to saved ──────────────────────────
    const discardChanges = useCallback(() => {
        setPendingSlugs(new Map(savedSlugs));
    }, [savedSlugs]);

    // ── Re-fetch custom skills (no page reload!) ─────────────────
    const refetchCustomSkills = useCallback(async () => {
        try {
            const custom = await fetchUserCustomSkills();
            setCustomSkills(custom);
        } catch (err) {
            console.error('[useSkills] refetch custom failed:', err);
        }
    }, []);

    return {
        platformSkills,
        customSkills,
        activeSkillSlugs: pendingSlugs,
        isLoading,
        isInitialized,
        isSaving,
        isDirty,
        error,
        toggleSkill,
        setSkillScope,
        saveChanges,
        discardChanges,
        refetchCustomSkills,
    };
}
