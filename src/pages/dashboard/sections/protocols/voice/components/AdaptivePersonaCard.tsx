/**
 * AdaptivePersonaCard — Voice Protocol settings block for the
 * Adaptive Voice Persona feature.
 * ─────────────────────────────────────────────────────────────────────────
 * The AI re-tunes voice DELIVERY per customer (pace / warmth / formality /
 * dialect register) from their talking style, re-analyzed every ~8 messages.
 * The owner's configured profile stays the brand contract — only delivery
 * adapts, never identity. Master toggle + adaptation-intensity selector.
 */

import { motion, AnimatePresence } from 'framer-motion';
import { Fingerprint, Feather, Scale, Copy, Layers, Replace } from 'lucide-react';
import { Card, Toggle } from '@/global/components/ui';
import { cn } from '@/utils/cn';
import type { VoiceConfig, AdaptivePersonaIntensity, AdaptivePersonaMode } from '@/supabase/types/protocols.types';

interface IntensityOption {
    id: AdaptivePersonaIntensity;
    label: string;
    icon: typeof Feather;
    desc: string;
}

const INTENSITY_OPTIONS: IntensityOption[] = [
    { id: 'subtle', label: 'Subtle', icon: Feather, desc: 'Gentle nudges to pacing and warmth. Stays closest to your brand default.' },
    { id: 'balanced', label: 'Balanced', icon: Scale, desc: 'Noticeably mirrors each customer\'s energy, formality and dialect register.' },
    { id: 'full', label: 'Full Mirror', icon: Copy, desc: 'Strongly adapts delivery to match how each customer talks.' },
];

interface ModeOption {
    id: AdaptivePersonaMode;
    label: string;
    icon: typeof Layers;
    desc: string;
}

const MODE_OPTIONS: ModeOption[] = [
    { id: 'append', label: 'Append', icon: Layers, desc: 'Learned delivery notes are layered on top of your Director\'s Notes — yours stay the base.' },
    { id: 'replace', label: 'Replace', icon: Replace, desc: 'Learned notes fully rewrite the delivery per customer. Identity (§1/§2/§4) is never touched.' },
];

interface AdaptivePersonaCardProps {
    config: VoiceConfig;
    onUpdate: (updates: Partial<VoiceConfig>) => void;
    /** Whether the voice engine can fire at all (tts_mode !== 'text_only') */
    voiceEnabled: boolean;
}

export const AdaptivePersonaCard = ({ config, onUpdate, voiceEnabled }: AdaptivePersonaCardProps) => {
    const enabled = config.adaptive_persona_enabled;
    const intensity = config.adaptive_persona_intensity ?? 'balanced';
    const mode = config.adaptive_persona_mode ?? 'append';

    return (
        <Card className={cn(
            'overflow-hidden bg-[#1a1b23] border-white/[0.06]',
            !voiceEnabled && 'opacity-60 grayscale-[0.5] pointer-events-none',
        )}>
            {/* ── Header ── */}
            <div className="p-6 border-b border-white/[0.04] flex flex-col gap-4 sm:flex-row sm:items-center justify-between">
                <div className="flex items-center gap-4">
                    <div className="p-3 rounded-xl bg-[#c5f04a]/10 text-[#c5f04a]">
                        <Fingerprint className="w-6 h-6" />
                    </div>
                    <div>
                        <h3 className="font-bold text-lg text-white flex items-center gap-2">
                            Adaptive Persona
                            <span className="text-[9px] font-bold uppercase tracking-wider px-2 py-0.5 rounded-md bg-[#c5f04a]/10 text-[#c5f04a] border border-[#c5f04a]/20">
                                Self-tuning
                            </span>
                        </h3>
                        <p className="text-sm text-neutral-500 max-w-xl">
                            The AI studies how each customer talks and re-tunes the voice delivery for them —
                            per customer, never globally. Your character and identity stay untouched.
                        </p>
                    </div>
                </div>
                <Toggle
                    checked={enabled}
                    onChange={(e) => onUpdate({ adaptive_persona_enabled: e.target.checked })}
                />
            </div>

            {/* ── Intensity selector ── */}
            <AnimatePresence initial={false}>
                {enabled && (
                    <motion.div
                        initial={{ height: 0, opacity: 0 }}
                        animate={{ height: 'auto', opacity: 1 }}
                        exit={{ height: 0, opacity: 0 }}
                        className="overflow-hidden"
                    >
                        <div className="p-6 space-y-4">
                            <div>
                                <h4 className="text-sm font-bold text-white">Adaptation Intensity</h4>
                                <p className="text-xs text-neutral-500 mt-0.5">
                                    How far the delivery may drift from your configured profile.
                                </p>
                            </div>
                            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                                {INTENSITY_OPTIONS.map((opt) => {
                                    const isActive = intensity === opt.id;
                                    return (
                                        <button
                                            key={opt.id}
                                            onClick={() => onUpdate({ adaptive_persona_intensity: opt.id })}
                                            className={cn(
                                                'relative p-4 rounded-xl border text-left transition-all duration-200 flex flex-col gap-2.5 group',
                                                isActive
                                                    ? 'bg-[#c5f04a]/[0.06] border-[#c5f04a]/40'
                                                    : 'bg-transparent border-white/[0.06] hover:bg-white/[0.02] hover:border-white/[0.1]',
                                            )}
                                        >
                                            <div className="flex justify-between items-start w-full">
                                                <opt.icon className={cn(
                                                    'w-5 h-5',
                                                    isActive ? 'text-[#c5f04a]' : 'text-neutral-400 group-hover:text-neutral-300',
                                                )} />
                                                {isActive && (
                                                    <div className="w-2 h-2 rounded-full bg-[#c5f04a]" />
                                                )}
                                            </div>
                                            <div>
                                                <div className={cn(
                                                    'font-semibold text-sm mb-1',
                                                    isActive ? 'text-white' : 'text-neutral-300',
                                                )}>
                                                    {opt.label}
                                                </div>
                                                <div className="text-xs leading-relaxed text-neutral-500">{opt.desc}</div>
                                            </div>
                                        </button>
                                    );
                                })}
                            </div>
                            {/* ── Merge mode selector ── */}
                            <div className="pt-2">
                                <h4 className="text-sm font-bold text-white">Profile Update Mode</h4>
                                <p className="text-xs text-neutral-500 mt-0.5">
                                    How the learned delivery notes combine with your Director's Notes.
                                </p>
                            </div>
                            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                                {MODE_OPTIONS.map((opt) => {
                                    const isActive = mode === opt.id;
                                    return (
                                        <button
                                            key={opt.id}
                                            onClick={() => onUpdate({ adaptive_persona_mode: opt.id })}
                                            className={cn(
                                                'relative p-4 rounded-xl border text-left transition-all duration-200 flex flex-col gap-2.5 group',
                                                isActive
                                                    ? 'bg-[#c5f04a]/[0.06] border-[#c5f04a]/40'
                                                    : 'bg-transparent border-white/[0.06] hover:bg-white/[0.02] hover:border-white/[0.1]',
                                            )}
                                        >
                                            <div className="flex justify-between items-start w-full">
                                                <opt.icon className={cn(
                                                    'w-5 h-5',
                                                    isActive ? 'text-[#c5f04a]' : 'text-neutral-400 group-hover:text-neutral-300',
                                                )} />
                                                {isActive && (
                                                    <div className="w-2 h-2 rounded-full bg-[#c5f04a]" />
                                                )}
                                            </div>
                                            <div>
                                                <div className={cn(
                                                    'font-semibold text-sm mb-1',
                                                    isActive ? 'text-white' : 'text-neutral-300',
                                                )}>
                                                    {opt.label}
                                                </div>
                                                <div className="text-xs leading-relaxed text-neutral-500">{opt.desc}</div>
                                            </div>
                                        </button>
                                    );
                                })}
                            </div>
                            <p className="text-[11px] text-neutral-600 leading-relaxed">
                                Style re-analyzed roughly every 8 customer messages. Angry or rude customers always get a
                                calm, reassuring delivery — the AI mirrors style, never behavior. See each customer's
                                learned style fingerprint in the Live Inbox. While self-tuning is on, your voice profile
                                opens read-only — the AI owns delivery tuning.
                            </p>
                        </div>
                    </motion.div>
                )}
            </AnimatePresence>
        </Card>
    );
};
