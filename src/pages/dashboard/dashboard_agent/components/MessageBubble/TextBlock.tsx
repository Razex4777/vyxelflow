/**
 * TextBlock — renders a single markdown text block with streaming cursor.
 */

import { motion } from 'framer-motion';
import ReactMarkdown from 'react-markdown';
import remarkGfm from 'remark-gfm';
import { cn } from '../../../../../utils/cn';
import { isRTLText } from '../../../../../utils/rtl';
import { markdownComponents } from './markdown-components';

const TEXT_BLOCK_VARIANTS = {
  initial: { opacity: 0, y: 6 },
  animate: { opacity: 1, y: 0 },
  exit: { opacity: 0, y: -4 },
};

export const TextBlock = ({ text, isStreaming, isLast }: { text: string; isStreaming?: boolean; isLast?: boolean }) => {
  const showCursor = isStreaming && isLast;
  const rtl = isRTLText(text);

  return (
    <motion.div
      variants={TEXT_BLOCK_VARIANTS}
      initial="initial"
      animate="animate"
      exit="exit"
      transition={{ duration: 0.3, ease: 'easeOut' }}
      layout="position"
      className="rounded-xl px-3.5 py-2.5 text-sm leading-relaxed bg-white/[0.04] border border-white/[0.06] text-zinc-200 rounded-tl-sm overflow-hidden"
      dir={rtl ? 'rtl' : undefined}
    >
      <div
        className={cn(
          'agent-markdown prose prose-invert prose-sm max-w-none',
          rtl && 'agent-rtl',
          showCursor && 'is-streaming'
        )}
      >
        <ReactMarkdown remarkPlugins={[remarkGfm]} components={markdownComponents}>
          {text || ' '}
        </ReactMarkdown>
      </div>
    </motion.div>
  );
};
