import { forwardRef, HTMLAttributes, ReactNode, useEffect, useRef, useId, createContext, useContext, useState } from 'react';
import { createPortal } from 'react-dom';
import { X } from 'lucide-react';
import { motion, AnimatePresence } from 'framer-motion';
import { cn } from '../../../utils/cn';

// Context to pass titleId from Dialog to DialogHeader
const DialogContext = createContext<{ titleId: string } | null>(null);

export interface DialogProps {
  open: boolean;
  onClose: () => void;
  children: ReactNode;
  className?: string;
  'aria-label'?: string;
}

export const Dialog = ({ open, onClose, children, className, 'aria-label': ariaLabel }: DialogProps) => {
  const dialogRef = useRef<HTMLDivElement>(null);
  const previousActiveElement = useRef<Element | null>(null);
  const titleId = useId();
  const [mounted, setMounted] = useState(false);

  useEffect(() => {
    setMounted(true);
  }, []);

  // Handle Escape key
  useEffect(() => {
    if (!open) return;

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        onClose();
      }
    };

    document.addEventListener('keydown', handleKeyDown);
    return () => document.removeEventListener('keydown', handleKeyDown);
  }, [open, onClose]);

  // Focus management
  useEffect(() => {
    if (!open) return;

    // Save current focus
    previousActiveElement.current = document.activeElement;

    // Focus first focusable element in dialog
    // Small timeout to allow animation to start/DOM to be ready
    const timer = setTimeout(() => {
      const focusableElements = dialogRef.current?.querySelectorAll<HTMLElement>(
        'button, [href], input, select, textarea, [tabindex]:not([tabindex="-1"])'
      );
      if (focusableElements && focusableElements.length > 0) {
        focusableElements[0].focus();
      }
    }, 50);

    // Restore focus on close
    return () => {
      clearTimeout(timer);
      if (previousActiveElement.current instanceof HTMLElement) {
        previousActiveElement.current.focus();
      }
    };
  }, [open]);

  // Focus trap
  useEffect(() => {
    if (!open) return;

    const handleTab = (e: KeyboardEvent) => {
      if (e.key !== 'Tab') return;

      const focusableElements = dialogRef.current?.querySelectorAll<HTMLElement>(
        'button, [href], input, select, textarea, [tabindex]:not([tabindex="-1"])'
      );
      if (!focusableElements || focusableElements.length === 0) return;

      const firstElement = focusableElements[0];
      const lastElement = focusableElements[focusableElements.length - 1];

      if (e.shiftKey && document.activeElement === firstElement) {
        e.preventDefault();
        lastElement.focus();
      } else if (!e.shiftKey && document.activeElement === lastElement) {
        e.preventDefault();
        firstElement.focus();
      }
    };

    document.addEventListener('keydown', handleTab);
    return () => document.removeEventListener('keydown', handleTab);
  }, [open]);

  if (!mounted) return null;

  return createPortal(
    <AnimatePresence>
      {open && (
        <motion.div
          className="fixed inset-0 z-[100] flex items-center justify-center p-4"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.2 }}
        >
          {/* Backdrop */}
          <div
            className="absolute inset-0 bg-black/80"
            onClick={onClose}
            aria-hidden="true"
          />

          {/* Content */}
          <DialogContext.Provider value={{ titleId }}>
            <motion.div
              ref={dialogRef}
              role="dialog"
              aria-modal="true"
              {...(ariaLabel ? { 'aria-label': ariaLabel } : { 'aria-labelledby': titleId })}
              initial={{ opacity: 0, scale: 0.95, y: 10 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.95, y: 10 }}
              transition={{ type: "spring", duration: 0.3, bounce: 0 }}
              className={cn(
                'relative w-full max-w-md rounded-2xl border overflow-hidden',
                'bg-[#0f0f0f] border-white/[0.08] shadow-2xl',
                className
              )}
              onClick={(e) => e.stopPropagation()}
              onMouseDown={(e) => e.stopPropagation()}
            >
              {children}
            </motion.div>
          </DialogContext.Provider>
        </motion.div>
      )}
    </AnimatePresence>,
    document.body
  );
};

export const DialogHeader = forwardRef<HTMLDivElement, HTMLAttributes<HTMLDivElement> & { onClose?: () => void }>(({
  className,
  onClose,
  children,
  ...props
}, ref) => {
  const context = useContext(DialogContext);
  return (
    <div ref={ref} className={cn('flex items-center justify-between p-5 border-b border-white/[0.06]', className)} {...props}>
      <div className="flex-1" id={context?.titleId}>{children}</div>
      {onClose && (
        <button
          onClick={onClose}
          aria-label="Close dialog"
          className="p-1.5 rounded-lg text-neutral-500 hover:text-white hover:bg-white/10 transition-colors"
        >
          <X className="w-5 h-5" />
        </button>
      )}
    </div>
  );
});
DialogHeader.displayName = 'DialogHeader';

export const DialogContent = forwardRef<HTMLDivElement, HTMLAttributes<HTMLDivElement>>(({
  className,
  ...props
}, ref) => (
  <div ref={ref} className={cn('p-5', className)} {...props} />
));
DialogContent.displayName = 'DialogContent';

export const DialogFooter = forwardRef<HTMLDivElement, HTMLAttributes<HTMLDivElement>>(({
  className,
  ...props
}, ref) => (
  <div ref={ref} className={cn('flex items-center justify-end gap-3 p-5 border-t border-white/[0.06]', className)} {...props} />
));
DialogFooter.displayName = 'DialogFooter';
