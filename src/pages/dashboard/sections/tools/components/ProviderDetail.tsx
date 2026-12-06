import { useState, useEffect, useCallback, useRef, useMemo } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { motion, AnimatePresence } from 'framer-motion';
import CrystalLoader from '../../../../../global/components/ui/CrystalLoader';
import { ArrowLeft, AlertCircle } from 'lucide-react';
import { cn } from '../../../../../utils/cn';
import { Toggle } from '../../../../../global/components/ui';
import { useUnsavedChanges } from '../../../../../global/contexts/UnsavedChangesContext';
import { usePage } from '../../../../../global/contexts/PageContext';
import {
    fetchMcpProviderByName,
    fetchUserMcpConfig,
    toggleMcpEnabled,
    saveMcpParams,
    getMcpParams,
    getMcpScope,
    saveDisabledTools,
    getDisabledTools,
    getToolSecurityOverrides,
    saveSecurityOverrides,
    cacheProviderTools,
    type EdgeMcpProvider,
    type McpTool,
    type McpUserConfig,
} from '../../../../../supabase/edge_mcp';
import { getMeta } from '../features/mcp-config';
import { useConnectionHealth } from '../hooks/useConnectionHealth';
import { usePlanLimits } from '../../../../../services/billing/hooks/usePlanLimits';
import { useToast } from '../../../../../global/contexts/ToastContext';
import { countToolsIfProviderEnabled, countProviderTools, countEnabledTools, getAutoDisabledTools, getToolNamesForProvider } from '../../../../../supabase/edge_mcp_tool_count';

// ─── Sub-components (from provider-detail folder) ───────────────────────────
import { TABS, type TabId } from './provider-detail';
import OverviewTab from './provider-detail/OverviewTab';
import ToolsTab from './provider-detail/ToolsTab';
import SetupTab from './provider-detail/SetupTab';

// ─── Main Component ─────────────────────────────────────────────────────────

const ProviderDetail = () => {
    const { provider } = useParams<{ provider: string }>();
    const navigate = useNavigate();
    const { setUnsavedChanges, clearAll } = useUnsavedChanges();
    const { selectedPageId } = usePage();
    const { canEnableTool, canEnableProviderWithTools, maxTools, planName } = usePlanLimits();
    const { warning: toastWarning } = useToast();

    // ── State ──
    const [mcpProvider, setMcpProvider] = useState<EdgeMcpProvider | null>(null);
    const [allProviders, setAllProviders] = useState<EdgeMcpProvider[]>([]);
    const [userConfig, setUserConfig] = useState<McpUserConfig | null>(null);
    const [isLoading, setIsLoading] = useState(true);
    const [error, setError] = useState<string | null>(null);
    const [activeTab, setActiveTab] = useState<TabId>('overview');
    const [isAddingServer, setIsAddingServer] = useState(false);
    const [profileId, setProfileId] = useState<string | undefined>();

    // ── Toggle draft state (deferred save — like protocols) ──
    const [draftEnabled, setDraftEnabled] = useState<boolean | null>(null);

    // ── Params editor state ──
    const [savedParams, setSavedParams] = useState<Record<string, string>>({});
    const [draftParams, setDraftParams] = useState<Record<string, string>>({});

    // ── Scope state ──
    const [savedScope, setSavedScope] = useState<'all' | 'dashboard_agent' | 'outside_agent'>('all');
    const [draftScope, setDraftScope] = useState<'all' | 'dashboard_agent' | 'outside_agent'>('all');

    // ── SSE tool discovery state ──
    const [sseDiscoveredTools, setSseDiscoveredTools] = useState<McpTool[]>([]);
    const [isDiscoveringTools, setIsDiscoveringTools] = useState(false);

    // ── Per-tool disabled state — draft (deferred save, like provider toggle) ──
    const [savedDisabledTools, setSavedDisabledTools] = useState<Set<string>>(new Set());
    const [disabledTools, setDisabledTools]           = useState<Set<string>>(new Set());

    // ── Per-tool security override state — draft (deferred save) ──
    const [savedSecurityOverrides, setSavedSecurityOverrides] = useState<Record<string, 'public' | 'requires_approval'>>({});
    const [draftSecurityOverrides, setDraftSecurityOverrides] = useState<Record<string, 'public' | 'requires_approval'>>({});

    const meta = getMeta(provider || '');
    const staticTools = mcpProvider?.config?.tools ?? [];
    const isSSE = mcpProvider?.config?.transport === 'sse';

    // For SSE providers, use live-discovered tools; for REST, use static config tools
    const tools = useMemo(() => {
        if (isSSE && sseDiscoveredTools.length > 0) return sseDiscoveredTools;
        return staticTools;
    }, [isSSE, sseDiscoveredTools, staticTools]);

    // ── Health check ──
    const { state: healthState, runHealthCheck, reset: resetHealth } = useConnectionHealth();

    // ── Dynamic server key rename handler ──
    const handleDynamicUpdate = (oldKey: string, newKey: string, newValue: string) => {
        setDraftParams(prev => {
            const next = { ...prev };
            const orderedNext: Record<string, string> = {};

            const secSuffix = meta.dynamicSecondaryKeySuffix;
            const primarySuffix = meta.dynamicKeySuffix || '_SSE_URL';
            let oldSecKey: string | undefined;
            let newSecKey: string | undefined;

            if (secSuffix && oldKey !== newKey) {
                const base = oldKey.replace(new RegExp(`${primarySuffix.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}$`), '');
                const newBase = newKey.replace(new RegExp(`${primarySuffix.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}$`), '');
                oldSecKey = `${base}${secSuffix}`;
                newSecKey = `${newBase}${secSuffix}`;
            }

            for (const key of Object.keys(prev)) {
                if (key === oldKey) {
                    orderedNext[newKey] = newValue;
                } else if (oldSecKey && key === oldSecKey && newSecKey) {
                    orderedNext[newSecKey] = next[key];
                } else {
                    orderedNext[key] = next[key];
                }
            }
            return orderedNext;
        });
    };

    // ── Load data ──
    useEffect(() => {
        const loadData = async () => {
            setIsLoading(true);
            setError(null);
            try {
                const [providerData, configData, allProvidersData] = await Promise.all([
                    fetchMcpProviderByName(provider || ''),
                    selectedPageId ? fetchUserMcpConfig(selectedPageId) : Promise.resolve(null),
                    (async () => {
                        const { supabase: sb } = await import('../../../../../supabase/core/client');
                        const { data } = await (sb as any).from('edge_mcp').select('*');
                        return (data ?? []) as EdgeMcpProvider[];
                    })(),
                ]);
                setMcpProvider(providerData);
                setUserConfig(configData);
                setAllProviders(allProvidersData);

                // Load profileId for Composio connection
                const { supabase: sbClient } = await import('../../../../../supabase/core/client');
                const { data: { user } } = await sbClient.auth.getUser();
                if (user) setProfileId(user.id);

                // Seed params: start with declared keys, then overlay ALL saved values
                const initial: Record<string, string> = {};
                meta.paramKeys.forEach(k => { initial[k] = ''; });
                initial['custom_rules'] = '';

                if (providerData && configData) {
                    const existing = getMcpParams(configData, providerData.id);
                    Object.keys(initial).forEach(k => {
                        if (existing[k]) initial[k] = existing[k];
                    });
                    Object.entries(existing).forEach(([k, v]) => {
                        if (!(k in initial)) initial[k] = v;
                    });
                }

                if (configData && providerData) {
                    const userScope = getMcpScope(configData, providerData.id);
                    setSavedScope(userScope || 'all');
                    setDraftScope(userScope || 'all');
                    const dt = getDisabledTools(configData, providerData.id);
                    setSavedDisabledTools(dt);
                    setDisabledTools(dt);
                }

                if (configData && providerData) {
                    const so = getToolSecurityOverrides(configData, providerData.id);
                    setSavedSecurityOverrides(so);
                    setDraftSecurityOverrides(so);
                }

                setSavedParams(initial);
                setDraftParams(initial);
            } catch (err) {
                setError(err instanceof Error ? err.message : 'Failed to load provider data');
            } finally {
                setIsLoading(false);
            }
        };
        loadData();
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [provider]);

    // ── Derived (must be before SSE discovery which depends on isEnabled) ──
    const serverEnabled = userConfig?.active_mcp?.some(
        m => m.mcp_id === mcpProvider?.id && m.enabled
    ) ?? false;
    const isEnabled = draftEnabled ?? serverEnabled;
    const isDirtyToggle = draftEnabled !== null && draftEnabled !== serverEnabled;

    const isDirtyParams = JSON.stringify(draftParams) !== JSON.stringify(savedParams);
    const isDirtyScope = draftScope !== savedScope;
    const isDirtyTools = (() => {
        if (disabledTools.size !== savedDisabledTools.size) return true;
        for (const t of disabledTools) if (!savedDisabledTools.has(t)) return true;
        return false;
    })();
    const isDirtyOverrides = JSON.stringify(draftSecurityOverrides) !== JSON.stringify(savedSecurityOverrides);
    const isDirty = isDirtyParams || isDirtyToggle || isDirtyScope || isDirtyTools || isDirtyOverrides;

    // ── Built-in provider IDs (excluded from tool counts) ──
    const builtInIds = useMemo(
        () => new Set(allProviders.filter(p => p.built_in).map(p => p.id)),
        [allProviders],
    );

    // ── SSE tool discovery function ──
    const discoverSseTools = useCallback(async () => {
        if (!mcpProvider || mcpProvider.config?.transport !== 'sse') return;

        setIsDiscoveringTools(true);
        try {
            const { data: sessionData } = await (await import('../../../../../supabase/core/client')).supabase.auth.getSession();
            const jwt = sessionData?.session?.access_token;
            if (!jwt) return;

            let discovered: McpTool[] = [];

            const res = await fetch('/api/utils?action=mcp-list', {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json',
                    'Authorization': `Bearer ${jwt}`,
                },
                body: JSON.stringify({ provider_name: mcpProvider.tool_name }),
            });

            if (res.ok) {
                const data = await res.json();
                const allTools: Array<{ name: string; description?: string }> = data?.result?.tools || [];
                discovered = allTools.map(t => ({
                    name: t.name,
                    description: t.description || t.name,
                    security_level: /create|delete|update|move|respond/i.test(t.name) ? 'requires_approval' as const : 'public' as const,
                }));
            }

            if (discovered.length > 0) {
                setSseDiscoveredTools(discovered);
                // Cache tool names so the DB trigger can auto-disable individual tools
                cacheProviderTools(mcpProvider.tool_name, discovered);
            }
        } catch (err) {
            console.error('[ProviderDetail] SSE tool discovery failed:', err);
        } finally {
            setIsDiscoveringTools(false);
        }
    }, [mcpProvider]);

    // Auto-discover SSE tools on mount
    useEffect(() => {
        if (mcpProvider?.config?.transport === 'sse' && !isLoading) {
            discoverSseTools();
        }
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [mcpProvider?.id, isLoading]);

    // Auto-trim SSE-discovered tools if they exceed plan limit
    useEffect(() => {
        if (!mcpProvider || !isEnabled || sseDiscoveredTools.length === 0 || maxTools === null) return;
        if (!serverEnabled) return; // Only trim after save (not during draft)

        const currentCount = countEnabledTools(userConfig, allProviders, builtInIds);
        if (currentCount <= maxTools) return;

        // Net enabled tools for THIS provider (accounting for already-disabled)
        const currentEntry = userConfig?.active_mcp?.find(m => m.mcp_id === mcpProvider.id);
        const currentDisabledSet = new Set(currentEntry?.disabled_tools ?? []);
        const netProviderTools = sseDiscoveredTools.length - currentDisabledSet.size;
        const otherToolsCount = currentCount - netProviderTools;
        const remaining = Math.max(0, maxTools - otherToolsCount);

        // Only consider currently ENABLED tools for auto-disable
        const enabledToolNames = sseDiscoveredTools
            .filter(t => !currentDisabledSet.has(t.name))
            .map(t => t.name);

        const autoDisabled = getAutoDisabledTools(enabledToolNames, remaining);

        if (autoDisabled.size === 0) return;

        const merged = new Set([...currentDisabledSet, ...autoDisabled]);
        setDisabledTools(merged);
        saveDisabledTools(mcpProvider.id, merged, selectedPageId!).then(updated => {
            setUserConfig(updated);
            setSavedDisabledTools(merged);
            toastWarning(`Auto-disabled ${autoDisabled.size} tools — ${planName} plan limit (${maxTools})`);
        }).catch(err => {
            console.error('[ProviderDetail] SSE auto-trim save failed:', err);
        });
    }, [sseDiscoveredTools, serverEnabled, userConfig, mcpProvider, maxTools, planName, allProviders, builtInIds]);

    // ── Track toggling state ──
    const [isSavingChanges, setIsSavingChanges] = useState(false);

    // ── Unsaved changes integration ──
    const saveRef = useRef<() => Promise<void>>();
    const resetRef = useRef<() => void>();

    saveRef.current = async () => {
        if (!mcpProvider) return;
        try {
            setIsSavingChanges(true);
            setUnsavedChanges({ isSaving: true });

            if (isDirtyToggle) {
                const confirmed = await toggleMcpEnabled(mcpProvider.id, isEnabled, selectedPageId!, mcpProvider.tool_name);
                setUserConfig(confirmed);
                setDraftEnabled(null);
            }

            if (isDirtyParams) {
                const updated = await saveMcpParams(mcpProvider.id, draftParams, selectedPageId!, undefined, mcpProvider.tool_name);
                setUserConfig(updated);
                setSavedParams({ ...draftParams });

                if (mcpProvider.config?.transport === 'sse') {
                    setTimeout(() => discoverSseTools(), 1500);
                }
            }

            if (isDirtyScope) {
                const updated = await saveMcpParams(mcpProvider.id, draftParams, selectedPageId!, draftScope, mcpProvider.tool_name);
                setUserConfig(updated);
                setSavedScope(draftScope);
            }

            if (isDirtyTools) {
                const updated = await saveDisabledTools(mcpProvider.id, disabledTools, selectedPageId!);
                setUserConfig(updated);
                const final = getDisabledTools(updated, mcpProvider.id);
                setSavedDisabledTools(final);
                setDisabledTools(final);
            }

            if (isDirtyOverrides) {
                const updated = await saveSecurityOverrides(mcpProvider.id, draftSecurityOverrides, selectedPageId!);
                setUserConfig(updated);
                const final = getToolSecurityOverrides(updated, mcpProvider.id);
                setSavedSecurityOverrides(final);
                setDraftSecurityOverrides(final);
            }
        } catch (err) {
            console.error('[ProviderDetail] Failed to save changes:', err);
        } finally {
            setIsSavingChanges(false);
            setUnsavedChanges({ isSaving: false });
        }
    };

    resetRef.current = () => {
        setDraftParams({ ...savedParams });
        setDraftEnabled(null);
        setDraftScope(savedScope);
        setDisabledTools(new Set(savedDisabledTools));
        setDraftSecurityOverrides({ ...savedSecurityOverrides });
    };

    const stableSave = useCallback(async () => {
        await saveRef.current?.();
    }, []);

    const stableReset = useCallback(() => {
        resetRef.current?.();
    }, []);

    // Sync dirty state with context
    const wasDirtyRef = useRef(false);

    useEffect(() => {
        if (isDirty && !wasDirtyRef.current) {
            wasDirtyRef.current = true;
            setUnsavedChanges({
                isDirty: true,
                onSave: stableSave,
                onReset: stableReset,
            });
        } else if (!isDirty && wasDirtyRef.current) {
            wasDirtyRef.current = false;
            setUnsavedChanges({
                isDirty: false,
                onSave: null,
                onReset: null,
            });
        }
    }, [isDirty, stableSave, stableReset, setUnsavedChanges]);

    // Cleanup on unmount
    useEffect(() => {
        return () => {
            wasDirtyRef.current = false;
            clearAll();
        };
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, []);

    // ── Toggle provider (deferred — local-only, persists on Save) ──
    const handleToggle = () => {
        if (!mcpProvider || isSavingChanges) return;

        const newEnabledState = !isEnabled;
        setDraftEnabled(newEnabledState);

        if (newEnabledState && !serverEnabled) {
            const currentCount = countEnabledTools(userConfig, allProviders, builtInIds);
            const providerToolCount = countProviderTools(mcpProvider, userConfig?.active_mcp?.find(m => m.mcp_id === mcpProvider.id));
            const remaining = maxTools === null ? Infinity : maxTools - currentCount;

            if (remaining <= 0) {
                // No slots available — block entirely
                setTimeout(() => {
                    setDraftEnabled(false);
                    toastWarning(`${planName} limit reached — no tool slots available (${currentCount}/${maxTools})`, {
                        label: 'Upgrade',
                        onClick: () => { window.location.href = '/dashboard/settings/billing'; },
                    });
                }, 400);
            } else if (remaining < providerToolCount) {
                // Would exceed limit — try partial enable
                const toolNames = getToolNamesForProvider(mcpProvider);

                if (toolNames.length > 0) {
                    // Static providers: auto-disable excess tools by name
                    const autoDisabled = getAutoDisabledTools(toolNames, remaining);
                    setDisabledTools(autoDisabled);
                    const enabledCount = providerToolCount - autoDisabled.size;
                    setTimeout(() => {
                        toastWarning(`Enabled with ${enabledCount}/${providerToolCount} tools — ${autoDisabled.size} hidden due to ${planName} plan limit`, {
                            label: 'Upgrade',
                            onClick: () => { window.location.href = '/dashboard/settings/billing'; },
                        });
                    }, 200);
                } else {
                    // SSE/Composio providers: tool names unknown until discovery
                    // Enable now, auto-trim will happen after SSE discovery
                    setTimeout(() => {
                        toastWarning(`Adding ${providerToolCount} tools — ${providerToolCount - remaining} will be auto-hidden to fit your ${planName} limit (${remaining} slots left)`, {
                            label: 'Upgrade',
                            onClick: () => { window.location.href = '/dashboard/settings/billing'; },
                        });
                    }, 200);
                }
            }
            // else: full enable fits within limit — no action needed
        }
    };

    // ── Param helpers ──
    const updateParam = (key: string, value: string) => {
        setDraftParams(prev => ({ ...prev, [key]: value }));
    };

    // ── Per-tool toggle (draft only — persists via UnsavedChanges banner Save) ──
    const handleToolToggle = useCallback((toolName: string, enabled: boolean) => {
        if (enabled && maxTools !== null) {
            // Check if re-enabling this tool would exceed the plan limit
            const currentCount = countEnabledTools(userConfig, allProviders, builtInIds);
            if (currentCount >= maxTools) {
                toastWarning(`${planName} limit reached — disable another tool first (${currentCount}/${maxTools})`);
                return;
            }
        }
        setDisabledTools(prev => {
            const next = new Set(prev);
            if (enabled) {
                next.delete(toolName);
            } else {
                next.add(toolName);
            }
            return next;
        });
    }, [maxTools, userConfig, allProviders, builtInIds, planName, toastWarning]);

    // ── Per-tool security override toggle (draft only — persists via UnsavedChanges banner Save) ──
    const handleSecurityOverrideToggle = useCallback((toolName: string, level: 'public' | 'requires_approval') => {
        setDraftSecurityOverrides(prev => ({ ...prev, [toolName]: level }));
    }, []);

    // ── Bulk security toggle: set all tools to public or requires_approval ──
    const handleBulkSecurityToggle = useCallback((level: 'public' | 'requires_approval') => {
        const newOverrides: Record<string, 'public' | 'requires_approval'> = {};
        for (const tool of tools) {
            newOverrides[tool.name] = level;
        }
        setDraftSecurityOverrides(newOverrides);
    }, [tools]);

    // ── Loading ──
    if (isLoading) {
        return (
            <div className="w-full pb-8 sm:pb-16 lg:pb-24 px-4 sm:px-6 lg:px-8" dir="ltr">
                <div className="flex items-center justify-center min-h-[400px]">
                    <CrystalLoader size={100} />
                </div>
            </div>
        );
    }

    // ── Error / Not Found ──
    if (error || !mcpProvider) {
        return (
            <div className="w-full pb-8 sm:pb-16 lg:pb-24 px-4 sm:px-6 lg:px-8" dir="ltr">
                <div className="flex flex-col items-center justify-center min-h-[400px] gap-4">
                    <AlertCircle className="w-12 h-12 text-red-500" />
                    <p className="text-neutral-400">{error || 'Provider not found'}</p>
                    <button
                        onClick={() => navigate('/dashboard/tools')}
                        className="px-4 py-2 bg-blue-500 text-white rounded-lg hover:bg-blue-600 transition-colors"
                    >
                        Back to Tools
                    </button>
                </div>
            </div>
        );
    }

    return (
        <div className="w-full pb-8 sm:pb-16 lg:pb-24 px-4 sm:px-6 lg:px-8" dir="ltr">
            {/* ── Back Button ── */}
            <button
                onClick={() => navigate('/dashboard/tools')}
                className="flex items-center gap-2 text-sm font-medium mb-6 text-neutral-500 hover:text-white transition-colors"
            >
                <ArrowLeft className="w-4 h-4" />
                Back to Tools
            </button>

            {/* ── Header ── */}
            <div className="flex flex-col sm:flex-row items-start justify-between mb-8 gap-4">
                <div className="flex items-center gap-4">
                    <div>
                        <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-white" style={{ fontFamily: 'Orbitron, sans-serif' }}>
                            {mcpProvider.display_name || mcpProvider.tool_name}
                        </h1>
                        <p className="text-sm mt-1 max-w-lg text-neutral-500">
                            {mcpProvider.description || meta.description}
                        </p>
                    </div>
                </div>

                <div className="flex items-center gap-3 flex-shrink-0">
                    <span className={cn(
                        'text-xs font-medium px-3 py-1.5 rounded-lg border',
                        isEnabled
                            ? 'bg-emerald-500/10 text-emerald-400 border-emerald-500/20'
                            : 'bg-neutral-900/60 text-neutral-500 border-neutral-800/50',
                    )}>
                        {isEnabled ? 'Enabled' : 'Disabled'}
                    </span>
                    <Toggle checked={isEnabled} onChange={handleToggle} />
                </div>
            </div>

            {/* ── Tabs — Minimal shadcn style ── */}
            <div className="flex items-center gap-1 p-1 rounded-lg w-fit border bg-neutral-950/60 border-neutral-800/50 backdrop-blur-sm mb-8">
                {TABS.map(tab => (
                    <motion.button
                        key={tab.id}
                        whileTap={{ scale: 0.97 }}
                        onClick={() => setActiveTab(tab.id)}
                        className={cn(
                            'flex items-center gap-2 px-4 sm:px-5 py-2 rounded-md text-xs font-medium transition-all duration-200',
                            activeTab === tab.id
                                ? 'bg-neutral-800 text-neutral-100 shadow-sm'
                                : 'text-neutral-500 hover:text-neutral-300 hover:bg-neutral-900/40',
                        )}
                    >
                        <span className={cn(
                            'transition-opacity duration-200',
                            activeTab === tab.id ? 'opacity-100' : 'opacity-60'
                        )}>
                            {tab.icon}
                        </span>
                        <span className="hidden sm:inline">{tab.label}</span>
                        {tab.id === 'setup' && isDirtyParams && (
                            <span className="w-1.5 h-1.5 rounded-full bg-amber-400" />
                        )}
                    </motion.button>
                ))}
            </div>

            {/* ── Tab Content ── */}
            <AnimatePresence mode="wait">
                <motion.div
                    key={activeTab}
                    initial={{ opacity: 0, x: -10 }}
                    animate={{ opacity: 1, x: 0 }}
                    exit={{ opacity: 0, x: 10 }}
                    transition={{ duration: 0.2 }}
                >
                    {activeTab === 'overview' && (
                        <OverviewTab mcpProvider={mcpProvider} meta={meta} />
                    )}

                    {activeTab === 'tools' && (
                        <ToolsTab
                            tools={tools}
                            isSSE={isSSE}
                            isEnabled={isEnabled}
                            isDiscoveringTools={isDiscoveringTools}
                            onDiscoverTools={discoverSseTools}
                            disabledTools={disabledTools}
                            onToolToggle={handleToolToggle}
                            securityOverrides={draftSecurityOverrides}
                            onSecurityToggle={handleSecurityOverrideToggle}
                            onBulkSecurityToggle={handleBulkSecurityToggle}
                        />
                    )}

                    {activeTab === 'setup' && (
                        <SetupTab
                            mcpProvider={mcpProvider}
                            meta={meta}
                            profileId={profileId}
                            pageId={selectedPageId!}
                            draftParams={draftParams}
                            draftScope={draftScope}
                            isAddingServer={isAddingServer}
                            healthState={healthState}
                            onScopeChange={setDraftScope}
                            onParamChange={updateParam}
                            onDynamicUpdate={handleDynamicUpdate}
                            onDynamicRemove={(k, secKey) => {
                                const next = { ...draftParams };
                                delete next[k];
                                if (secKey && secKey in next) delete next[secKey];
                                setDraftParams(next);
                            }}
                            onDynamicSecondaryUpdate={(secK, secV) => {
                                setDraftParams(prev => ({ ...prev, [secK]: secV }));
                            }}
                            onAddServer={(key, url, secKey, secValue) => {
                                const updates: Record<string, string> = { [key]: url };
                                if (secKey && secValue) updates[secKey] = secValue;
                                setDraftParams(prev => ({ ...prev, ...updates }));
                                setIsAddingServer(false);
                            }}
                            onSetAddingServer={setIsAddingServer}
                            onConnectionChange={(updatedConfig) => {
                                setUserConfig(updatedConfig);
                                setDraftEnabled(null);
                                const entry = updatedConfig.active_mcp?.find(m => m.mcp_id === mcpProvider.id);
                                if (entry?.params) {
                                    setDraftParams(entry.params);
                                    setSavedParams(entry.params);
                                }
                            }}
                            onRunHealth={() => runHealthCheck(mcpProvider.tool_name)}
                            onResetHealth={resetHealth}
                        />
                    )}
                </motion.div>
            </AnimatePresence>
        </div>
    );
};

export default ProviderDetail;
