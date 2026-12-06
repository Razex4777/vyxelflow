import { createContext, useContext, useState, useCallback, ReactNode, useRef } from 'react';
import { ConfirmDialog } from '../components/ui/ConfirmDialog';

/**
 * Options for showing a confirm dialog
 */
export interface ConfirmDialogOptions {
    title?: string;
    message?: string | ReactNode;
    confirmText?: string;
    cancelText?: string;
    variant?: 'danger' | 'warning' | 'info';
    icon?: ReactNode;
}

interface ConfirmDialogContextType {
    /**
     * Show a confirm dialog and return a promise that resolves to true if confirmed, false if cancelled
     */
    confirm: (options: ConfirmDialogOptions) => Promise<boolean>;
    /**
     * Set the loading state of the current confirm dialog
     */
    setLoading: (loading: boolean) => void;
}

const ConfirmDialogContext = createContext<ConfirmDialogContextType | undefined>(undefined);

export const ConfirmDialogProvider = ({ children }: { children: ReactNode }) => {
    const [dialogState, setDialogState] = useState<{
        open: boolean;
        options: ConfirmDialogOptions;
        loading: boolean;
    }>({
        open: false,
        options: {},
        loading: false
    });

    // Store resolve function in a ref to call it when user confirms/cancels
    const resolveRef = useRef<((value: boolean) => void) | null>(null);

    const confirm = useCallback((options: ConfirmDialogOptions): Promise<boolean> => {
        if (dialogState.open) {
            return Promise.reject(new Error("Confirm dialog already open"));
        }

        return new Promise<boolean>((resolve) => {
            resolveRef.current = resolve;
            setDialogState({
                open: true,
                options,
                loading: false
            });
        });
    }, [dialogState.open]);

    const setLoading = useCallback((loading: boolean) => {
        setDialogState(prev => ({ ...prev, loading }));
    }, []);

    const handleClose = useCallback(() => {
        setDialogState(prev => ({ ...prev, open: false }));
        if (resolveRef.current) {
            resolveRef.current(false);
            resolveRef.current = null;
        }
    }, []);

    const handleConfirm = useCallback(() => {
        setDialogState(prev => ({ ...prev, open: false }));
        if (resolveRef.current) {
            resolveRef.current(true);
            resolveRef.current = null;
        }
    }, []);

    return (
        <ConfirmDialogContext.Provider value={{ confirm, setLoading }}>
            {children}
            <ConfirmDialog
                open={dialogState.open}
                onClose={handleClose}
                onConfirm={handleConfirm}
                title={dialogState.options.title}
                message={dialogState.options.message}
                confirmText={dialogState.options.confirmText}
                cancelText={dialogState.options.cancelText}
                variant={dialogState.options.variant}
                loading={dialogState.loading}
                icon={dialogState.options.icon}
            />
        </ConfirmDialogContext.Provider>
    );
};

/**
 * Hook to access the global confirm dialog
 * @example
 * const { confirm } = useConfirmDialog();
 * const shouldDelete = await confirm({
 *   title: 'Delete Item',
 *   message: 'Are you sure?',
 *   variant: 'danger',
 *   confirmText: 'Delete'
 * });
 * if (shouldDelete) { ... }
 */
export const useConfirmDialog = () => {
    const context = useContext(ConfirmDialogContext);
    if (!context) {
        throw new Error('useConfirmDialog must be used within a ConfirmDialogProvider');
    }
    return context;
};
