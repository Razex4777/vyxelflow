import { useState, useCallback } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { ShieldAlert, Mail, Send, MessageCircle, Timer, FileText, Eye, EyeOff, Info, Ban, Clock } from 'lucide-react';
import { Toggle, Tooltip } from '@/global/components/ui';
import { useToast } from '@/global/contexts/ToastContext';
import { Loader2 } from 'lucide-react';
import type { UrgenceConfig } from '@/supabase/types/protocols.types';

interface UrgenceSettingsProps {
    config: UrgenceConfig;
    onUpdate: (updates: Partial<UrgenceConfig>) => void;
}

const DEFAULT_AUTO_REPLY = 'A team member will assist you shortly. Please wait.';

const card = 'p-4 sm:p-6 md:p-8 rounded-2xl sm:rounded-[2rem] border border-white/[0.06] bg-gradient-to-br from-[#111] to-[#0a0a0a] space-y-6';
const sectionHeader = (icon: React.ReactNode, title: string) => (
    <div className="flex items-center gap-4">
        {icon}
        <h3 className="text-base sm:text-xl font-black text-white uppercase tracking-tight">{title}</h3>
    </div>
);

export const UrgenceSettings = ({ config, onUpdate }: UrgenceSettingsProps) => {
    const toast = useToast();
    const [showBotToken, setShowBotToken] = useState(false);
    const [testingTelegram, setTestingTelegram] = useState(false);

    const handleTestTelegram = useCallback(async () => {
        if (!config.telegram_bot_token || !config.telegram_chat_id) {
            toast.error('Please enter both Bot Token and Chat ID before testing');
            return;
        }

        setTestingTelegram(true);
        try {
            const response = await fetch(
                `https://api.telegram.org/bot${config.telegram_bot_token}/sendMessage`,
                {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({
                        chat_id: config.telegram_chat_id,
                        text: '✅ Confirmily — Telegram connection test successful!',
                    }),
                }
            );

            const result = await response.json().catch(() => null);
            if (response.ok && result?.ok) {
                toast.success('Telegram test message sent successfully');
            } else {
                const errMsg = result?.description || `Telegram returned ${response.status}`;
                toast.error(errMsg);
            }
        } catch (err) {
            console.error('Telegram test error:', err);
            toast.error('Failed to connect to Telegram');
        } finally {
            setTestingTelegram(false);
        }
    }, [config.telegram_bot_token, config.telegram_chat_id, toast]);

    const disabled = !config.enabled;
    const ds = disabled ? 'opacity-40 pointer-events-none' : '';

    return (
        <div className="max-w-4xl mx-auto space-y-6">
            {/* ── Protocol Control ── */}
            <motion.div initial={{ opacity: 0, y: 16 }} animate={{ opacity: 1, y: 0 }} className={card}>
                {sectionHeader(
                    <div className="p-3 rounded-xl bg-emerald-500/10 text-emerald-500"><ShieldAlert className="w-5 h-5" /></div>,
                    'Protocol Control'
                )}

                <div className="flex items-center justify-between p-4 rounded-2xl bg-black/40 border border-white/5">
                    <div className="space-y-0.5">
                        <div className="flex items-center gap-2">
                            <div className="text-sm font-black text-white uppercase tracking-wider">Email Dispatch</div>
                            <Tooltip content="Auto-notify admin via email when human intervention is needed.">
                                <Info className="w-3 h-3 text-neutral-600 cursor-help" />
                            </Tooltip>
                        </div>
                        <div className="text-[10px] text-neutral-500 font-bold">Flash email on handover trigger</div>
                    </div>
                    <Toggle checked={config.enabled} onChange={(e) => onUpdate({ enabled: e.target.checked })} />
                </div>

                <div className="space-y-3">
                    <div className="flex justify-between items-center px-1">
                        <div className="flex items-center gap-2">
                            <span className="text-[10px] font-black text-neutral-500 uppercase tracking-widest">Trigger Threshold</span>
                            <Tooltip content="How sensitive the detection is. Low = mild frustration triggers. High = only explicit insults.">
                                <Info className="w-3 h-3 text-neutral-600 cursor-help" />
                            </Tooltip>
                        </div>
                        <span className="text-xs font-black text-emerald-500 uppercase">{config.priority_threshold}</span>
                    </div>
                    <div className="grid grid-cols-3 gap-2">
                        {(['low', 'medium', 'high'] as const).map((level) => (
                            <button
                                key={level}
                                onClick={() => onUpdate({ priority_threshold: level })}
                                disabled={disabled}
                                className={`flex flex-col items-center gap-1.5 p-3 rounded-xl border transition-all duration-200 ${
                                    config.priority_threshold === level
                                        ? 'bg-emerald-500/10 border-emerald-500/30 text-white'
                                        : 'bg-black/40 border-white/5 text-neutral-500 hover:bg-white/[0.04]'
                                } ${ds}`}
                            >
                                <span className="text-[10px] font-black uppercase tracking-wider">{level}</span>
                                <span className="text-[9px] text-neutral-600 text-center">
                                    {level === 'low' ? 'Mild frustration' : level === 'medium' ? 'Clear requests' : 'Only insults'}
                                </span>
                            </button>
                        ))}
                    </div>
                </div>
            </motion.div>

            {/* ── Notifications ── */}
            <motion.div initial={{ opacity: 0, y: 16 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.05 }} className={card}>
                {sectionHeader(
                    <div className="p-3 rounded-xl bg-blue-500/10 text-blue-500"><Mail className="w-5 h-5" /></div>,
                    'Notifications'
                )}

                <div className="space-y-3">
                    <div className="flex items-center gap-2">
                        <span className="text-[10px] font-black text-neutral-500 uppercase tracking-widest">Admin Email</span>
                        <Tooltip content="The email address where urgency alerts will be dispatched.">
                            <Info className="w-3 h-3 text-neutral-600 cursor-help" />
                        </Tooltip>
                    </div>
                    <div className="relative">
                        <Mail className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-neutral-500" />
                        <input
                            type="email"
                            value={config.admin_email}
                            onChange={(e) => onUpdate({ admin_email: e.target.value })}
                            placeholder="admin@example.com"
                            autoComplete="off"
                            disabled={disabled}
                            className={`w-full pl-11 pr-4 py-3 bg-black/40 border border-white/5 rounded-xl text-sm text-neutral-200 placeholder:text-neutral-600 focus:outline-none focus-visible:outline-none focus:ring-0 focus-visible:ring-0 focus:border-white/10 transition-all ${ds}`}
                        />
                    </div>
                </div>

                <div className="flex items-center justify-between p-4 rounded-2xl bg-black/40 border border-white/5">
                    <div className="space-y-0.5">
                        <div className="flex items-center gap-2">
                            <div className="text-sm font-black text-white uppercase tracking-wider">Telegram Alerts</div>
                            <Tooltip content="Get instant push notifications via Telegram bot when handovers trigger.">
                                <Info className="w-3 h-3 text-neutral-600 cursor-help" />
                            </Tooltip>
                        </div>
                        <div className="text-[10px] text-neutral-500 font-bold">Push notifications to your phone</div>
                    </div>
                    <Toggle checked={config.telegram_enabled} onChange={(e) => onUpdate({ telegram_enabled: e.target.checked })} />
                </div>

                <AnimatePresence>
                    {config.telegram_enabled && (
                        <motion.div
                            initial={{ height: 0, opacity: 0 }}
                            animate={{ height: 'auto', opacity: 1 }}
                            exit={{ height: 0, opacity: 0 }}
                            transition={{ duration: 0.2 }}
                            className="overflow-hidden"
                        >
                            <div className="space-y-4 pt-1">
                                <div className="space-y-2">
                                    <span className="text-[10px] font-black text-neutral-500 uppercase tracking-widest">Bot Token</span>
                                    <div className="relative">
                                        <input
                                            type={showBotToken ? 'text' : 'password'}
                                            value={config.telegram_bot_token ?? ''}
                                            onChange={(e) => onUpdate({ telegram_bot_token: e.target.value || null })}
                                            placeholder="123456:ABC-DEF1234ghIkl-zyx57W2v1u123ew11"
                                            autoComplete="off"
                                            disabled={disabled}
                                            className={`w-full px-4 py-3 pr-11 bg-black/40 border border-white/5 rounded-xl text-sm text-neutral-200 placeholder:text-neutral-600 focus:outline-none focus-visible:outline-none focus:ring-0 focus-visible:ring-0 focus:border-white/10 transition-all ${ds}`}
                                        />
                                        <button
                                            type="button"
                                            onClick={() => setShowBotToken(!showBotToken)}
                                            className="absolute right-3 top-1/2 -translate-y-1/2 text-neutral-500 hover:text-neutral-300 transition-colors"
                                        >
                                            {showBotToken ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                                        </button>
                                    </div>
                                </div>

                                <div className="space-y-2">
                                    <span className="text-[10px] font-black text-neutral-500 uppercase tracking-widest">Chat ID</span>
                                    <input
                                        type="text"
                                        value={config.telegram_chat_id ?? ''}
                                        onChange={(e) => onUpdate({ telegram_chat_id: e.target.value || null })}
                                        placeholder="-1001234567890"
                                        autoComplete="off"
                                        disabled={disabled}
                                        className={`w-full px-4 py-3 bg-black/40 border border-white/5 rounded-xl text-sm text-neutral-200 placeholder:text-neutral-600 focus:outline-none focus-visible:outline-none focus:ring-0 focus-visible:ring-0 focus:border-white/10 transition-all ${ds}`}
                                    />
                                </div>

                                <button
                                    onClick={handleTestTelegram}
                                    disabled={testingTelegram || !config.telegram_bot_token || !config.telegram_chat_id}
                                    className={`w-full py-2.5 rounded-xl text-xs font-black uppercase tracking-wider transition-all flex items-center justify-center gap-2 ${
                                        testingTelegram || !config.telegram_bot_token || !config.telegram_chat_id
                                            ? 'bg-black/40 border border-white/5 text-neutral-600 cursor-not-allowed'
                                            : 'bg-blue-600/20 border border-blue-500/30 text-blue-400 hover:bg-blue-600/30'
                                    }`}
                                >
                                    {testingTelegram ? <Loader2 className="w-4 h-4 animate-spin" /> : <Send className="w-3.5 h-3.5" />}
                                    Test Connection
                                </button>

                                <div className="p-4 rounded-2xl bg-blue-500/5 border border-blue-500/10">
                                    <div className="flex items-center gap-2 mb-2">
                                        <Info className="w-3 h-3 text-blue-500/60" />
                                        <span className="text-[10px] font-black text-blue-500/60 uppercase tracking-wider">Setup Guide</span>
                                    </div>
                                    <ol className="text-[10px] text-neutral-500 space-y-1 list-decimal list-inside leading-relaxed">
                                        <li>Open Telegram, search <span className="text-neutral-300">@BotFather</span>, send <span className="text-neutral-300">/newbot</span></li>
                                        <li>Follow prompts to name your bot, copy the Bot Token</li>
                                        <li>Send any message to your new bot</li>
                                        <li>Visit <span className="text-neutral-300 break-all">api.telegram.org/bot{'<TOKEN>'}/getUpdates</span> to find Chat ID</li>
                                        <li>Paste both values above, then click Test Connection</li>
                                    </ol>
                                </div>
                            </div>
                        </motion.div>
                    )}
                </AnimatePresence>
            </motion.div>

            {/* ── Auto-Reply ── */}
            <motion.div initial={{ opacity: 0, y: 16 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.1 }} className={card}>
                {sectionHeader(
                    <div className="p-3 rounded-xl bg-violet-500/10 text-violet-500"><MessageCircle className="w-5 h-5" /></div>,
                    'Auto-Reply'
                )}

                <div className="grid grid-cols-3 gap-2">
                    {([
                        { value: 'off' as const, label: 'Off', desc: 'Silent' },
                        { value: 'fixed' as const, label: 'Fixed', desc: 'Static message' },
                        { value: 'ai' as const, label: 'AI', desc: 'Context-aware' },
                    ]).map((option) => (
                        <button
                            key={option.value}
                            onClick={() => onUpdate({ auto_reply_mode: option.value })}
                            disabled={disabled}
                            className={`flex flex-col items-center gap-1.5 p-3 rounded-xl border transition-all duration-200 ${
                                config.auto_reply_mode === option.value
                                    ? 'bg-violet-500/10 border-violet-500/30 text-white'
                                    : 'bg-black/40 border-white/5 text-neutral-500 hover:bg-white/[0.04]'
                            } ${ds}`}
                        >
                            <span className="text-[10px] font-black uppercase tracking-wider">{option.label}</span>
                            <span className="text-[9px] text-neutral-600 text-center">{option.desc}</span>
                        </button>
                    ))}
                </div>

                <AnimatePresence>
                    {(config.auto_reply_mode === 'fixed' || config.auto_reply_mode === 'ai') && (
                        <motion.div
                            initial={{ height: 0, opacity: 0 }}
                            animate={{ height: 'auto', opacity: 1 }}
                            exit={{ height: 0, opacity: 0 }}
                            transition={{ duration: 0.2 }}
                            className="overflow-hidden"
                        >
                            <div className="space-y-2">
                                <div className="flex items-center gap-2">
                                    <span className="text-[10px] font-black text-neutral-500 uppercase tracking-widest">
                                        {config.auto_reply_mode === 'ai' ? 'AI Fallback Message' : 'Auto-Reply Message'}
                                    </span>
                                    {config.auto_reply_mode === 'fixed' && (
                                        <Tooltip content="This message is sent to customers while they wait for a human agent. Throttled to once per 30 minutes.">
                                            <Info className="w-3 h-3 text-neutral-600 cursor-help" />
                                        </Tooltip>
                                    )}
                                </div>
                                <textarea
                                    value={config.auto_reply_message ?? ''}
                                    onChange={(e) => onUpdate({ auto_reply_message: e.target.value || null })}
                                    placeholder={DEFAULT_AUTO_REPLY}
                                    rows={3}
                                    disabled={disabled}
                                    className={`w-full px-4 py-3 bg-black/40 border border-white/5 rounded-xl text-sm text-neutral-200 placeholder:text-neutral-600 focus:outline-none focus-visible:outline-none focus:ring-0 focus-visible:ring-0 focus:border-white/10 transition-all resize-none ${ds}`}
                                />
                                {config.auto_reply_mode === 'fixed' && !config.auto_reply_message && (
                                    <p className="text-[10px] text-neutral-600 font-bold italic">Empty = default: "{DEFAULT_AUTO_REPLY}"</p>
                                )}
                                {config.auto_reply_mode === 'ai' && (
                                    <p className="text-[10px] text-neutral-600 font-bold italic">AI generates contextual replies. This is the fallback if AI fails. Throttled to once per 30 min.</p>
                                )}
                            </div>
                        </motion.div>
                    )}
                </AnimatePresence>

                <div className="space-y-3">
                    <div className="flex justify-between items-center px-1">
                        <div className="flex items-center gap-2">
                            <span className="text-[10px] font-black text-neutral-500 uppercase tracking-widest">Auto-Expire</span>
                            <Tooltip content="Handovers auto-resolve after this time. AI informs customers about the timeout. Set 0 to disable.">
                                <Info className="w-3 h-3 text-neutral-600 cursor-help" />
                            </Tooltip>
                        </div>
                        <span className="text-xs font-black text-violet-500">
                            {config.timeout_hours === 0 ? 'Never' : `${config.timeout_hours}h`}
                        </span>
                    </div>
                    <label htmlFor="timeout-hours-slider" className="sr-only">Auto-expire timeout in hours</label>
                    <div className={`relative flex items-center w-full h-5 mt-2 ${ds}`}>
                        <div className="absolute w-full h-1.5 bg-neutral-900/80 rounded-full overflow-hidden border border-white/5">
                            <div 
                                className="h-full bg-violet-500 shadow-[0_0_10px_rgba(139,92,246,0.3)] transition-all duration-150 ease-out" 
                                style={{ width: `${(config.timeout_hours / 72) * 100}%` }}
                            />
                        </div>
                        <input
                            id="timeout-hours-slider"
                            type="range"
                            min="0"
                            max="72"
                            step="1"
                            value={config.timeout_hours}
                            onChange={(e) => onUpdate({ timeout_hours: parseInt(e.target.value) })}
                            disabled={disabled}
                            className="absolute w-full h-full appearance-none bg-transparent cursor-pointer z-10 focus:outline-none [&::-webkit-slider-thumb]:appearance-none [&::-webkit-slider-thumb]:w-4 [&::-webkit-slider-thumb]:h-4 [&::-webkit-slider-thumb]:rounded-full [&::-webkit-slider-thumb]:bg-white [&::-webkit-slider-thumb]:border [&::-webkit-slider-thumb]:border-neutral-200 [&::-webkit-slider-thumb]:shadow-md [&::-webkit-slider-thumb]:hover:scale-110 [&::-webkit-slider-thumb]:focus:ring-2 [&::-webkit-slider-thumb]:focus:ring-violet-500/50 [&::-webkit-slider-thumb]:transition-all [&::-moz-range-thumb]:w-4 [&::-moz-range-thumb]:h-4 [&::-moz-range-thumb]:rounded-full [&::-moz-range-thumb]:bg-white [&::-moz-range-thumb]:border [&::-moz-range-thumb]:border-neutral-200 [&::-moz-range-thumb]:shadow-md [&::-moz-range-thumb]:hover:scale-110 [&::-moz-range-thumb]:transition-all"
                        />
                    </div>
                    <div className="flex justify-between items-center text-[10px] font-black text-neutral-500 uppercase tracking-widest mt-1">
                        <span>0h (Never)</span>
                        <span>72h</span>
                    </div>
                </div>

                {/* ── Auto-Resume moved to General settings ── */}
                {/* Human takeover + AI auto-resume (inactivity / waiting-message thresholds)
                    are now baseline behavior in General → Human Takeover, so they work even
                    when this protocol is off. */}
                <div className="flex items-start gap-2 p-3 rounded-xl bg-black/30 border border-white/5">
                    <Info className="w-3.5 h-3.5 text-neutral-500 mt-0.5 shrink-0" />
                    <p className="text-[11px] text-neutral-500 leading-relaxed">
                        AI auto-resume (inactivity &amp; waiting-message thresholds) now lives in{' '}
                        <span className="text-neutral-300 font-bold">General → Human Takeover</span>. It applies to every
                        conversation, even when this protocol is off.
                    </p>
                </div>
            </motion.div>

            {/* ── Advanced ── */}
            <motion.div initial={{ opacity: 0, y: 16 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.15 }} className={card}>
                {sectionHeader(
                    <div className="p-3 rounded-xl bg-amber-500/10 text-amber-500"><FileText className="w-5 h-5" /></div>,
                    'Advanced'
                )}

                <div className="space-y-3">
                    <div className="flex items-center gap-2">
                        <span className="text-[10px] font-black text-neutral-500 uppercase tracking-widest">Custom Urgent Prompt</span>
                        <Tooltip content="Override the default AI prompt used when an urgent handover message is sent to the customer.">
                            <Info className="w-3 h-3 text-neutral-600 cursor-help" />
                        </Tooltip>
                    </div>
                    <textarea
                        value={config.custom_urgent_prompt ?? ''}
                        onChange={(e) => onUpdate({ custom_urgent_prompt: e.target.value || null })}
                        placeholder={"أنت مساعد ذكي. تم تحويل المحادثة إلى مشرف بشري بسبب: {reason}. أجب بشكل مختصر ومهني."}
                        rows={5}
                        disabled={disabled}
                        className={`w-full px-4 py-3 bg-black/40 border border-white/5 rounded-xl text-sm text-neutral-200 placeholder:text-neutral-600 focus:outline-none focus-visible:outline-none focus:ring-0 focus-visible:ring-0 focus:border-white/10 transition-all resize-none ${ds}`}
                    />
                    <div className="p-4 rounded-2xl bg-amber-500/5 border border-amber-500/10">
                        <p className="text-[10px] text-amber-500/60 leading-relaxed font-bold italic">
                            Use {'{reason}'} as placeholder for the handover reason. Leave empty for the default prompt.
                        </p>
                    </div>
                    
                    {/* ── Mute & Blacklist Controls ── */}
                    <div className="space-y-4 pt-2">
                        <div className="flex items-center gap-2">
                            <span className="text-[10px] font-black text-neutral-500 uppercase tracking-widest">Mute & Blacklist Control</span>
                            <Tooltip content="Control how the AI handles muting and blacklisting when an urgence ticket is created.">
                                <Info className="w-3 h-3 text-neutral-600 cursor-help" />
                            </Tooltip>
                        </div>
                    
                        {/* Auto-blacklist on urgence */}
                        <div className="flex items-center justify-between p-3 rounded-xl bg-black/30 border border-white/5">
                            <div className="flex items-center gap-2">
                                <Ban className="w-3.5 h-3.5 text-red-500/70" />
                                <div>
                                    <p className="text-[11px] font-bold text-neutral-300">Auto-Blacklist on Urgence</p>
                                    <p className="text-[10px] text-neutral-600">Automatically blacklist the customer when an urgence ticket is created.</p>
                                </div>
                            </div>
                            <Toggle
                                checked={config.auto_blacklist_on_urgence ?? false}
                                onChange={(e) => onUpdate({ auto_blacklist_on_urgence: e.target.checked })}
                                disabled={disabled}
                            />
                        </div>
                    
                        {/* Default mute duration */}
                        <div className="space-y-2">
                            <div className="flex items-center gap-2">
                                <Clock className="w-3.5 h-3.5 text-amber-500/70" />
                                <span className="text-[11px] font-bold text-neutral-300">Default Mute Duration (minutes)</span>
                                <Tooltip content="Default mute duration when no explicit duration is provided by the AI. Set to 0 for 'until owner resolves'.">
                                    <Info className="w-3 h-3 text-neutral-600 cursor-help" />
                                </Tooltip>
                            </div>
                            <input
                                type="number"
                                min={0}
                                max={10080}
                                value={config.default_mute_duration_minutes ?? 0}
                                onChange={(e) => {
                                    const parsed = parseInt(e.target.value);
                                    onUpdate({
                                        default_mute_duration_minutes: Number.isNaN(parsed) ? null : Math.max(0, Math.min(10080, parsed)),
                                    });
                                }}
                                disabled={disabled}
                                placeholder="0 = until owner resolves"
                                className={`w-full px-3 py-2 bg-black/40 border border-white/5 rounded-xl text-sm text-neutral-200 placeholder:text-neutral-600 focus:outline-none focus:border-white/10 transition-all ${ds}`}
                            />
                        </div>
                    
                        {/* AI-decided mute duration */}
                        <div className="space-y-2">
                            <div className="flex items-center gap-2">
                                <Clock className="w-3.5 h-3.5 text-violet-500/70" />
                                <span className="text-[11px] font-bold text-neutral-300">AI Mute Duration Hint (minutes)</span>
                                <Tooltip content="If set, the AI uses this as a hint when deciding how long to mute the customer. Set to 0 to let the AI decide freely.">
                                    <Info className="w-3 h-3 text-neutral-600 cursor-help" />
                                </Tooltip>
                            </div>
                            <input
                                type="number"
                                min={0}
                                max={10080}
                                value={config.auto_mute_duration_minutes ?? 0}
                                onChange={(e) => {
                                    const parsed = parseInt(e.target.value);
                                    onUpdate({
                                        auto_mute_duration_minutes: Number.isNaN(parsed) ? null : Math.max(0, Math.min(10080, parsed)),
                                    });
                                }}
                                disabled={disabled}
                                placeholder="0 = AI decides"
                                className={`w-full px-3 py-2 bg-black/40 border border-white/5 rounded-xl text-sm text-neutral-200 placeholder:text-neutral-600 focus:outline-none focus:border-white/10 transition-all ${ds}`}
                            />
                        </div>
                    </div>
                </div>
            </motion.div>
        </div>
    );
};
