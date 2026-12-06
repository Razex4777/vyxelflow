import { forwardRef, type InputHTMLAttributes, type ReactNode } from 'react';
import { cn } from '../../../utils/cn';

export interface CheckboxProps extends Omit<InputHTMLAttributes<HTMLInputElement>, 'type' | 'size'> {
  /** Accent color for the checked state (hex or CSS var). Defaults to #c5f04a. */
  accent?: string;
  /** Label text rendered next to the checkbox. */
  label?: ReactNode;
  /** Optional description below the label. */
  description?: ReactNode;
  /** Size variant. */
  size?: 'sm' | 'md' | 'lg';
}

const SIZES = {
  sm: { box: 'w-4 h-4 rounded-md', check: 'p-0.5', text: 'text-[11px]' },
  md: { box: 'w-5 h-5 rounded-lg', check: 'p-0.5', text: 'text-[12px]' },
  lg: { box: 'w-6 h-6 rounded-lg', check: 'p-1', text: 'text-sm' },
} as const;

export const Checkbox = forwardRef<HTMLInputElement, CheckboxProps>(({
  className,
  accent = '#c5f04a',
  label,
  description,
  size = 'md',
  checked,
  disabled,
  ...props
}, ref) => {
  const s = SIZES[size];
  const isOn = checked ?? false;

  return (
    <label className={cn(
      'inline-flex items-center gap-2.5 cursor-pointer select-none group',
      disabled && 'opacity-50 cursor-not-allowed',
      className,
    )}>
      <div className="relative flex-shrink-0">
        <input
          ref={ref}
          type="checkbox"
          checked={isOn}
          disabled={disabled}
          className="sr-only peer"
          {...props}
        />
        <div
          className={cn(
            s.box,
            'border-2 transition-all duration-300',
            'peer-focus-visible:ring-2 peer-focus-visible:ring-offset-2 peer-focus-visible:ring-offset-[#131419]',
            isOn ? 'border-transparent' : 'border-white/20 group-hover:border-white/40',
          )}
          style={isOn ? { backgroundColor: accent, borderColor: accent } : undefined}
        >
          {isOn && (
            <svg
              className={cn('w-full h-full', s.check)}
              viewBox="0 0 24 24"
              fill="none"
              stroke="#0a0b0d"
              strokeWidth="3.5"
              strokeLinecap="round"
              strokeLinejoin="round"
            >
              <polyline points="20 6 9 17 4 12" />
            </svg>
          )}
        </div>
      </div>

      {(label || description) && (
        <div className="flex flex-col min-w-0">
          {label && (
            <span className={cn(s.text, 'text-neutral-400 group-hover:text-neutral-300 transition-colors leading-tight')}>
              {label}
            </span>
          )}
          {description && (
            <span className="text-[10px] text-neutral-600 leading-tight mt-0.5">
              {description}
            </span>
          )}
        </div>
      )}
    </label>
  );
});

Checkbox.displayName = 'Checkbox';
