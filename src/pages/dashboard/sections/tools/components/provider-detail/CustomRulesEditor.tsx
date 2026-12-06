import { motion } from 'framer-motion';
import { Sparkles, BookOpen } from 'lucide-react';
import { cn } from '../../../../../../utils/cn';

const MAX_RULES_LENGTH = 500;

interface CustomRulesEditorProps {
    value: string;
    onChange: (value: string) => void;
    quickRules: string[];
}

const CustomRulesEditor = ({ value, onChange, quickRules }: CustomRulesEditorProps) => {
    const charCount = value.length;
    const isNearLimit = charCount > MAX_RULES_LENGTH * 0.8;
    const isAtLimit = charCount >= MAX_RULES_LENGTH;

    const handleTextChange = (text: string) => {
        if (text.length <= MAX_RULES_LENGTH) {
            onChange(text);
        }
    };

    const handleChipClick = (rule: string) => {
        // Replace the entire textarea content with the clicked rule
        if (rule.length <= MAX_RULES_LENGTH) {
            onChange(rule);
        }
    };

    return (
        <motion.div
            initial={{ opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: 0.05 }}
            className="rounded-[2rem] p-4 sm:p-8 border border-white/[0.06] bg-gradient-to-br from-[#111] to-[#0a0a0a] relative overflow-hidden"
        >
            <div className="absolute top-0 left-0 w-56 h-56 bg-violet-500/[0.04] blur-[80px] rounded-full -translate-x-1/3 -translate-y-1/3 pointer-events-none" />

            <div className="relative z-10">
                {/* Header */}
                <div className="flex items-center gap-3 mb-2">
                    <div className="w-9 h-9 rounded-xl flex items-center justify-center bg-violet-500/10">
                        <BookOpen className="w-4 h-4 text-violet-400" />
                    </div>
                    <div>
                        <h3 className="text-xl font-black text-white uppercase italic tracking-tight">
                            Custom Instructions & Rules
                        </h3>
                        <p className="text-[10px] font-bold uppercase tracking-[0.15em] text-neutral-600 mt-0.5">
                            Optional &bull; Governs how AI uses this tool
                        </p>
                    </div>
                </div>

                <p className="text-xs text-neutral-500 mb-5 leading-relaxed max-w-xl">
                    Define specific rules and SOPs for how the AI should use this tool.
                    These rules are injected directly into the AI&apos;s context — it will
                    strictly follow them when executing actions.
                </p>

                {/* Textarea with char counter */}
                <div className="relative mb-5">
                    <textarea
                        value={value}
                        onChange={e => handleTextChange(e.target.value)}
                        maxLength={MAX_RULES_LENGTH}
                        rows={4}
                        placeholder="e.g. Only book meetings between 9 AM and 5 PM. Always require a phone number..."
                        className="w-full bg-white/[0.03] border border-white/[0.08] rounded-xl p-4 text-sm font-medium text-white placeholder:text-neutral-600 outline-none resize-none focus:border-violet-500/30 focus:bg-white/[0.04] transition-all duration-300"
                    />
                    <div className={cn(
                        'absolute bottom-3 right-3 text-[10px] font-black tracking-widest tabular-nums transition-colors',
                        isAtLimit ? 'text-red-400' : isNearLimit ? 'text-amber-400' : 'text-neutral-600',
                    )}>
                        {charCount}/{MAX_RULES_LENGTH}
                    </div>
                </div>

                {/* Quick Rules — glassmorphic clickable chips */}
                {quickRules.length > 0 && (
                    <div>
                        <div className="flex items-center gap-2 mb-3">
                            <Sparkles className="w-3.5 h-3.5 text-violet-400" />
                            <span className="text-[10px] font-black uppercase tracking-[0.15em] text-neutral-500">
                                Quick Rules — Click to use
                            </span>
                        </div>

                        <div className="flex flex-wrap gap-2">
                            {quickRules.map((rule, idx) => (
                                <button
                                    key={idx}
                                    type="button"
                                    onClick={() => handleChipClick(rule)}
                                    disabled={isAtLimit}
                                    className={cn(
                                        'group relative px-3.5 py-2 rounded-xl text-[11px] font-bold leading-snug text-left',
                                        'transition-all duration-300 max-w-sm',
                                        'bg-[#202128] border border-white/[0.05]',
                                        'hover:bg-violet-500/10 hover:border-violet-500/25 hover:text-violet-300',
                                        'hover:shadow-[0_0_20px_-5px_rgba(139,92,246,0.3)]',
                                        isAtLimit
                                            ? 'opacity-40 cursor-not-allowed'
                                            : 'text-neutral-400 cursor-pointer active:scale-[0.97]',
                                    )}
                                >
                                    <span className="relative z-10">{rule}</span>
                                    <div className="absolute inset-0 rounded-xl bg-gradient-to-r from-violet-500/0 via-violet-500/5 to-purple-500/0 opacity-0 group-hover:opacity-100 transition-opacity duration-500 pointer-events-none" />
                                </button>
                            ))}
                        </div>
                    </div>
                )}
            </div>
        </motion.div>
    );
};

export default CustomRulesEditor;
