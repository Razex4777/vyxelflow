/**
 * Comment Bridge — Bulk Override Apply Bar
 * ─────────────────────────────────────────────────────────────────────────
 * "Set the same config across many posts in one move." Instead of expanding
 * each whitelisted post and editing it by hand, pick a destination / AI-reply /
 * media setting here and hit Apply — it writes those overrides onto EVERY post
 * currently in the whitelist. A second click can wipe overrides from all of
 * them just as fast.
 *
 * No tri-state "keep" — every control is a plain On/Off (or DM/Public). The bar
 * seeds itself from the page-level defaults, you adjust, then Apply stamps all
 * selected posts with exactly what's shown. Choices persist after applying so
 * you can see what you set (they don't snap back).
 *
 * Razex Xelite — self-contained, local draft state, <160 lines.
 */

import { useState } from 'react';
import { Layers, Check, Eraser } from 'lucide-react';
import { cn } from '@/utils/cn';
import type {
    CommentBridgeConfig,
    CommentBridgePostOverride,
    CommentBridgeReplyDestination,
} from '@/supabase/types/protocols.types';

interface Props {
    config: CommentBridgeConfig;
    onUpdate: (updates: Partial<CommentBridgeConfig>) => void;
}

export const BulkApplyBar = ({ config, onUpdate }: Props) => {
    const ids = config.selected_post_ids;
    // Seed from the page-level defaults so "Apply" starts from a sane baseline.
    const [dest, setDest] = useState<CommentBridgeReplyDestination>(config.reply_destination);
    const [aiReply, setAiReply] = useState<boolean>(config.ai_reply);
    const [media, setMedia] = useState<boolean>(config.analyze_post_media);
    const [justApplied, setJustApplied] = useState(false);

    if (config.scope_mode !== 'whitelist' || ids.length === 0) return null;

    function apply() {
        const next = { ...config.post_overrides };
        for (const id of ids) {
            next[id] = {
                ...(next[id] || {}),
                reply_destination: dest,
                ai_reply: aiReply,
                analyze_post_media: media,
            } as CommentBridgePostOverride;
        }
        onUpdate({ post_overrides: next });
        setJustApplied(true);
        setTimeout(() => setJustApplied(false), 1800);
    }

    function clearAll() {
        const next = { ...config.post_overrides };
        for (const id of ids) delete next[id];
        onUpdate({ post_overrides: next });
    }

    return (
        <div className="mb-4 p-4 rounded-2xl border border-indigo-500/20 bg-indigo-500/[0.06]">
            <div className="flex items-center gap-2 mb-3">
                <Layers className="w-4 h-4 text-indigo-300" />
                <span className="text-xs font-black text-indigo-200 uppercase tracking-wider">
                    Bulk apply to all {ids.length} selected
                </span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <PickRow
                    label="Destination"
                    options={[
                        { v: 'dm', t: '💬 DM' },
                        { v: 'public', t: '🌐 Public' },
                    ]}
                    value={dest}
                    onPick={(v) => setDest(v as CommentBridgeReplyDestination)}
                />
                <PickRow
                    label="AI reply"
                    options={[
                        { v: 'true', t: 'On' },
                        { v: 'false', t: 'Off' },
                    ]}
                    value={String(aiReply)}
                    onPick={(v) => setAiReply(v === 'true')}
                />
                <PickRow
                    label="Analyze media"
                    options={[
                        { v: 'true', t: 'On' },
                        { v: 'false', t: 'Off' },
                    ]}
                    value={String(media)}
                    onPick={(v) => setMedia(v === 'true')}
                />
            </div>

            <div className="flex items-center gap-2 mt-3">
                <button
                    type="button"
                    onClick={apply}
                    className="flex items-center gap-2 px-3 py-2 rounded-lg text-xs font-black uppercase tracking-wider transition-all bg-indigo-600 hover:bg-indigo-500 text-white"
                >
                    <Check className="w-3.5 h-3.5" />
                    {justApplied ? `Applied to ${ids.length} ✓` : `Apply to ${ids.length}`}
                </button>
                <button
                    type="button"
                    onClick={clearAll}
                    className="group flex items-center gap-2 px-3 py-2 rounded-lg text-xs font-bold uppercase tracking-wider border border-neutral-800 bg-black/30 text-neutral-400 hover:text-rose-300 hover:border-rose-500/30 transition-all relative"
                >
                    <Eraser className="w-3.5 h-3.5" />
                    Clear overrides
                    <span className="kb-tooltip kb-tooltip-bottom">Remove all per-post overrides from the selected posts</span>
                </button>
            </div>
        </div>
    );
};

// ───────────────────────────────────────────────────────────────────────────

interface PickRowProps {
    label: string;
    options: Array<{ v: string; t: string }>;
    value: string;
    onPick: (v: string) => void;
}

function PickRow({ label, options, value, onPick }: PickRowProps) {
    return (
        <div>
            <span className="text-[10px] font-black text-neutral-500 uppercase tracking-widest">{label}</span>
            <div className="grid grid-cols-2 gap-1 mt-1">
                {options.map((o) => {
                    const active = value === o.v;
                    return (
                        <button
                            key={o.v}
                            type="button"
                            onClick={() => onPick(o.v)}
                            className={cn(
                                'px-2 py-1.5 rounded-lg border text-[11px] font-bold transition-all',
                                active
                                    ? 'border-indigo-500/40 bg-indigo-500/10 text-indigo-200 ring-1 ring-indigo-500/30'
                                    : 'border-neutral-800 bg-black/30 text-neutral-400 hover:border-neutral-700',
                            )}
                        >
                            {o.t}
                        </button>
                    );
                })}
            </div>
        </div>
    );
}
