import { forwardRef, InputHTMLAttributes } from 'react';
import { cn } from '../../../utils/cn';

export interface ToggleProps extends Omit<InputHTMLAttributes<HTMLInputElement>, 'type' | 'size'> {
  size?: 'sm' | 'md' | 'lg';
  label?: string;
  description?: string;
}

export const Toggle = forwardRef<HTMLInputElement, ToggleProps>(({
  className,
  size = 'md',
  label,
  description,
  checked,
  onChange,
  disabled,
  ...props
}, ref) => {
  const sizes = {
    sm: { track: 'w-9 h-5', thumb: 'w-3.5 h-3.5', translate: 'peer-checked:translate-x-4' },
    md: { track: 'w-11 h-6', thumb: 'w-4 h-4', translate: 'peer-checked:translate-x-5' },
    lg: { track: 'w-14 h-7', thumb: 'w-5 h-5', translate: 'peer-checked:translate-x-7' }
  };

  const { track, thumb, translate } = sizes[size];

  return (
    <label className={cn(
      'inline-flex items-center gap-3 cursor-pointer select-none group',
      disabled && 'opacity-50 cursor-not-allowed',
      className
    )}>
      <div className="relative flex-shrink-0">
        <input
          ref={ref}
          type="checkbox"
          checked={checked ?? false}
          onChange={onChange}
          disabled={disabled}
          className="sr-only peer"
          {...props}
        />
        {/* Track */}
        <div className={cn(
          track,
          'rounded-full transition-all duration-300 ease-out',
          'bg-zinc-700/60 border border-white/10',
          'peer-checked:bg-blue-600 peer-checked:border-blue-500',
          'peer-focus-visible:ring-2 peer-focus-visible:ring-blue-500/40 peer-focus-visible:ring-offset-2 peer-focus-visible:ring-offset-[#111113]',
          'group-hover:bg-zinc-600/60 peer-checked:group-hover:bg-blue-500'
        )} />
        {/* Thumb */}
        <div className={cn(
          thumb,
          translate,
          'absolute top-1 left-1 rounded-full transition-all duration-300 ease-out',
          'bg-white shadow-md',
          'peer-checked:shadow-lg'
        )} />
      </div>

      {(label || description) && (
        <div className="flex flex-col min-w-0">
          {label && (
            <span className="text-sm font-medium text-zinc-100 leading-tight">
              {label}
            </span>
          )}
          {description && (
            <span className="text-xs text-zinc-500 leading-tight mt-0.5">
              {description}
            </span>
          )}
        </div>
      )}
    </label>
  );
});

Toggle.displayName = 'Toggle';
