/**
 * ContextDebugPanel — [DEBUG — TEMPORARY]
 *
 * Displays the full context the AI agent receives so the owner
 * can visually verify every layer is wired correctly.
 * Will be removed once verification is complete.
 */

import { useState } from 'react';
import { ChevronDown, ChevronRight, Bug, Copy, Check } from 'lucide-react';
import { cn } from '../../../../utils/cn';
import type { DebugContext } from '../types';
import { AGENT_CONFIG, AGENT_MODELS } from '../types';

interface ContextDebugPanelProps {
  debugContext: DebugContext;
  /** The model currently being used for requests */
  activeModel?: string;
}

// ═══════════════════════════════════════════════════════════════
// COLLAPSIBLE SECTION
// ═══════════════════════════════════════════════════════════════

interface SectionProps {
  title: string;
  badge?: string;
  defaultOpen?: boolean;
  children: React.ReactNode;
}

const Section = ({ title, badge, defaultOpen = false, children }: SectionProps) => {
  const [isOpen, setIsOpen] = useState(defaultOpen);

  return (
    <div className="border border-white/[0.06] rounded-lg overflow-hidden">
      <button
        type="button"
        onClick={() => setIsOpen((prev) => !prev)}
        className={cn(
          'w-full flex items-center gap-2 px-3 py-2 text-left',
          'bg-white/[0.02] hover:bg-white/[0.04] transition-colors',
          'text-xs font-medium text-zinc-300'
        )}
      >
        {isOpen ? (
          <ChevronDown className="w-3.5 h-3.5 text-zinc-500 flex-shrink-0" />
        ) : (
          <ChevronRight className="w-3.5 h-3.5 text-zinc-500 flex-shrink-0" />
        )}
        <span className="truncate">{title}</span>
        {badge && (
          <span className="ml-auto text-[10px] px-1.5 py-0.5 rounded bg-blue-500/15 text-blue-400 flex-shrink-0">
            {badge}
          </span>
        )}
      </button>
      {isOpen && (
        <div className="px-3 py-2 border-t border-white/[0.04] bg-black/20">
          {children}
        </div>
      )}
    </div>
  );
};

// ═══════════════════════════════════════════════════════════════
// JSON VIEWER
// ═══════════════════════════════════════════════════════════════

const JsonBlock = ({ data, label }: { data: unknown; label?: string }) => {
  const [copied, setCopied] = useState(false);
  const jsonStr = JSON.stringify(data, null, 2);

  const handleCopy = () => {
    navigator.clipboard.writeText(jsonStr).then(() => {
      setCopied(true);
      setTimeout(() => setCopied(false), 1500);
    }).catch((err) => {
      console.error('[ContextDebugPanel] Clipboard write failed:', err);
    });
  };

  return (
    <div className="relative group">
      {label && (
        <div className="text-[10px] text-zinc-500 uppercase tracking-wider mb-1">{label}</div>
      )}
      <button
        type="button"
        onClick={handleCopy}
        className={cn(
          'absolute top-1 right-1 p-1 rounded',
          'bg-white/[0.04] hover:bg-white/[0.08] transition-colors',
          'opacity-0 group-hover:opacity-100'
        )}
        aria-label="Copy JSON"
      >
        {copied ? (
          <Check className="w-3 h-3 text-emerald-400" />
        ) : (
          <Copy className="w-3 h-3 text-zinc-500" />
        )}
      </button>
      <pre className="text-[11px] leading-relaxed text-zinc-400 overflow-x-auto max-h-[300px] overflow-y-auto scrollbar-thin scrollbar-thumb-white/10 whitespace-pre-wrap break-words">
        {jsonStr}
      </pre>
    </div>
  );
};

// ═══════════════════════════════════════════════════════════════
// TEXT VIEWER (for system instruction)
// ═══════════════════════════════════════════════════════════════

const TextBlock = ({ text }: { text: string }) => {
  const [copied, setCopied] = useState(false);

  const handleCopy = () => {
    navigator.clipboard.writeText(text).then(() => {
      setCopied(true);
      setTimeout(() => setCopied(false), 1500);
    });
  };

  return (
    <div className="relative group">
      <button
        type="button"
        onClick={handleCopy}
        className={cn(
          'absolute top-1 right-1 p-1 rounded',
          'bg-white/[0.04] hover:bg-white/[0.08] transition-colors',
          'opacity-0 group-hover:opacity-100'
        )}
        aria-label="Copy text"
      >
        {copied ? (
          <Check className="w-3 h-3 text-emerald-400" />
        ) : (
          <Copy className="w-3 h-3 text-zinc-500" />
        )}
      </button>
      <pre className="text-[11px] leading-relaxed text-zinc-400 overflow-x-auto max-h-[400px] overflow-y-auto scrollbar-thin scrollbar-thumb-white/10 whitespace-pre-wrap break-words">
        {text}
      </pre>
    </div>
  );
};

// ═══════════════════════════════════════════════════════════════
// STAT ROW
// ═══════════════════════════════════════════════════════════════

const StatRow = ({ label, value }: { label: string; value: string | number | boolean | null | undefined }) => (
  <div className="flex items-center justify-between py-0.5">
    <span className="text-[11px] text-zinc-500">{label}</span>
    <span className={cn(
      'text-[11px] font-mono',
      value === null || value === undefined ? 'text-zinc-600 italic' : 'text-zinc-300'
    )}>
      {value === null || value === undefined ? 'null' : String(value)}
    </span>
  </div>
);

// ═══════════════════════════════════════════════════════════════
// MAIN COMPONENT
// ═══════════════════════════════════════════════════════════════

export const ContextDebugPanel = ({ debugContext, activeModel }: ContextDebugPanelProps) => {
  if (!debugContext) {
    return (
      <div className="h-full flex items-center justify-center bg-[#111113] text-zinc-500 text-sm">
        Loading debug context...
      </div>
    );
  }

  const { context, systemInstruction, mcpToolCount } = debugContext;

  // ── Model resolution debug info ──
  const resolvedModel = activeModel || AGENT_CONFIG.model;
  const modelMeta = AGENT_MODELS.find(m => m.id === resolvedModel);
  const envModelValue = import.meta.env.VITE_DASHBOARD_AGENT_MODEL || '(not set)';
  const envProvider = import.meta.env.VITE_AI_PROVIDER || '(not set)';
  const configModel = AGENT_CONFIG.model;
  const modelMatches = resolvedModel === configModel;
  const { owner, page, route, enriched } = context;

  const instructionCharCount = systemInstruction.length;
  const instructionTokenEstimate = Math.ceil(instructionCharCount / 4);
  const instructionLineCount = systemInstruction.split('\n').length;

  // Count each discrete layer (6 active context layers + built-in capabilities)
  // Removed layers: L4 (Settings), L5 (Protocols), L8 (MCP Providers) — now served by tools
  const activeLayerCount = [
    owner,                                                                          // L1: Owner Profile
    page,                                                                           // L2: Page Identity
    route,                                                                          // L3: Route Awareness
    enriched?.analytics,                                                            // L6: Analytics
    enriched?.activity,                                                             // L7: Activity
    page?.customPrompt,                                                             // L9: Custom Prompt
  ].filter(Boolean).length;

  return (
    <div className="h-full flex flex-col bg-[#111113] overflow-hidden">
      {/* Header */}
      <div className="px-4 py-3 border-b border-white/[0.06] flex-shrink-0">
        <div className="flex items-center gap-2">
          <Bug className="w-4 h-4 text-amber-400" />
          <span className="text-sm font-semibold text-amber-400">
            [DEBUG] Agent Context Inspector
          </span>
        </div>
        <div className="text-[10px] text-zinc-600 mt-1">
          TEMPORARY — Remove after verification
        </div>
      </div>

      {/* Scrollable content */}
      <div className="flex-1 overflow-y-auto px-3 py-3 space-y-2 scrollbar-thin scrollbar-thumb-white/10">
        {/* Summary stats */}
        <div className="grid grid-cols-2 gap-2 mb-3">
          <div className="bg-white/[0.02] border border-white/[0.06] rounded-lg px-3 py-2">
            <div className="text-[10px] text-zinc-500 uppercase tracking-wider">System Prompt</div>
            <div className="text-sm font-mono text-zinc-200 mt-0.5">
              {instructionCharCount.toLocaleString()} chars
            </div>
            <div className="text-[10px] text-zinc-500">
              ~{instructionTokenEstimate.toLocaleString()} tokens
            </div>
          </div>
          <div className="bg-white/[0.02] border border-white/[0.06] rounded-lg px-3 py-2">
            <div className="text-[10px] text-zinc-500 uppercase tracking-wider">Enabled Skills</div>
            <div className="text-sm font-mono text-zinc-200 mt-0.5">
              <span className="text-emerald-400">{debugContext.enabledSkills?.length || 0}</span>
              <span className="text-zinc-500"> / {debugContext.availableSkills?.length || 0}</span>
            </div>
            <div className="text-[10px] text-zinc-500">enabled / available</div>
          </div>
          <div className="bg-white/[0.02] border border-white/[0.06] rounded-lg px-3 py-2">
            <div className="text-[10px] text-zinc-500 uppercase tracking-wider">Context Layers</div>
            <div className="text-sm font-mono text-zinc-200 mt-0.5">
              {activeLayerCount}/6
            </div>
            <div className="text-[10px] text-zinc-500">active layers</div>
          </div>
          <div className="bg-white/[0.02] border border-white/[0.06] rounded-lg px-3 py-2">
            <div className="text-[10px] text-zinc-500 uppercase tracking-wider">MCP Tools</div>
            <div className={`text-sm font-mono mt-0.5 ${mcpToolCount > 0 ? 'text-emerald-400' : 'text-red-400'}`}>
              {mcpToolCount}
            </div>
            <div className="text-[10px] text-zinc-500">{mcpToolCount > 0 ? 'loaded' : 'none'}</div>
          </div>
        </div>

        {/* ── Model Debug Card ── */}
        <div className={cn(
          'border rounded-lg px-3 py-2.5 mb-1',
          modelMatches
            ? 'border-emerald-500/20 bg-emerald-500/[0.04]'
            : 'border-red-500/30 bg-red-500/[0.06]'
        )}>
          <div className="flex items-center gap-2 mb-2">
            <span className="text-[10px] text-zinc-500 uppercase tracking-wider">Active Model</span>
            {modelMatches ? (
              <span className="text-[9px] px-1.5 py-0.5 rounded bg-emerald-500/15 text-emerald-400">✓ MATCH</span>
            ) : (
              <span className="text-[9px] px-1.5 py-0.5 rounded bg-red-500/15 text-red-400">✗ MISMATCH</span>
            )}
          </div>
          <div className="text-sm font-mono text-zinc-100 mb-2">
            {resolvedModel}
            {modelMeta && (
              <span className="ml-2 text-[11px] text-zinc-500">({modelMeta.label})</span>
            )}
          </div>
          <div className="space-y-0.5">
            <StatRow label="Provider" value={modelMeta?.provider || 'unknown'} />
            <StatRow label="Client" value={modelMeta?.client || 'unknown'} />
            <StatRow label="VITE_AI_PROVIDER" value={envProvider} />
            <StatRow label="VITE_DASHBOARD_AGENT_MODEL" value={envModelValue} />
            <StatRow label="AGENT_CONFIG.model" value={configModel} />
            <StatRow label="Runtime selectedModel" value={resolvedModel} />
            <StatRow label="Fallback Model" value={AGENT_CONFIG.fallbackModel || '(none)'} />
          </div>
        </div>

        {/* Full System Instruction */}
        <Section title="Full System Instruction" badge={`${instructionCharCount.toLocaleString()} chars · ~${instructionTokenEstimate.toLocaleString()} tokens`} defaultOpen={false}>
          <TextBlock text={systemInstruction} />
        </Section>

        {/* Enabled Skills with Status */}
        <Section
          title="Enabled Skills"
          badge={debugContext.enabledSkills?.length ? `${debugContext.enabledSkills.length} enabled` : 'none'}
          defaultOpen={true}
        >
          {debugContext.enabledSkills && debugContext.enabledSkills.length > 0 ? (
            <div className="space-y-1">
              {debugContext.enabledSkills.map((skill: any, idx: number) => (
                <div key={idx} className="flex justify-between items-center text-[11px] py-1 border-b border-white/[0.04] last:border-0">
                  <span className="text-zinc-300">{skill.name}</span>
                  <div className="flex gap-1">
                    {skill.source === 'custom' ? (
                      <span className="px-1.5 py-0.5 rounded bg-amber-500/10 text-amber-400 text-[10px]">Custom</span>
                    ) : skill.is_built_in ? (
                      <span className="px-1.5 py-0.5 rounded bg-blue-500/10 text-blue-400 text-[10px]">Built-in</span>
                    ) : (
                      <span className="px-1.5 py-0.5 rounded bg-purple-500/10 text-purple-400 text-[10px]">Public</span>
                    )}
                  </div>
                </div>
              ))}
            </div>
          ) : (
            <div className="text-[11px] text-zinc-600 italic">No skills enabled</div>
          )}
        </Section>

        {/* Dynamic Skills */}
        <Section
          title="Layer 10: Dynamic Skills"
          badge={debugContext.lastLoadedSkills?.length ? `${debugContext.lastLoadedSkills.length} loaded` : undefined}
          defaultOpen={true}
        >
          <div className="space-y-4">
            <div>
              <div className="text-[10px] text-zinc-500 uppercase tracking-wider mb-2">
                Last Loaded Skills (Used in last response)
              </div>
              {debugContext.lastLoadedSkills && debugContext.lastLoadedSkills.length > 0 ? (
                <div className="space-y-2">
                  {debugContext.lastLoadedSkills.map((skill: any) => (
                    typeof skill === 'object' ? (
                      <Section
                        key={skill.name}
                        title={skill.name}
                        badge={`${skill.source === 'custom' ? '🧩 Custom' : skill.is_built_in ? '🔧 Built-in' : '📦 Public'} | ${skill.category || 'uncategorized'}`}
                        defaultOpen={false}
                      >
                        <TextBlock text={skill.content} />
                      </Section>
                    ) : (
                      <span key={skill} className="px-2 py-1 text-[11px] bg-emerald-500/10 text-emerald-400 border border-emerald-500/20 rounded-md">
                        {skill}
                      </span>
                    )
                  ))}
                </div>
              ) : (
                <div className="text-[11px] text-zinc-600 italic">No skills loaded for last response</div>
              )}
            </div>

            <div className="pt-2 border-t border-white/[0.04]">
              <div className="text-[10px] text-zinc-500 uppercase tracking-wider mb-2">
                Available Skills (All Platform + Custom)
              </div>
              {debugContext.availableSkills && debugContext.availableSkills.length > 0 ? (
                <div className="space-y-1">
                  {debugContext.availableSkills.map((skill: any, idx: number) => (
                    <div key={idx} className="flex justify-between items-center text-[11px]">
                      <span className="text-zinc-300">{skill.name}</span>
                      <div className="flex gap-1">
                        {skill.is_enabled ? (
                          <span className="px-1 py-0.5 rounded bg-emerald-500/10 text-emerald-400 text-[9px]">ON</span>
                        ) : (
                          <span className="px-1 py-0.5 rounded bg-zinc-700/30 text-zinc-500 text-[9px]">OFF</span>
                        )}
                        {skill.source === 'custom' ? (
                          <span className="px-1 py-0.5 rounded bg-amber-500/10 text-amber-400 text-[9px]">Custom</span>
                        ) : skill.is_built_in ? (
                          <span className="px-1 py-0.5 rounded bg-blue-500/10 text-blue-400 text-[9px]">Built-in</span>
                        ) : null}
                      </div>
                    </div>
                  ))}
                </div>
              ) : (
                <div className="text-[11px] text-zinc-600 italic">No skills discovered</div>
              )}
            </div>
          </div>
        </Section>

        {/* Owner Context */}
        <Section title="Layer 1: Owner Profile" badge={owner ? 'loaded' : 'missing'}>
          {owner ? (
            <div className="space-y-0.5">
              <StatRow label="Name" value={owner.name} />
              {import.meta.env.DEV && <StatRow label="Email" value={owner.email} />}
              <StatRow label="Plan" value={owner.planName} />
            </div>
          ) : (
            <div className="text-[11px] text-zinc-600 italic">No owner context loaded</div>
          )}
        </Section>

        {/* Page Context */}
        <Section title="Layer 2: Page Identity" badge={page ? 'loaded' : 'no page'}>
          {page ? (
            <JsonBlock data={page} />
          ) : (
            <div className="text-[11px] text-zinc-600 italic">No page selected</div>
          )}
        </Section>

        {/* Route Context */}
        <Section title="Layer 3: Route Awareness" badge={route?.path || 'unknown'}>
          <StatRow label="Path" value={route?.path} />
          <StatRow label="Description" value={route?.description} />
        </Section>

        {/* Layer 4: Removed — served by vyxel_manage_chatbot tool */}
        <Section title="Layer 4: AI Settings" badge="→ tool">
          <div className="text-[11px] text-zinc-500 italic">
            Removed from context. Use <code className="text-amber-400/80">vyxel_manage_chatbot</code> tool instead.
          </div>
        </Section>

        {/* Layer 5: Removed — served by vyxel_toggle_protocol tool */}
        <Section title="Layer 5: Protocols" badge="→ tool">
          <div className="text-[11px] text-zinc-500 italic">
            Removed from context. Use <code className="text-amber-400/80">vyxel_toggle_protocol</code> (action: &quot;list&quot;) instead.
          </div>
        </Section>

        {/* Analytics */}
        <Section
          title="Layer 6: Page Analytics"
          badge={enriched?.analytics ? 'loaded' : 'none'}
        >
          {enriched?.analytics ? (
            <JsonBlock data={enriched.analytics} />
          ) : (
            <div className="text-[11px] text-zinc-600 italic">No analytics data</div>
          )}
        </Section>

        {/* Activity */}
        <Section
          title="Layer 7: Recent Activity"
          badge={enriched?.activity ? 'loaded' : 'none'}
        >
          {enriched?.activity ? (
            <JsonBlock data={enriched.activity} />
          ) : (
            <div className="text-[11px] text-zinc-600 italic">No activity data</div>
          )}
        </Section>

        {/* Layer 8: Removed — served by vyxel_list_providers tool */}
        <Section title="Layer 8: MCP Providers" badge="→ tool">
          <div className="text-[11px] text-zinc-500 italic">
            Removed from context. Use <code className="text-amber-400/80">vyxel_list_providers</code> tool instead.
          </div>
        </Section>

        {/* Custom Prompt */}
        <Section
          title="Layer 9: Custom Prompt"
          badge={page?.customPromptEnabled ? 'active' : 'disabled'}
        >
          {page?.customPrompt ? (
            <TextBlock text={page.customPrompt} />
          ) : (
            <div className="text-[11px] text-zinc-600 italic">
              {page?.customPromptEnabled === false ? 'Custom prompt disabled' : 'No custom prompt set'}
            </div>
          )}
        </Section>

        {/* Raw AgentContext dump */}
        <Section title="Raw AgentContext Object" badge="full dump">
          <JsonBlock data={context} />
        </Section>
      </div>
    </div>
  );
};
