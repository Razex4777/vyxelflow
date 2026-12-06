import { useCallback, useEffect, useRef, useState, type CSSProperties, type ReactNode } from 'react';
import { AlertCircle, CheckCircle2, Info, Undo2, X, XCircle } from 'lucide-react';
import { cn } from '../../../utils/cn';

export type ToastType = 'success' | 'error' | 'warning' | 'info';

export interface ToastProps {
  index: number;
  total: number;
  isHovered: boolean;
  type: ToastType;
  message: string;
  detail?: string;
  duration?: number;
  persistent?: boolean;
  action?: { label: string; onClick: () => void };
  onUndo?: () => void;
  occurrences: number;
  onClose: () => void;
  onHeightMeasure: (height: number) => void;
  precedingHeights: number[];
}

export interface ToastStackItem {
  id: string;
  measuredHeight?: number;
}

export const TOAST_FALLBACK_HEIGHT = 92;
const TOAST_STACK_GAP = 10;
const TOAST_CLOSE_TRANSITION_MS = 280;

const TOAST_THEMES = {
  success: {
    label: 'Success',
    icon: CheckCircle2,
    accent: 'text-emerald-300',
    iconSurface: 'bg-emerald-400/[0.11] ring-1 ring-inset ring-emerald-300/15',
    progress: 'bg-emerald-300',
    action: 'border-emerald-300/20 bg-emerald-300/[0.11] text-emerald-200 hover:bg-emerald-300/[0.18]',
  },
  error: {
    label: 'Action failed',
    icon: XCircle,
    accent: 'text-red-300',
    iconSurface: 'bg-red-400/[0.11] ring-1 ring-inset ring-red-300/15',
    progress: 'bg-red-300',
    action: 'border-red-300/20 bg-red-300/[0.11] text-red-200 hover:bg-red-300/[0.18]',
  },
  warning: {
    label: 'Attention needed',
    icon: AlertCircle,
    accent: 'text-amber-200',
    iconSurface: 'bg-amber-300/[0.11] ring-1 ring-inset ring-amber-200/15',
    progress: 'bg-amber-200',
    action: 'border-amber-200/20 bg-amber-200/[0.11] text-amber-100 hover:bg-amber-200/[0.18]',
  },
  info: {
    label: 'Update',
    icon: Info,
    accent: 'text-[#c5f04a]',
    iconSurface: 'bg-[#c5f04a]/10 ring-1 ring-inset ring-[#c5f04a]/15',
    progress: 'bg-[#c5f04a]',
    action: 'border-[#c5f04a]/20 bg-[#c5f04a]/10 text-[#d8ff7a] hover:bg-[#c5f04a]/[0.18]',
  },
};

export const Toast = ({
  index,
  total,
  isHovered,
  type,
  message,
  detail,
  duration = 5000,
  persistent = false,
  action,
  onUndo,
  occurrences,
  onClose,
  onHeightMeasure,
  precedingHeights,
}: ToastProps) => {
  const [isClosing, setIsClosing] = useState(false);
  const [hasEntered, setHasEntered] = useState(false);
  const elementRef = useRef<HTMLDivElement>(null);
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const closeTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const remainingMsRef = useRef(duration);
  const startedAtRef = useRef(Date.now());
  const measuredHeightRef = useRef(0);
  const closingRef = useRef(false);
  const theme = TOAST_THEMES[type];
  const Icon = theme.icon;
  const stackIndex = total - 1 - index;
  const isVisibleInStack = isHovered || stackIndex < 3;

  const clearTimer = useCallback(() => {
    if (timerRef.current) {
      clearTimeout(timerRef.current);
      timerRef.current = null;
    }
  }, []);

  // Latest onClose lives in a ref so handleClose stays referentially stable —
  // an unstable onClose identity from the provider would otherwise re-run the
  // countdown effect every parent render, restarting the timeout and
  // indefinitely extending the toast's lifetime.
  const onCloseRef = useRef(onClose);
  useEffect(() => {
    onCloseRef.current = onClose;
  }, [onClose]);

  const handleClose = useCallback(() => {
    if (closingRef.current) return;
    closingRef.current = true;
    clearTimer();
    setIsClosing(true);
    closeTimerRef.current = setTimeout(() => onCloseRef.current(), TOAST_CLOSE_TRANSITION_MS);
  }, [clearTimer]);

  useEffect(() => {
    remainingMsRef.current = duration;
    startedAtRef.current = Date.now();
  }, [duration, occurrences]);

  useEffect(() => {
    const frameId = requestAnimationFrame(() => setHasEntered(true));
    return () => cancelAnimationFrame(frameId);
  }, []);

  useEffect(() => {
    if (persistent || closingRef.current) return;

    if (isHovered) {
      remainingMsRef.current = Math.max(0, remainingMsRef.current - (Date.now() - startedAtRef.current));
      clearTimer();
      return;
    }

    startedAtRef.current = Date.now();
    timerRef.current = setTimeout(handleClose, remainingMsRef.current);
    return clearTimer;
  }, [clearTimer, handleClose, isHovered, occurrences, persistent]);

  useEffect(() => {
    const element = elementRef.current;
    if (!element) return;

    const observer = new ResizeObserver(([entry]) => {
      const height = Math.ceil(entry.contentRect.height);
      if (height === measuredHeightRef.current) return;
      measuredHeightRef.current = height;
      onHeightMeasure(height);
    });
    observer.observe(element);
    return () => observer.disconnect();
  }, [onHeightMeasure]);

  useEffect(() => () => {
    clearTimer();
    if (closeTimerRef.current) clearTimeout(closeTimerRef.current);
  }, [clearTimer]);

  const stackTransform = getStackTransform(stackIndex, isHovered, precedingHeights, isClosing, hasEntered);
  const stackOpacity = isClosing ? 0 : hasEntered ? getStackOpacity(stackIndex, isHovered) : 0;
  const countdownStyle = {
    '--toast-duration': `${duration}ms`,
    animationPlayState: isHovered ? 'paused' : 'running',
  } as CSSProperties;

  return (
    <div
      ref={elementRef}
      role={type === 'error' ? 'alert' : 'status'}
      aria-live={type === 'error' ? 'assertive' : 'polite'}
      className={cn(
        'absolute inset-x-0 top-0 overflow-hidden rounded-2xl border border-white/[0.08] bg-[#17181e] shadow-[0_18px_50px_-28px_rgba(0,0,0,0.9)]',
        'transition-[transform,opacity] duration-[280ms] [transition-timing-function:cubic-bezier(0.16,1,0.3,1)] will-change-transform motion-reduce:transition-none',
        !isVisibleInStack && 'pointer-events-none',
      )}
      style={{
        zIndex: total - stackIndex,
        transform: stackTransform,
        opacity: stackOpacity,
      }}
    >
      <div className="flex gap-3 px-3.5 py-3.5 sm:px-4">
        <div className={cn('mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-xl', theme.iconSurface)}>
          <Icon className={cn('h-[18px] w-[18px]', theme.accent)} strokeWidth={2} />
        </div>

        <div className="min-w-0 flex-1 pr-1">
          <div className="flex min-w-0 items-center gap-2">
            <span className={cn('text-[10px] font-black uppercase tracking-[0.14em]', theme.accent)}>{theme.label}</span>
            {occurrences > 1 && (
              <span className="rounded-md bg-white/[0.07] px-1.5 py-0.5 text-[10px] font-bold tabular-nums text-neutral-300">
                {occurrences}x
              </span>
            )}
          </div>
          <p className="mt-1 text-[13px] font-semibold leading-snug text-neutral-100">{message}</p>
          {detail && <p className="mt-1 text-[12px] leading-relaxed text-neutral-400 line-clamp-2">{detail}</p>}

          {(action || onUndo) && (
            <div className="mt-3 flex flex-wrap items-center gap-2">
              {action && (
                <button
                  type="button"
                  onClick={action.onClick}
                  className={cn(
                    'rounded-lg border px-2.5 py-1.5 text-[11px] font-bold transition-colors active:scale-[0.97]',
                    theme.action,
                  )}
                >
                  {action.label}
                </button>
              )}
              {onUndo && (
                <button
                  type="button"
                  onClick={onUndo}
                  className="inline-flex items-center gap-1 rounded-lg px-2 py-1.5 text-[11px] font-semibold text-neutral-400 transition-colors hover:bg-white/[0.05] hover:text-neutral-100 active:scale-[0.97]"
                >
                  <Undo2 className="h-3.5 w-3.5" />
                  Undo
                </button>
              )}
            </div>
          )}
        </div>

        <button
          type="button"
          onClick={handleClose}
          aria-label="Dismiss notification"
          className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-neutral-500 transition-colors hover:bg-white/[0.06] hover:text-neutral-200 active:scale-95"
        >
          <X className="h-4 w-4" />
        </button>
      </div>

      {!persistent && (
        <div className="h-px bg-white/[0.05]">
          <div
            key={occurrences}
            className={cn('h-full origin-left animate-toast-countdown', theme.progress)}
            style={countdownStyle}
          />
        </div>
      )}
    </div>
  );
};

function getStackTransform(index: number, expanded: boolean, precedingHeights: number[], isClosing: boolean, hasEntered: boolean): string {
  if (isClosing) return 'translate3d(18px, 0, 0) scale(0.98)';
  const offset = expanded
    ? precedingHeights.reduce((total, height) => total + height + TOAST_STACK_GAP, 0)
    : index * 9;
  const scale = expanded ? 1 : 1 - index * 0.035;
  const entranceOffset = hasEntered ? 0 : 14;
  const entranceScale = hasEntered ? 0 : -0.015;
  return `translate3d(0, ${offset + entranceOffset}px, 0) scale(${scale + entranceScale})`;
}

function getStackOpacity(index: number, expanded: boolean): number {
  if (expanded || index === 0) return 1;
  if (index === 1) return 0.72;
  if (index === 2) return 0.44;
  return 0;
}

export const ToastContainer = ({
  children,
  toasts,
  isHovered,
}: {
  children: ReactNode;
  toasts: ToastStackItem[];
  isHovered: boolean;
}) => {
  const frontToastHeight = toasts[toasts.length - 1]?.measuredHeight ?? TOAST_FALLBACK_HEIGHT;
  const expandedHeight = toasts.reduce((total, toast) => total + (toast.measuredHeight ?? TOAST_FALLBACK_HEIGHT) + TOAST_STACK_GAP, 0);

  return (
    <div
      className="fixed inset-x-3 bottom-3 z-[9999] w-auto sm:inset-x-auto sm:bottom-5 sm:right-5 sm:w-[min(26rem,calc(100vw-2.5rem))]"
      style={{ height: isHovered ? expandedHeight : frontToastHeight }}
    >
      <div className="relative h-full w-full">{children}</div>
    </div>
  );
};
