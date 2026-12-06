/**
 * ComposioConnectSection — Multi-auth connection panel for Composio providers.
 *
 * Supports:
 *   • OAuth2/OAuth1 — redirect-based flow with polling
 *   • API_KEY — credential input form for instant connections
 *   • Dual-mode — providers that support both (e.g. Notion, Stripe)
 *
 * Reads `auth_schemes` and `api_key_fields` from the provider config JSONB
 * to dynamically render the appropriate auth UI.
 */

import { useState, useEffect, useCallback, useRef } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { Link2, CheckCircle2, Loader2, X, Unlink, Key, Eye, EyeOff } from 'lucide-react';
import type { EdgeMcpProvider, McpUserConfig } from '../../../../../../supabase/edge_mcp';
import { toggleMcpEnabled, saveMcpParams, fetchUserMcpConfig } from '../../../../../../supabase/edge_mcp';

// ─── Types ──────────────────────────────────────────────────────────────────

export interface ComposioConnectSectionProps {
    mcpProvider: EdgeMcpProvider;
    authConfigId: string;
    profileId?: string;
    pageId: string;
    /** Fires after the connection is persisted to active_mcp so parents can refresh state */
    onConnectionChange?: (updatedConfig: McpUserConfig) => void;
}

type ConnectionStatus = 'loading' | 'connected' | 'not_connected' | 'error';
type AuthMode = 'oauth' | 'apikey';

/** Human-readable labels for common API key field names */
const FIELD_LABELS: Record<string, string> = {
    api_key: 'API Key',
    auth_token: 'Auth Token',
    waba_id: 'WABA ID',
    shop: 'Store Domain',
    subdomain: 'Store Subdomain',
    admin_api_access_token: 'Admin API Access Token',
    base_url: 'Base URL',
    'your-domain': 'Your Domain',
    generic_api_key: 'Admin API Access Token',
};

const FIELD_PLACEHOLDERS: Record<string, string> = {
    api_key: 'Enter your API key…',
    auth_token: 'Enter your auth token…',
    waba_id: 'e.g. 123456789012345',
    shop: 'e.g. my-store.myshopify.com',
    subdomain: 'e.g. my-store (from my-store.myshopify.com)',
    admin_api_access_token: 'shpat_xxxxxxxxxxxxx',
    generic_api_key: 'shpat_xxxxxxxxxxxxx',
    base_url: 'https://api.example.com',
    'your-domain': 'e.g. mycompany.atlassian.net',
};

// ─── Component ──────────────────────────────────────────────────────────────

export const ComposioConnectSection = ({
    mcpProvider,
    authConfigId,
    profileId,
    pageId,
    onConnectionChange,
}: ComposioConnectSectionProps) => {
    const [connectionStatus, setConnectionStatus] = useState<ConnectionStatus>('loading');
    const [isConnecting, setIsConnecting] = useState(false);
    const [isDisconnecting, setIsDisconnecting] = useState(false);
    const [errorMessage, setErrorMessage] = useState('');

    // API Key auth state
    const authSchemes: string[] = mcpProvider.config?.auth_schemes || ['OAUTH2'];
    const apiKeyFields: string[] = mcpProvider.config?.api_key_fields || [];
    // Expected input fields for OAuth — e.g. Shopify needs `subdomain` before redirect
    const expectedInputFields: Array<{ name: string; displayName?: string; description?: string; required?: boolean }> =
        mcpProvider.config?.expected_input_fields || [];
    const supportsOAuth = authSchemes.some(s => ['OAUTH2', 'OAUTH1', 'S2S_OAUTH2'].includes(s));
    const supportsApiKey = authSchemes.includes('API_KEY') && apiKeyFields.length > 0;
    const defaultMode: AuthMode = supportsOAuth ? 'oauth' : 'apikey';
    const [authMode, setAuthMode] = useState<AuthMode>(defaultMode);
    const [credentials, setCredentials] = useState<Record<string, string>>({});
    const [showSecrets, setShowSecrets] = useState<Record<string, boolean>>({});
    // Input fields required before OAuth redirect
    const [oauthInputs, setOauthInputs] = useState<Record<string, string>>({});

    // Ref to hold polling interval — survives re-renders, clearable on unmount
    const pollIntervalRef = useRef<ReturnType<typeof setInterval> | null>(null);
    const pollAttemptsRef = useRef(0);

    // Prevent double-persisting if we already synced this connection
    const hasSyncedRef = useRef(false);

    // Get the toolkit name from tool_prefix_filter (e.g. 'GOOGLEDOCS_' → 'googledocs')
    const toolkit = mcpProvider.config?.tool_prefix_filter?.replace(/_$/, '').toLowerCase() || mcpProvider.tool_name;

    /** Get the user's Supabase JWT for API auth */
    const getJwt = useCallback(async (): Promise<string | null> => {
        const { supabase } = await import('../../../../../../supabase/core/client');
        if (!supabase) return null;
        const { data: { session } } = await supabase.auth.getSession();
        return session?.access_token || null;
    }, []);

    /** Stop any active polling */
    const stopPolling = useCallback(() => {
        if (pollIntervalRef.current) {
            clearInterval(pollIntervalRef.current);
            pollIntervalRef.current = null;
        }
        pollAttemptsRef.current = 0;
        setIsConnecting(false);
    }, []);

    /**
     * Persist the Composio connection into user_agent_config.active_mcp.
     * This mirrors how every other MCP stores its state:
     *   { mcp_id, enabled: true, params: { connected_account_id }, scope }
     */
    const persistConnection = useCallback(async (connectedAccountId: string | null) => {
        // Guard: only sync once per connection lifecycle
        if (hasSyncedRef.current) return;
        hasSyncedRef.current = true;

        try {
            // 1. Enable the MCP in active_mcp (creates entry if missing)
            await toggleMcpEnabled(mcpProvider.id, true, pageId, mcpProvider.tool_name);

            // 2. Store connection metadata in params (connected_account_id + any existing params)
            const existingConfig = await fetchUserMcpConfig(pageId);
            const existingEntry = existingConfig?.active_mcp?.find(m => m.mcp_id === mcpProvider.id);
            const existingParams = existingEntry?.params ?? {};

            const updatedParams: Record<string, string> = {
                ...existingParams,
                ...(connectedAccountId && { connected_account_id: connectedAccountId }),
            };

            const finalConfig = await saveMcpParams(mcpProvider.id, updatedParams, pageId, undefined, mcpProvider.tool_name);

            // 3. Notify parent to refresh its state
            onConnectionChange?.(finalConfig);

            console.log('[composio] Connection persisted to active_mcp:', mcpProvider.tool_name);
        } catch (err) {
            console.error('[composio] Failed to persist connection to active_mcp:', err);
            // Don't block the UI — the connection badge still shows green
        }
    }, [mcpProvider.id, mcpProvider.tool_name, onConnectionChange]);

    /**
     * Check connection status — returns boolean so callers can act on it
     * without waiting for React state to flush.
     */
    const checkStatus = useCallback(async (): Promise<{ isConnected: boolean; connectedAccountId: string | null }> => {
        if (!profileId) {
            setConnectionStatus('not_connected');
            return { isConnected: false, connectedAccountId: null };
        }

        try {
            const jwt = await getJwt();
            if (!jwt) {
                setConnectionStatus('not_connected');
                return { isConnected: false, connectedAccountId: null };
            }

            const res = await fetch(
                `/api/utils?action=composio-status&toolkit=${encodeURIComponent(toolkit)}`,
                { headers: { 'Authorization': `Bearer ${jwt}` } }
            );

            if (!res.ok) {
                const errData = await res.json().catch(() => ({}));
                console.error('[composio] Status check HTTP error:', res.status, errData);
                setConnectionStatus('not_connected');
                return { isConnected: false, connectedAccountId: null };
            }

            const data = await res.json();
            const isConnected = !!data.connected;
            const connectedAccountId = data.connected_account_id || null;
            
            setConnectionStatus(isConnected ? 'connected' : 'not_connected');

            return { isConnected, connectedAccountId };
        } catch (err) {
            console.error('[composio] Status check failed:', err);
            setConnectionStatus('not_connected');
            return { isConnected: false, connectedAccountId: null };
        }
    }, [profileId, toolkit, getJwt]);

    // Initial status check on mount (does NOT auto-persist)
    useEffect(() => {
        checkStatus();
    }, [checkStatus]);

    // Cleanup: stop polling when component unmounts
    useEffect(() => {
        return () => {
            if (pollIntervalRef.current) {
                clearInterval(pollIntervalRef.current);
                pollIntervalRef.current = null;
            }
        };
    }, []);

    /** Cancel the OAuth flow — user clicked Cancel */
    const handleCancel = () => {
        stopPolling();
        setConnectionStatus('not_connected');
        setErrorMessage('');
    };

    /** Start polling for connection completion */
    const startPolling = useCallback(() => {
        // Clear any existing poll first
        stopPolling();
        setIsConnecting(true);
        pollAttemptsRef.current = 0;
        // Reset sync guard so a new connection attempt can persist
        hasSyncedRef.current = false;

        const MAX_ATTEMPTS = 24; // 2 minutes at 5s intervals
        const POLL_INTERVAL_MS = 5_000;

        pollIntervalRef.current = setInterval(async () => {
            pollAttemptsRef.current++;

            // Timeout — give up after max attempts
            if (pollAttemptsRef.current > MAX_ATTEMPTS) {
                stopPolling();
                setErrorMessage('OAuth timed out — please try again');
                return;
            }

            try {
                const { isConnected, connectedAccountId } = await checkStatus();
                if (isConnected) {
                    stopPolling();
                    // Explicitly persist since we were actively polling for a new connection
                    await persistConnection(connectedAccountId);
                }
            } catch {
                // Ignore individual poll failures, keep trying
            }
        }, POLL_INTERVAL_MS);
    }, [checkStatus, persistConnection]);

    /** Initiate OAuth flow */
    const initiateOAuthConnection = async () => {
        if (!profileId) {
            setErrorMessage('Profile ID not available');
            return;
        }

        // Validate expected input fields (e.g. subdomain for Shopify)
        const requiredFields = expectedInputFields.filter(f => f.required !== false);
        const missingFields = requiredFields.filter(f => !oauthInputs[f.name]?.trim());
        if (missingFields.length > 0) {
            setErrorMessage(`Please fill in: ${missingFields.map(f => f.displayName || f.name).join(', ')}`);
            return;
        }

        setIsConnecting(true);
        setErrorMessage('');

        try {
            const jwt = await getJwt();
            if (!jwt) {
                setErrorMessage('Not authenticated — please sign in');
                setIsConnecting(false);
                return;
            }

            const callbackUrl = `${window.location.origin}/dashboard/tools?connected=${mcpProvider.tool_name}`;

            // Build connection data from expected input fields (e.g. { subdomain: 'my-store' })
            const connectionData: Record<string, string> = {};
            for (const field of expectedInputFields) {
                const val = oauthInputs[field.name]?.trim();
                if (val) connectionData[field.name] = val;
            }

            const res = await fetch('/api/utils?action=composio-connect', {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json',
                    'Authorization': `Bearer ${jwt}`,
                },
                body: JSON.stringify({
                    auth_config_id: authConfigId,
                    callback_url: callbackUrl,
                    toolkit,
                    // Pass expected fields (e.g. subdomain) for OAuth providers that need them
                    ...(Object.keys(connectionData).length > 0 && { connection_data: connectionData }),
                }),
            });

            const data = await res.json();

            if (!res.ok) {
                setErrorMessage(data.details || data.error || 'Failed to initiate connection');
                setIsConnecting(false);
                return;
            }

            if (data.redirect_url) {
                window.open(data.redirect_url, '_blank', 'noopener,noreferrer');
                startPolling();
            } else {
                setConnectionStatus('connected');
                setIsConnecting(false);
                await persistConnection(data.connected_account_id || null);
            }
        } catch (err) {
            console.error('[composio] Connection error:', err);
            setErrorMessage('Failed to start connection');
            setIsConnecting(false);
        }
    };

    /** Submit API key credentials */
    const initiateApiKeyConnection = async () => {
        if (!profileId) {
            setErrorMessage('Profile ID not available');
            return;
        }

        // Validate all fields are filled
        const missingFields = apiKeyFields.filter(f => !credentials[f]?.trim());
        if (missingFields.length > 0) {
            setErrorMessage(`Missing: ${missingFields.map(f => FIELD_LABELS[f] || f).join(', ')}`);
            return;
        }

        setIsConnecting(true);
        setErrorMessage('');

        try {
            const jwt = await getJwt();
            if (!jwt) {
                setErrorMessage('Not authenticated — please sign in');
                setIsConnecting(false);
                return;
            }

            const res = await fetch('/api/utils?action=composio-connect', {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json',
                    'Authorization': `Bearer ${jwt}`,
                },
                body: JSON.stringify({
                    auth_config_id: authConfigId,
                    toolkit,
                    auth_scheme: 'API_KEY',
                    credentials,
                }),
            });

            const data = await res.json();

            if (!res.ok) {
                setErrorMessage(data.details || data.error || 'Failed to connect with API key');
                setIsConnecting(false);
                return;
            }

            // API_KEY connections are instant — no redirect needed
            setConnectionStatus('connected');
            setIsConnecting(false);
            await persistConnection(data.connected_account_id || null);
        } catch (err) {
            console.error('[composio] API key connection error:', err);
            setErrorMessage('Failed to connect');
            setIsConnecting(false);
        }
    };

    /** Disconnect OAuth account + remove from active_mcp */
    const handleDisconnect = async () => {
        if (isDisconnecting) return;
        setIsDisconnecting(true);
        setErrorMessage('');
        console.log('[composio] Starting disconnect for:', mcpProvider.tool_name);

        try {
            const jwt = await getJwt();
            if (!jwt) {
                console.error('[composio] No JWT — user not authenticated');
                setErrorMessage('Not authenticated');
                setIsDisconnecting(false);
                return;
            }

            // 1. Try to revoke on Composio side (non-blocking — still disconnect locally if this fails)
            let composioRevoked = false;
            try {
                console.log('[composio] Revoking OAuth on Composio API...');
                const res = await fetch(
                    `/api/utils?action=composio-disconnect&toolkit=${encodeURIComponent(toolkit)}`,
                    {
                        method: 'DELETE',
                        headers: { 'Authorization': `Bearer ${jwt}` },
                    }
                );
                const resData = await res.json().catch(() => ({}));
                console.log('[composio] Revoke response:', res.status, resData);
                composioRevoked = res.ok;
            } catch (revokeErr) {
                console.warn('[composio] Composio revoke failed (proceeding with local disconnect):', revokeErr);
            }

            // 2. Always disable in active_mcp and remove the connected account ID
            console.log('[composio] Disabling in active_mcp and clearing account ID...');
            
            // First fetch existing params so we don't wipe out other tool settings
            const existingConfig = await fetchUserMcpConfig(pageId);
            const existingEntry = existingConfig?.active_mcp?.find(m => m.mcp_id === mcpProvider.id);
            const newParams = { ...(existingEntry?.params || {}) };
            delete newParams.connected_account_id;
            
            // Save params (without connected_account_id) and then toggle enabled to false
            await saveMcpParams(mcpProvider.id, newParams, pageId, undefined, mcpProvider.tool_name);
            const updatedConfig = await toggleMcpEnabled(mcpProvider.id, false, pageId, mcpProvider.tool_name);
            
            console.log('[composio] active_mcp updated — enabled: false, account ID removed');
            onConnectionChange?.(updatedConfig);

            // 3. Reset local state
            setConnectionStatus('not_connected');
            hasSyncedRef.current = false; // Allow re-sync on next connect
            console.log('[composio] ✅ Disconnected:', mcpProvider.tool_name, composioRevoked ? '(Composio revoked)' : '(local only — Composio API unavailable)');
        } catch (err) {
            console.error('[composio] Disconnect error:', err);
            setErrorMessage('Failed to disconnect');
        } finally {
            setIsDisconnecting(false);
        }
    };

    const displayName = mcpProvider.display_name || toolkit;

    return (
        <div className="space-y-4">
            {/* Auth Mode Switcher — only show if provider supports both */}
            {supportsOAuth && supportsApiKey && connectionStatus !== 'connected' && !isConnecting && connectionStatus !== 'loading' && (
                <div className="flex items-center gap-1 p-1 rounded-xl bg-white/[0.02] border border-white/[0.06]">
                    <button
                        onClick={() => { setAuthMode('oauth'); setErrorMessage(''); }}
                        className={`flex-1 flex items-center justify-center gap-2 px-4 py-2.5 rounded-lg text-xs font-black uppercase tracking-widest transition-all duration-200 ${
                            authMode === 'oauth'
                                ? 'bg-blue-500/10 border border-blue-500/20 text-blue-400'
                                : 'text-neutral-500 hover:text-neutral-300'
                        }`}
                    >
                        <Link2 className="w-3.5 h-3.5" />
                        OAuth
                    </button>
                    <button
                        onClick={() => { setAuthMode('apikey'); setErrorMessage(''); }}
                        className={`flex-1 flex items-center justify-center gap-2 px-4 py-2.5 rounded-lg text-xs font-black uppercase tracking-widest transition-all duration-200 ${
                            authMode === 'apikey'
                                ? 'bg-amber-500/10 border border-amber-500/20 text-amber-400'
                                : 'text-neutral-500 hover:text-neutral-300'
                        }`}
                    >
                        <Key className="w-3.5 h-3.5" />
                        API Key
                    </button>
                </div>
            )}

            {/* Connection Status Card */}
            <motion.div
                initial={{ opacity: 0, y: 8 }}
                animate={{ opacity: 1, y: 0 }}
                className="p-5 rounded-2xl border border-white/[0.06] bg-white/[0.02]"
            >
                <div className="flex items-center justify-between mb-4">
                    <div className="flex items-center gap-3">
                        <div className={`w-2.5 h-2.5 rounded-full ${
                            connectionStatus === 'connected'
                                ? 'bg-green-400 shadow-[0_0_8px_rgba(74,222,128,0.4)]'
                                : connectionStatus === 'loading'
                                    ? 'bg-amber-400 animate-pulse'
                                    : 'bg-neutral-600'
                        }`} />
                        <span className="text-xs font-black uppercase tracking-widest text-white">
                            {displayName} Account
                        </span>
                    </div>

                    {connectionStatus === 'connected' && (
                        <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-green-500/10 border border-green-500/20 text-[10px] font-black uppercase tracking-widest text-green-400">
                            <CheckCircle2 className="w-3 h-3" />
                            Connected
                        </span>
                    )}

                    {connectionStatus === 'loading' && !isConnecting && (
                        <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-amber-500/10 border border-amber-500/20 text-[10px] font-black uppercase tracking-widest text-amber-400">
                            <Loader2 className="w-3 h-3 animate-spin" />
                            Checking...
                        </span>
                    )}
                </div>

                {connectionStatus === 'connected' ? (
                    <div className="space-y-3">
                        <p className="text-xs text-neutral-500 leading-relaxed">
                            Your {displayName} account is connected. Tools are ready to use.
                        </p>
                        <button
                            onClick={handleDisconnect}
                            disabled={isDisconnecting}
                            className="w-full group relative overflow-hidden rounded-xl px-6 py-3 border border-red-500/10 hover:border-red-500/30 bg-red-500/[0.03] hover:bg-red-500/[0.08] transition-all duration-300 disabled:opacity-50 disabled:cursor-not-allowed"
                        >
                            <div className="relative flex items-center justify-center gap-2.5">
                                {isDisconnecting ? (
                                    <Loader2 className="w-4 h-4 text-red-400 animate-spin" />
                                ) : (
                                    <Unlink className="w-4 h-4 text-red-400/60 group-hover:text-red-400 transition-colors" />
                                )}
                                <span className="text-xs font-black uppercase tracking-widest text-red-400/60 group-hover:text-red-400 transition-colors">
                                    {isDisconnecting ? 'Disconnecting...' : 'Disconnect Account'}
                                </span>
                            </div>
                        </button>
                    </div>
                ) : isConnecting && authMode === 'oauth' ? (
                    /* ── Waiting for OAuth — show cancel button ── */
                    <div className="space-y-3">
                        <p className="text-xs text-neutral-500 leading-relaxed">
                            Complete the {displayName} sign-in in the new tab. This page will update automatically.
                        </p>

                        <div className="flex items-center gap-2">
                            <div className="flex-1 flex items-center justify-center gap-2 px-4 py-3 rounded-xl bg-white/[0.02] border border-white/[0.06]">
                                <Loader2 className="w-4 h-4 text-amber-400 animate-spin" />
                                <span className="text-xs font-bold uppercase tracking-widest text-neutral-400">
                                    Waiting for OAuth...
                                </span>
                            </div>
                            <button
                                onClick={handleCancel}
                                className="group flex-shrink-0 p-3 rounded-xl border border-white/[0.06] bg-white/[0.02] text-neutral-500 hover:text-red-400 hover:border-red-500/20 hover:bg-red-500/[0.04] transition-all relative"
                            >
                                <X className="w-4 h-4" />
                                <span className="kb-tooltip kb-tooltip-bottom">Cancel</span>
                            </button>
                        </div>

                        {errorMessage && (
                            <p className="text-[11px] text-red-400 font-medium text-center">
                                {errorMessage}
                            </p>
                        )}
                    </div>
                ) : connectionStatus !== 'loading' ? (
                    <AnimatePresence mode="wait">
                        {authMode === 'oauth' ? (
                            /* ── OAuth Connect Button (with optional input fields) ── */
                            <motion.div
                                key="oauth"
                                initial={{ opacity: 0, x: -10 }}
                                animate={{ opacity: 1, x: 0 }}
                                exit={{ opacity: 0, x: 10 }}
                                className="space-y-3"
                            >
                                <p className="text-xs text-neutral-500 leading-relaxed">
                                    Connect your {displayName} account to enable its tools.{expectedInputFields.length > 0
                                        ? ' Fill in the details below, then click Connect.'
                                        : ' You\'ll be redirected to the OAuth consent page.'}
                                </p>

                                {/* Expected input fields — e.g. Shopify store subdomain */}
                                {expectedInputFields.length > 0 && (
                                    <div className="space-y-3">
                                        {expectedInputFields.map(field => (
                                            <div key={field.name} className="space-y-1.5">
                                                <label className="text-xs font-semibold text-neutral-300 flex items-center gap-1.5">
                                                    <Link2 className="w-3 h-3 text-blue-400/60" />
                                                    {field.displayName || FIELD_LABELS[field.name] || field.name}
                                                    {field.required !== false && <span className="text-red-400/60">*</span>}
                                                </label>
                                                {field.description && (
                                                    <p className="text-[10px] text-neutral-600 leading-relaxed">{field.description}</p>
                                                )}
                                                <input
                                                    type="text"
                                                    value={oauthInputs[field.name] || ''}
                                                    onChange={e => setOauthInputs(prev => ({ ...prev, [field.name]: e.target.value }))}
                                                    placeholder={FIELD_PLACEHOLDERS[field.name] || `Enter ${field.displayName || field.name}…`}
                                                    className="w-full px-4 py-3 rounded-xl bg-white/[0.03] border border-white/[0.08] hover:border-white/[0.15] focus:border-blue-500/30 focus:bg-white/[0.05] text-sm text-white placeholder-neutral-600 outline-none transition-all duration-200"
                                                    autoComplete="off"
                                                    spellCheck={false}
                                                />
                                            </div>
                                        ))}
                                    </div>
                                )}

                                <button
                                    onClick={initiateOAuthConnection}
                                    disabled={isConnecting}
                                    className="w-full group relative overflow-hidden rounded-xl px-6 py-3.5 border border-white/10 hover:border-white/20 bg-gradient-to-r from-white/[0.04] to-white/[0.02] hover:from-white/[0.08] hover:to-white/[0.04] transition-all duration-300 disabled:opacity-50 disabled:cursor-not-allowed"
                                >
                                    <div className="absolute inset-0 bg-gradient-to-r from-blue-500/[0.05] to-purple-500/[0.05] opacity-0 group-hover:opacity-100 transition-opacity duration-300" />
                                    <div className="relative flex items-center justify-center gap-2.5">
                                        <Link2 className="w-4 h-4 text-neutral-400 group-hover:text-white transition-colors" />
                                        <span className="text-xs font-black uppercase tracking-widest text-neutral-300 group-hover:text-white transition-colors">
                                            Connect {displayName}
                                        </span>
                                    </div>
                                </button>

                                {errorMessage && (
                                    <p className="text-[11px] text-red-400 font-medium mt-2 text-center">
                                        {errorMessage}
                                    </p>
                                )}
                            </motion.div>
                        ) : (
                            /* ── API Key Input Form ── */
                            <motion.div
                                key="apikey"
                                initial={{ opacity: 0, x: 10 }}
                                animate={{ opacity: 1, x: 0 }}
                                exit={{ opacity: 0, x: -10 }}
                                className="space-y-4"
                            >
                                <p className="text-xs text-neutral-500 leading-relaxed">
                                    Enter your {displayName} API credentials below. The connection will be established instantly.
                                </p>

                                {/* Credential Fields */}
                                <div className="space-y-3">
                                    {apiKeyFields.map(field => {
                                        const isSecret = field.includes('key') || field.includes('token') || field.includes('secret');
                                        const fieldVisible = showSecrets[field] || !isSecret;

                                        return (
                                            <div key={field} className="space-y-1.5">
                                                <label className="text-xs font-semibold text-neutral-300 flex items-center gap-1.5">
                                                    <Key className="w-3 h-3 text-amber-400/60" />
                                                    {FIELD_LABELS[field] || field}
                                                </label>
                                                <div className="relative">
                                                    <input
                                                        type={fieldVisible ? 'text' : 'password'}
                                                        value={credentials[field] || ''}
                                                        onChange={e => setCredentials(prev => ({ ...prev, [field]: e.target.value }))}
                                                        placeholder={FIELD_PLACEHOLDERS[field] || `Enter ${field}…`}
                                                        className="w-full px-4 py-3 pr-10 rounded-xl bg-white/[0.03] border border-white/[0.08] hover:border-white/[0.15] focus:border-amber-500/30 focus:bg-white/[0.05] text-sm text-white placeholder-neutral-600 outline-none transition-all duration-200"
                                                        autoComplete="off"
                                                        spellCheck={false}
                                                    />
                                                    {isSecret && (
                                                        <button
                                                            type="button"
                                                            onClick={() => setShowSecrets(prev => ({ ...prev, [field]: !prev[field] }))}
                                                            className="absolute right-3 top-1/2 -translate-y-1/2 text-neutral-500 hover:text-neutral-300 transition-colors"
                                                            tabIndex={-1}
                                                        >
                                                            {fieldVisible ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                                                        </button>
                                                    )}
                                                </div>
                                            </div>
                                        );
                                    })}
                                </div>

                                {/* Submit Button */}
                                <button
                                    onClick={initiateApiKeyConnection}
                                    disabled={isConnecting || apiKeyFields.some(f => !credentials[f]?.trim())}
                                    className="w-full group relative overflow-hidden rounded-xl px-6 py-3.5 border border-white/10 hover:border-amber-500/30 bg-gradient-to-r from-amber-500/[0.06] to-orange-500/[0.04] hover:from-amber-500/[0.12] hover:to-orange-500/[0.08] transition-all duration-300 disabled:opacity-40 disabled:cursor-not-allowed"
                                >
                                    <div className="relative flex items-center justify-center gap-2.5">
                                        {isConnecting ? (
                                            <Loader2 className="w-4 h-4 text-amber-400 animate-spin" />
                                        ) : (
                                            <Key className="w-4 h-4 text-amber-400/70 group-hover:text-amber-400 transition-colors" />
                                        )}
                                        <span className="text-xs font-black uppercase tracking-widest text-amber-300/80 group-hover:text-amber-300 transition-colors">
                                            {isConnecting ? 'Connecting...' : `Connect with API Key`}
                                        </span>
                                    </div>
                                </button>

                                {errorMessage && (
                                    <p className="text-[11px] text-red-400 font-medium mt-2 text-center">
                                        {errorMessage}
                                    </p>
                                )}
                            </motion.div>
                        )}
                    </AnimatePresence>
                ) : null}
            </motion.div>

            {/* Info callout */}
            <div className="px-4 py-3 rounded-xl bg-blue-500/[0.04] border border-blue-500/10">
                <p className="text-[11px] text-blue-400/80 font-medium leading-relaxed">
                    {authMode === 'apikey' ? (
                        <><strong className="text-amber-400">🔑 API Key Auth</strong> — Your credentials are encrypted and sent directly to {displayName}. We never store them in plain text.</>
                    ) : (
                        <><strong className="text-blue-400">🔒 Secure OAuth</strong> — Your credentials are handled securely through OAuth. We never store your password.</>
                    )}
                </p>
            </div>
        </div>
    );
};
