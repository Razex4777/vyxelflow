import { forwardRef, TextareaHTMLAttributes, useId } from 'react';
import { cn } from '../../../utils/cn';

export interface TextareaProps extends TextareaHTMLAttributes<HTMLTextAreaElement> {
  label?: string;
  error?: string;
  /** Theme mode - defaults to dark if omitted */
  isDark?: boolean;
}

export const Textarea = forwardRef<HTMLTextAreaElement, TextareaProps>(({
  className,
  label,
  error,
  disabled,
  isDark = true,
  id: providedId,
  ...props
}, ref) => {
  const generatedId = useId();
  const id = providedId || generatedId;

  return (
    <div className="space-y-2">
      {label && (
        <label 
          htmlFor={id} 
          className={cn(
            "text-sm font-medium",
            isDark ? "text-neutral-300" : "text-neutral-700"
          )}
        >
          {label}
        </label>
      )}
      <textarea
        id={id}
        ref={ref}
        disabled={disabled}
        className={cn(
          'w-full px-4 py-3 rounded-xl border outline-none resize-none transition-all text-sm',
          isDark
            ? 'bg-[#0a0a0a] border-white/[0.06] text-white placeholder:text-neutral-600 focus:border-purple-500/50 focus:ring-2 focus:ring-purple-500/20 scrollbar-thin scrollbar-thumb-white/10 scrollbar-track-transparent'
            : 'bg-white border-neutral-200 text-neutral-900 placeholder:text-neutral-500 focus:border-sky-500/50 focus:ring-2 focus:ring-sky-500/20 scrollbar-thin scrollbar-thumb-neutral-300 scrollbar-track-transparent',
          disabled && 'opacity-50 cursor-not-allowed',
          error && (isDark 
            ? 'border-red-500/50 focus:border-red-500/50 focus:ring-red-500/20'
            : 'border-red-400 focus:border-red-400 focus:ring-red-400/20'),
          className
        )}
        {...props}
      />
      {error && (
        <p className={cn(
          "text-xs",
          isDark ? "text-red-400" : "text-red-600"
        )}>{error}</p>
      )}
    </div>
  );
});

Textarea.displayName = 'Textarea';
