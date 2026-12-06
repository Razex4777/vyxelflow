import { Clock, MessageSquare, Repeat, Hourglass } from 'lucide-react';
import { cn } from '@/utils/cn';
import { Slider } from '@/global/components/ui';
import type { AnticipatorySoulConfig } from '@/supabase/types/protocols.types';
import { SoulIntelligenceSettings } from './SoulIntelligenceSettings';

interface AnticipatorySoulSettingsProps {
    config: AnticipatorySoulConfig;
    onUpdate: (updates: Partial<AnticipatorySoulConfig>) => void;
}

/* ─── Card chrome — shared shell for every settings tile ─────── */

interface CardProps {
    icon: typeof Clock;
    iconAccent: string;     // hex like '#fbbf24'
    title: string;
    subtitle: string;
    enabled: boolean;
    children: React.ReactNode;
}

const SettingCard = ({ icon: Icon, iconAccent, title, subtitle, enabled, children }: CardProps) => {
    return (
        <div
            className={cn(
                'relative rounded-2xl bg-[#1a1b23] border transition-all duration-300 overflow-hidden',
                enabled
                    ? 'border-white/[0.06] hover:border-white/[0.12]'
                    : 'border-neutral-800 opacity-60 grayscale-[0.4]'
            )}
        >
            {/* Top-edge highlight */}
            <div
                className="absolute top-0 left-0 w-full h-px pointer-events-none"
                style={{
                    background:
                        'linear-gradient(90deg, transparent 10%, rgba(255,255,255,0.04) 50%, transparent 90%)',
                }}
            />
            {/* Bottom accent bar — tinted to the card's icon color when enabled */}
            <div
                className="absolute bottom-0 left-0 w-full h-0.5 pointer-events-none transition-opacity duration-300"
                style={{
                    background: `linear-gradient(90deg, transparent 5%, ${iconAccent}40 50%, transparent 95%)`,
                    opacity: enabled ? 1 : 0,
                }}
            />
            {/* Ambient corner glow */}
            <div
                className="absolute -top-12 right-0 w-40 h-40 pointer-events-none rounded-full blur-3xl transition-opacity duration-300"
                style={{
                    backgroundColor: iconAccent + '14',
                    opacity: enabled ? 0.5 : 0,
                }}
            />

            <div className="relative p-6 sm:p-7">
                {/* Header */}
                <div className="flex items-start gap-3 mb-6">
                    <div
                        className="w-11 h-11 rounded-xl flex items-center justify-center shrink-0"
                        style={{
                            backgroundColor: iconAccent + '14',
                            boxShadow: `0 0 0 1px ${iconAccent}30, 0 0 12px -3px ${iconAccent}40`,
                        }}
                    >
                        <Icon className="w-5 h-5" style={{ color: iconAccent }} />
                    </div>
                    <div className="min-w-0 flex-1">
                        <h4 className="text-sm font-bold text-white tracking-tight leading-tight">
                            {title}
                        </h4>
                        <p className="text-[12px] text-neutral-400 mt-1 leading-relaxed">
                            {subtitle}
                        </p>
                    </div>
                </div>

                {children}
            </div>
        </div>
    );
};

/* ─── Range bookend labels (e.g. "1H" → "48H") ───────────────── */

const RangeBookends = ({ left, right }: { left: string; right: string }) => (
    <div className="flex justify-between text-[10px] font-bold uppercase tracking-widest text-neutral-600 px-0.5">
        <span>{left}</span>
        <span>{right}</span>
    </div>
);

/* ─── Settings page ──────────────────────────────────────────── */

export const AnticipatorySoulSettings = ({ config, onUpdate }: AnticipatorySoulSettingsProps) => {
    const enabled = config.enabled;

    return (
        <div className="space-y-5 pb-12">
            <SoulIntelligenceSettings config={config} onUpdate={onUpdate} />
            {/* Two top cards side by side */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
                {/* Wait Threshold */}
                <SettingCard
                    icon={Hourglass}
                    iconAccent="#fbbf24"
                    title="Wait Threshold"
                    subtitle={`Hours of silence after "seen" before the AI follows up.`}
                    enabled={enabled}
                >
                    <Slider
                        value={config.wait_hours}
                        min={1}
                        max={48}
                        step={1}
                        onChange={(e) => onUpdate({ wait_hours: e.target.value })}
                        disabled={!enabled}
                        variant="safety"
                        label="Duration"
                        formatValue={(v) => `${v}h`}
                    />
                    <div className="mt-2">
                        <RangeBookends left="1 H" right="48 H" />
                    </div>
                </SettingCard>

                {/* Cooldown Interval */}
                <SettingCard
                    icon={Clock}
                    iconAccent="#60a5fa"
                    title="Cooldown Interval"
                    subtitle="Minimum time between follow-up attempts to the same customer."
                    enabled={enabled}
                >
                    <Slider
                        value={config.repetition_interval_hours}
                        min={1}
                        max={5}
                        step={1}
                        onChange={(e) => onUpdate({ repetition_interval_hours: e.target.value })}
                        disabled={!enabled}
                        variant="cyan"
                        label="Interval"
                        formatValue={(v) => `${v}h`}
                    />
                    <div className="mt-2">
                        <RangeBookends left="1 H" right="5 H" />
                    </div>
                </SettingCard>
            </div>

            {/* Repetition Limit */}
            <SettingCard
                icon={Repeat}
                iconAccent="#a78bfa"
                title="Repetition Limit"
                subtitle="Maximum number of follow-ups before the AI stops trying."
                enabled={enabled}
            >
                <div className="space-y-3">
                    <div className="flex items-center justify-between mb-2">
                        <label className="text-sm font-bold text-neutral-300 tracking-wide">
                            Max Messages
                        </label>
                        <span
                            className="text-xs font-mono font-bold px-2 py-0.5 rounded-md bg-white/[0.04] border border-white/[0.08]"
                            style={{ color: '#a78bfa' }}
                        >
                            {config.max_repetitions}x
                        </span>
                    </div>
                    <div className="grid grid-cols-5 gap-2">
                        {[1, 2, 3, 4, 5].map((num) => {
                            const isActive = config.max_repetitions === num;
                            return (
                                <button
                                    key={num}
                                    onClick={() => onUpdate({ max_repetitions: num })}
                                    disabled={!enabled}
                                    aria-pressed={isActive}
                                    className={cn(
                                        'py-3 rounded-xl border text-sm font-bold transition-all duration-200 cursor-pointer',
                                        'disabled:cursor-not-allowed disabled:opacity-50',
                                        isActive
                                            ? 'text-white'
                                            : 'bg-white/[0.02] border-white/[0.06] text-neutral-500 hover:bg-white/[0.04] hover:text-neutral-300 hover:border-white/[0.10]'
                                    )}
                                    style={
                                        isActive
                                            ? {
                                                  backgroundColor: 'rgba(167,139,250,0.15)',
                                                  borderColor: 'rgba(167,139,250,0.40)',
                                                  boxShadow:
                                                      '0 0 18px -4px rgba(167,139,250,0.45), inset 0 1px 1px rgba(255,255,255,0.08)',
                                              }
                                            : undefined
                                    }
                                >
                                    {num}
                                </button>
                            );
                        })}
                    </div>
                </div>
            </SettingCard>

            {/* Custom Re-engagement Logic */}
            <SettingCard
                icon={MessageSquare}
                iconAccent="#34d399"
                title="Custom Re-engagement Logic"
                subtitle="Optional guidance for the AI when crafting the follow-up message."
                enabled={enabled}
            >
                <div className="space-y-2">
                    <label className="text-[10px] font-bold uppercase tracking-widest text-neutral-500">
                        AI Guidance (optional)
                    </label>
                    <textarea
                        value={config.custom_instruction || ''}
                        onChange={(e) => onUpdate({ custom_instruction: e.target.value || null })}
                        disabled={!enabled}
                        placeholder="e.g., If they didn't reply to a price, offer a small discount or ask if they need a payment plan."
                        className={cn(
                            'w-full h-28 px-4 py-3.5 rounded-xl text-sm leading-relaxed font-medium resize-none transition-all duration-200',
                            'bg-white/[0.02] border border-white/[0.06] text-neutral-100 placeholder:text-neutral-600',
                            'focus:outline-none focus:border-emerald-400/40 focus:bg-white/[0.04]',
                            'disabled:opacity-50 disabled:cursor-not-allowed'
                        )}
                    />
                    <p className="text-[11px] text-neutral-500 leading-relaxed">
                        Leave blank to let the AI use its own judgment based on the conversation history.
                    </p>
                </div>
            </SettingCard>
        </div>
    );
};
