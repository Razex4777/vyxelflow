import { CheckCircle2, XCircle, X, AlertTriangle } from 'lucide-react';
import { cn } from '../../../utils/cn';

interface AlertsProps {
  error: string | null;
  success: string | null;
  warning?: string | null;
  onClearError?: () => void;
  onClearSuccess?: () => void;
  onClearWarning?: () => void;
}

/**
 * Reusable alerts component for displaying inline error/success/warning messages
 */
export const Alerts = ({
  error,
  success,
  warning,
  onClearError,
  onClearSuccess,
  onClearWarning
}: AlertsProps) => {
  if (!error && !success && !warning) return null;

  return (
    <div className="space-y-2">
      {error && (
        <div className={cn(
          "flex items-center gap-3 px-4 py-3 rounded-xl border",
          "bg-red-500/10 border-red-500/20 text-red-400"
        )}>
          <div className="p-1.5 rounded-lg bg-red-500/20">
            <XCircle className="w-4 h-4" />
          </div>
          <span className="flex-1 text-sm font-medium text-white/90">{error}</span>
          {onClearError && (
            <button
              type="button"
              onClick={onClearError}
              className="p-1.5 rounded-lg hover:bg-white/10 transition-all opacity-60 hover:opacity-100"
            >
              <X className="w-4 h-4" />
            </button>
          )}
        </div>
      )}

      {warning && (
        <div className={cn(
          "flex items-center gap-3 px-4 py-3 rounded-xl border",
          "bg-amber-500/10 border-amber-500/20 text-amber-400"
        )}>
          <div className="p-1.5 rounded-lg bg-amber-500/20">
            <AlertTriangle className="w-4 h-4" />
          </div>
          <span className="flex-1 text-sm font-medium text-white/90">{warning}</span>
          {onClearWarning && (
            <button
              type="button"
              onClick={onClearWarning}
              className="p-1.5 rounded-lg hover:bg-white/10 transition-all opacity-60 hover:opacity-100"
            >
              <X className="w-4 h-4" />
            </button>
          )}
        </div>
      )}

      {success && (
        <div className={cn(
          "flex items-center gap-3 px-4 py-3 rounded-xl border",
          "bg-emerald-500/10 border-emerald-500/20 text-emerald-400"
        )}>
          <div className="p-1.5 rounded-lg bg-emerald-500/20">
            <CheckCircle2 className="w-4 h-4" />
          </div>
          <span className="flex-1 text-sm font-medium text-white/90">{success}</span>
          {onClearSuccess && (
            <button
              type="button"
              onClick={onClearSuccess}
              className="p-1.5 rounded-lg hover:bg-white/10 transition-all opacity-60 hover:opacity-100"
            >
              <X className="w-4 h-4" />
            </button>
          )}
        </div>
      )}
    </div>
  );
};
