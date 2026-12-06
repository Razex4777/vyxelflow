import { createContext, useContext, useState, useCallback, ReactNode } from 'react';
import { Toast, ToastContainer, ToastType, TOAST_FALLBACK_HEIGHT } from '../components/ui/Toast';

interface ToastAction {
    label: string;
    onClick: () => void;
}

interface ToastOptions {
    type?: ToastType;
    detail?: string;
    duration?: number;
    persistent?: boolean;
    action?: ToastAction;
    onUndo?: () => void;
}

interface ToastMessage {
    id: string;
    type: ToastType;
    message: string;
    detail?: string;
    duration?: number;
    persistent?: boolean;
    action?: ToastAction;
    onUndo?: () => void;
    occurrences: number;
    // For stacking logic
    measuredHeight?: number;
}

interface ToastContextType {
    toast: (message: string, options?: ToastOptions) => string;
    success: (message: string, action?: ToastAction) => void;
    error: (message: string, action?: ToastAction) => void;
    warning: (message: string, action?: ToastAction) => void;
    info: (message: string, action?: ToastAction) => void;
    /** Persistent toast with required action — never auto-dismisses. Returns id. */
    persistent: (message: string, options: { type?: ToastType; detail?: string; action: ToastAction }) => string;
    /** Manually close a toast by id (used for persistent toasts). */
    close: (id: string) => void;
}

const ToastContext = createContext<ToastContextType | undefined>(undefined);
const MAX_VISIBLE_TOASTS = 4;

export const ToastProvider = ({ children }: { children: ReactNode }) => {
    const [toasts, setToasts] = useState<ToastMessage[]>([]);
    const [isHovered, setIsHovered] = useState(false);

    const removeToast = useCallback((id: string) => {
        setToasts((prev) => prev.filter((t) => t.id !== id));
    }, []);

    const showToast = useCallback((message: string, options: ToastOptions = {}) => {
        const id = Math.random().toString(36).substr(2, 9);
        const { type = 'info', detail, duration = 5000, persistent: isPersistent = false, action, onUndo } = options;

        setToasts((prev) => {
            const duplicate = prev.find((toast) =>
                toast.type === type &&
                toast.message === message &&
                toast.detail === detail &&
                toast.persistent === isPersistent &&
                toast.action?.label === action?.label,
            );

            if (duplicate) {
                return prev.map((toast) => toast.id === duplicate.id ? {
                    ...toast,
                    action,
                    duration,
                    onUndo,
                    occurrences: toast.occurrences + 1,
                } : toast);
            }

            const nextToasts = [...prev, {
                id,
                type,
                message,
                detail,
                duration,
                persistent: isPersistent,
                action,
                onUndo,
                occurrences: 1,
            }];

            if (nextToasts.length <= MAX_VISIBLE_TOASTS) return nextToasts;

            const oldestDismissible = prev.find((toast) => !toast.persistent);
            return !oldestDismissible
                ? nextToasts
                : nextToasts.filter((toast) => toast.id !== oldestDismissible.id);
        });

        return id;
    }, []);

    const success = useCallback((msg: string, action?: ToastAction) => { showToast(msg, { type: 'success', action }); }, [showToast]);
    const error = useCallback((msg: string, action?: ToastAction) => { showToast(msg, { type: 'error', action }); }, [showToast]);
    const warning = useCallback((msg: string, action?: ToastAction) => { showToast(msg, { type: 'warning', action }); }, [showToast]);
    const info = useCallback((msg: string, action?: ToastAction) => { showToast(msg, { type: 'info', action }); }, [showToast]);
    const persistent = useCallback((msg: string, options: { type?: ToastType; detail?: string; action: ToastAction }) =>
        showToast(msg, { type: options.type ?? 'warning', detail: options.detail, persistent: true, action: options.action }), [showToast]);
    const close = useCallback((id: string) => { removeToast(id); }, [removeToast]);

    const updateHeight = useCallback((id: string, height: number) => {
        setToasts(prev => prev.map(t => t.id === id ? { ...t, measuredHeight: height } : t));
    }, []);

    return (
        <ToastContext.Provider value={{ toast: showToast, success, error, warning, info, persistent, close }}>
            {children}
            {/* Only render toast container wrapper when there are toasts - prevents invisible overlay */}
            {toasts.length > 0 && (
                <div
                    onMouseEnter={() => setIsHovered(true)}
                    onMouseLeave={() => setIsHovered(false)}
                    onFocusCapture={() => setIsHovered(true)}
                    onBlurCapture={(event) => {
                        if (!event.currentTarget.contains(event.relatedTarget as Node)) setIsHovered(false);
                    }}
                >
                    <ToastContainer toasts={toasts} isHovered={isHovered}>
                        {toasts.map((t, index) => (
                            <Toast
                                key={t.id}
                                index={index}
                                total={toasts.length}
                                isHovered={isHovered}
                                type={t.type}
                                message={t.message}
                                detail={t.detail}
                                duration={t.duration}
                                persistent={t.persistent}
                                action={t.action}
                                onUndo={t.onUndo}
                                occurrences={t.occurrences}
                                onClose={() => removeToast(t.id)}
                                onHeightMeasure={(h) => updateHeight(t.id, h)}
                                precedingHeights={toasts.slice(index + 1).map((toast) => toast.measuredHeight ?? TOAST_FALLBACK_HEIGHT)}
                            />
                        ))}
                    </ToastContainer>
                </div>
            )}
        </ToastContext.Provider>
    );
};

export const useToast = () => {
    const context = useContext(ToastContext);
    if (!context) {
        throw new Error('useToast must be used within a ToastProvider');
    }
    return context;
};
