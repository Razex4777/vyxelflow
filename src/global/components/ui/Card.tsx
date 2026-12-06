import { forwardRef, HTMLAttributes } from 'react';
import { cn } from '../../../utils/cn';

export interface CardProps extends HTMLAttributes<HTMLDivElement> {
  variant?: 'default' | 'solid' | 'outlined' | 'glass';
  hover?: boolean;
  interactive?: boolean;
  glow?: 'none' | 'lime' | 'emerald' | 'purple' | 'blue';
}

export const Card = forwardRef<HTMLDivElement, CardProps>(({
  className,
  variant = 'default',
  hover = false,
  interactive = false,
  glow = 'none',
  children,
  ...props
}, ref) => {
  const variants = {
    default: 'bg-[#1a1b23] border border-[#c5f04a]/[0.06] shadow-[0_2px_20px_-4px_rgba(197,240,74,0.08)]',
    solid: 'bg-[#16171e] border border-[#c5f04a]/[0.04] shadow-[0_2px_16px_-4px_rgba(197,240,74,0.06)]',
    outlined: 'bg-transparent border border-[#c5f04a]/[0.08] shadow-[0_2px_16px_-4px_rgba(197,240,74,0.06)]',
    glass: 'bg-white/[0.03] backdrop-blur-xl border border-[#c5f04a]/[0.06] shadow-[0_2px_20px_-4px_rgba(197,240,74,0.08)]'
  };

  const glows = {
    none: '',
    lime: 'shadow-[0_0_40px_-8px_rgba(197,240,74,0.2)]',
    emerald: 'shadow-[0_0_40px_-8px_rgba(16,185,129,0.2)]',
    purple: 'shadow-[0_0_40px_-8px_rgba(168,85,247,0.2)]',
    blue: 'shadow-[0_0_40px_-8px_rgba(59,130,246,0.2)]'
  };

  const interactiveStyles = interactive || hover
    ? 'cursor-pointer transition-all duration-300 ease-out hover:-translate-y-0.5 hover:shadow-[0_4px_30px_-4px_rgba(197,240,74,0.15)] hover:border-[#c5f04a]/[0.12] active:scale-[0.995]'
    : 'transition-all duration-200';

  return (
    <div
      ref={ref}
      className={cn(
        'rounded-2xl overflow-hidden',
        variants[variant],
        glows[glow],
        interactiveStyles,
        className
      )}
      {...props}
    >
      {children}
    </div>
  );
});

Card.displayName = 'Card';

export const CardHeader = forwardRef<HTMLDivElement, HTMLAttributes<HTMLDivElement>>(({
  className,
  ...props
}, ref) => (
  <div ref={ref} className={cn('p-5 pb-0', className)} {...props} />
));
CardHeader.displayName = 'CardHeader';

export const CardContent = forwardRef<HTMLDivElement, HTMLAttributes<HTMLDivElement>>(({
  className,
  ...props
}, ref) => (
  <div ref={ref} className={cn('p-5', className)} {...props} />
));
CardContent.displayName = 'CardContent';

export const CardFooter = forwardRef<HTMLDivElement, HTMLAttributes<HTMLDivElement>>(({
  className,
  ...props
}, ref) => (
  <div ref={ref} className={cn('p-5 pt-0', className)} {...props} />
));
CardFooter.displayName = 'CardFooter';
