/**
 * Attachment Guard — settings card.
 *
 * Hard-rule layer. If enabled, ANY comment with a flagged media kind is
 * auto-actioned without spending an AI call. Use this for pages that
 * want strict text-only conversations.
 *
 * Razex Xelite — kept self-contained.
 */

import { Image, Film, Sticker, Wand2 } from 'lucide-react';
import { cn } from '@/utils/cn';
import { Toggle } from '@/global/components/ui';
import type {
    CommentModerationConfig,
    ModerationAction,
} from '@/supabase/types/protocols.types';
import { ActionDropdown } from './ActionDropdown';

interface Props {
    config: CommentModerationConfig;
    onUpdate: (updates: Partial<CommentModerationConfig>) => void;
}

interface Kind {
    blockKey: 'block_images' | 'block_videos' | 'block_stickers' | 'block_gifs';
    actionKey: 'image_action' | 'video_action' | 'sticker_action' | 'gif_action';
    label: string;
    help: string;
    Icon: typeof Image;
}

const KINDS: Kind[] = [
    { blockKey: 'block_images', actionKey: 'image_action', label: 'Images', help: 'Photos attached to a comment', Icon: Image },
    { blockKey: 'block_videos', actionKey: 'video_action', label: 'Videos', help: 'Video clips attached to a comment', Icon: Film },
    { blockKey: 'block_stickers', actionKey: 'sticker_action', label: 'Stickers', help: 'FB / IG sticker attachments', Icon: Sticker },
    { blockKey: 'block_gifs', actionKey: 'gif_action', label: 'GIFs', help: 'Animated GIFs / share images', Icon: Wand2 },
];

export const AttachmentGuardSection = ({ config, onUpdate }: Props) => {
    const enabled = config.enabled;
    const cfg = config.attachment_guard;

    const set = (patch: Partial<typeof cfg>) =>
        onUpdate({ attachment_guard: { ...cfg, ...patch } });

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
                    <div className="p-3 rounded-2xl border bg-sky-500/10 text-sky-500 border-sky-500/20">
                        <Image className="w-6 h-6" />
                    </div>
                    <div>
                        <h4 className="text-md font-black text-white uppercase tracking-tight">
                            Attachment Guard
                        </h4>
                        <p className="text-xs text-neutral-500 font-medium mt-0.5">
                            Block comments containing images, videos, stickers, or GIFs without spending an AI call.
                            For nuanced visual moderation, keep <span className="text-fuchsia-400 font-bold">Image / Video Moderation</span> below.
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
                {/* Default action picker */}
                <div className="space-y-2">
                    <span className="text-[10px] font-black text-neutral-500 uppercase tracking-widest">
                        Default action (used when a kind doesn't override it)
                    </span>
                    <ActionDropdown
                        value={cfg.action}
                        onChange={(v) => set({ action: (v ?? 'hide') as ModerationAction })}
                        disabled={disabled}
                    />
                </div>

                {/* Per-kind grid */}
                <div className="space-y-3">
                    <span className="text-[10px] font-black text-neutral-500 uppercase tracking-widest">
                        Block by attachment kind
                    </span>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                        {KINDS.map((kind) => {
                            const isBlocked = cfg[kind.blockKey];
                            const ruleAction = cfg[kind.actionKey];
                            const Icon = kind.Icon;
                            return (
                                <div
                                    key={kind.blockKey}
                                    className={cn(
                                        'p-3 rounded-xl border bg-black/30 transition-all',
                                        isBlocked
                                            ? 'border-sky-500/30 bg-sky-500/5'
                                            : 'border-neutral-800',
                                        disabled && 'opacity-50',
                                    )}
                                >
                                    <label
                                        className={cn(
                                            'flex items-start gap-3 cursor-pointer',
                                            disabled && 'cursor-not-allowed',
                                        )}
                                    >
                                        <Icon
                                            className={cn(
                                                'w-4 h-4 flex-shrink-0 mt-0.5',
                                                isBlocked ? 'text-sky-400' : 'text-neutral-500',
                                            )}
                                        />
                                        <div className="flex-1 min-w-0">
                                            <div className="text-xs font-bold text-white">{kind.label}</div>
                                            <div className="text-[10px] text-neutral-500 leading-snug mt-0.5">
                                                {kind.help}
                                            </div>
                                        </div>
                                        <Toggle
                                            checked={isBlocked}
                                            onChange={(e) =>
                                                set({ [kind.blockKey]: e.target.checked } as Partial<typeof cfg>)
                                            }
                                            disabled={disabled}
                                        />
                                    </label>

                                    {isBlocked && (
                                        <div className="mt-3 pt-3 border-t border-white/[0.04]">
                                            <ActionDropdown
                                                value={ruleAction}
                                                onChange={(v) =>
                                                    set({ [kind.actionKey]: v } as Partial<typeof cfg>)
                                                }
                                                allowInherit
                                                parentDefault={cfg.action}
                                                disabled={disabled}
                                            />
                                        </div>
                                    )}
                                </div>
                            );
                        })}
                    </div>
                </div>

                <p className="text-[10px] text-neutral-500 leading-snug italic px-1">
                    Tip: enable <span className="text-sky-300">Block GIFs</span> on a customer-support page to keep the comment thread serious.
                    Use <span className="text-sky-300">Block Images</span> + <span className="text-fuchsia-300">Visual Moderation</span> together to delete bad images and AI-classify the rest.
                </p>
            </div>
        </div>
    );
};
