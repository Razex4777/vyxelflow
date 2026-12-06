import { motion } from 'framer-motion';
import { Check } from 'lucide-react';
import { getTextDirection, getRTLFontClass } from '../../../../../utils/rtl';
import { cn } from '../../../../../utils/cn';

export const AnsweredBadge = ({ answer }: { answer: string }) => (
    <motion.div
        initial={{ opacity: 0, y: 6 }}
        animate={{ opacity: 1, y: 0 }}
        className="flex items-center gap-2 mt-3 px-3 sm:px-3.5 py-2 rounded-xl bg-emerald-500/10 border border-emerald-500/20"
    >
        <Check className="w-3.5 h-3.5 text-emerald-400 flex-shrink-0" />
        <span
            dir={getTextDirection(answer)}
            className={cn("text-[11px] sm:text-xs text-emerald-300 font-medium truncate", getRTLFontClass(answer))}
        >
            {answer}
        </span>
    </motion.div>
);
