/**
 * Repeat Offender Tracker — settings card with escalation ladder.
 *
 * The ladder lets the operator pick which strike count upgrades the
 * action. A keyword-only "hide" can be force-promoted to "delete" on the
 * 2nd strike and a full page-level "ban" on the 3rd. Set any rung to
 * `Off` to skip it.
 *
 * Razex Xelite — kept self-contained so it stays under 200 lines.
 */

import { Gavel, Bell, ArrowDown } from 'lucide-react';
import { cn } from '@/utils/cn';
import { Toggle, Slider } from '@/global/components/ui';
import type { CommentModerationConfig } from '@/supabase/types/protocols.types';

interface Props {
    config: CommentModerationConfig;
    onUpdate: (updates: Partial<CommentModerationConfig>) => void;
}

/** Render a "rung" picker: Off | 2 | 3 | 4 | 5 */
function RungPicker({
    label,
    description,
    color,
    value,
    onChange,
    disabled,
    allowOff = true,
    options = [2, 3, 4, 5, 6, 7, 10],
}: {
    label: string;
    description: string;
    color: 'amber' | 'rose' | 'red';
    value: number | null;
    onChange: (v: number | null) => void;
    disabled?: boolean;
    allowOff?: boolean;
    options?: number[];
}) {
    const colorRing = {
        amber: 'border-amber-500/40 bg-amber-500/10 text-amber-200 ring-amber-500/30',
        rose: 'border-rose-500/40 bg-rose-500/10 text-rose-200 ring-rose-500/30',
        red: 'border-red-500/40 bg-red-500/10 text-red-200 ring-red-500/30',
    }[color];

    return (
        <div className="space-y-2">
            <div className="flex justify-between items-baseline px-1">
                <span className="text-[11px] font-bold text-white">{label}</span>
                <span className="text-[10px] text-neutral-500">{description}</span>
            </div>
            <div className="flex flex-wrap gap-1.5">
                {allowOff && (
                    <button
                        type="button"
                        onClick={() => onChange(null)}
                        disabled={disabled}
                        className={cn(
                            'px-3 py-1.5 rounded-lg border text-[11px] font-bold uppercase tracking-wider transition-all',
                            value === null
                                ? 'border-neutral-600 bg-neutral-800 text-neutral-200'
                                : 'border-neutral-800 bg-black/30 text-neutral-500 hover:border-neutral-700',
                            disabled && 'opacity-50 cursor-not-allowed',
                        )}
                    >
                        Off
                    </button>
                )}
                {options.map((n) => {
                    const selected = value === n;
                    return (
                        <button
                            key={n}
                            type="button"
                            onClick={() => onChange(n)}
                            disabled={disabled}
                            className={cn(
                                'px-3 py-1.5 rounded-lg border text-[11px] font-bold uppercase tracking-wider transition-all',
                                selected
                                    ? `${colorRing} ring-1`
                                    : 'border-neutral-800 bg-black/30 text-neutral-300 hover:border-neutral-700',
                                disabled && 'opacity-50 cursor-not-allowed',
                            )}
                        >
                            {n} strikes
                        </button>
                    );
                })}
            </div>
        </div>
    );
}

export const RepeatOffenderSection = ({ config, onUpdate }: Props) => {
    const enabled = config.enabled;
    const cfg = config.repeat_offender;

    const set = (patch: Partial<typeof cfg>) =>
        onUpdate({ repeat_offender: { ...cfg, ...patch } });

    const disabled = !enabled || !cfg.enabled;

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
                    <div className="p-3 rounded-2xl border bg-orange-500/10 text-orange-500 border-orange-500/20">
                        <Gavel className="w-6 h-6" />
                    </div>
                    <div>
                        <h4 className="text-md font-black text-white uppercase tracking-tight">
                            Repeat Offender Tracker
                        </h4>
                        <p className="text-xs text-neutral-500 font-medium mt-0.5">
                            Strikes accumulate per user inside a rolling window. Use the ladder below to escalate the action automatically.
                        </p>
                    </div>
                </div>
                <Toggle
                    checked={cfg.enabled}
                    onChange={(e) => set({ enabled: e.target.checked })}
                    disabled={!enabled}
                />
            </div>

            <div className="space-y-6">
                <Slider
                    label="Strike window (days)"
                    description="Strikes older than this don't count toward any rung. Resets the user to a clean slate."
                    min={1}
                    max={90}
                    step={1}
                    value={cfg.strike_window_days}
                    onChange={(e) => set({ strike_window_days: e.target.value })}
                    disabled={disabled}
                    formatValue={(v) => `${v}d`}
                    variant="safety"
                />

                {/* ── Escalation Ladder ── */}
                <div className="p-4 rounded-2xl bg-black/20 border border-white/5 space-y-4">
                    <div className="flex items-center gap-2">
                        <ArrowDown className="w-4 h-4 text-orange-400" />
                        <span className="text-[10px] font-black text-neutral-400 uppercase tracking-widest">
                            Escalation ladder — ratchets up only
                        </span>
                    </div>

                    <RungPicker
                        label="Force HIDE at strike"
                        description="Promote weaker actions (flag) to hide"
                        color="amber"
                        value={cfg.escalate_to_hide_at_strike}
                        onChange={(v) => set({ escalate_to_hide_at_strike: v })}
                        disabled={disabled}
                    />

                    <RungPicker
                        label="Force DELETE at strike"
                        description="Promote hide to permanent delete"
                        color="rose"
                        value={cfg.escalate_to_delete_at_strike}
                        onChange={(v) => set({ escalate_to_delete_at_strike: v })}
                        disabled={disabled}
                    />

                    <RungPicker
                        label="BAN from page at strike"
                        description="Permanent ban via Graph /blocked"
                        color="red"
                        value={cfg.ban_threshold > 0 ? cfg.ban_threshold : null}
                        onChange={(v) => set({ ban_threshold: v ?? 0 })}
                        disabled={disabled}
                    />

                    <p className="text-[10px] text-neutral-500 leading-snug italic px-1">
                        Tip: a typical setup is <span className="text-amber-300">no hide rung</span>, <span className="text-rose-300">delete on strike 2</span>, <span className="text-red-300">ban on strike 3</span>. The ladder only ever upgrades — it never downgrades the original detection action.
                    </p>
                </div>

                <label
                    className={cn(
                        'flex items-center justify-between p-4 rounded-xl border bg-black/30 cursor-pointer',
                        cfg.notify_on_ban
                            ? 'border-orange-500/30 bg-orange-500/5'
                            : 'border-neutral-800',
                        disabled && 'opacity-50 cursor-not-allowed',
                    )}
                >
                    <div>
                        <div className="text-sm font-bold text-white flex items-center gap-2">
                            <Bell className="w-4 h-4 text-orange-400" />
                            Notify admin on every escalation
                        </div>
                        <div className="text-[11px] text-neutral-500 mt-1">
                            High-priority notification when the ladder upgrades an action or bans a user.
                        </div>
                    </div>
                    <Toggle
                        checked={cfg.notify_on_ban}
                        onChange={(e) => set({ notify_on_ban: e.target.checked })}
                        disabled={disabled}
                    />
                </label>
            </div>
        </div>
    );
};
