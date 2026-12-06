import { createContext, useContext, useState, useCallback, useRef, useEffect, ReactNode } from 'react';

interface UnsavedChangesState {
    isDirty: boolean;
    isWarning: boolean;
    isSaving: boolean;
    onSave: (() => Promise<void> | void) | null;
    onReset: (() => void) | null;
}

interface UnsavedChangesContextType extends UnsavedChangesState {
    setUnsavedChanges: (state: Partial<Omit<UnsavedChangesState, 'isWarning'>>) => void;
    triggerWarning: () => void;
    clearWarning: () => void;
    clearAll: () => void;
    /** Call this before navigation - returns true if navigation should proceed */
    checkNavigation: () => boolean;
}

const UnsavedChangesContext = createContext<UnsavedChangesContextType | null>(null);

export const UnsavedChangesProvider = ({ children }: { children: ReactNode }) => {
    const [state, setState] = useState<UnsavedChangesState>({
        isDirty: false,
        isWarning: false,
        isSaving: false,
        onSave: null,
        onReset: null,
    });

    // Track timeout to prevent setState after unmount
    const warningTimeoutRef = useRef<NodeJS.Timeout | null>(null);

    // Cleanup timeout on unmount
    useEffect(() => {
        return () => {
            if (warningTimeoutRef.current) {
                clearTimeout(warningTimeoutRef.current);
            }
        };
    }, []);

    const setUnsavedChanges = useCallback((updates: Partial<Omit<UnsavedChangesState, 'isWarning'>>) => {
        setState(prev => ({ ...prev, ...updates }));
    }, []);

    const triggerWarning = useCallback(() => {
        if (warningTimeoutRef.current) {
            console.log('[UnsavedChangesContext] clearing existing timeout');
            clearTimeout(warningTimeoutRef.current);
        }
        setState(prev => {
            console.log('[UnsavedChangesContext] triggerWarning called', { isDirty: prev.isDirty });
            return { ...prev, isWarning: true };
        });

        // Auto-clear warning after shake animation
        warningTimeoutRef.current = setTimeout(() => {
            console.log('[UnsavedChangesContext] auto-clearing warning after 2s');
            setState(prev => ({ ...prev, isWarning: false }));
            warningTimeoutRef.current = null;
        }, 2000);
    }, []);

    const clearWarning = useCallback(() => {
        if (warningTimeoutRef.current) {
            clearTimeout(warningTimeoutRef.current);
            warningTimeoutRef.current = null;
        }
        setState(prev => ({ ...prev, isWarning: false }));
    }, []);

    const clearAll = useCallback(() => {
        if (warningTimeoutRef.current) {
            clearTimeout(warningTimeoutRef.current);
            warningTimeoutRef.current = null;
        }
        setState({
            isDirty: false,
            isWarning: false,
            isSaving: false,
            onSave: null,
            onReset: null,
        });
    }, []);

    const checkNavigation = useCallback(() => {
        if (state.isDirty) {
            triggerWarning();
            return false; // Block navigation
        }
        return true; // Allow navigation
    }, [state.isDirty, triggerWarning]);

    // ── Browser-level guards ─────────────────────────────────────────
    // 1. beforeunload → blocks tab close / hard reload / address bar nav
    // 2. popstate    → catches back/forward and re-pushes the URL so the
    //                  user stays put while the banner shakes.
    useEffect(() => {
        if (!state.isDirty) return;

        const handleBeforeUnload = (e: BeforeUnloadEvent) => {
            e.preventDefault();
            // Required for Chrome — the actual string is ignored by modern
            // browsers but the property has to be set to trigger the prompt.
            e.returnValue = '';
        };

        // Plant a sentinel state so the FIRST back press triggers popstate
        // immediately instead of leaving the SPA. We restore it whenever
        // the user tries to escape.
        try {
            window.history.pushState(
                { __unsavedGuard: true },
                '',
                window.location.href,
            );
        } catch {
            /* history.pushState throws in sandboxes — non-fatal */
        }

        const handlePopState = () => {
            // Re-plant the sentinel so we keep catching back-button presses
            // until the page is clean.
            try {
                window.history.pushState(
                    { __unsavedGuard: true },
                    '',
                    window.location.href,
                );
            } catch { /* non-fatal */ }
            triggerWarning();
        };

        window.addEventListener('beforeunload', handleBeforeUnload);
        window.addEventListener('popstate', handlePopState);
        return () => {
            window.removeEventListener('beforeunload', handleBeforeUnload);
            window.removeEventListener('popstate', handlePopState);
        };
    }, [state.isDirty, triggerWarning]);

    return (
        <UnsavedChangesContext.Provider value={{
            ...state,
            setUnsavedChanges,
            triggerWarning,
            clearWarning,
            clearAll,
            checkNavigation,
        }}>
            {children}
        </UnsavedChangesContext.Provider>
    );
};

export const useUnsavedChanges = () => {
    const context = useContext(UnsavedChangesContext);
    if (!context) {
        throw new Error('useUnsavedChanges must be used within UnsavedChangesProvider');
    }
    return context;
};
