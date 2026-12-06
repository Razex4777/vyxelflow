/**
 * Comment Bridge — Reply Destination Selector
 * ─────────────────────────────────────────────────────────────────────────
 * WHERE does the Bridge place its reply once a comment qualifies?
 *
 *   💬 Private DM       — DM the commenter (classic comment→DM sales handoff)
 *   🌐 Public Comment   — answer publicly right under the comment, no DM
 *
 * Razex Xelite — self-contained presentational component (<120 lines).
 */

import { MessageCircle, Megaphone } from 'lucide-react';
import { cn } from '@/utils/cn';
import type { CommentBridgeReplyDestination } from '@/supabase/types/protocols.types';

interface Props {
    value: CommentBridgeReplyDestination;
    onChange: (dest: CommentBridgeReplyDestination) => void;
    disabled?: boolean;
}

const DESTINATIONS: Array<{
    value: CommentBridgeReplyDestination;
    label: string;
    description: string;
    Icon: typeof MessageCircle;
    accent: string;
}> = [
    {
        value: 'dm',
        label: 'Private DM',
        description: 'Pull the customer into Messenger — private sales chat',
        Icon: MessageCircle,
        accent: 'purple',
    },
    {
        value: 'public',
        label: 'Public Comment',
        description: 'Answer right under the comment — visible to everyone',
        Icon: Megaphone,
        accent: 'amber',
    },
];

const ACCENT_RING: Record<string, string> = {
    purple: 'border-purple-500/40 bg-purple-500/10 ring-purple-500/30',
    amber: 'border-amber-500/40 bg-amber-500/10 ring-amber-500/30',
};

const ACCENT_ICON: Record<string, string> = {
    purple: 'text-purple-300',
    amber: 'text-amber-300',
};

export const ReplyDestinationSelector = ({ value, onChange, disabled }: Props) => {
    return (
        <div className={cn(
            'p-6 sm:p-8 rounded-3xl border transition-all duration-300',
            !disabled ? 'bg-white/[0.03] border-white/10' : 'bg-[#1A1A1A] border-neutral-800 opacity-60 grayscale-[0.5]',
        )}>
            <div className="mb-6">
                <h4 className="text-md font-black text-white uppercase tracking-tight">Reply Destination</h4>
                <p className="text-xs text-neutral-500 font-medium mt-0.5">
                    Where the Bridge answers — slide into their <span className="text-purple-300 font-bold">DMs</span> or reply <span className="text-amber-300 font-bold">publicly</span> under the comment.
                </p>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                {DESTINATIONS.map((d) => {
                    const selected = value === d.value;
                    const Icon = d.Icon;
                    return (
                        <button
                            key={d.value}
                            type="button"
                            onClick={() => onChange(d.value)}
                            disabled={disabled}
                            className={cn(
                                'flex items-start gap-3 p-4 rounded-2xl border text-left transition-all',
                                selected
                                    ? `${ACCENT_RING[d.accent]} ring-1`
                                    : 'border-neutral-800 bg-black/30 hover:border-neutral-700',
                                disabled && 'opacity-50 cursor-not-allowed',
                            )}
                        >
                            <Icon className={cn('w-5 h-5 mt-0.5 flex-shrink-0', selected ? ACCENT_ICON[d.accent] : 'text-neutral-500')} />
                            <div className="min-w-0">
                                <div className={cn('text-sm font-bold', selected ? 'text-white' : 'text-neutral-300')}>
                                    {d.label}
                                </div>
                                <div className="text-[11px] text-neutral-500 leading-snug mt-0.5">
                                    {d.description}
                                </div>
                            </div>
                        </button>
                    );
                })}
            </div>
        </div>
    );
};
