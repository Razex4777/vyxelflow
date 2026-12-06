/**
 * General · Ask the Owner (Knowledge-Gap Escalation)
 * ─────────────────────────────────────────────────────────────────────────
 * Baseline behavior: when the AI doesn't know a concrete fact (price, timeline,
 * stock…) it raises a ticket in the Owner Inbox instead of guessing, mutes that
 * conversation, and (optionally) tells the customer it's checking. If the owner
 * doesn't answer within the SLA, the AI un-mutes and sends an honest fallback.
 *
 *   • ask_owner_enabled          — master switch
 *   • ask_owner_sla_minutes      — wait window before the AI auto-resumes
 *   • ask_owner_holding_enabled  — send a "let me check" message on escalation
 *   • ask_owner_holding_message  — custom holding copy (blank = built-in default)
 *
 * Razex Xelite — mirrors TakeoverCard aesthetic (#c5f04a).
 */

import { useId } from 'react';
import { motion } from 'framer-motion';
import { BrainCircuit, Info } from 'lucide-react';
import { Card, CardContent } from '@/global/components/ui';
import { cn } from '@/utils/cn';
import type { ChatbotSettings } from '@/supabase/types';

interface AskOwnerCardProps {
    settings: ChatbotSettings | null;
    updateSettings: (updates: Partial<ChatbotSettings>) => void;
}

const ACCENT = '#c5f04a';
const DEFAULT_HOLDING_PLACEHOLDER = 'سمحلي خويا 🙏 خليني نتأكد من التفاصيل مع الفريق ونرجعلك في أقرب وقت.';

function slaDisplay(min: number): string {
    if (min >= 60) {
        const h = Math.floor(min / 60);
        const m = min % 60;
        return m ? `${h}h ${m}m` : `${h}h`;
    }
    return `${min} min`;
}

export const AskOwnerCard = ({ settings, updateSettings }: AskOwnerCardProps) => {
    const settingsLoaded = settings !== null;
    const enabled = settings?.ask_owner_enabled ?? true;
    const sla = settings?.ask_owner_sla_minutes ?? 60;
    const holdingEnabled = settings?.ask_owner_holding_enabled ?? true;
    const holdingMessage = settings?.ask_owner_holding_message ?? '';
    const sectionDisabled = !enabled || !settingsLoaded;
    const dim = sectionDisabled ? 'opacity-40 pointer-events-none' : '';

    return (
        <Card className="border bg-[#1a1b23] border-white/[0.06]">
            <CardContent className="p-6 space-y-6">
                {/* Header + master switch */}
                <div className="flex items-center justify-between gap-4">
                    <div className="flex items-center gap-3">
                        <div className="p-2.5 rounded-xl bg-[#c5f04a]/10 text-[#c5f04a]"><BrainCircuit className="w-5 h-5" /></div>
                        <div>
                            <h3 className="text-sm font-semibold text-neutral-100">Ask the Owner</h3>
                            <p className="text-[11px] text-neutral-500">When the AI doesn't know, it asks you instead of guessing — then learns your answer forever.</p>
                        </div>
                    </div>
                    <Switch checked={enabled} onClick={() => updateSettings({ ask_owner_enabled: !enabled })} ariaLabel="Ask the Owner enabled" disabled={!settingsLoaded} />
                </div>

                <div className={cn('space-y-6', dim)}>
                    {/* SLA window */}
                    <Slider
                        label="Auto-resume SLA"
                        hint="How long the AI waits for your answer before it un-mutes and sends the customer an honest 'sorry for the wait' fallback. You also get a notification + email when this fires."
                        value={sla}
                        min={5}
                        max={180}
                        step={5}
                        display={slaDisplay(sla)}
                        onChange={(v) => updateSettings({ ask_owner_sla_minutes: v })}
                        disabled={sectionDisabled}
                    />

                    {/* Holding message */}
                    <div className="space-y-3 p-4 rounded-xl bg-black/30 border border-white/[0.05]">
                        <div className="flex items-center justify-between gap-4">
                            <div className="space-y-0.5">
                                <div className="flex items-center gap-2">
                                    <span className="text-xs font-bold text-neutral-200 uppercase tracking-wider">Holding message</span>
                                    <span className="text-[9px] font-black uppercase tracking-wider px-1.5 py-0.5 rounded bg-[#c5f04a]/10 text-[#c5f04a]">Recommended</span>
                                </div>
                                <p className="text-[11px] text-neutral-500">Reassure the customer the moment the AI escalates, so they're never left on read.</p>
                            </div>
                            <Switch checked={holdingEnabled} onClick={() => updateSettings({ ask_owner_holding_enabled: !holdingEnabled })} ariaLabel="Holding message enabled" disabled={sectionDisabled} />
                        </div>
                        <textarea
                            value={holdingMessage}
                            disabled={!holdingEnabled}
                            onChange={(e) => updateSettings({ ask_owner_holding_message: e.target.value })}
                            placeholder={DEFAULT_HOLDING_PLACEHOLDER}
                            rows={2}
                            dir="auto"
                            className={cn(
                                'w-full resize-none rounded-lg bg-black/40 border border-white/[0.07] px-3 py-2 text-[12px] text-neutral-100 placeholder:text-neutral-600 focus:outline-none focus:border-[#c5f04a]/40 transition-colors',
                                !holdingEnabled && 'opacity-40 cursor-not-allowed',
                            )}
                        />
                        <p className="text-[10px] text-neutral-600">Leave blank to use the built-in default.</p>
                    </div>
                </div>
            </CardContent>
        </Card>
    );
};

// ─────────────────────────────────────────────────────────────────────────

function Switch({ checked, onClick, ariaLabel, disabled }: { checked: boolean; onClick: () => void; ariaLabel: string; disabled?: boolean }) {
    return (
        <button
            type="button"
            role="switch"
            aria-checked={checked}
            aria-label={ariaLabel}
            disabled={disabled}
            onClick={onClick}
            className={cn(
                'relative shrink-0 inline-flex items-center w-[44px] h-[24px] rounded-full transition-colors duration-300 outline-none',
                disabled ? 'cursor-not-allowed' : 'cursor-pointer',
                checked ? 'bg-[#c5f04a]' : 'bg-white/[0.08] border border-white/[0.1]',
            )}
        >
            <motion.span
                animate={{ x: checked ? 20 : 2 }}
                transition={{ type: 'spring', stiffness: 600, damping: 32 }}
                className={cn('absolute top-[3px] left-0 w-[18px] h-[18px] rounded-full', checked ? 'bg-[#0a0b0d]' : 'bg-neutral-400')}
            />
        </button>
    );
}

interface SliderProps {
    label: string;
    hint: string;
    value: number;
    min: number;
    max: number;
    step: number;
    display: string;
    onChange: (v: number) => void;
    disabled?: boolean;
}

function Slider({ label, hint, value, min, max, step, display, onChange, disabled }: SliderProps) {
    const inputId = useId();
    return (
        <div className="space-y-3">
            <div className="flex justify-between items-center">
                <div className="flex items-center gap-2">
                    <span className="text-[10px] font-black text-neutral-500 uppercase tracking-widest">{label}</span>
                    <span className="group relative">
                        <Info className="w-3 h-3 text-neutral-600 cursor-help" />
                        <span className="kb-tooltip kb-tooltip-top w-60 !whitespace-normal leading-relaxed !p-2">
                            {hint}
                        </span>
                    </span>
                </div>
                <span className="text-xs font-black" style={{ color: ACCENT }}>{display}</span>
            </div>
            <div className="relative flex items-center w-full h-5">
                <div className="absolute w-full h-1.5 bg-neutral-900/80 rounded-full overflow-hidden border border-white/5">
                    <div className="h-full transition-all duration-150 ease-out" style={{ width: `${((value - min) / (max - min)) * 100}%`, backgroundColor: ACCENT }} />
                </div>
                <label htmlFor={inputId} className="sr-only">{label}</label>
                <input
                    id={inputId}
                    type="range"
                    min={min}
                    max={max}
                    step={step}
                    value={value}
                    disabled={disabled}
                    onChange={(e) => onChange(parseInt(e.target.value, 10))}
                    className="absolute w-full h-full appearance-none bg-transparent cursor-pointer z-10 focus:outline-none [&::-webkit-slider-thumb]:appearance-none [&::-webkit-slider-thumb]:w-4 [&::-webkit-slider-thumb]:h-4 [&::-webkit-slider-thumb]:rounded-full [&::-webkit-slider-thumb]:bg-white [&::-webkit-slider-thumb]:border [&::-webkit-slider-thumb]:border-neutral-200 [&::-webkit-slider-thumb]:shadow-md [&::-webkit-slider-thumb]:hover:scale-110 [&::-webkit-slider-thumb]:transition-all [&::-moz-range-thumb]:w-4 [&::-moz-range-thumb]:h-4 [&::-moz-range-thumb]:rounded-full [&::-moz-range-thumb]:bg-white [&::-moz-range-thumb]:border [&::-moz-range-thumb]:border-neutral-200 [&::-moz-range-thumb]:shadow-md [&::-moz-range-thumb]:transition-all"
                />
            </div>
            <div className="flex justify-between text-[10px] font-black text-neutral-600 uppercase tracking-widest">
                <span>{min} min</span>
                <span>{slaDisplay(max)}</span>
            </div>
        </div>
    );
}
