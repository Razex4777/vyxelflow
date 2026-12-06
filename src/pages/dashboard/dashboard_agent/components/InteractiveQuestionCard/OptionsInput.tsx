import { useState, useRef } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { Send, Check } from 'lucide-react';
import { cn } from '../../../../../utils/cn';
import { getTextDirection, getRTLFontClass } from '../../../../../utils/rtl';

export const OptionsInput = ({
    options,
    onSubmit,
    disabled,
}: {
    options: string[];
    onSubmit: (answer: string | string[]) => void;
    disabled: boolean;
}) => {
    const [selected, setSelected] = useState<string[]>([]);
    const [customAnswer, setCustomAnswer] = useState('');
    const submittedRef = useRef(false);

    const toggleOption = (option: string) => {
        if (selected.includes(option)) {
            setSelected(selected.filter((o) => o !== option));
        } else {
            setSelected([...selected, option]);
        }
    };

    const isSubmitEnabled = selected.length > 0 || customAnswer.trim().length > 0;

    const handleSubmit = () => {
        if (!isSubmitEnabled || disabled || submittedRef.current) return;
        submittedRef.current = true;
        
        const finalAnswers = [...selected];
        if (customAnswer.trim()) {
            finalAnswers.push(customAnswer.trim());
        }
        
        onSubmit(finalAnswers);
    };

    return (
        <div className="mt-3 space-y-2">
            <div className="flex flex-col gap-1.5">
                {options.map((option, i) => {
                    const isSelected = selected.includes(option);
                    return (
                        <motion.button
                            key={option}
                            initial={{ opacity: 0, x: -8 }}
                            animate={{ opacity: 1, x: 0 }}
                            transition={{ delay: i * 0.05, duration: 0.2, ease: 'easeOut' }}
                            onClick={() => !disabled && !submittedRef.current && toggleOption(option)}
                            disabled={disabled || submittedRef.current}
                            dir={getTextDirection(option)}
                            className={cn(
                                'flex items-center gap-2.5 sm:gap-3 px-3 sm:px-3.5 py-2 sm:py-2.5 rounded-xl',
                                'text-xs sm:text-sm text-start transition-all duration-300',
                                disabled || submittedRef.current
                                    ? 'opacity-50 cursor-not-allowed bg-white/[0.03] border border-transparent'
                                    : isSelected
                                        ? 'bg-blue-500/10 border border-blue-500/50 shadow-[0_0_12px_rgba(59,130,246,0.15)] text-blue-200'
                                        : 'bg-white/[0.02] border border-white/[0.08] text-zinc-300 hover:bg-white/[0.06] hover:border-white/[0.15] cursor-pointer'
                            )}
                        >
                            {/* Checkbox-like indicator */}
                            <span
                                className={cn(
                                    'w-4 h-4 rounded-[5px] border flex-shrink-0 flex items-center justify-center transition-all duration-300',
                                    isSelected 
                                        ? 'border-blue-500 bg-blue-500 shadow-[0_0_8px_rgba(59,130,246,0.4)]' 
                                        : 'border-zinc-600 bg-white/[0.02]'
                                )}
                            >
                                <AnimatePresence>
                                {isSelected && (
                                    <motion.div
                                        initial={{ scale: 0, opacity: 0 }}
                                        animate={{ scale: 1, opacity: 1 }}
                                        exit={{ scale: 0, opacity: 0 }}
                                        transition={{ type: "spring", stiffness: 300, damping: 20 }}
                                    >
                                        <Check className="w-3 h-3 text-white" strokeWidth={3} />
                                    </motion.div>
                                )}
                                </AnimatePresence>
                            </span>
                            <span className={cn("flex-1 leading-snug", getRTLFontClass(option))}>{option}</span>
                        </motion.button>
                    );
                })}

                {/* Custom Answer Input */}
                <motion.div
                     initial={{ opacity: 0, x: -8 }}
                     animate={{ opacity: 1, x: 0 }}
                     transition={{ delay: options.length * 0.05, duration: 0.2, ease: 'easeOut' }}
                     className="relative mt-1 group"
                >
                    <input
                        type="text"
                        placeholder="Or type your own answer..."
                        value={customAnswer}
                        onChange={(e) => setCustomAnswer(e.target.value)}
                        disabled={disabled || submittedRef.current}
                        className={cn(
                            'w-full bg-white/[0.02] hover:bg-white/[0.04] focus:bg-white/[0.06]',
                            'border border-white/[0.08] focus:border-blue-500/50 hover:border-white/[0.15]',
                            'rounded-xl px-3 sm:px-3.5 py-2 sm:py-2.5 text-xs sm:text-sm text-zinc-200 placeholder-zinc-500',
                            'outline-none transition-all duration-300',
                            'focus:shadow-[0_0_16px_rgba(59,130,246,0.1)]',
                            (disabled || submittedRef.current) && 'opacity-50 cursor-not-allowed hover:border-white/[0.08]'
                        )}
                        onKeyDown={(e) => {
                            if (e.key === 'Enter' && !e.shiftKey) {
                                e.preventDefault();
                                handleSubmit();
                            }
                        }}
                    />
                </motion.div>
            </div>

            {/* Submit button */}
            <motion.button
                initial={{ opacity: 0 }}
                animate={{ opacity: isSubmitEnabled ? 1 : 0.4 }}
                whileHover={{ scale: isSubmitEnabled && !disabled && !submittedRef.current ? 1.02 : 1 }}
                whileTap={{ scale: isSubmitEnabled && !disabled && !submittedRef.current ? 0.98 : 1 }}
                onClick={handleSubmit}
                disabled={!isSubmitEnabled || disabled || submittedRef.current}
                className={cn(
                    'w-full flex items-center justify-center gap-2 px-4 py-2 sm:py-2.5 rounded-xl',
                    'text-xs sm:text-sm font-medium transition-all duration-300',
                    !isSubmitEnabled || disabled || submittedRef.current
                        ? 'opacity-40 cursor-not-allowed bg-white/[0.04] text-zinc-500 border border-white/[0.06]'
                        : 'bg-blue-500/20 border border-blue-500/40 text-blue-300 hover:bg-blue-500/30 hover:border-blue-400/60 shadow-[0_4px_12px_rgba(59,130,246,0.1)] hover:shadow-[0_4px_16px_rgba(59,130,246,0.2)] cursor-pointer'
                )}
            >
                <Send className="w-3.5 h-3.5" />
                <span>Submit Answer</span>
            </motion.button>
        </div>
    );
};
