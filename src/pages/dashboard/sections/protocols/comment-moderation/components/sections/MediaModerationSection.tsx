/**
 * Image / Sticker / Video Moderation — settings card.
 * Powered by VyxelFlow multimodal vision.
 *
 * Razex Xelite — kept self-contained.
 */

import { Camera, Film, Sparkles, Sticker, ScanEye } from 'lucide-react';
import { cn } from '@/utils/cn';
import { Toggle, Slider, Textarea } from '@/global/components/ui';
import type {
    CommentModerationConfig,
    ModerationAction,
} from '@/supabase/types/protocols.types';

interface Props {
    config: CommentModerationConfig;
    onUpdate: (updates: Partial<CommentModerationConfig>) => void;
}

const VISION_CHECKS: Array<{
    key: keyof Pick<
        CommentModerationConfig['media_moderation'],
        | 'check_nsfw'
        | 'check_weapons'
        | 'check_branded_competitor'
        | 'check_scam_screenshot'
        | 'check_hate_imagery'
        | 'check_qr_codes'
    >;
    label: string;
    help: string;
}> = [
    { key: 'check_nsfw', label: 'NSFW / Gore', help: 'Nudity, sexual content, graphic violence' },
    { key: 'check_weapons', label: 'Weapons / Threats', help: 'Firearms, knives in threatening context' },
    { key: 'check_scam_screenshot', label: 'Scam Screenshots', help: 'Fake transfers, phishing, "you won!" notices' },
    { key: 'check_hate_imagery', label: 'Hate Imagery', help: 'Hate symbols, slurs visible in the image' },
    { key: 'check_qr_codes', label: 'QR Codes', help: 'Off-platform redirects via QR' },
    { key: 'check_branded_competitor', label: 'Competitor Screenshots', help: 'Competitor logos, comparison screenshots' },
];

const ACTION_OPTIONS: Array<{ value: ModerationAction; label: string; help: string }> = [
    { value: 'hide', label: 'Hide', help: 'Reversible' },
    { value: 'delete', label: 'Delete', help: 'Irreversible' },
    { value: 'flag_only', label: 'Flag', help: 'Notify admin only' },
];

export const MediaModerationSection = ({ config, onUpdate }: Props) => {
    const enabled = config.enabled;
    const cfg = config.media_moderation;

    const set = (patch: Partial<typeof cfg>) =>
        onUpdate({ media_moderation: { ...cfg, ...patch } });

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
                    <div className="p-3 rounded-2xl border bg-fuchsia-500/10 text-fuchsia-500 border-fuchsia-500/20">
                        <ScanEye className="w-6 h-6" />
                    </div>
                    <div>
                        <h4 className="text-md font-black text-white uppercase tracking-tight">
                            Image / Video Moderation
                        </h4>
                        <p className="text-xs text-neutral-500 font-medium mt-0.5">
                            AI multimodal vision scans attached photos, stickers, and short videos.
                            Adds latency on comments with media — disabled by default.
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
                {/* Attachment kinds — each independently gated so an operator can scan the noisy GIF axis without paying for sticker scans. */}
                <div className="space-y-3">
                    <span className="text-[10px] font-black text-neutral-500 uppercase tracking-widest">Scan which attachments?</span>
                    <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                        {[
                            { key: 'check_images' as const, label: 'Images', help: 'Photos, JPEG / PNG', icon: Camera },
                            { key: 'check_videos' as const, label: 'Videos', help: 'Frame-sampled', icon: Film },
                            { key: 'check_stickers' as const, label: 'Stickers', help: 'Messenger stickers', icon: Sticker },
                            { key: 'check_gifs' as const, label: 'GIFs', help: 'Animated, `image/gif`', icon: Sparkles },
                        ].map((kind) => {
                            const Icon = kind.icon;
                            const active = cfg[kind.key];
                            const disabled = !enabled || !cfg.enabled;
                            return (
                                <label
                                    key={kind.key}
                                    className={cn(
                                        'group flex flex-col gap-2 p-3 rounded-xl border bg-black/30 cursor-pointer transition-all',
                                        active
                                            ? 'border-fuchsia-500/30 bg-fuchsia-500/5 ring-1 ring-fuchsia-500/20'
                                            : 'border-neutral-800 hover:border-neutral-700',
                                        disabled && 'opacity-50 cursor-not-allowed',
                                    )}
                                >
                                    <div className="flex items-center justify-between">
                                        <div
                                            className={cn(
                                                'p-1.5 rounded-lg transition-colors',
                                                active
                                                    ? 'bg-fuchsia-500/15 text-fuchsia-300'
                                                    : 'bg-white/[0.03] text-neutral-400',
                                            )}
                                        >
                                            <Icon className="w-3.5 h-3.5" strokeWidth={2.5} />
                                        </div>
                                        <Toggle
                                            checked={active}
                                            onChange={(e) =>
                                                set({ [kind.key]: e.target.checked } as Partial<typeof cfg>)
                                            }
                                            disabled={disabled}
                                        />
                                    </div>
                                    <div className="min-w-0">
                                        <div className="text-xs font-bold text-white truncate">{kind.label}</div>
                                        <div className="text-[10px] text-neutral-500 leading-snug truncate">{kind.help}</div>
                                    </div>
                                </label>
                            );
                        })}
                    </div>
                </div>

                {/* Visual axes */}
                <div className="space-y-3">
                    <span className="text-[10px] font-black text-neutral-500 uppercase tracking-widest">Visual policy axes</span>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                        {VISION_CHECKS.map((chk) => (
                            <label
                                key={chk.key}
                                className={cn(
                                    'flex items-start justify-between gap-3 p-3 rounded-xl border bg-black/30 cursor-pointer',
                                    cfg[chk.key]
                                        ? 'border-fuchsia-500/30 bg-fuchsia-500/5'
                                        : 'border-neutral-800',
                                    (!enabled || !cfg.enabled) && 'opacity-50 cursor-not-allowed',
                                )}
                            >
                                <div className="min-w-0">
                                    <div className="text-xs font-bold text-white">{chk.label}</div>
                                    <div className="text-[10px] text-neutral-500 leading-snug mt-0.5">{chk.help}</div>
                                </div>
                                <Toggle
                                    checked={cfg[chk.key]}
                                    onChange={(e) => set({ [chk.key]: e.target.checked } as Partial<typeof cfg>)}
                                    disabled={!enabled || !cfg.enabled}
                                />
                            </label>
                        ))}
                    </div>
                </div>

                {/* Custom visual rules */}
                <div className="space-y-2">
                    <div className="flex justify-between items-center px-1">
                        <span className="text-[10px] font-black text-neutral-500 uppercase tracking-widest">
                            Custom visual rules (optional)
                        </span>
                        <span className="text-[10px] font-black text-neutral-400 uppercase tracking-widest">
                            {cfg.custom_visual_rules?.length || 0} / 1000
                        </span>
                    </div>
                    <Textarea
                        value={cfg.custom_visual_rules}
                        onChange={(e) =>
                            set({ custom_visual_rules: e.target.value.slice(0, 1000) })
                        }
                        disabled={!enabled || !cfg.enabled}
                        rows={3}
                        placeholder="Example: hide any image showing competitor X's logo or pricing"
                    />
                </div>

                <Slider
                    label="Visual confidence threshold"
                    description="Below this confidence, the AI verdict is ignored. Higher = fewer false positives."
                    min={0.5}
                    max={0.95}
                    step={0.05}
                    value={cfg.visual_threshold}
                    onChange={(e) => set({ visual_threshold: Number(e.target.value.toFixed(2)) })}
                    disabled={!enabled || !cfg.enabled}
                    formatValue={(v) => `${(v * 100).toFixed(0)}%`}
                    variant="voice"
                />

                {/* Action picker */}
                <div className="space-y-2">
                    <span className="text-[10px] font-black text-neutral-500 uppercase tracking-widest">Action when triggered</span>
                    <div className="flex flex-wrap gap-2">
                        {ACTION_OPTIONS.map((opt) => {
                            const selected = cfg.action === opt.value;
                            return (
                                <button
                                    key={opt.value}
                                    type="button"
                                    onClick={() => set({ action: opt.value })}
                                    disabled={!enabled || !cfg.enabled}
                                    className={cn(
                                        'px-4 py-2 rounded-lg border text-xs font-bold uppercase tracking-wider transition-all',
                                        selected
                                            ? 'border-fuchsia-500/40 bg-fuchsia-500/10 text-fuchsia-200 ring-1 ring-fuchsia-500/30'
                                            : 'border-neutral-800 bg-black/30 text-neutral-300 hover:border-neutral-700',
                                        (!enabled || !cfg.enabled) && 'opacity-50 cursor-not-allowed',
                                    )}
                                >
                                    {opt.label}
                                </button>
                            );
                        })}
                    </div>
                </div>
            </div>
        </div>
    );
};
