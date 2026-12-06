/**
 * useConnectionHealth Hook
 * 
 * Calls the Vercel health check API on demand (button click).
 * Returns a structured 3-layer diagnostic report for MCP providers.
 */

import { useState, useCallback } from 'react';
import { supabase } from '../../../../../supabase/core/client';

// ═══════════════════════════════════════════════════════════════
// TYPES
// ═══════════════════════════════════════════════════════════════

export interface GatewayHealth {
    status: 'healthy' | 'unreachable' | 'error';
    latencyMs: number;
    providers: number;
    totalTools: number;
    error?: string;
}

export interface UserToolEntry {
    name: string;
    description: string;
}

export interface UserToolsHealth {
    status: 'loaded' | 'empty' | 'error';
    toolCount: number;
    tools: UserToolEntry[];
    error?: string;
}

export interface ProviderHealthResult {
    provider: string;
    status: 'ok' | 'error' | 'skipped' | 'no_key' | 'no_config' | 'timeout';
    latencyMs: number;
    toolCount: number;
    message: string;
}

export interface HealthCheckResponse {
    timestamp: string;
    gateway: GatewayHealth;
    userTools: UserToolsHealth;
    providers: ProviderHealthResult[];
}

export type HealthCheckState =
    | { phase: 'idle' }
    | { phase: 'checking' }
    | { phase: 'done'; data: HealthCheckResponse }
    | { phase: 'error'; message: string };

// ═══════════════════════════════════════════════════════════════
// HOOK
// ═══════════════════════════════════════════════════════════════

export function useConnectionHealth() {
    const [state, setState] = useState<HealthCheckState>({ phase: 'idle' });

    const runHealthCheck = useCallback(async (providerName?: string) => {
        setState({ phase: 'checking' });

        try {
            // Get user's JWT for authentication
            const { data: sessionData } = await supabase.auth.getSession();
            const jwt = sessionData?.session?.access_token;

            if (!jwt) {
                setState({ phase: 'error', message: 'Not authenticated — please sign in' });
                return;
            }

            const apiUrl = '/api/utils?action=mcp-health';

            const res = await fetch(apiUrl, {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json',
                    'Authorization': `Bearer ${jwt}`,
                },
                body: JSON.stringify({ provider_name: providerName }),
            });

            if (!res.ok) {
                const errorData = await res.json().catch(() => ({ error: `HTTP ${res.status}` }));
                setState({
                    phase: 'error',
                    message: (errorData as { error?: string }).error || `Health check failed (${res.status})`,
                });
                return;
            }

            const data = await res.json() as HealthCheckResponse;
            setState({ phase: 'done', data });
        } catch (err) {
            setState({
                phase: 'error',
                message: err instanceof Error ? err.message : 'Network error',
            });
        }
    }, []);

    const reset = useCallback(() => {
        setState({ phase: 'idle' });
    }, []);

    return { state, runHealthCheck, reset };
}
