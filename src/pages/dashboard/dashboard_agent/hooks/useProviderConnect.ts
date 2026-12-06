/**
 * useProviderConnect — OAuth connection hook for inline tool UI
 *
 * Extracts the connect-poll-persist lifecycle from the old ProviderSetupBanner
 * into a composable hook so ToolCallCard can embed the flow directly.
 *
 * Phases: idle → connecting → polling → connected | timed_out
 */

import { useState, useCallback, useRef, useEffect } from 'react';
import {
  fetchMcpProvider,
  toggleMcpEnabled,
  saveMcpParams,
  fetchUserMcpConfig,
} from '../../../../supabase/edge_mcp';
import { usePage } from '../../../../global/contexts/PageContext';
import type { EdgeMcpProvider } from '../../../../supabase/edge_mcp';

// ═══════════════════════════════════════════════════════════════
// TYPES
// ═══════════════════════════════════════════════════════════════

export interface SetupMeta {
  providerName: string;
  providerId: string;
  displayName: string;
}

export type ConnectPhase = 'idle' | 'connecting' | 'polling' | 'connected' | 'timed_out';

// ═══════════════════════════════════════════════════════════════
// PARSER — extract [needs_setup:...] from tool result
// ═══════════════════════════════════════════════════════════════

const SETUP_REGEX = /\[needs_setup:true\|provider_name:([^|]+)\|provider_id:([^|]+)\|display_name:([^\]]+)\]/;

export function parseSetupMeta(text: string): SetupMeta | null {
  const match = text.match(SETUP_REGEX);
  if (!match) return null;
  return {
    providerName: match[1],
    providerId: match[2],
    displayName: match[3],
  };
}

/** Quick check if a string contains the setup signal */
export function hasSetupSignal(text: string): boolean {
  return SETUP_REGEX.test(text);
}

/** Strip the [needs_setup:...] tag from display text */
export function stripSetupSignal(text: string): string {
  return text.replace(SETUP_REGEX, '').trim();
}

// ═══════════════════════════════════════════════════════════════
// CONSTANTS
// ═══════════════════════════════════════════════════════════════

const POLL_INTERVAL_MS = 5_000;
// No MAX_POLL_ATTEMPTS — poll indefinitely until connected or user cancels.
// The agent hard-halts while waiting, exactly like a human-in-the-loop question.

// ═══════════════════════════════════════════════════════════════
// AUTH HELPER
// ═══════════════════════════════════════════════════════════════

async function getSessionInfo(): Promise<{ jwt: string; profileId: string } | null> {
  const { supabase } = await import('../../../../supabase/core/client');
  if (!supabase) return null;
  const { data: { session } } = await supabase.auth.getSession();
  if (!session) return null;
  return { jwt: session.access_token, profileId: session.user.id };
}

// ═══════════════════════════════════════════════════════════════
// HOOK
// ═══════════════════════════════════════════════════════════════

export function useProviderConnect(meta: SetupMeta | null, onConnected?: () => void) {
  const [phase, setPhase] = useState<ConnectPhase>('idle');
  const [errorMessage, setErrorMessage] = useState('');
  const { selectedPageId } = usePage();

  const pollIntervalRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const pollAttemptsRef = useRef(0);
  const hasSyncedRef = useRef(false);
  const providerRef = useRef<EdgeMcpProvider | null>(null);

  // ── Cleanup on unmount ──
  useEffect(() => {
    return () => {
      if (pollIntervalRef.current) {
        clearInterval(pollIntervalRef.current);
        pollIntervalRef.current = null;
      }
    };
  }, []);

  const stopPolling = useCallback(() => {
    if (pollIntervalRef.current) {
      clearInterval(pollIntervalRef.current);
      pollIntervalRef.current = null;
    }
    pollAttemptsRef.current = 0;
  }, []);

  const checkStatus = useCallback(async (jwt: string, toolkit: string) => {
    const res = await fetch(
      `/api/utils?action=composio-status&toolkit=${encodeURIComponent(toolkit)}`,
      { headers: { Authorization: `Bearer ${jwt}` } }
    );
    if (!res.ok) return { isConnected: false, connectedAccountId: null };
    const data = await res.json();
    return {
      isConnected: !!data.connected,
      connectedAccountId: (data.connected_account_id as string) || null,
    };
  }, []);

  const persistConnection = useCallback(async (
    provider: EdgeMcpProvider,
    connectedAccountId: string | null,
  ) => {
    if (hasSyncedRef.current) return;
    hasSyncedRef.current = true;
    try {
      await toggleMcpEnabled(provider.id, true, selectedPageId!, provider.tool_name);
      const existingConfig = await fetchUserMcpConfig(selectedPageId!);
      const existingEntry = existingConfig?.active_mcp?.find(m => m.mcp_id === provider.id);
      const existingParams = existingEntry?.params ?? {};
      await saveMcpParams(
        provider.id,
        { ...existingParams, ...(connectedAccountId && { connected_account_id: connectedAccountId }) },
        selectedPageId!,
        undefined,
        provider.tool_name,
      );
      console.log('[provider-connect] Persisted:', provider.tool_name);
    } catch (err) {
      console.error('[provider-connect] Persist failed:', err);
    }
  }, []);

  /** Initiate OAuth + polling */
  const connect = useCallback(async () => {
    if (!meta) return;
    setPhase('connecting');
    setErrorMessage('');

    try {
      const session = await getSessionInfo();
      if (!session) {
        setErrorMessage('Not authenticated — please sign in');
        setPhase('idle');
        return;
      }

      const provider = await fetchMcpProvider(meta.providerId);
      if (!provider) {
        setErrorMessage('Provider not found');
        setPhase('idle');
        return;
      }
      providerRef.current = provider;

      const authConfigId = provider.config?.composio_auth_config_id;
      if (!authConfigId) {
        setErrorMessage('No auth configuration — use Tools Hub setup');
        setPhase('idle');
        return;
      }

      const toolkit = provider.config?.tool_prefix_filter?.replace(/_$/, '').toLowerCase() || provider.tool_name;
      const callbackUrl = `${window.location.origin}/dashboard/tools?connected=${provider.tool_name}`;

      const res = await fetch('/api/utils?action=composio-connect', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${session.jwt}`,
        },
        body: JSON.stringify({
          auth_config_id: authConfigId,
          callback_url: callbackUrl,
          toolkit,
        }),
      });

      const data = await res.json();
      if (!res.ok) {
        setErrorMessage(data.details || data.error || 'Failed to initiate connection');
        setPhase('idle');
        return;
      }

      if (data.redirect_url) {
        window.open(data.redirect_url, '_blank', 'noopener,noreferrer');
        setPhase('polling');
        hasSyncedRef.current = false;
        pollAttemptsRef.current = 0;

        pollIntervalRef.current = setInterval(async () => {
          pollAttemptsRef.current++;

          try {
            const { isConnected, connectedAccountId } = await checkStatus(session.jwt, toolkit);
            if (isConnected) {
              stopPolling();
              await persistConnection(provider, connectedAccountId);
              setPhase('connected');
              onConnected?.();
            }
          } catch {
            // Individual poll errors ignored — keep polling indefinitely
          }
        }, POLL_INTERVAL_MS);
      } else {
        await persistConnection(provider, data.connected_account_id || null);
        setPhase('connected');
        onConnected?.();
      }
    } catch (err) {
      console.error('[provider-connect] OAuth failed:', err);
      setErrorMessage('Failed to start connection');
      setPhase('idle');
    }
  }, [meta, checkStatus, persistConnection, stopPolling]);

  const cancel = useCallback(() => {
    stopPolling();
    setPhase('idle');
    setErrorMessage('');
  }, [stopPolling]);

  const retry = useCallback(() => {
    setPhase('idle');
    setErrorMessage('');
    hasSyncedRef.current = false;
  }, []);

  return { phase, errorMessage, connect, cancel, retry };
}
