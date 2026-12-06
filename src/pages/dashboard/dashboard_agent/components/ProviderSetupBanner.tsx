/**
 * ProviderSetupBanner — Inline OAuth setup prompt for disconnected providers
 *
 * Renders a premium glassmorphic gradient card within the agent chat
 * when a tool result signals that a provider is enabled but lacks
 * a valid OAuth connection.
 *
 * Signal format (embedded in tool result text):
 *   [needs_setup:true|provider_name:gmail|provider_id:xxx|display_name:Gmail]
 *
 * Features:
 * - Parses [needs_setup:...] metadata from tool result strings
 * - **Direct OAuth** — initiates connection from the chat (same flow as SetupTab)
 * - **Polling** — watches for OAuth completion with animated status
 * - **Timeout nudge** — after 2.5 min, nudges user to retry
 * - **Persistence** — saves connection to active_mcp on success
 * - Gradient border with animated shimmer
 * - Provider-aware accent colors
 */

import { useState, useEffect, useMemo, useCallback, useRef } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { Plug, AlertTriangle, CheckCircle2, Loader2, X, Clock, RefreshCw } from 'lucide-react';
import { cn } from '../../../../utils/cn';
import { fetchMcpProvider, toggleMcpEnabled, saveMcpParams, fetchUserMcpConfig } from '../../../../supabase/edge_mcp';
import { usePage } from '../../../../global/contexts/PageContext';
import type { EdgeMcpProvider } from '../../../../supabase/edge_mcp';

// ═══════════════════════════════════════════════════════════════
// TYPES
// ═══════════════════════════════════════════════════════════════

interface SetupMeta {
  providerName: string;
  providerId: string;
  displayName: string;
}

interface ProviderSetupBannerProps {
  /** Raw tool result text that may contain [needs_setup:...] metadata */
  resultText: string;
  /** Optional CSS class override */
  className?: string;
}

/** Internal lifecycle phase for the banner */
type BannerPhase = 'idle' | 'connecting' | 'polling' | 'connected' | 'timed_out';

// ═══════════════════════════════════════════════════════════════
// PARSER — extract [needs_setup:...] from tool result
// ═══════════════════════════════════════════════════════════════

const SETUP_REGEX = /\[needs_setup:true\|provider_name:([^|]+)\|provider_id:([^|]+)\|display_name:([^\]]+)\]/;

function parseSetupMeta(text: string): SetupMeta | null {
  const match = text.match(SETUP_REGEX);
  if (!match) return null;
  return {
    providerName: match[1],
    providerId: match[2],
    displayName: match[3],
  };
}

// ═══════════════════════════════════════════════════════════════
// PROVIDER ACCENT COLORS
// ═══════════════════════════════════════════════════════════════

const PROVIDER_ACCENTS: Record<string, { gradient: string; glow: string; text: string }> = {
  gmail:            { gradient: 'from-red-500/30 via-rose-500/20 to-orange-500/10',       glow: 'shadow-red-500/10',      text: 'text-red-300'     },
  googledocs:       { gradient: 'from-blue-500/30 via-indigo-500/20 to-sky-500/10',       glow: 'shadow-blue-500/10',     text: 'text-blue-300'    },
  googlesheets:     { gradient: 'from-emerald-500/30 via-green-500/20 to-teal-500/10',    glow: 'shadow-emerald-500/10',  text: 'text-emerald-300' },
  google_calendar:  { gradient: 'from-yellow-500/30 via-amber-500/20 to-orange-500/10',   glow: 'shadow-yellow-500/10',   text: 'text-yellow-300'  },
  googledrive:      { gradient: 'from-amber-500/30 via-yellow-500/20 to-orange-500/10',   glow: 'shadow-amber-500/10',    text: 'text-amber-300'   },
  shopify:          { gradient: 'from-emerald-500/30 via-green-500/20 to-lime-500/10',    glow: 'shadow-emerald-500/10',  text: 'text-emerald-300' },
  stripe:           { gradient: 'from-violet-500/30 via-purple-500/20 to-indigo-500/10',  glow: 'shadow-violet-500/10',   text: 'text-violet-300'  },
  paypal:           { gradient: 'from-blue-500/30 via-sky-500/20 to-cyan-500/10',         glow: 'shadow-blue-500/10',     text: 'text-blue-300'    },
  twilio:           { gradient: 'from-rose-500/30 via-red-500/20 to-pink-500/10',         glow: 'shadow-rose-500/10',     text: 'text-rose-300'    },
  slack:            { gradient: 'from-purple-500/30 via-violet-500/20 to-fuchsia-500/10', glow: 'shadow-purple-500/10',   text: 'text-purple-300'  },
  woocommerce:      { gradient: 'from-indigo-500/30 via-purple-500/20 to-violet-500/10',  glow: 'shadow-indigo-500/10',   text: 'text-indigo-300'  },
};

const DEFAULT_ACCENT = {
  gradient: 'from-cyan-500/30 via-blue-500/20 to-violet-500/10',
  glow: 'shadow-cyan-500/10',
  text: 'text-cyan-300',
};

function getAccent(providerName: string) {
  return PROVIDER_ACCENTS[providerName.toLowerCase()] ?? DEFAULT_ACCENT;
}

// ═══════════════════════════════════════════════════════════════
// POLLING CONSTANTS
// ═══════════════════════════════════════════════════════════════

const POLL_INTERVAL_MS = 5_000;
const MAX_POLL_ATTEMPTS = 30; // 30 × 5s = 2.5 minutes

// ═══════════════════════════════════════════════════════════════
// AUTH HELPERS
// ═══════════════════════════════════════════════════════════════

async function getSessionInfo(): Promise<{ jwt: string; profileId: string } | null> {
  const { supabase } = await import('../../../../supabase/core/client');
  if (!supabase) return null;
  const { data: { session } } = await supabase.auth.getSession();
  if (!session) return null;
  return { jwt: session.access_token, profileId: session.user.id };
}

// ═══════════════════════════════════════════════════════════════
// COMPONENT
// ═══════════════════════════════════════════════════════════════

export const ProviderSetupBanner = ({ resultText, className }: ProviderSetupBannerProps) => {
  const meta = useMemo(() => parseSetupMeta(resultText), [resultText]);
  const accent = useMemo(() => meta ? getAccent(meta.providerName) : DEFAULT_ACCENT, [meta]);
  const { selectedPageId } = usePage();

  const [phase, setPhase] = useState<BannerPhase>('idle');
  const [errorMessage, setErrorMessage] = useState('');

  // Polling refs (survive re-renders)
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

  /** Stop any active polling */
  const stopPolling = useCallback(() => {
    if (pollIntervalRef.current) {
      clearInterval(pollIntervalRef.current);
      pollIntervalRef.current = null;
    }
    pollAttemptsRef.current = 0;
  }, []);

  /** Check Composio connection status */
  const checkConnectionStatus = useCallback(async (jwt: string, toolkit: string) => {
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

  /** Persist connection to active_mcp (mirrors ComposioConnectSection logic) */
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
      console.log('[setup-banner] Connection persisted to active_mcp:', provider.tool_name);
    } catch (err) {
      console.error('[setup-banner] Failed to persist connection:', err);
    }
  }, []);

  /** Initiate OAuth flow — the main action */
  const handleConnect = useCallback(async () => {
    if (!meta) return;
    setPhase('connecting');
    setErrorMessage('');

    try {
      // 1. Get session
      const session = await getSessionInfo();
      if (!session) {
        setErrorMessage('Not authenticated — please sign in');
        setPhase('idle');
        return;
      }

      // 2. Fetch provider details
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

      // 3. Initiate OAuth via API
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

      // 4. Open OAuth window + start polling
      if (data.redirect_url) {
        window.open(data.redirect_url, '_blank', 'noopener,noreferrer');
        setPhase('polling');
        hasSyncedRef.current = false;
        pollAttemptsRef.current = 0;

        pollIntervalRef.current = setInterval(async () => {
          pollAttemptsRef.current++;

          // Timeout — 2.5 minutes elapsed
          if (pollAttemptsRef.current > MAX_POLL_ATTEMPTS) {
            stopPolling();
            setPhase('timed_out');
            return;
          }

          try {
            const { isConnected, connectedAccountId } = await checkConnectionStatus(session.jwt, toolkit);
            if (isConnected) {
              stopPolling();
              await persistConnection(provider, connectedAccountId);
              setPhase('connected');
            }
          } catch {
            // Ignore individual poll failures — keep trying
          }
        }, POLL_INTERVAL_MS);
      } else {
        // Direct connection (no redirect needed, e.g. API key)
        await persistConnection(provider, data.connected_account_id || null);
        setPhase('connected');
      }
    } catch (err) {
      console.error('[setup-banner] OAuth initiation failed:', err);
      setErrorMessage('Failed to start connection');
      setPhase('idle');
    }
  }, [meta, checkConnectionStatus, persistConnection, stopPolling]);

  /** Cancel polling — user clicked Cancel */
  const handleCancel = useCallback(() => {
    stopPolling();
    setPhase('idle');
    setErrorMessage('');
  }, [stopPolling]);

  /** Retry after timeout */
  const handleRetry = useCallback(() => {
    setPhase('idle');
    setErrorMessage('');
    hasSyncedRef.current = false;
  }, []);

  if (!meta) return null;

  return (
    <motion.div
      initial={{ opacity: 0, y: 12, scale: 0.96 }}
      animate={{ opacity: 1, y: 0, scale: 1 }}
      transition={{ duration: 0.4, ease: [0.22, 1, 0.36, 1], delay: 0.15 }}
      className={cn('w-full mt-2', className)}
    >
      <div
        className={cn(
          'relative overflow-hidden rounded-xl',
          'border border-white/[0.08]',
          'backdrop-blur-xl',
          `shadow-lg ${accent.glow}`,
        )}
      >
        {/* ── Gradient background ── */}
        <div
          className={cn(
            'absolute inset-0 bg-gradient-to-r opacity-60',
            accent.gradient,
          )}
        />

        {/* ── Animated shimmer overlay ── */}
        <div
          className="absolute inset-0 opacity-[0.07]"
          style={{
            background: 'linear-gradient(110deg, transparent 25%, rgba(255,255,255,0.4) 50%, transparent 75%)',
            backgroundSize: '250% 100%',
            animation: 'shimmer 3s ease-in-out infinite',
          }}
        />

        {/* ── Content — phase-aware ── */}
        <div className="relative z-10 px-4 py-3.5">
          <AnimatePresence mode="wait">
            {/* ─── IDLE: Show connect button ─── */}
            {phase === 'idle' && (
              <motion.div
                key="idle"
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={{ opacity: 0 }}
                className="flex items-center gap-3.5"
              >
                <BannerIcon icon={AlertTriangle} accentText={accent.text} />

                <div className="flex-1 min-w-0">
                  <p className="text-[12.5px] font-semibold text-zinc-100 leading-tight">
                    {meta.displayName} needs connection
                  </p>
                  <p className="text-[11px] text-zinc-400 mt-0.5 leading-snug">
                    {errorMessage || 'Click Connect to authorize via OAuth — it opens in a new tab.'}
                  </p>
                </div>

                <button
                  type="button"
                  onClick={handleConnect}
                  className={cn(
                    'flex-shrink-0 flex items-center gap-1.5',
                    'px-3.5 py-2 rounded-lg',
                    'text-[11.5px] font-semibold tracking-wide',
                    'bg-white/[0.1] border border-white/[0.12]',
                    'hover:bg-white/[0.18] hover:border-white/[0.2]',
                    'active:scale-[0.97]',
                    'transition-all duration-200',
                    accent.text,
                  )}
                >
                  <Plug className="w-3.5 h-3.5" />
                  Connect
                </button>
              </motion.div>
            )}

            {/* ─── CONNECTING: Loading spinner ─── */}
            {phase === 'connecting' && (
              <motion.div
                key="connecting"
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={{ opacity: 0 }}
                className="flex items-center gap-3.5"
              >
                <BannerIcon icon={Loader2} accentText={accent.text} spin />

                <div className="flex-1 min-w-0">
                  <p className="text-[12.5px] font-semibold text-zinc-100 leading-tight">
                    Opening {meta.displayName} authorization…
                  </p>
                  <p className="text-[11px] text-zinc-400 mt-0.5 leading-snug">
                    Preparing OAuth window — just a moment.
                  </p>
                </div>
              </motion.div>
            )}

            {/* ─── POLLING: Waiting for OAuth completion ─── */}
            {phase === 'polling' && (
              <motion.div
                key="polling"
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={{ opacity: 0 }}
                className="flex items-center gap-3.5"
              >
                <div className="relative flex-shrink-0">
                  <BannerIcon icon={Loader2} accentText={accent.text} spin />
                  {/* Pulse ring */}
                  <div className={cn(
                    'absolute inset-0 rounded-lg',
                    'animate-ping opacity-20',
                    'bg-white/10 border border-white/10',
                  )} />
                </div>

                <div className="flex-1 min-w-0">
                  <p className="text-[12.5px] font-semibold text-zinc-100 leading-tight">
                    Waiting for you to connect {meta.displayName}…
                  </p>
                  <p className="text-[11px] text-zinc-400 mt-0.5 leading-snug">
                    Complete the authorization in the tab that just opened. I'll detect it automatically.
                  </p>
                </div>

                <button
                  type="button"
                  onClick={handleCancel}
                  className={cn(
                    'flex-shrink-0 flex items-center gap-1.5',
                    'px-3 py-1.5 rounded-lg',
                    'text-[11px] font-medium',
                    'bg-white/[0.06] border border-white/[0.08]',
                    'hover:bg-white/[0.12] hover:border-white/[0.15]',
                    'text-zinc-400 hover:text-zinc-300',
                    'transition-all duration-200',
                  )}
                >
                  <X className="w-3 h-3" />
                  Cancel
                </button>
              </motion.div>
            )}

            {/* ─── CONNECTED: Success ─── */}
            {phase === 'connected' && (
              <motion.div
                key="connected"
                initial={{ opacity: 0, scale: 0.95 }}
                animate={{ opacity: 1, scale: 1 }}
                exit={{ opacity: 0 }}
                className="flex items-center gap-3.5"
              >
                <BannerIcon icon={CheckCircle2} accentText="text-emerald-400" />

                <div className="flex-1 min-w-0">
                  <p className="text-[12.5px] font-semibold text-emerald-200 leading-tight">
                    {meta.displayName} connected!
                  </p>
                  <p className="text-[11px] text-emerald-400/70 mt-0.5 leading-snug">
                    Ready to use — you can continue your request now.
                  </p>
                </div>
              </motion.div>
            )}

            {/* ─── TIMED OUT: Nudge to retry ─── */}
            {phase === 'timed_out' && (
              <motion.div
                key="timed_out"
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={{ opacity: 0 }}
                className="flex items-center gap-3.5"
              >
                <BannerIcon icon={Clock} accentText="text-amber-400" />

                <div className="flex-1 min-w-0">
                  <p className="text-[12.5px] font-semibold text-amber-200 leading-tight">
                    Connection timed out
                  </p>
                  <p className="text-[11px] text-amber-400/70 mt-0.5 leading-snug">
                    The OAuth window didn't complete within 2.5 minutes. Click Retry to try again.
                  </p>
                </div>

                <button
                  type="button"
                  onClick={handleRetry}
                  className={cn(
                    'flex-shrink-0 flex items-center gap-1.5',
                    'px-3.5 py-2 rounded-lg',
                    'text-[11.5px] font-semibold tracking-wide',
                    'bg-amber-500/10 border border-amber-500/20',
                    'hover:bg-amber-500/20 hover:border-amber-500/30',
                    'active:scale-[0.97]',
                    'text-amber-300',
                    'transition-all duration-200',
                  )}
                >
                  <RefreshCw className="w-3.5 h-3.5" />
                  Retry
                </button>
              </motion.div>
            )}
          </AnimatePresence>
        </div>
      </div>

      {/* ── Shimmer keyframes ── */}
      <style>{`
        @keyframes shimmer {
          0%   { background-position: 200% 0; }
          100% { background-position: -200% 0; }
        }
      `}</style>
    </motion.div>
  );
};

// ═══════════════════════════════════════════════════════════════
// SUB-COMPONENT — reusable icon wrapper
// ═══════════════════════════════════════════════════════════════

function BannerIcon({ icon: Icon, accentText, spin }: { icon: React.ComponentType<{ className?: string; strokeWidth?: number }>; accentText: string; spin?: boolean }) {
  return (
    <div
      className={cn(
        'flex-shrink-0 w-9 h-9 rounded-lg',
        'flex items-center justify-center',
        'bg-white/[0.08] border border-white/[0.1]',
        'ring-1 ring-inset ring-white/[0.05]',
      )}
    >
      <Icon className={cn('w-4 h-4', accentText, spin && 'animate-spin')} strokeWidth={2} />
    </div>
  );
}

// ═══════════════════════════════════════════════════════════════
// UTILITY — check if text contains setup signal
// ═══════════════════════════════════════════════════════════════

/** Quick check if result text has a needs_setup signal, avoids full parse */
export function hasSetupSignal(text: string | undefined | null): boolean {
  if (!text) return false;
  return text.includes('[needs_setup:true|');
}
