import { useState, useEffect, useCallback } from 'react';
import { fetchMcpProviders, type EdgeMcpProvider } from '../../../../../supabase/edge_mcp';

export interface UseEdgeMcpToolsReturn {
  providers: EdgeMcpProvider[];
  isLoading: boolean;
  error: string | null;
  refetch: () => void;
}

/* ─── Module-level cache ────────────────────────────────── */

let cachedEdgeMcpProviders: EdgeMcpProvider[] | null = null;
let edgeMcpCacheLoaded = false;

export function useEdgeMcpTools(): UseEdgeMcpToolsReturn {
  const [providers, setProviders] = useState<EdgeMcpProvider[]>(() => {
    if (cachedEdgeMcpProviders) return cachedEdgeMcpProviders;
    try {
      const lsProviders = localStorage.getItem('vyxel_mcp_providers');
      if (lsProviders) {
        cachedEdgeMcpProviders = JSON.parse(lsProviders);
        edgeMcpCacheLoaded = true;
        return cachedEdgeMcpProviders!;
      }
    } catch (e) {
      console.warn('[useEdgeMcpTools] Failed to parse cache', e);
    }
    return [];
  });
  const [isLoading, setIsLoading] = useState(!edgeMcpCacheLoaded);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    if (!edgeMcpCacheLoaded) setIsLoading(true);
    setError(null);
    try {
      const data = await fetchMcpProviders();
      
      // Update module-level cache
      cachedEdgeMcpProviders = data;
      edgeMcpCacheLoaded = true;
      
      // Persist to localStorage
      try {
        localStorage.setItem('vyxel_mcp_providers', JSON.stringify(data));
      } catch (e) {
        console.error('[useEdgeMcpTools] Failed to persist data', e);
      }
      
      setProviders(data);
    } catch (err: unknown) {
      if (!edgeMcpCacheLoaded) {
        const msg = err instanceof Error ? err.message : 'Failed to load MCPs';
        setError(msg);
      }
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  return { providers, isLoading, error, refetch: load };
}

export function getToolsFromProvider(provider: EdgeMcpProvider) {
  return provider.config?.tools ?? [];
}

export function getProviderToolCount(provider: EdgeMcpProvider): number {
  // For SSE/Composio providers, use the pre-fetched count from Composio API
  if (provider.config?.available_tools_count != null && provider.config.available_tools_count > 0) {
    return provider.config.available_tools_count;
  }
  // Fallback to static tool list (REST providers)
  return getToolsFromProvider(provider).length;
}
