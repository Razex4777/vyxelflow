/**
 * Tooltip — reusable hover tooltip with KB design system styling.
 *
 * Uses global `.kb-tooltip` CSS class from components.css.
 * Pure CSS hover — no JS state needed, works inside overflow containers
 * because it uses `position: absolute` within a `relative` wrapper.
 *
 * Usage:
 *   <Tooltip text="Copy message">
 *     <button>...</button>
 *   </Tooltip>
 *
 * Or for dynamic content:
 *   <Tooltip text={copied ? 'Copied!' : 'Copy'}>
 *     <button>...</button>
 *   </Tooltip>
 *
 * Razex Xelite — #c5f04a accent, bg-[#0a0b0d], z-[9999].
 */

import { ReactNode } from 'react';
import { cn } from '@/utils/cn';

interface TooltipProps {
  /** The tooltip text to show on hover. */
  text: string | undefined | null;
  /** The element to wrap. */
  children: ReactNode;
  /** Tooltip position. Default: bottom. */
  position?: 'bottom' | 'top' | 'left' | 'right';
  /** Extra classes for the wrapper. */
  className?: string;
  /** Disable the tooltip (e.g. when text is empty). */
  disabled?: boolean;
}

const POSITION_CLASSES: Record<NonNullable<TooltipProps['position']>, string> = {
  bottom: 'kb-tooltip-bottom',
  top: 'kb-tooltip-top',
  left: 'kb-tooltip-left',
  right: 'kb-tooltip-right',
};

export function Tooltip({ text, children, position = 'bottom', className, disabled }: TooltipProps) {
  if (disabled || !text) {
    return <>{children}</>;
  }

  return (
    <span className={cn('group relative inline-flex', className)}>
      {children}
      <span className={cn('kb-tooltip', POSITION_CLASSES[position])}>
        {text}
      </span>
    </span>
  );
}
