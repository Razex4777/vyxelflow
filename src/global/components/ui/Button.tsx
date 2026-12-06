import { forwardRef, ButtonHTMLAttributes, ReactNode } from 'react';
import { cn } from '../../../utils/cn';
import { Loader2 } from 'lucide-react';

export interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: 'primary' | 'secondary' | 'ghost' | 'danger' | 'outline';
  size?: 'sm' | 'md' | 'lg' | 'icon';
  loading?: boolean;
  icon?: ReactNode;
  iconPosition?: 'left' | 'right';
}

export const Button = forwardRef<HTMLButtonElement, ButtonProps>(({
  className,
  variant = 'primary',
  size = 'md',
  loading = false,
  icon,
  iconPosition = 'left',
  disabled,
  children,
  ...props
}, ref) => {
  const variants = {
    primary: cn(
      'bg-blue-600 text-white font-semibold',
      'hover:bg-blue-500 hover:shadow-lg hover:shadow-blue-600/20',
      'active:bg-blue-700 active:scale-[0.98]'
    ),
    secondary: cn(
      'bg-[#222225] text-zinc-100 border border-white/10',
      'hover:bg-[#2a2a2e] hover:border-white/15',
      'active:bg-[#1e1e21] active:scale-[0.98]'
    ),
    ghost: cn(
      'text-zinc-400 bg-transparent',
      'hover:text-zinc-100 hover:bg-white/[0.06]',
      'active:bg-white/[0.08]'
    ),
    danger: cn(
      'bg-red-500/15 text-red-400 border border-red-500/20',
      'hover:bg-red-500/25 hover:border-red-500/30',
      'active:bg-red-500/20 active:scale-[0.98]'
    ),
    outline: cn(
      'border border-white/15 text-zinc-100 bg-transparent',
      'hover:bg-white/[0.06] hover:border-white/20',
      'active:bg-white/[0.08] active:scale-[0.98]'
    )
  };

  const sizes = {
    sm: 'h-8 px-3 text-xs gap-1.5 rounded-lg',
    md: 'h-9 px-4 text-sm gap-2 rounded-xl',
    lg: 'h-11 px-5 text-base gap-2.5 rounded-xl',
    icon: 'h-9 w-9 rounded-xl'
  };

  return (
    <button
      ref={ref}
      disabled={disabled || loading}
      className={cn(
        'inline-flex items-center justify-center font-medium transition-colors duration-150',
        'focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-500/50 focus-visible:ring-offset-2 focus-visible:ring-offset-[#111113]',
        'disabled:opacity-50 disabled:cursor-not-allowed disabled:pointer-events-none',
        '[&>svg]:pointer-events-none',
        variants[variant],
        sizes[size],
        className
      )}
      {...props}
    >
      {loading && <Loader2 className="w-4 h-4 animate-spin" />}
      {!loading && icon && iconPosition === 'left' && icon}
      {children}
      {!loading && icon && iconPosition === 'right' && icon}
    </button>
  );
});

Button.displayName = 'Button';
