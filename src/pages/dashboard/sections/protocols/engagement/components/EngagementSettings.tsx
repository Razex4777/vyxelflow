/**
 * EngagementSettings — Reactions & Quick Replies configuration.
 * Voice/TTS settings have been moved to the Voice Protocol.
 */

import { motion } from 'framer-motion';
import { SmilePlus, Workflow, Sparkles, Heart } from 'lucide-react';
import { Card, CardContent, Toggle, Slider } from '@/global/components/ui';
import { cn } from '@/utils/cn';
import type { EngagementConfig } from '@/supabase/types/protocols.types';

interface EngagementSettingsProps {
    config: EngagementConfig;
    onUpdate: (updates: Partial<EngagementConfig>) => void;
}

export const EngagementSettings = ({ config, onUpdate }: EngagementSettingsProps) => {
    return (
        <motion.div
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            className="space-y-6"
        >
            {/* ── Emotional Reactions ───────────────────────── */}
            <Card className={cn(
                'group transition-all duration-300',
                'bg-[#1A1A1A] border-neutral-800 hover:border-teal-500/30'
            )}>
                <CardContent className="p-8">
                    <div className="flex items-start justify-between mb-8">
                        <div className="flex gap-4">
                            <div className={cn('p-3 rounded-xl', 'bg-white/[0.08] text-teal-400')}>
                                <SmilePlus className="w-6 h-6" />
                            </div>
                            <div>
                                <h3 className={cn('text-lg font-bold', 'text-white')}>Reply to Reactions</h3>
                                <p className={cn('text-sm mt-1', 'text-neutral-400')}>
                                    When a customer reacts to your message (👍, ❤️), the AI replies about it.
                                </p>
                            </div>
                        </div>
                        <Toggle
                            checked={config.reactions_enabled}
                            onChange={(e) => onUpdate({ reactions_enabled: e.target.checked })}
                            className="data-[state=checked]:bg-teal-500 scale-110"
                        />
                    </div>

                    <div className={cn(
                        'transition-all duration-500 space-y-8',
                        !config.reactions_enabled && 'opacity-30 pointer-events-none grayscale'
                    )}>
                        <div className="space-y-4">
                            <div className="flex justify-between items-center">
                                <label className={cn('text-xs font-bold uppercase tracking-wider', 'text-neutral-400')}>
                                    Reaction Frequency
                                </label>
                                <span className={cn('font-mono text-sm font-bold', 'text-teal-400')}>
                                    {config.reaction_probability}%
                                </span>
                            </div>
                            <Slider
                                value={config.reaction_probability}
                                onChange={(e) => onUpdate({ reaction_probability: Number(e.target.value) })}
                                min={0}
                                max={100}
                                step={10}
                                className="h-2"
                            />
                            <div className="flex justify-between text-[10px] font-medium uppercase tracking-wider text-neutral-500">
                                <span>Rarely</span>
                                <span>Balanced</span>
                                <span>Often</span>
                                <span>Always</span>
                            </div>
                        </div>
                    </div>
                </CardContent>
            </Card>

            {/* ── AI Emoji Reactions (outbound) ─────────────── */}
            <Card className={cn(
                'group transition-all duration-300',
                'bg-[#1A1A1A] border-neutral-800 hover:border-amber-500/30'
            )}>
                <CardContent className="p-8">
                    <div className="flex items-start justify-between mb-8">
                        <div className="flex gap-4">
                            <div className={cn('p-3 rounded-xl', 'bg-white/[0.08] text-amber-400')}>
                                <Heart className="w-6 h-6" />
                            </div>
                            <div>
                                <h3 className={cn('text-lg font-bold', 'text-white')}>AI Emoji Reactions</h3>
                                <p className={cn('text-sm mt-1', 'text-neutral-400')}>
                                    The AI taps an emoji on the customer's message (❤️, 🔥, 🙏) while it writes the reply — like a human agent.
                                </p>
                            </div>
                        </div>
                        <Toggle
                            checked={config.ai_reacts_enabled}
                            onChange={(e) => onUpdate({ ai_reacts_enabled: e.target.checked })}
                            className="data-[state=checked]:bg-amber-500 scale-110"
                        />
                    </div>

                    <div className={cn(
                        'transition-all duration-500 space-y-8',
                        !config.ai_reacts_enabled && 'opacity-30 pointer-events-none grayscale'
                    )}>
                        <div className="space-y-4">
                            <div className="flex justify-between items-center">
                                <label className={cn('text-xs font-bold uppercase tracking-wider', 'text-neutral-400')}>
                                    How Often The AI Reacts
                                </label>
                                <span className={cn('font-mono text-sm font-bold', 'text-amber-400')}>
                                    {config.ai_react_probability}%
                                </span>
                            </div>
                            <Slider
                                value={config.ai_react_probability}
                                onChange={(e) => onUpdate({ ai_react_probability: Number(e.target.value) })}
                                min={0}
                                max={100}
                                step={10}
                                className="h-2"
                            />
                            <div className="flex justify-between text-[10px] font-medium uppercase tracking-wider text-neutral-500">
                                <span>Rarely</span>
                                <span>Balanced</span>
                                <span>Often</span>
                                <span>Always</span>
                            </div>
                            <p className="text-[11px] text-neutral-500 leading-relaxed">
                                The AI still stays silent on complaints, bad news and sensitive topics — this only caps how often it may react at all.
                            </p>
                        </div>
                    </div>
                </CardContent>
            </Card>

            {/* ── Smart Quick Replies ───────────────────────── */}
            <Card className={cn(
                'group transition-all duration-300',
                'bg-[#1A1A1A] border-neutral-800 hover:border-blue-500/30'
            )}>
                <CardContent className="p-8">
                    <div className="flex items-start justify-between mb-6">
                        <div className="flex gap-4">
                            <div className={cn('p-3 rounded-xl', 'bg-white/[0.08] text-blue-400')}>
                                <Workflow className="w-6 h-6" />
                            </div>
                            <div>
                                <h3 className={cn('text-lg font-bold', 'text-white')}>Smart Quick Replies</h3>
                                <p className={cn('text-sm mt-1', 'text-neutral-400')}>
                                    Auto-generate suggested actions for users (e.g., "Book Now").
                                </p>
                            </div>
                        </div>
                        <Toggle
                            checked={config.quick_replies_enabled}
                            onChange={(e) => onUpdate({ quick_replies_enabled: e.target.checked })}
                            className="data-[state=checked]:bg-blue-500 scale-110"
                        />
                    </div>

                    <div className={cn(
                        'p-4 rounded-xl border flex gap-3 text-sm',
                        'bg-black/20 border-white/5 text-neutral-400'
                    )}>
                        <Sparkles className="w-4 h-4 text-blue-500 mt-0.5" />
                        <p>
                            Quick replies are dynamically generated based on the conversation context and
                            your business goals. They require no manual configuration.
                        </p>
                    </div>
                </CardContent>
            </Card>
        </motion.div>
    );
};
