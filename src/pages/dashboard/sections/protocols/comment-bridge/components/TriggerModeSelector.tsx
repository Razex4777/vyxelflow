/**
 * Comment Bridge — Trigger Mode Selector
 * ─────────────────────────────────────────────────────────────────────────
 * The single most important decision for the Bridge: WHICH comments does it
 * answer? Three mutually-exclusive modes, presented as big tappable cards:
 *
 *   🌐 Reply to Everyone  — fire on every comment, never miss anyone
 *   🔑 Fixed Keywords     — only keyword matches (Smart Keywords AI shows here)
 *   ❓ Questions Only      — AI fires only on genuine questions / inquiries
 *
 * Razex Xelite — self-contained presentational component (<150 lines).
 */

import { Globe, KeyRound, HelpCircle } from 'lucide-react';
import { cn } from '@/utils/cn';
import type { CommentBridgeTriggerMode } from '@/supabase/types/protocols.types';

interface Props {
    value: CommentBridgeTriggerMode;
    onChange: (mode: CommentBridgeTriggerMode) => void;
    disabled?: boolean;
}

const MODES: Array<{
    value: CommentBridgeTriggerMode;
    label: string;
    description: string;
    Icon: typeof Globe;
    accent: string;
}> = [
    {
        value: 'all',
        label: 'Reply to Everyone',
        description: 'AI answers every single comment — never miss anyone',
        Icon: Globe,
        accent: 'emerald',
    },
    {
        value: 'keywords',
        label: 'Fixed Keywords',
        description: 'Only comments matching your keywords below',
        Icon: KeyRound,
        accent: 'blue',
    },
    {
        value: 'questions',
        label: 'Questions Only',
        description: 'AI fires only on real questions & buying inquiries',
        Icon: HelpCircle,
        accent: 'purple',
    },
];

const ACCENT_RING: Record<string, string> = {
    emerald: 'border-emerald-500/40 bg-emerald-500/10 ring-emerald-500/30',
    blue: 'border-blue-500/40 bg-blue-500/10 ring-blue-500/30',
    purple: 'border-purple-500/40 bg-purple-500/10 ring-purple-500/30',
};

const ACCENT_ICON: Record<string, string> = {
    emerald: 'text-emerald-300',
    blue: 'text-blue-300',
    purple: 'text-purple-300',
};

export const TriggerModeSelector = ({ value, onChange, disabled }: Props) => {
    return (
        <div className={cn(
            'p-6 sm:p-8 rounded-3xl border transition-all duration-300',
            !disabled ? 'bg-white/[0.03] border-white/10' : 'bg-[#1A1A1A] border-neutral-800 opacity-60 grayscale-[0.5]',
        )}>
            <div className="mb-6">
                <h4 className="text-md font-black text-white uppercase tracking-tight">Trigger Mode</h4>
                <p className="text-xs text-neutral-500 font-medium mt-0.5">
                    Decide which comments the Bridge replies to. Pairs with <span className="text-purple-300 font-bold">AI Reply</span> for a bespoke answer to each one.
                </p>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                {MODES.map((m) => {
                    const selected = value === m.value;
                    const Icon = m.Icon;
                    return (
                        <button
                            key={m.value}
                            type="button"
                            onClick={() => onChange(m.value)}
                            disabled={disabled}
                            className={cn(
                                'flex items-start gap-3 p-4 rounded-2xl border text-left transition-all',
                                selected
                                    ? `${ACCENT_RING[m.accent]} ring-1`
                                    : 'border-neutral-800 bg-black/30 hover:border-neutral-700',
                                disabled && 'opacity-50 cursor-not-allowed',
                            )}
                        >
                            <Icon className={cn('w-5 h-5 mt-0.5 flex-shrink-0', selected ? ACCENT_ICON[m.accent] : 'text-neutral-500')} />
                            <div className="min-w-0">
                                <div className={cn('text-sm font-bold', selected ? 'text-white' : 'text-neutral-300')}>
                                    {m.label}
                                </div>
                                <div className="text-[11px] text-neutral-500 leading-snug mt-0.5">
                                    {m.description}
                                </div>
                            </div>
                        </button>
                    );
                })}
            </div>
        </div>
    );
};
