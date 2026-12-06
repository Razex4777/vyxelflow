import { motion } from 'framer-motion';
import { Shield, Settings, ExternalLink, Plus } from 'lucide-react';
import { Select } from '../../../../../../global/components/ui';
import type { EdgeMcpProvider, McpUserConfig } from '../../../../../../supabase/edge_mcp';
import type { ProviderMeta } from '../../features/mcp-config';
import { ComposioConnectSection } from './ComposioConnectSection';
import CustomRulesEditor from './CustomRulesEditor';
import { HealthDiagnostics } from './HealthDiagnostics';
import ParamRow from './ParamRow';
import AddServerForm from './AddServerForm';
import DynamicServerRow from './DynamicServerRow';
import type { HealthCheckState } from '../../hooks/useConnectionHealth';

// ─── Setup Tab ──────────────────────────────────────────────────────────────

interface SetupTabProps {
    mcpProvider: EdgeMcpProvider;
    meta: ProviderMeta;
    profileId?: string;
    pageId: string;
    draftParams: Record<string, string>;
    draftScope: 'all' | 'dashboard_agent' | 'outside_agent';
    isAddingServer: boolean;
    healthState: HealthCheckState;
    onScopeChange: (scope: 'all' | 'dashboard_agent' | 'outside_agent') => void;
    onParamChange: (key: string, value: string) => void;
    onDynamicUpdate: (oldKey: string, newKey: string, newValue: string) => void;
    onDynamicRemove: (key: string, secondaryKey?: string) => void;
    onDynamicSecondaryUpdate: (key: string, value: string) => void;
    onAddServer: (key: string, url: string, secKey?: string, secValue?: string) => void;
    onSetAddingServer: (v: boolean) => void;
    onConnectionChange: (config: McpUserConfig) => void;
    onRunHealth: () => void;
    onResetHealth: () => void;
}

const SetupTab = ({
    mcpProvider, meta, profileId, pageId,
    draftParams, draftScope, isAddingServer,
    healthState,
    onScopeChange, onParamChange,
    onDynamicUpdate, onDynamicRemove, onDynamicSecondaryUpdate,
    onAddServer, onSetAddingServer,
    onConnectionChange,
    onRunHealth, onResetHealth,
}: SetupTabProps) => {
    return (
        <div className="space-y-6">
            {/* Configuration Section */}
            <motion.div
                initial={{ opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                className="rounded-lg p-6 border border-neutral-800/50 bg-neutral-950/40 backdrop-blur-sm"
            >
                <div className="flex items-center gap-3 mb-6">
                    <div className="w-9 h-9 rounded-lg flex items-center justify-center bg-neutral-900/60 border border-neutral-800/50">
                        <Shield className="w-4 h-4 text-blue-400" />
                    </div>
                    <div>
                        <h3 className="text-lg font-bold text-white" style={{ fontFamily: 'Orbitron, sans-serif' }}>
                            CONFIGURATION
                        </h3>
                        <p className="text-xs text-neutral-500 mt-0.5">
                            {meta.isDynamic ? 'Connected Servers & Access' : 'API Keys, Secrets & Access'}
                        </p>
                    </div>
                </div>

                {/* Agent Scope Selection */}
                <div className="mb-6 p-4 rounded-xl border bg-white/[0.02] border-white/5 space-y-3">
                    <div className="flex flex-col gap-1.5">
                        <label className="text-sm font-semibold text-white/90">Agent Scope</label>
                        <p className="text-xs text-neutral-400">Select which agents can access this provider's tools.</p>
                    </div>
                    <Select
                        value={draftScope}
                        onChange={(v) => onScopeChange(v as 'all' | 'dashboard_agent' | 'outside_agent')}
                        options={[
                            { value: 'all', label: 'All Agents', description: 'Available to Dashboard and Outside agents' },
                            { value: 'dashboard_agent', label: 'Dashboard Agent Only', description: 'Available only within the Vyxel dashboard' },
                            { value: 'outside_agent', label: 'Outside Agent Only', description: 'Available only to Messenger, Instagram, etc.' }
                        ]}
                    />
                </div>

                {mcpProvider.config?.composio_auth_config_id ? (
                    /* ── Composio OAuth Connection ── */
                    <ComposioConnectSection
                        mcpProvider={mcpProvider}
                        authConfigId={mcpProvider.config.composio_auth_config_id}
                        profileId={profileId}
                        pageId={pageId}
                        onConnectionChange={onConnectionChange}
                    />
                ) : meta.paramKeys.length === 0 && !meta.isDynamic ? (
                    <div className="p-6 rounded-lg border border-dashed border-neutral-800/50 text-center">
                        <Settings className="w-8 h-8 mx-auto mb-2 text-neutral-700" />
                        <p className="text-sm font-medium text-neutral-500">No additional configuration required</p>
                        <p className="text-xs text-neutral-600 mt-1">This provider works without any API keys</p>
                    </div>
                ) : meta.isDynamic ? (
                    /* ── Dynamic SSE URL Management ── */
                    <div className="space-y-3">
                        {/* Existing SSE URL entries */}
                        {Object.entries(draftParams)
                            .filter(([key]) => key !== 'custom_rules' && key.endsWith(meta.dynamicKeySuffix || '_SSE_URL'))
                            .map(([key, value]) => {
                                const serverName = key.replace(meta.dynamicKeyPrefix || '', '').replace(meta.dynamicKeySuffix || '_SSE_URL', '');
                                const secKey = meta.dynamicSecondaryKeySuffix
                                    ? `${meta.dynamicKeyPrefix || ''}${serverName}${meta.dynamicSecondaryKeySuffix}`
                                    : undefined;
                                const secValue = secKey ? draftParams[secKey] || '' : undefined;

                                return (
                                    <DynamicServerRow
                                        key={key}
                                        paramKey={key}
                                        paramValue={value}
                                        prefix={meta.dynamicKeyPrefix || ''}
                                        suffix={meta.dynamicKeySuffix || '_SSE_URL'}
                                        existingKeys={Object.keys(draftParams)}
                                        onUpdate={onDynamicUpdate}
                                        onRemove={(k) => onDynamicRemove(k, secKey)}
                                        secondaryKey={secKey}
                                        secondaryValue={secValue}
                                        secondarySuffix={meta.dynamicSecondaryKeySuffix}
                                        secondaryLabel={meta.dynamicSecondaryLabel}
                                        onSecondaryUpdate={onDynamicSecondaryUpdate}
                                    />
                                );
                            })}

                        {/* Add Server button */}
                        {(() => {
                            const suffix = meta.dynamicKeySuffix || '_SSE_URL';
                            const currentCount = Object.keys(draftParams)
                                .filter(k => k !== 'custom_rules' && k.endsWith(suffix)).length;
                            const maxFields = meta.maxDynamicFields ?? 10;

                            if (currentCount >= maxFields) {
                                return (
                                    <div className="text-center py-2 text-xs font-medium text-neutral-600">
                                        Maximum {maxFields} servers reached
                                    </div>
                                );
                            }

                            if (isAddingServer) {
                                return (
                                    <AddServerForm
                                        prefix={meta.dynamicKeyPrefix || ''}
                                        suffix={suffix}
                                        existingKeys={Object.keys(draftParams)}
                                        secondarySuffix={meta.dynamicSecondaryKeySuffix}
                                        secondaryPlaceholder={meta.dynamicSecondaryPlaceholder}
                                        secondaryLabel={meta.dynamicSecondaryLabel}
                                        onAdd={onAddServer}
                                        onCancel={() => onSetAddingServer(false)}
                                    />
                                );
                            }

                            return (
                                <button
                                    type="button"
                                    onClick={() => onSetAddingServer(true)}
                                    className="w-full group rounded-lg border border-dashed border-neutral-800/50 hover:border-neutral-700/60 bg-neutral-950/20 hover:bg-neutral-900/40 p-3 flex items-center justify-center gap-2 transition-all"
                                >
                                    <Plus className="w-4 h-4 text-neutral-500 group-hover:text-neutral-300 transition-colors" />
                                    <span className="text-xs font-medium text-neutral-500 group-hover:text-neutral-300 transition-colors">
                                        Add New Server
                                    </span>
                                </button>
                            );
                        })()}

                        {/* Static params */}
                        {Object.entries(draftParams)
                            .filter(([key]) => {
                                if (key === 'custom_rules') return false;
                                if (key.endsWith(meta.dynamicKeySuffix || '_SSE_URL')) return false;
                                if (meta.dynamicSecondaryKeySuffix && key.endsWith(meta.dynamicSecondaryKeySuffix)) return false;
                                return true;
                            })
                            .map(([key, value]) => (
                                <ParamRow
                                    key={key}
                                    label={key}
                                    value={value}
                                    onChange={val => onParamChange(key, val)}
                                />
                            ))}
                    </div>
                ) : (
                    /* ── Standard static params ── */
                    <div className="space-y-3">
                        {Object.entries(draftParams)
                            .filter(([key]) => key !== 'custom_rules')
                            .map(([key, value]) => (
                                <ParamRow
                                    key={key}
                                    label={key}
                                    value={value}
                                    onChange={val => onParamChange(key, val)}
                                />
                            ))}
                    </div>
                )}
            </motion.div>

            {/* Custom Rules Editor */}
            <CustomRulesEditor
                value={draftParams['custom_rules'] || ''}
                onChange={val => onParamChange('custom_rules', val)}
                quickRules={mcpProvider.quick_rules ?? []}
            />

            {/* Setup Steps */}
            <motion.div
                initial={{ opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ delay: 0.1 }}
                className="p-6 rounded-lg border border-neutral-800/50 bg-neutral-950/40 backdrop-blur-sm"
            >
                <h3 className="text-lg font-bold text-white mb-6" style={{ fontFamily: 'Orbitron, sans-serif' }}>
                    SETUP STEPS
                </h3>
                <ol className="relative space-y-0">
                    {(mcpProvider.setup_steps && mcpProvider.setup_steps.length > 0
                        ? mcpProvider.setup_steps
                        : [
                            { title: 'Activate Provider', text: 'Enable the provider using the toggle at the top of this page.' },
                            { title: 'Enter Credentials', text: 'Fill in the required API keys or secrets above. They are stored securely.' },
                            { title: 'You\'re Live', text: 'Save your changes — all tools activate automatically and are ready to use.' },
                        ]
                    ).map((item, i, arr) => {
                        const stepNum = String(i + 1).padStart(2, '0');
                        return (
                            <li key={stepNum} className="flex items-start gap-4">
                                <div className="flex flex-col items-center flex-shrink-0">
                                    <span className="w-9 h-9 rounded-lg flex items-center justify-center text-xs font-semibold bg-blue-500/10 text-blue-400 border border-blue-500/20">
                                        {stepNum}
                                    </span>
                                    {i < arr.length - 1 && (
                                        <div className="w-px flex-1 bg-neutral-800/50 my-2" style={{ minHeight: '2rem' }} />
                                    )}
                                </div>
                                <div className="pb-6">
                                    <h4 className="text-sm font-semibold text-white mb-1">{item.title}</h4>
                                    <p className="text-sm text-neutral-500 leading-relaxed whitespace-pre-line">
                                        {(item.text || '').split(/(https?:\/\/[^\s,)]+)/g).map((part: string, pi: number) =>
                                            /^https?:\/\//.test(part) ? (
                                                <a key={pi} href={part} target="_blank" rel="noopener noreferrer" className="text-blue-400 hover:text-blue-300 underline underline-offset-2 transition-colors">{part}</a>
                                            ) : part
                                        )}
                                    </p>
                                </div>
                            </li>
                        )
                    })}
                </ol>

                {meta.docsUrl && (
                    <a
                        href={meta.docsUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-neutral-900/60 border border-neutral-800/50 hover:bg-neutral-800/60 hover:border-neutral-700/60 text-sm font-medium text-neutral-200 transition-all mt-6"
                    >
                        <ExternalLink className="w-4 h-4 text-blue-400" />
                        Full Documentation
                    </a>
                )}
            </motion.div>

            {/* ── Health Diagnostics ── */}
            <HealthDiagnostics
                state={healthState}
                onRun={onRunHealth}
                onReset={onResetHealth}
                providerFilter={mcpProvider.tool_name}
            />
        </div>
    );
};

export default SetupTab;
