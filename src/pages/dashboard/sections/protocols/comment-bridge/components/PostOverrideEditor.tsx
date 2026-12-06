/**
 * Comment Bridge — Per-Post Override Editor
 * ─────────────────────────────────────────────────────────────────────────
 * The expandable panel under a whitelisted post. Each field can be flipped
 * between "Inherit page default" and a per-post "Override":
 *   keywords · public reply · private intro · AI filtering ·
 *   reply destination (DM/Public) · AI reply · analyze post media
 *
 * Extracted from PostScopeSection to keep that file under 500 lines.
 * Razex Xelite — presentational; all state lives in the parent config.
 */

import type React from 'react';
import { cn } from '@/utils/cn';
import { Toggle, Textarea } from '@/global/components/ui';
import type {
    CommentBridgeConfig,
    CommentBridgePostOverride,
} from '@/supabase/types/protocols.types';

interface Props {
    shortId: string;
    override: CommentBridgePostOverride;
    config: CommentBridgeConfig;
    setOverride: (shortId: string, patch: Partial<CommentBridgePostOverride>) => void;
}

export const PostOverrideEditor = ({ shortId, override, config, setOverride }: Props) => {
    return (
        <div className="p-4 space-y-3 bg-black/20">
            <p className="text-[10px] text-neutral-500 leading-snug px-1">
                Toggle a field <span className="text-blue-300 font-bold">Override</span> to use a custom value.
                Leave it on <span className="text-neutral-400 font-bold">Inherit</span> to fall back to the page-level setting.
            </p>

            {/* Reply destination — DM vs Public for THIS post */}
            <OverrideField
                label="Reply destination"
                isOverridden={override.reply_destination !== undefined}
                inheritedDisplay={config.reply_destination === 'public' ? 'Public comment (page default)' : 'Private DM (page default)'}
                onClear={() => setOverride(shortId, { reply_destination: undefined })}
                onEnable={() => setOverride(shortId, { reply_destination: config.reply_destination })}
            >
                <div className="grid grid-cols-2 gap-2">
                    {(['dm', 'public'] as const).map((d) => {
                        const active = (override.reply_destination ?? 'dm') === d;
                        return (
                            <button
                                key={d}
                                type="button"
                                onClick={() => setOverride(shortId, { reply_destination: d })}
                                className={cn(
                                    'px-3 py-2 rounded-lg border text-xs font-bold transition-all',
                                    active
                                        ? d === 'public'
                                            ? 'border-amber-500/40 bg-amber-500/10 text-amber-200 ring-1 ring-amber-500/30'
                                            : 'border-purple-500/40 bg-purple-500/10 text-purple-200 ring-1 ring-purple-500/30'
                                        : 'border-neutral-800 bg-black/30 text-neutral-400 hover:border-neutral-700',
                                )}
                            >
                                {d === 'public' ? '🌐 Public' : '💬 DM'}
                            </button>
                        );
                    })}
                </div>
            </OverrideField>

            {/* AI reply — generated vs template for THIS post */}
            <OverrideField
                label="AI reply"
                isOverridden={override.ai_reply !== undefined}
                inheritedDisplay={config.ai_reply ? 'On (page default)' : 'Off (page default)'}
                onClear={() => setOverride(shortId, { ai_reply: undefined })}
                onEnable={() => setOverride(shortId, { ai_reply: !config.ai_reply })}
            >
                <label className="flex items-center justify-between p-2 rounded-lg border border-blue-500/30 bg-black/30 cursor-pointer">
                    <span className="text-xs text-neutral-300">
                        {override.ai_reply ? 'AI writes this post\'s reply' : 'Use the template for this post'}
                    </span>
                    <Toggle
                        checked={override.ai_reply ?? false}
                        onChange={(e) => setOverride(shortId, { ai_reply: e.target.checked })}
                    />
                </label>
            </OverrideField>

            {/* Analyze post media — send images/videos to AI for THIS post */}
            <OverrideField
                label="Analyze post media"
                isOverridden={override.analyze_post_media !== undefined}
                inheritedDisplay={config.analyze_post_media ? 'On (page default)' : 'Off (page default)'}
                onClear={() => setOverride(shortId, { analyze_post_media: undefined })}
                onEnable={() => setOverride(shortId, { analyze_post_media: !config.analyze_post_media })}
            >
                <label className="flex items-center justify-between p-2 rounded-lg border border-blue-500/30 bg-black/30 cursor-pointer">
                    <span className="text-xs text-neutral-300">
                        {override.analyze_post_media ? 'Send this post\'s images/videos to the AI' : 'Caption only for this post'}
                    </span>
                    <Toggle
                        checked={override.analyze_post_media ?? false}
                        onChange={(e) => setOverride(shortId, { analyze_post_media: e.target.checked })}
                    />
                </label>
            </OverrideField>

            {/* Keywords */}
            <OverrideField
                label="Keywords"
                isOverridden={override.keywords !== undefined}
                inheritedDisplay={config.keywords.join(', ') || '(no page-level keywords)'}
                onClear={() => setOverride(shortId, { keywords: undefined })}
                onEnable={() => setOverride(shortId, { keywords: config.keywords.length > 0 ? [...config.keywords] : [] })}
            >
                <input
                    type="text"
                    value={(override.keywords || []).join(', ')}
                    onChange={(e) =>
                        setOverride(shortId, {
                            keywords: e.target.value.split(',').map((s) => s.trim()).filter(Boolean),
                        })
                    }
                    placeholder="price, الثمن, how much"
                    className="w-full px-3 py-2 rounded-lg bg-black/40 border border-blue-500/30 text-xs text-white placeholder:text-neutral-600 focus:outline-none focus:border-blue-500/60"
                />
            </OverrideField>

            {/* Public reply */}
            <OverrideField
                label="Public reply"
                isOverridden={override.public_reply !== undefined}
                inheritedDisplay={config.public_reply || '(no page-level reply)'}
                onClear={() => setOverride(shortId, { public_reply: undefined })}
                onEnable={() => setOverride(shortId, { public_reply: config.public_reply || '' })}
                rightSlot={
                    override.public_reply !== undefined ? (
                        <span className="text-[10px] font-black text-neutral-400 uppercase tracking-widest">
                            {(override.public_reply || '').length} / 200
                        </span>
                    ) : null
                }
            >
                <Textarea
                    value={override.public_reply || ''}
                    onChange={(e) => setOverride(shortId, { public_reply: e.target.value.slice(0, 200) })}
                    rows={2}
                    placeholder="Custom reply for this post only"
                />
            </OverrideField>

            {/* Private intro */}
            <OverrideField
                label="Private intro"
                isOverridden={override.private_intro !== undefined}
                inheritedDisplay={config.private_intro || '(no page-level intro)'}
                onClear={() => setOverride(shortId, { private_intro: undefined })}
                onEnable={() => setOverride(shortId, { private_intro: config.private_intro || '' })}
                rightSlot={
                    override.private_intro !== undefined ? (
                        <span className="text-[10px] font-black text-neutral-400 uppercase tracking-widest">
                            {(override.private_intro || '').length} / 500
                        </span>
                    ) : null
                }
            >
                <Textarea
                    value={override.private_intro || ''}
                    onChange={(e) => setOverride(shortId, { private_intro: e.target.value.slice(0, 500) })}
                    rows={3}
                    placeholder="Custom intro for this post only"
                />
            </OverrideField>

            {/* AI filtering */}
            <OverrideField
                label="AI filtering"
                isOverridden={override.ai_filtering !== undefined}
                inheritedDisplay={config.ai_filtering ? 'Enabled (page default)' : 'Disabled (page default)'}
                onClear={() => setOverride(shortId, { ai_filtering: undefined })}
                onEnable={() => setOverride(shortId, { ai_filtering: !config.ai_filtering })}
            >
                <label className="flex items-center justify-between p-2 rounded-lg border border-blue-500/30 bg-black/30 cursor-pointer">
                    <span className="text-xs text-neutral-300">
                        {override.ai_filtering ? 'AI filtering ON for this post' : 'AI filtering OFF for this post'}
                    </span>
                    <Toggle
                        checked={override.ai_filtering ?? false}
                        onChange={(e) => setOverride(shortId, { ai_filtering: e.target.checked })}
                    />
                </label>
            </OverrideField>
        </div>
    );
};

// ───────────────────────────────────────────────────────────────────────────
// OverrideField — toggle between "Inherit page default" and "Override".
// Makes the inheritance contract crystal-clear: when off the user sees exactly
// what value will be used; when on, the input opens under full per-post control.
// ───────────────────────────────────────────────────────────────────────────

interface OverrideFieldProps {
    label: string;
    isOverridden: boolean;
    inheritedDisplay: string;
    onClear: () => void;
    onEnable: () => void;
    rightSlot?: React.ReactNode;
    children: React.ReactNode;
}

function OverrideField({
    label,
    isOverridden,
    inheritedDisplay,
    onClear,
    onEnable,
    rightSlot,
    children,
}: OverrideFieldProps) {
    return (
        <div className="space-y-2">
            <div className="flex items-center justify-between gap-3">
                <div className="flex items-center gap-2">
                    <span className="text-[10px] font-black text-neutral-500 uppercase tracking-widest">
                        {label}
                    </span>
                    <span
                        className={cn(
                            'inline-flex items-center px-1.5 py-0.5 rounded text-[9px] font-black uppercase tracking-wider transition-colors',
                            isOverridden
                                ? 'bg-blue-500/15 border border-blue-500/30 text-blue-300'
                                : 'bg-neutral-800/50 border border-neutral-700 text-neutral-400',
                        )}
                    >
                        {isOverridden ? 'Override' : 'Inherit'}
                    </span>
                </div>
                <div className="flex items-center gap-3">
                    {rightSlot}
                    <button
                        type="button"
                        onClick={() => (isOverridden ? onClear() : onEnable())}
                        className={cn(
                            'group relative inline-flex h-5 w-9 items-center rounded-full transition-colors',
                            isOverridden ? 'bg-blue-500' : 'bg-neutral-700 hover:bg-neutral-600',
                        )}
                        aria-pressed={isOverridden}
                    >
                        <span
                            className={cn(
                                'inline-block h-3.5 w-3.5 transform rounded-full bg-white transition-transform shadow',
                                isOverridden ? 'translate-x-5' : 'translate-x-1',
                            )}
                        />
                        <span className="kb-tooltip kb-tooltip-bottom">{isOverridden ? 'Clear override (use page default)' : 'Enable override'}</span>
                    </button>
                </div>
            </div>

            {isOverridden ? (
                children
            ) : (
                <div className="px-3 py-2 rounded-lg bg-black/30 border border-dashed border-neutral-800 text-[11px] text-neutral-500 italic">
                    <span className="text-neutral-600 mr-2">Using page default:</span>
                    <span className="text-neutral-400 break-words">{inheritedDisplay}</span>
                </div>
            )}
        </div>
    );
}
