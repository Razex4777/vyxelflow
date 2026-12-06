import { ReactNode, useId, useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { AlertTriangle, Trash2, X } from 'lucide-react';
import { motion, AnimatePresence } from 'framer-motion';
import { cn } from '../../../utils/cn';

export interface ConfirmDialogProps {
  open: boolean;
  onClose: () => void;
  onConfirm: () => void;
  title?: string;
  message?: string | ReactNode;
  confirmText?: string;
  cancelText?: string;
  variant?: 'danger' | 'warning' | 'info';
  loading?: boolean;
  icon?: ReactNode;
}

export const ConfirmDialog = ({
  open,
  onClose,
  onConfirm,
  title = 'Confirm Action',
  message = 'Are you sure you want to proceed?',
  confirmText = 'Confirm',
  cancelText = 'Cancel',
  variant = 'danger',
  loading = false,
  icon
}: ConfirmDialogProps) => {
  const titleId = useId();
  const [mounted, setMounted] = useState(false);

  useEffect(() => {
    setMounted(true);
  }, []);

  // Handle Escape key to close dialog (respects loading state)
  useEffect(() => {
    if (!open) return;

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape' && !loading) {
        onClose();
      }
    };

    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [open, onClose, loading]);

  const variantStyles = {
    danger: {
      iconBg: 'bg-red-500/10 border-red-500/20',
      iconColor: 'text-red-500',
      buttonBg: 'bg-red-600 hover:bg-red-700',
      defaultIcon: <Trash2 className="w-6 h-6" />
    },
    warning: {
      iconBg: 'bg-amber-500/10 border-amber-500/20',
      iconColor: 'text-amber-500',
      buttonBg: 'bg-amber-600 hover:bg-amber-700',
      defaultIcon: <AlertTriangle className="w-6 h-6" />
    },
    info: {
      iconBg: 'bg-blue-500/10 border-blue-500/20',
      iconColor: 'text-blue-500',
      buttonBg: 'bg-blue-600 hover:bg-blue-700',
      defaultIcon: <AlertTriangle className="w-6 h-6" />
    }
  };

  const styles = variantStyles[variant];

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
            onClick={loading ? undefined : onClose}
          />

          {/* Dialog */}
          <motion.div
            role="dialog"
            aria-modal="true"
            aria-labelledby={titleId}
            initial={{ opacity: 0, scale: 0.95, y: 20 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.95, y: 20 }}
            transition={{ type: "spring", duration: 0.3, bounce: 0 }}
            className={cn(
              'relative w-full max-w-sm rounded-2xl border overflow-hidden',
              'bg-[#0f0f0f] border-white/[0.08] shadow-2xl'
            )}
            onClick={(e) => e.stopPropagation()}
            onMouseDown={(e) => e.stopPropagation()}
          >
            {/* Close button */}
            <button
              onClick={loading ? undefined : onClose}
              disabled={loading}
              className={cn(
                "absolute top-4 right-4 p-1.5 rounded-lg text-neutral-500 hover:text-white hover:bg-white/10 transition-colors z-10",
                loading && "opacity-50 pointer-events-none cursor-not-allowed"
              )}
              aria-label="Close dialog"
              aria-disabled={loading}
            >
              <X className="w-4 h-4" />
            </button>

            <div className="p-6 text-center">
              {/* Icon */}
              <div className={cn(
                'w-16 h-16 mx-auto mb-4 rounded-2xl border flex items-center justify-center',
                styles.iconBg
              )}>
                <div className={styles.iconColor}>
                  {icon || styles.defaultIcon}
                </div>
              </div>

              {/* Title */}
              <h3 id={titleId} className="text-lg font-bold text-white mb-2">
                {title}
              </h3>

              {/* Message */}
              <div className="text-sm text-neutral-400 mb-6">
                {message}
              </div>

              {/* Actions */}
              <div className="flex gap-3">
                <button
                  onClick={onClose}
                  disabled={loading}
                  className={cn(
                    'flex-1 px-4 py-2.5 rounded-xl font-semibold text-sm transition-all',
                    'bg-white/5 text-white border border-white/10',
                    'hover:bg-white/10 hover:border-white/20',
                    'disabled:opacity-50 disabled:cursor-not-allowed'
                  )}
                >
                  {cancelText}
                </button>
                <button
                  onClick={onConfirm}
                  disabled={loading}
                  className={cn(
                    'flex-1 px-4 py-2.5 rounded-xl font-semibold text-sm text-white transition-all',
                    styles.buttonBg,
                    'disabled:opacity-50 disabled:cursor-not-allowed',
                    'flex items-center justify-center gap-2'
                  )}
                >
                  {loading ? (
                    <>
                      <div className="w-4 h-4 border-2 border-white/30 border-t-white rounded-full animate-spin" />
                      Processing...
                    </>
                  ) : (
                    confirmText
                  )}
                </button>
              </div>
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>,
    document.body
  );
};
