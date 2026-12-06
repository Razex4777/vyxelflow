import { useRef } from 'react';
import { motion } from 'framer-motion';
import { Check, X } from 'lucide-react';
import { cn } from '../../../../../utils/cn';

export const BooleanInput = ({
    onSubmit,
    disabled,
}: {
    onSubmit: (answer: string) => void;
    disabled: boolean;
}) => {
    const submittedRef = useRef(false);

    const handleClick = (answer: string) => {
        if (disabled || submittedRef.current) return;
        submittedRef.current = true;
        onSubmit(answer);
    };

    return (
        <div className="flex gap-2 sm:gap-2.5 mt-3">
            <motion.button
                whileHover={{ scale: disabled ? 1 : 1.03 }}
                whileTap={{ scale: disabled ? 1 : 0.97 }}
                onClick={() => handleClick('Yes')}
                disabled={disabled}
                className={cn(
                    'flex-1 flex items-center justify-center gap-1.5 sm:gap-2 px-3 sm:px-4 py-2 sm:py-2.5 rounded-xl',
                    'text-xs sm:text-sm font-medium transition-all duration-200',
                    disabled
                        ? 'opacity-50 cursor-not-allowed bg-white/[0.04] text-zinc-500'
                        : 'bg-emerald-500/15 border border-emerald-500/30 text-emerald-400 hover:bg-emerald-500/25 hover:border-emerald-400/50 cursor-pointer'
                )}
            >
                <Check className="w-3.5 h-3.5 sm:w-4 sm:h-4" />
                <span>Yes</span>
            </motion.button>
            <motion.button
                whileHover={{ scale: disabled ? 1 : 1.03 }}
                whileTap={{ scale: disabled ? 1 : 0.97 }}
                onClick={() => handleClick('No')}
                disabled={disabled}
                className={cn(
                    'flex-1 flex items-center justify-center gap-1.5 sm:gap-2 px-3 sm:px-4 py-2 sm:py-2.5 rounded-xl',
                    'text-xs sm:text-sm font-medium transition-all duration-200',
                    disabled
                        ? 'opacity-50 cursor-not-allowed bg-white/[0.04] text-zinc-500'
                        : 'bg-red-500/15 border border-red-500/30 text-red-400 hover:bg-red-500/25 hover:border-red-400/50 cursor-pointer'
                )}
            >
                <X className="w-3.5 h-3.5 sm:w-4 sm:h-4" />
                <span>No</span>
            </motion.button>
        </div>
    );
};
