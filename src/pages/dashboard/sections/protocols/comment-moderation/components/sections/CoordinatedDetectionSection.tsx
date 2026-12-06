/**
 * Coordinated Spam Detection — settings card.
 * Bot-net killer: N distinct users post the same content in a short window.
 *
 * Razex Xelite — kept self-contained.
 */

import { Users, Zap } from 'lucide-react';
import { cn } from '@/utils/cn';
import { Toggle, Slider } from '@/global/components/ui';
import type { CommentModerationConfig } from '@/supabase/types/protocols.types';

interface Props {
    config: CommentModerationConfig;
    onUpdate: (updates: Partial<CommentModerationConfig>) => void;
}

const CLUSTER_ACTIONS: Array<{ value: 'delete' | 'delete_and_ban'; label: string; help: string }> = [
    { value: 'delete', label: 'Mass-delete', help: 'Remove every comment in the cluster. Authors stay free to comment again.' },
    { value: 'delete_and_ban', label: 'Mass-delete + ban authors', help: 'Remove the cluster AND ban every author from the page. Recommended for clear bot attacks.' },
];

export const CoordinatedDetectionSection = ({ config, onUpdate }: Props) => {
    const enabled = config.enabled;
    const cfg = config.coordinated_detection;

    const set = (patch: Partial<typeof cfg>) =>
        onUpdate({ coordinated_detection: { ...cfg, ...patch } });

    return (
        <div
            className={cn(
                'p-6 sm:p-8 rounded-3xl border transition-all duration-300',
                enabled && cfg.enabled
                    ? 'bg-white/[0.03] border-white/10'
                    : 'bg-[#1A1A1A] border-neutral-800 opacity-60 grayscale-[0.5]',
            )}
        >
            <div className="flex items-start justify-between gap-4 mb-6">
                <div className="flex items-center gap-4">
                    <div className="p-3 rounded-2xl border bg-cyan-500/10 text-cyan-500 border-cyan-500/20">
                        <Users className="w-6 h-6" />
                    </div>
                    <div>
                        <h4 className="text-md font-black text-white uppercase tracking-tight">
                            Coordinated Spam Detection
                        </h4>
                        <p className="text-xs text-neutral-500 font-medium mt-0.5">
                            When {cfg.distinct_user_threshold}+ accounts post near-identical content within {cfg.window_seconds}s, the cluster is mass-actioned.
                        </p>
                    </div>
                </div>
                <Toggle
                    checked={cfg.enabled}
                    onChange={(e) => set({ enabled: e.target.checked })}
                    disabled={!enabled}
                />
            </div>

            <div className="space-y-5">
                <Slider
                    label="Detection window (seconds)"
                    description="How long the system remembers each comment hash. Shorter = stricter, fewer false positives."
                    min={15}
                    max={300}
                    step={5}
                    value={cfg.window_seconds}
                    onChange={(e) => set({ window_seconds: e.target.value })}
                    disabled={!enabled || !cfg.enabled}
                    formatValue={(v) => `${v}s`}
                    variant="cyan"
                />

                <Slider
                    label="Distinct user threshold"
                    description="Number of unique accounts posting the same content needed to trigger the cluster."
                    min={2}
                    max={10}
                    step={1}
                    value={cfg.distinct_user_threshold}
                    onChange={(e) => set({ distinct_user_threshold: e.target.value })}
                    disabled={!enabled || !cfg.enabled}
                    formatValue={(v) => `${v} accounts`}
                    variant="cyan"
                />

                <div className="space-y-2">
                    <span className="text-[10px] font-black text-neutral-500 uppercase tracking-widest">Cluster action</span>
                    <div className="flex flex-wrap gap-2">
                        {CLUSTER_ACTIONS.map((opt) => {
                            const selected = cfg.action === opt.value;
                            return (
                                <button
                                    key={opt.value}
                                    type="button"
                                    onClick={() => set({ action: opt.value })}
                                    disabled={!enabled || !cfg.enabled}
                                    className={cn(
                                        'flex-1 min-w-[180px] p-3 rounded-xl border text-left transition-all',
                                        selected
                                            ? 'border-cyan-500/40 bg-cyan-500/10 ring-1 ring-cyan-500/30'
                                            : 'border-neutral-800 bg-black/30 hover:border-neutral-700',
                                        (!enabled || !cfg.enabled) && 'opacity-50 cursor-not-allowed',
                                    )}
                                >
                                    <div className="flex items-center gap-2 mb-1">
                                        <Zap className={cn('w-4 h-4', selected ? 'text-cyan-300' : 'text-neutral-500')} />
                                        <span className={cn('text-xs font-bold uppercase tracking-wider', selected ? 'text-cyan-200' : 'text-neutral-300')}>
                                            {opt.label}
                                        </span>
                                    </div>
                                    <p className="text-[10px] text-neutral-500 leading-snug">{opt.help}</p>
                                </button>
                            );
                        })}
                    </div>
                </div>
            </div>
        </div>
    );
};
