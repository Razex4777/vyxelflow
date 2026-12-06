import { motion } from 'framer-motion';
import { ShieldCheck, Zap, Timer, MessageSquare, Info } from 'lucide-react';
import { Toggle, Tooltip } from '@/global/components/ui';
import type { AntiSpamConfig } from '@/supabase/types/protocols.types';

interface AntiSpamSettingsProps {
    config: AntiSpamConfig;
    onUpdate: (updates: Partial<AntiSpamConfig>) => void;
}

export const AntiSpamSettings = ({ config, onUpdate }: AntiSpamSettingsProps) => {
    return (
        <div className="max-w-4xl space-y-8">
            <div className="grid grid-cols-1 md:grid-cols-2 gap-8">
                {/* Core Protections */}
                <motion.div
                    initial={{ opacity: 0, x: -20 }}
                    animate={{ opacity: 1, x: 0 }}
                    className="p-4 sm:p-6 md:p-8 rounded-2xl sm:rounded-[2rem] border border-white/[0.06] bg-gradient-to-br from-[#111] to-[#0a0a0a] space-y-8"
                >
                    <div className="flex items-center gap-4 mb-2">
                        <div className="p-3 rounded-xl bg-amber-500/10 text-amber-500">
                            <ShieldCheck className="w-5 h-5" />
                        </div>
                        <h3 className="text-base sm:text-xl font-black text-white uppercase tracking-tight">Active Defense</h3>
                    </div>

                    <div className="space-y-6">
                        <div className="flex items-center justify-between p-4 rounded-2xl bg-black/40 border border-white/5">
                            <div className="space-y-0.5">
                                <div className="flex items-center gap-2">
                                    <div className="text-sm font-black text-white uppercase tracking-wider">Sentiment Guard</div>
                                    <Tooltip content="Monitors if user sentiment becomes consistently negative. Triggers permanent block if toxic behavior dominates.">
                                        <Info className="w-3 h-3 text-neutral-600 cursor-help" />
                                    </Tooltip>
                                </div>
                                <div className="text-[10px] text-neutral-500 font-bold">Auto-block negative behavior</div>
                            </div>
                            <Toggle
                                checked={config.auto_block_sentiment}
                                onChange={(e) => onUpdate({ auto_block_sentiment: e.target.checked })}
                            />
                        </div>

                        <div className="flex items-center justify-between p-4 rounded-2xl bg-black/40 border border-white/5">
                            <div className="space-y-0.5">
                                <div className="flex items-center gap-2">
                                    <div className="text-sm font-black text-white uppercase tracking-wider">Spam Filter</div>
                                    <Tooltip content="Detects repetitive symbols, emoji flooding, or gibberish. Triggers a temporary timeout.">
                                        <Info className="w-3 h-3 text-neutral-600 cursor-help" />
                                    </Tooltip>
                                </div>
                                <div className="text-[10px] text-neutral-500 font-bold">Detect repetitive symbols/emojis</div>
                            </div>
                            <Toggle
                                checked={config.auto_block_repetitive}
                                onChange={(e) => onUpdate({ auto_block_repetitive: e.target.checked })}
                            />
                        </div>
                    </div>
                </motion.div>

                {/* Sensitivity & Thresholds */}
                <motion.div
                    initial={{ opacity: 0, x: 20 }}
                    animate={{ opacity: 1, x: 0 }}
                    className="p-4 sm:p-6 md:p-8 rounded-2xl sm:rounded-[2rem] border border-white/[0.06] bg-gradient-to-br from-[#111] to-[#0a0a0a] space-y-8"
                >
                    <div className="flex items-center gap-4 mb-2">
                        <div className="p-3 rounded-xl bg-amber-500/10 text-amber-500">
                            <Zap className="w-5 h-5" />
                        </div>
                        <h3 className="text-base sm:text-xl font-black text-white uppercase tracking-tight">Sensitivity</h3>
                    </div>

                    <div className="space-y-6">
                        <div className="space-y-4">
                            <div className="flex justify-between items-center px-1">
                                <div className="flex items-center gap-2">
                                    <span className="text-[10px] font-black text-neutral-500 uppercase tracking-widest">Confidence Threshold</span>
                                    <Tooltip content="Lower = More Permissive (Harder to block). Higher = Stricter (Easier to block). Matches AI confidence probability.">
                                        <Info className="w-3 h-3 text-neutral-600 cursor-help" />
                                    </Tooltip>
                                </div>
                                <span className="text-xs font-black text-amber-500">{(config.sensitivity_threshold * 100).toFixed(0)}%</span>
                            </div>
                            <label htmlFor="sensitivity-threshold-slider" className="sr-only">Spam sensitivity threshold</label>
                            <input
                                id="sensitivity-threshold-slider"
                                type="range"
                                min="0.1"
                                max="0.9"
                                step="0.1"
                                value={config.sensitivity_threshold}
                                onChange={(e) => onUpdate({ sensitivity_threshold: parseFloat(e.target.value) })}
                                className="w-full h-1.5 bg-white/5 rounded-lg appearance-none cursor-pointer accent-amber-500"
                            />
                            <div className="flex justify-between text-[8px] font-black text-neutral-600 uppercase tracking-tighter">
                                <span>Permissive</span>
                                <span>Strict</span>
                            </div>
                        </div>

                        <div className="p-4 rounded-2xl bg-amber-500/5 border border-amber-500/10">
                            <p className="text-[10px] text-amber-500/60 leading-relaxed font-bold italic">
                                Note: Higher thresholds reduce false positives but may miss subtle spam attempts.
                            </p>
                        </div>
                    </div>
                </motion.div>
            </div>

            {/* Rate Limiter Section */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-8">
                {/* Message Batching */}
                <motion.div
                    initial={{ opacity: 0, y: 20 }}
                    animate={{ opacity: 1, y: 0 }}
                    transition={{ delay: 0.1 }}
                    className="p-4 sm:p-6 md:p-8 rounded-2xl sm:rounded-[2rem] border border-white/[0.06] bg-gradient-to-br from-[#111] to-[#0a0a0a] space-y-8"
                >
                    <div className="flex items-center gap-4 mb-2">
                        <div className="p-3 rounded-xl bg-cyan-500/10 text-cyan-500">
                            <MessageSquare className="w-5 h-5" />
                        </div>
                        <h3 className="text-base sm:text-xl font-black text-white uppercase tracking-tight">Message Batching</h3>
                    </div>

                    <div className="space-y-6">
                        <div className="flex items-center justify-between p-4 rounded-2xl bg-black/40 border border-white/5">
                            <div className="space-y-0.5">
                                <div className="flex items-center gap-2">
                                    <div className="text-sm font-black text-white uppercase tracking-wider">Burst Batching</div>
                                    <Tooltip content="Waits for a short period to collect multiple messages from the same user and sends them as a single session. Saves tokens and improves context.">
                                        <Info className="w-3 h-3 text-neutral-600 cursor-help" />
                                    </Tooltip>
                                </div>
                                <div className="text-[10px] text-neutral-500 font-bold">Combine rapid messages before responding</div>
                            </div>
                            <Toggle
                                checked={config.burst_enabled}
                                onChange={(e) => onUpdate({ burst_enabled: e.target.checked })}
                            />
                        </div>

                        <div className="space-y-4">
                            <div className="flex justify-between items-center px-1">
                                <div className="flex items-center gap-2">
                                    <span className="text-[10px] font-black text-neutral-500 uppercase tracking-widest">Burst Delay</span>
                                    <Tooltip content="How many seconds to wait after the last message before processing the combined burst.">
                                        <Info className="w-3 h-3 text-neutral-600 cursor-help" />
                                    </Tooltip>
                                </div>
                                <span className="text-xs font-black text-cyan-500">{config.burst_delay_seconds}s</span>
                            </div>
                            <label htmlFor="burst-delay-slider" className="sr-only">Burst delay in seconds</label>
                            <input
                                id="burst-delay-slider"
                                type="range"
                                min="1"
                                max="10"
                                step="1"
                                value={config.burst_delay_seconds}
                                onChange={(e) => onUpdate({ burst_delay_seconds: parseInt(e.target.value) })}
                                disabled={!config.burst_enabled}
                                className="w-full h-1.5 bg-white/5 rounded-lg appearance-none cursor-pointer accent-cyan-500 disabled:opacity-50"
                            />
                            <div className="flex justify-between text-[8px] font-black text-neutral-600 uppercase tracking-tighter">
                                <span>1 sec</span>
                                <span>10 sec</span>
                            </div>
                        </div>

                        <div className="space-y-4">
                            <div className="flex justify-between items-center px-1">
                                <div className="flex items-center gap-2">
                                    <span className="text-[10px] font-black text-neutral-500 uppercase tracking-widest">Max Burst Messages</span>
                                    <Tooltip content="Maximum number of messages to collect in a single burst. If this limit is reached, processing starts immediately.">
                                        <Info className="w-3 h-3 text-neutral-600 cursor-help" />
                                    </Tooltip>
                                </div>
                                <span className="text-xs font-black text-cyan-500">{config.max_burst_messages}</span>
                            </div>
                            <label htmlFor="max-burst-messages-slider" className="sr-only">Maximum burst messages</label>
                            <input
                                id="max-burst-messages-slider"
                                type="range"
                                min="2"
                                max="10"
                                step="1"
                                value={config.max_burst_messages}
                                onChange={(e) => onUpdate({ max_burst_messages: parseInt(e.target.value) })}
                                disabled={!config.burst_enabled}
                                className="w-full h-1.5 bg-white/5 rounded-lg appearance-none cursor-pointer accent-cyan-500 disabled:opacity-50"
                            />
                            <div className="flex justify-between text-[8px] font-black text-neutral-600 uppercase tracking-tighter">
                                <span>2 msgs</span>
                                <span>10 msgs</span>
                            </div>
                        </div>
                    </div>
                </motion.div>

                {/* Timeout Settings */}
                <motion.div
                    initial={{ opacity: 0, y: 20 }}
                    animate={{ opacity: 1, y: 0 }}
                    transition={{ delay: 0.2 }}
                    className="p-4 sm:p-6 md:p-8 rounded-2xl sm:rounded-[2rem] border border-white/[0.06] bg-gradient-to-br from-[#111] to-[#0a0a0a] space-y-8"
                >
                    <div className="flex items-center gap-4 mb-2">
                        <div className="p-3 rounded-xl bg-rose-500/10 text-rose-500">
                            <Timer className="w-5 h-5" />
                        </div>
                        <h3 className="text-base sm:text-xl font-black text-white uppercase tracking-tight">Timeout Settings</h3>
                    </div>

                    <div className="space-y-6">
                        <div className="flex items-center justify-between p-4 rounded-2xl bg-black/40 border border-white/5">
                            <div className="space-y-0.5">
                                <div className="flex items-center gap-2">
                                    <div className="text-sm font-black text-white uppercase tracking-wider">Let AI Decide</div>
                                    <Tooltip content="AI analyzes the conversation history to determine an appropriate timeout (5-120 min) based on how spammy the user is.">
                                        <Info className="w-3 h-3 text-neutral-600 cursor-help" />
                                    </Tooltip>
                                </div>
                                <div className="text-[10px] text-neutral-500 font-bold">AI determines optimal timeout duration</div>
                            </div>
                            <Toggle
                                checked={config.timeout_ai_decide}
                                onChange={(e) => onUpdate({ timeout_ai_decide: e.target.checked })}
                            />
                        </div>

                        <div className="space-y-4">
                            <div className="flex justify-between items-center px-1">
                                <div className="flex items-center gap-2">
                                    <span className="text-[10px] font-black text-neutral-500 uppercase tracking-widest">Timeout Duration</span>
                                    <Tooltip content="Fixed time to silence the user. Inactive if 'Let AI Decide' is enabled.">
                                        <Info className="w-3 h-3 text-neutral-600 cursor-help" />
                                    </Tooltip>
                                </div>
                                <span className="text-xs font-black text-rose-500">
                                    {config.timeout_ai_decide ? '🤖 AI decides' : `${config.timeout_duration_minutes} min`}
                                </span>
                            </div>
                            <label htmlFor="timeout-duration-slider" className="sr-only">Timeout duration (minutes)</label>
                            <input
                                id="timeout-duration-slider"
                                type="range"
                                min="5"
                                max="120"
                                step="5"
                                value={config.timeout_duration_minutes}
                                onChange={(e) => onUpdate({ timeout_duration_minutes: parseInt(e.target.value) })}
                                disabled={config.timeout_ai_decide}
                                className="w-full h-1.5 bg-white/5 rounded-lg appearance-none cursor-pointer accent-rose-500 disabled:opacity-50 disabled:cursor-not-allowed"
                            />
                            <div className="flex justify-between text-[8px] font-black text-neutral-600 uppercase tracking-tighter">
                                <span>5 min</span>
                                <span>2 hours</span>
                            </div>
                        </div>

                        <div className="p-4 rounded-2xl bg-rose-500/5 border border-rose-500/10">
                            <p className="text-[10px] text-rose-500/60 leading-relaxed font-bold italic">
                                {config.timeout_ai_decide
                                    ? 'AI will analyze the spam severity and decide an appropriate timeout duration (5-120 min).'
                                    : 'Spam users are temporarily muted, not permanently blocked. AI will remember the timeout.'
                                }
                            </p>
                        </div>
                    </div>
                </motion.div>
            </div>
        </div>
    );
};
