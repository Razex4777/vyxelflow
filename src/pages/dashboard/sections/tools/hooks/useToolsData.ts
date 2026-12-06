/**
 * useToolsData.ts
 * Fetches MCP providers and user configuration
 * Configuration is isolated per Facebook page (page_id).
 */

import { useState, useEffect, useCallback, useRef } from 'react';
import { fetchMcpProviders, fetchUserMcpConfig, type EdgeMcpProvider, type McpUserConfig } from '../../../../../supabase/edge_mcp';
import { countEnabledTools } from '../../../../../supabase/edge_mcp_tool_count';
import { usePlanLimits } from '../../../../../services/billing/hooks/usePlanLimits';

/* ─── Module-level cache (keyed by pageId for config) ───────── */

let cachedProviders: EdgeMcpProvider[] | null = null;
const cachedUserConfigByPage = new Map<string, McpUserConfig | null>();
let toolsDataCacheLoaded = false;

export function useToolsData(pageId: string | null) {
    const [providers, setProviders] = useState<EdgeMcpProvider[]>(() => {
        if (cachedProviders) return cachedProviders;
        try {
            const lsProviders = localStorage.getItem('vyxel_mcp_providers');
            if (lsProviders) {
                cachedProviders = JSON.parse(lsProviders);
                toolsDataCacheLoaded = true; // Safe enough if we found it
                return cachedProviders!;
            }
        } catch (e) {
            console.warn('[useToolsData] Failed to parse providers cache', e);
        }
        return [];
    });

    const [userConfig, setUserConfig] = useState<McpUserConfig | null>(() => {
        if (!pageId) return null;
        if (cachedUserConfigByPage.has(pageId)) return cachedUserConfigByPage.get(pageId)!;
        try {
            const lsConfig = localStorage.getItem(`vyxel_mcp_config_${pageId}`);
            if (lsConfig) {
                const parsed = JSON.parse(lsConfig);
                cachedUserConfigByPage.set(pageId, parsed);
                return parsed;
            }
        } catch (e) {
            console.warn('[useToolsData] Failed to parse config cache', e);
        }
        return null;
    });

    const [isLoading, setIsLoading] = useState(() => !cachedProviders?.length);
    const [error, setError] = useState<string | null>(null);
    const { maxTools, loading: limitsLoading } = usePlanLimits();
    const isReconciling = useRef(false);
    // Track current pageId to avoid stale fetches
    const currentPageRef = useRef<string | null>(pageId);
    currentPageRef.current = pageId;

    const fetchData = useCallback(async () => {
        if (!pageId) return;
        if (!toolsDataCacheLoaded) setIsLoading(true);
        setError(null);
        try {
            const [providersData, configData] = await Promise.all([
                fetchMcpProviders(),
                fetchUserMcpConfig(pageId),
            ]);

            // Update module-level cache
            cachedProviders = providersData;
            cachedUserConfigByPage.set(pageId, configData);
            toolsDataCacheLoaded = true;

            // Persist to localStorage (per-page for config)
            try {
                localStorage.setItem('vyxel_mcp_providers', JSON.stringify(providersData));
                localStorage.setItem(`vyxel_mcp_config_${pageId}`, JSON.stringify(configData));
            } catch (e) {
                console.error('[useToolsData] Failed to persist data', e);
            }

            // Only update state if we're still on the same page
            if (currentPageRef.current !== pageId) return;

            setProviders(providersData);
            setUserConfig(configData);
        } catch (err) {
            if (!toolsDataCacheLoaded && currentPageRef.current === pageId) {
                setError(err instanceof Error ? err.message : 'Failed to load tools data');
            }
        } finally {
            if (currentPageRef.current === pageId) {
                setIsLoading(false);
            }
        }
    }, [pageId]);

    useEffect(() => {
        if (pageId) {
            fetchData();
        } else {
            setUserConfig(null);
            setIsLoading(false);
        }
    }, [pageId, fetchData]);

    // Reconcile: if user is over their tool limit, trigger DB enforcement
    useEffect(() => {
        if (limitsLoading || !userConfig || !providers.length || maxTools === null) return;
        if (isReconciling.current) return;

        const builtInIds = new Set(providers.filter(p => p.built_in).map(p => p.id));
        const currentCount = countEnabledTools(userConfig, providers, builtInIds);

        if (currentCount > maxTools) {
            isReconciling.current = true;
            import('../../../../../supabase/core/client').then(({ supabase: sb }) =>
                (sb as any).from('user_agent_config')
                    .update({ updated_at: new Date().toISOString() })
                    .eq('profile_id', userConfig.profile_id)
                    .eq('page_id', userConfig.page_id)
                    .then(() => fetchData())
                    .finally(() => { isReconciling.current = false; })
            ).catch((err: Error) => {
                console.warn('[useToolsData] Reconcile failed:', err.message);
                isReconciling.current = false;
            });
        }
    }, [limitsLoading, userConfig, providers, maxTools, fetchData]);

    return {
        providers,
        userConfig,
        isLoading,
        error,
        refetch: fetchData,
    };
}

