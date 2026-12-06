import { MessageSquare, Zap, ShieldCheck, Hash, Globe, HelpCircle, Megaphone, Image as ImageIcon, Target, Reply, Sparkles, Ban } from 'lucide-react';
import { cn } from '@/utils/cn';
import type { CommentBridgeConfig } from '@/supabase/types/protocols.types';
import { Toggle } from '@/global/components/ui';
import { useState } from 'react';
import { PostScopeSection } from './PostScopeSection';
import { TriggerModeSelector } from './TriggerModeSelector';
import { ReplyDestinationSelector } from './ReplyDestinationSelector';

interface CommentBridgeSettingsProps {
    config: CommentBridgeConfig;
    onUpdate: (updates: Partial<CommentBridgeConfig>) => void;
}

export const CommentBridgeSettings = ({ config, onUpdate }: CommentBridgeSettingsProps) => {
    const [keywordInput, setKeywordInput] = useState('');

    const addKeyword = () => {
        if (!keywordInput.trim()) return;
        if (!config.keywords.includes(keywordInput.trim())) {
            onUpdate({ keywords: [...config.keywords, keywordInput.trim()] });
        }
        setKeywordInput('');
    };

    const removeKeyword = (kw: string) => {
        onUpdate({ keywords: config.keywords.filter(k => k !== kw) });
    };

    return (
        <div className="space-y-8 pb-12">
            {/* ── Trigger Mode — which comments the Bridge answers ── */}
            <TriggerModeSelector
                value={config.trigger_mode}
                onChange={(mode) => onUpdate({ trigger_mode: mode })}
                disabled={!config.enabled}
            />

            {/* Mode explainers for the keyword-less modes */}
            {config.enabled && config.trigger_mode === 'all' && (
                <div className="flex items-start gap-3 p-4 rounded-2xl border border-emerald-500/20 bg-emerald-500/5 text-[12px] text-emerald-200 leading-relaxed">
                    <Globe className="w-5 h-5 flex-shrink-0 text-emerald-300 mt-0.5" />
                    <p>
                        <span className="font-black text-emerald-300">Reply to Everyone is on.</span> The Bridge fires on
                        <span className="font-bold"> every comment</span> — no keywords needed. Turn on <span className="font-bold">AI Reply</span> below
                        so each person gets a tailored answer to what they actually wrote, not one canned line.
                    </p>
                </div>
            )}
            {config.enabled && config.trigger_mode === 'questions' && (
                <div className="flex items-start gap-3 p-4 rounded-2xl border border-purple-500/20 bg-purple-500/5 text-[12px] text-purple-200 leading-relaxed">
                    <HelpCircle className="w-5 h-5 flex-shrink-0 text-purple-300 mt-0.5" />
                    <p>
                        <span className="font-black text-purple-300">Questions Only is on.</span> AI reads each comment and
                        replies only when it's a real <span className="font-bold">question or buying inquiry</span>
                        (price, availability, delivery, "how do I order"). Compliments, emojis and tags are skipped — no keywords to maintain.
                    </p>
                </div>
            )}

            {/* ── Reply Audience Rule — plain-language "who do I reply to?" filter ──
                Runs as an extra AI gate on TOP of whatever Trigger Mode is set. */}
            {config.enabled && (
                <div className="p-5 rounded-2xl border border-rose-500/20 bg-rose-500/[0.05]">
                    <div className="flex items-center gap-3 mb-3">
                        <div className="p-2.5 rounded-xl bg-rose-500/10 text-rose-300 border border-rose-500/20 flex-shrink-0">
                            <Target className="w-5 h-5" />
                        </div>
                        <div className="min-w-0">
                            <h4 className="text-sm font-black text-white uppercase tracking-tight">Reply Audience Rule <span className="text-neutral-600 normal-case font-medium">— optional</span></h4>
                            <p className="text-[11px] text-neutral-400 leading-snug mt-0.5">
                                Tell the AI in your own words <span className="font-bold text-rose-200">who to answer and who to skip</span>. Applies on top of your Trigger Mode above.
                            </p>
                        </div>
                    </div>
                    <textarea
                        value={config.reply_audience_rule}
                        onChange={(e) => onUpdate({ reply_audience_rule: e.target.value.slice(0, 500) })}
                        disabled={!config.enabled}
                        maxLength={500}
                        placeholder={'e.g. ردّ فقط على الناس اللي يسقسيو على السعر ولا التوصيل، وتجاهل الكومنتات المضحكة ولا اللي فيها غير إيموجي.'}
                        className="w-full h-20 px-4 py-3 bg-black/40 border border-neutral-800 rounded-2xl text-sm text-white placeholder:text-neutral-700 focus:outline-none focus:border-rose-500/50 transition-all font-medium resize-none"
                    />
                    <div className="flex items-center justify-between mt-1.5 px-1">
                        <p className="text-[10px] text-neutral-600 font-medium italic">
                            Leave empty to reply to everyone the Trigger Mode lets through. Costs one quick AI check per comment when set.
                        </p>
                        <span className="text-[10px] font-black text-neutral-500 uppercase tracking-widest flex-shrink-0">{config.reply_audience_rule?.length || 0} / 500</span>
                    </div>
                </div>
            )}

            {/* ── Replies to Other Commenters — nested reply policy ──
                Replies to the page's OWN comments are always engaged (that's a
                customer continuing a conversation with us). This setting only
                governs user→user replies inside comment threads. */}
            {config.enabled && (
                <div className="p-5 rounded-2xl border border-indigo-500/20 bg-indigo-500/[0.05]">
                    <div className="flex items-center gap-3 mb-4">
                        <div className="p-2.5 rounded-xl bg-indigo-500/10 text-indigo-300 border border-indigo-500/20 flex-shrink-0">
                            <Reply className="w-5 h-5" />
                        </div>
                        <div className="min-w-0">
                            <h4 className="text-sm font-black text-white uppercase tracking-tight">Replies Between Commenters</h4>
                            <p className="text-[11px] text-neutral-400 leading-snug mt-0.5">
                                What happens when someone replies to <span className="font-bold text-indigo-200">another person's comment</span> (not to you)?
                                Replies to <span className="font-bold text-indigo-200">your own comments</span> always get answered — that's a live conversation.
                            </p>
                        </div>
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                        <button
                            onClick={() => onUpdate({ reply_to_replies: 'ai' })}
                            disabled={!config.enabled}
                            className={cn(
                                "flex items-start gap-3 p-4 rounded-2xl border text-left transition-all",
                                config.reply_to_replies !== 'never'
                                    ? "border-indigo-500/50 bg-indigo-500/10"
                                    : "border-neutral-800 bg-black/30 hover:border-neutral-700"
                            )}
                        >
                            <Sparkles className={cn("w-4 h-4 mt-0.5 flex-shrink-0", config.reply_to_replies !== 'never' ? "text-indigo-300" : "text-neutral-600")} />
                            <div>
                                <p className={cn("text-xs font-black uppercase tracking-widest", config.reply_to_replies !== 'never' ? "text-indigo-200" : "text-neutral-400")}>AI Decides</p>
                                <p className="text-[11px] text-neutral-500 leading-snug mt-1">
                                    AI reads the thread and jumps in only when the reply concerns your page (a question, your product) — never when two people are just talking to each other.
                                </p>
                            </div>
                        </button>
                        <button
                            onClick={() => onUpdate({ reply_to_replies: 'never' })}
                            disabled={!config.enabled}
                            className={cn(
                                "flex items-start gap-3 p-4 rounded-2xl border text-left transition-all",
                                config.reply_to_replies === 'never'
                                    ? "border-indigo-500/50 bg-indigo-500/10"
                                    : "border-neutral-800 bg-black/30 hover:border-neutral-700"
                            )}
                        >
                            <Ban className={cn("w-4 h-4 mt-0.5 flex-shrink-0", config.reply_to_replies === 'never' ? "text-indigo-300" : "text-neutral-600")} />
                            <div>
                                <p className={cn("text-xs font-black uppercase tracking-widest", config.reply_to_replies === 'never' ? "text-indigo-200" : "text-neutral-400")}>Never</p>
                                <p className="text-[11px] text-neutral-500 leading-snug mt-1">
                                    Ignore every reply aimed at another commenter. Only top-level comments (and replies to your own comments) get answered.
                                </p>
                            </div>
                        </button>
                    </div>
                </div>
            )}

            {/* ── Reply Destination — DM vs public comment ── */}
            <ReplyDestinationSelector
                value={config.reply_destination}
                onChange={(dest) => onUpdate({ reply_destination: dest })}
                disabled={!config.enabled}
            />

            {/* ── Analyze Post Media — only meaningful when AI writes the reply.
                Public mode is always AI, so show it there regardless of ai_reply. ── */}
            {config.enabled && (config.ai_reply || config.reply_destination === 'public') && (
                <div className="p-5 rounded-2xl border border-cyan-500/20 bg-cyan-500/[0.05]">
                    <div className="flex items-center justify-between gap-4">
                        <div className="flex items-center gap-3 min-w-0">
                            <div className="p-2.5 rounded-xl bg-cyan-500/10 text-cyan-300 border border-cyan-500/20 flex-shrink-0">
                                <ImageIcon className="w-5 h-5" />
                            </div>
                            <div className="min-w-0">
                                <h4 className="text-sm font-black text-white uppercase tracking-tight">Analyze Post Media</h4>
                                <p className="text-[11px] text-neutral-400 leading-snug mt-0.5">
                                    Download the post's images &amp; videos and let the AI <span className="font-bold text-cyan-200">see them</span> (not just the caption), with engagement counts. Media over the AI's limits is skipped automatically.
                                </p>
                            </div>
                        </div>
                        <Toggle
                            checked={config.analyze_post_media}
                            onChange={(e) => onUpdate({ analyze_post_media: e.target.checked })}
                            disabled={!config.enabled}
                        />
                    </div>
                </div>
            )}

            {/* Keywords + Smart Keywords AI — only relevant in Fixed Keywords mode */}
            {config.trigger_mode === 'keywords' && (
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
                {/* Keywords Configuration */}
                <div className={cn(
                    "p-8 rounded-3xl border transition-all duration-300",
                    config.enabled ? "bg-white/[0.03] border-white/10" : "bg-[#1A1A1A] border-neutral-800 opacity-60 grayscale-[0.5]"
                )}>
                    <div className="flex items-center gap-4 mb-8">
                        <div className="p-3 rounded-2xl bg-blue-500/10 text-blue-500 border border-blue-500/20">
                            <Hash className="w-6 h-6" />
                        </div>
                        <div>
                            <h4 className="text-md font-black text-white uppercase tracking-tight">Trigger Keywords</h4>
                            <p className="text-xs text-neutral-500 font-medium mt-0.5">Page-level fallback — used when a post doesn't override</p>
                        </div>
                    </div>

                    {/* Scope-aware banner — shows when the operator has narrowed the
                        Bridge to specific posts and/or set per-post keyword overrides.
                        Prevents the "wait, are these duplicated?" confusion. */}
                    {config.enabled && (config.scope_mode !== 'all_posts' || Object.values(config.post_overrides || {}).some(o => o.keywords !== undefined)) && (
                        <div className="mb-4 p-3 rounded-xl border border-blue-500/20 bg-blue-500/5 text-[11px] text-blue-200 leading-relaxed">
                            <span className="font-black text-blue-300 mr-1">Heads up:</span>
                            {config.scope_mode === 'whitelist' && (
                                <>Bridge only fires on the <span className="font-bold">{config.selected_post_ids.length}</span> post(s) you whitelisted in <span className="font-bold">Post Scope</span> below. </>
                            )}
                            {config.scope_mode === 'blacklist' && (
                                <>Bridge fires on every post except the <span className="font-bold">{config.excluded_post_ids.length}</span> you excluded in <span className="font-bold">Post Scope</span> below. </>
                            )}
                            {Object.values(config.post_overrides || {}).some(o => o.keywords !== undefined) && (
                                <>Some posts have their own <span className="font-bold">keyword overrides</span> — those replace this list for that post.</>
                            )}
                        </div>
                    )}

                    <div className="space-y-4">
                        <div className="flex gap-2">
                            <input
                                type="text"
                                value={keywordInput}
                                onChange={(e) => setKeywordInput(e.target.value)}
                                onKeyDown={(e) => e.key === 'Enter' && addKeyword()}
                                disabled={!config.enabled}
                                placeholder="Add keyword (e.g. Price, How much...)"
                                className="flex-1 bg-black/40 border border-neutral-800 rounded-xl px-4 py-2 text-sm text-white focus:outline-none focus:border-blue-500/50 transition-all"
                            />
                            <button
                                onClick={addKeyword}
                                disabled={!config.enabled}
                                className="px-4 py-2 bg-blue-600 hover:bg-blue-500 disabled:bg-neutral-800 text-white text-xs font-black uppercase tracking-widest rounded-xl transition-all"
                            >
                                Add
                            </button>
                        </div>

                        <div className="flex flex-wrap gap-2 pt-2">
                            {config.keywords.map((kw) => (
                                <span
                                    key={kw}
                                    className="inline-flex items-center gap-2 px-3 py-1.5 rounded-lg bg-blue-500/10 border border-blue-500/20 text-blue-400 text-xs font-bold"
                                >
                                    {kw}
                                    <button
                                        onClick={() => removeKeyword(kw)}
                                        disabled={!config.enabled}
                                        className="hover:text-white transition-colors"
                                    >
                                        ×
                                    </button>
                                </span>
                            ))}
                            {config.keywords.length === 0 && (
                                <p className="text-[10px] text-neutral-600 italic">No keywords added yet.</p>
                            )}
                        </div>
                    </div>
                </div>

                {/* AI Intent Filtering */}
                <div className={cn(
                    "p-8 rounded-3xl border transition-all duration-300",
                    config.enabled ? "bg-white/[0.03] border-white/10 shadow-[0_0_30px_rgba(59,130,246,0.05)]" : "bg-[#1A1A1A] border-neutral-800 opacity-60 grayscale-[0.5]"
                )}>
                    <div className="flex items-center justify-between mb-8">
                        <div className="flex items-center gap-4">
                            <div className="p-3 rounded-2xl bg-teal-500/10 text-teal-500 border border-teal-500/20">
                                <ShieldCheck className="w-6 h-6" />
                            </div>
                            <div>
                                <h4 className="text-md font-black text-white uppercase tracking-tight">Smart Keywords AI</h4>
                                <p className="text-xs text-neutral-500 font-medium mt-0.5">AI-powered semantic matching</p>
                            </div>
                        </div>
                        <Toggle
                            checked={config.ai_filtering}
                            onChange={(e) => onUpdate({ ai_filtering: e.target.checked })}
                            disabled={!config.enabled || config.keywords.length < 5}
                        />
                    </div>
                    <p className="text-sm text-neutral-400 leading-relaxed font-medium">
                        When enabled, AI analyzes comments semantically based on your keywords. 
                        It detects synonyms and variations (e.g. "how much" if you added "price").
                    </p>
                    {config.keywords.length < 5 && config.enabled && (
                        <p className="mt-4 text-[10px] text-amber-500 font-bold uppercase tracking-widest bg-amber-500/10 p-2 rounded-lg border border-amber-500/20">
                            ⚠️ Add at least 5 keywords to enable AI mode
                        </p>
                    )}
                </div>
            </div>
            )}

            {/* Response Templates — DM mode: public acknowledgment + the private DM body.
                In Public mode these collapse into a single "Public Answer" card below. */}
            {config.reply_destination === 'dm' && (
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
                {/* Public Reply */}
                <div className={cn(
                    "p-8 rounded-3xl border transition-all duration-300",
                    config.enabled ? "bg-white/[0.03] border-white/10" : "bg-[#1A1A1A] border-neutral-800 opacity-60 grayscale-[0.5]"
                )}>
                    <div className="flex items-center justify-between mb-8">
                        <div className="flex items-center gap-4">
                            <div className="p-3 rounded-2xl bg-amber-500/10 text-amber-500 border border-amber-500/20">
                                <Zap className="w-6 h-6" />
                            </div>
                            <div>
                                <h4 className="text-md font-black text-white uppercase tracking-tight">Public Response</h4>
                                <p className="text-xs text-neutral-500 font-medium mt-0.5">
                                    {!config.public_reply_enabled
                                        ? 'Off — the Bridge goes straight to the DM'
                                        : config.public_reply_ai
                                            ? 'AI writes the public comment'
                                            : 'Page-level fallback — overridable per post'}
                                </p>
                            </div>
                        </div>
                        <Toggle
                            checked={config.public_reply_enabled}
                            onChange={(e) => onUpdate({ public_reply_enabled: e.target.checked })}
                            disabled={!config.enabled}
                        />
                    </div>

                    {config.enabled && config.public_reply_enabled && (
                        <div className="mb-4 flex items-center justify-between gap-3 p-3 rounded-xl border border-white/10 bg-black/20">
                            <div>
                                <span className="text-[10px] font-black text-amber-300 uppercase tracking-widest">AI Comment</span>
                                <p className="text-[10px] text-neutral-500 font-medium mt-0.5">
                                    {config.public_reply_ai ? 'Written fresh for every comment' : 'Posts the fixed template below'}
                                </p>
                            </div>
                            <Toggle
                                checked={config.public_reply_ai}
                                onChange={(e) => onUpdate({ public_reply_ai: e.target.checked })}
                                disabled={!config.enabled}
                            />
                        </div>
                    )}

                    {config.enabled && config.public_reply_enabled && config.public_reply_ai && (
                        <div className="mb-4 p-3 rounded-xl border border-amber-500/20 bg-amber-500/5 text-[11px] text-amber-200 leading-relaxed">
                            <span className="font-black text-amber-300 mr-1">AI mode on:</span>
                            the assistant writes a short public comment in your page's language &amp; persona instead of
                            the fixed text. It only nudges them to their inbox — it never answers the question publicly.
                            The template below is kept as a <span className="font-bold">fallback</span> if generation fails.
                        </div>
                    )}

                    {config.enabled && config.public_reply_enabled && Object.values(config.post_overrides || {}).some(o => o.public_reply !== undefined) && (
                        <div className="mb-4 p-2.5 rounded-lg border border-amber-500/20 bg-amber-500/5 text-[10px] text-amber-200">
                            <span className="font-black mr-1">Note:</span>
                            Some posts override this reply in <span className="font-bold">Post Scope</span>. This text is used only when no override is set.
                        </div>
                    )}

                    <div className={cn("space-y-3 transition-opacity", !config.public_reply_enabled && "opacity-40 pointer-events-none")}>
                        <div className="flex justify-between items-center px-1">
                            <span className="text-[10px] font-black text-neutral-500 uppercase tracking-widest">
                                {config.public_reply_ai ? 'Fallback Template' : 'Template'}
                            </span>
                            <span className="text-[10px] font-black text-neutral-400 uppercase tracking-widest">{config.public_reply?.length || 0} / 200</span>
                        </div>
                        <textarea
                            value={config.public_reply}
                            onChange={(e) => onUpdate({ public_reply: e.target.value.slice(0, 200) })}
                            disabled={!config.enabled || !config.public_reply_enabled}
                            maxLength={200}
                            placeholder="e.g. Check your inbox! We've sent you the details. ✅"
                            className="w-full h-24 px-4 py-4 bg-black/40 border border-neutral-800 rounded-2xl text-sm text-white placeholder:text-neutral-700 focus:outline-none focus:border-amber-500/50 transition-all font-medium resize-none"
                        />
                        <p className="text-[10px] text-neutral-600 font-medium italic">
                            This boosts your post's visibility while directing the customer to private chat.
                        </p>
                    </div>
                </div>

                {/* Private Intro */}
                <div className={cn(
                    "p-8 rounded-3xl border transition-all duration-300",
                    config.enabled ? "bg-white/[0.03] border-white/10" : "bg-[#1A1A1A] border-neutral-800 opacity-60 grayscale-[0.5]"
                )}>
                    <div className="flex items-center justify-between mb-8">
                        <div className="flex items-center gap-4">
                            <div className="p-3 rounded-2xl bg-purple-500/10 text-purple-500 border border-purple-500/20">
                                <MessageSquare className="w-6 h-6" />
                            </div>
                            <div>
                                <h4 className="text-md font-black text-white uppercase tracking-tight">Messenger Intro</h4>
                                <p className="text-xs text-neutral-500 font-medium mt-0.5">
                                    {config.ai_reply ? 'AI answers the comment in the DM' : 'Page-level fallback — overridable per post'}
                                </p>
                            </div>
                        </div>
                        <div className="flex items-center gap-2">
                            <span className="text-[10px] font-black text-purple-300 uppercase tracking-widest">AI Reply</span>
                            <Toggle
                                checked={config.ai_reply}
                                onChange={(e) => onUpdate({ ai_reply: e.target.checked })}
                                disabled={!config.enabled}
                            />
                        </div>
                    </div>

                    {config.enabled && config.ai_reply && (
                        <div className="mb-4 p-3 rounded-xl border border-purple-500/20 bg-purple-500/5 text-[11px] text-purple-200 leading-relaxed">
                            <span className="font-black text-purple-300 mr-1">AI mode on:</span>
                            instead of this fixed greeting, the assistant reads the customer's comment and writes the
                            first DM itself — in your page's language &amp; persona, grounded in the post. The template
                            below is kept only as a <span className="font-bold">fallback</span> if generation fails.
                        </div>
                    )}

                    {config.enabled && Object.values(config.post_overrides || {}).some(o => o.private_intro !== undefined) && (
                        <div className="mb-4 p-2.5 rounded-lg border border-amber-500/20 bg-amber-500/5 text-[10px] text-amber-200">
                            <span className="font-black mr-1">Note:</span>
                            Some posts override this intro in <span className="font-bold">Post Scope</span>. This text is used only when no override is set.
                        </div>
                    )}

                    <div className="space-y-3">
                        <div className="flex justify-between items-center px-1">
                            <span className="text-[10px] font-black text-neutral-500 uppercase tracking-widest">Template</span>
                            <span className="text-[10px] font-black text-neutral-400 uppercase tracking-widest">{config.private_intro?.length || 0} / 500</span>
                        </div>
                        <textarea
                            value={config.private_intro}
                            onChange={(e) => onUpdate({ private_intro: e.target.value.slice(0, 500) })}
                            disabled={!config.enabled}
                            maxLength={500}
                            placeholder="e.g. Hello! You asked about our latest product. Here is the info:"
                            className="w-full h-24 px-4 py-4 bg-black/40 border border-neutral-800 rounded-2xl text-sm text-white placeholder:text-neutral-700 focus:outline-none focus:border-purple-500/50 transition-all font-medium resize-none"
                        />
                        <p className="text-[10px] text-neutral-600 font-medium italic">
                            Product details from your feed will be appended automatically.
                        </p>
                    </div>
                </div>
            </div>
            )}

            {/* Public mode: one card — the AI answer posted straight under the comment.
                Always AI-generated (no fixed template); the textarea is INSTRUCTIONS
                that steer how the AI writes each public reply. */}
            {config.reply_destination === 'public' && (
                <div className={cn(
                    "p-8 rounded-3xl border transition-all duration-300",
                    config.enabled ? "bg-white/[0.03] border-white/10 shadow-[0_0_30px_rgba(245,158,11,0.05)]" : "bg-[#1A1A1A] border-neutral-800 opacity-60 grayscale-[0.5]"
                )}>
                    <div className="flex items-center justify-between mb-8">
                        <div className="flex items-center gap-4">
                            <div className="p-3 rounded-2xl bg-amber-500/10 text-amber-500 border border-amber-500/20">
                                <Megaphone className="w-6 h-6" />
                            </div>
                            <div>
                                <h4 className="text-md font-black text-white uppercase tracking-tight">Public Answer</h4>
                                <p className="text-xs text-neutral-500 font-medium mt-0.5">
                                    AI writes every public reply — no DM, no canned text
                                </p>
                            </div>
                        </div>
                        <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-amber-500/10 border border-amber-500/30 text-amber-200 text-[10px] font-black uppercase tracking-widest">
                            <Zap className="w-3 h-3" /> AI always on
                        </span>
                    </div>

                    <div className="mb-4 p-3 rounded-xl border border-amber-500/20 bg-amber-500/5 text-[11px] text-amber-200 leading-relaxed">
                        <span className="font-black text-amber-300 mr-1">Public mode:</span>
                        the Bridge replies <span className="font-bold">right under the comment</span>, visible to everyone — no Messenger DM. Each answer is
                        <span className="font-bold"> written by the AI</span> in your page's language &amp; persona, grounded in the post. The box below isn't a script — it's the
                        <span className="font-bold"> rules</span> you give the AI for how to answer publicly.
                    </div>

                    <div className="space-y-3">
                        <div className="flex justify-between items-center px-1">
                            <span className="text-[10px] font-black text-neutral-500 uppercase tracking-widest">AI Instructions</span>
                            <span className="text-[10px] font-black text-neutral-400 uppercase tracking-widest">{config.public_instructions?.length || 0} / 500</span>
                        </div>
                        <textarea
                            value={config.public_instructions}
                            onChange={(e) => onUpdate({ public_instructions: e.target.value.slice(0, 500) })}
                            disabled={!config.enabled}
                            maxLength={500}
                            placeholder={'e.g. اذكر السعر والتوصيل بإيجاز، كون لطيف ومحترف، ما تعطيش رقم الهاتف في العام، وقول للزبون يسقسي في الخاص للتفاصيل.'}
                            className="w-full h-24 px-4 py-4 bg-black/40 border border-neutral-800 rounded-2xl text-sm text-white placeholder:text-neutral-700 focus:outline-none focus:border-amber-500/50 transition-all font-medium resize-none"
                        />
                        <p className="text-[10px] text-neutral-600 font-medium italic">
                            Optional — leave empty and the AI just answers in your page persona. Keep it public-safe: everyone sees these replies.
                        </p>
                    </div>
                </div>
            )}

            {/* ── Post Scoping (v2 power feature) ── */}
            <PostScopeSection config={config} onUpdate={onUpdate} />
        </div>
    );
};
