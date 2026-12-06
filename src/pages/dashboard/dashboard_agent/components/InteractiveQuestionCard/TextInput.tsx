import { useState, useRef, useEffect } from 'react';
import { motion } from 'framer-motion';
import { Send, Loader2 } from 'lucide-react';
import { cn } from '../../../../../utils/cn';
import { getTextDirection, getRTLFontClass } from '../../../../../utils/rtl';

export const TextInput = ({
    onSubmit,
    disabled,
}: {
    onSubmit: (answer: string) => void;
    disabled: boolean;
}) => {
    const [value, setValue] = useState('');
    const [submitting, setSubmitting] = useState(false);
    const inputRef = useRef<HTMLInputElement>(null);

    useEffect(() => {
        if (!disabled) {
            setTimeout(() => inputRef.current?.focus(), 200);
        }
    }, [disabled]);

    const handleSubmit = () => {
        const trimmed = value.trim();
        if (!trimmed || disabled || submitting) return;
        setSubmitting(true);
        onSubmit(trimmed);
    };

    return (
        <div className="flex gap-2 mt-3">
            <input
                ref={inputRef}
                type="text"
                value={value}
                onChange={(e) => setValue(e.target.value)}
                onKeyDown={(e) => e.key === 'Enter' && handleSubmit()}
                placeholder="Type your answer..."
                disabled={disabled || submitting}
                dir={getTextDirection(value)}
                className={cn(
                    'flex-1 px-3 sm:px-3.5 py-2 sm:py-2.5 rounded-xl',
                    'text-xs sm:text-sm text-zinc-200 placeholder:text-zinc-600',
                    'bg-white/[0.04] border border-white/[0.10]',
                    'focus:outline-none focus:border-blue-500/40 focus:bg-white/[0.06]',
                    'transition-all duration-200',
                    (disabled || submitting) && 'opacity-50 cursor-not-allowed',
                    getRTLFontClass(value)
                )}
            />
            <motion.button
                whileHover={{ scale: (!value.trim() || disabled) ? 1 : 1.05 }}
                whileTap={{ scale: (!value.trim() || disabled) ? 1 : 0.95 }}
                onClick={handleSubmit}
                disabled={!value.trim() || disabled || submitting}
                className={cn(
                    'h-9 sm:h-10 w-9 sm:w-10 rounded-xl flex items-center justify-center',
                    'transition-all duration-200',
                    !value.trim() || disabled || submitting
                        ? 'bg-white/[0.04] text-zinc-600 cursor-not-allowed'
                        : 'bg-blue-500/20 text-blue-400 hover:bg-blue-500/30 border border-blue-500/30 cursor-pointer'
                )}
            >
                {submitting ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                ) : (
                    <Send className="w-3.5 h-3.5" />
                )}
            </motion.button>
        </div>
    );
};
