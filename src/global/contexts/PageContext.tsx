import React, { createContext, useContext, useState, useEffect, useCallback, useMemo } from 'react';
import { facebookPagesService } from '../../supabase';
import type { FacebookPage } from '../../supabase/types';

interface PageContextType {
    pages: FacebookPage[];
    selectedPageId: string | null;
    selectedPage: FacebookPage | null;
    setSelectedPageId: (id: string | null) => void;
    isLoading: boolean;
    refreshPages: () => Promise<void>;
}

const PageContext = createContext<PageContextType | undefined>(undefined);

export const PageProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
    // Attempt to load pages from cache to prevent <NoPagesState /> flash on mount
    const [pages, setPages] = useState<FacebookPage[]>(() => {
        try {
            const cached = localStorage.getItem('facebook_pages_cache');
            return cached ? JSON.parse(cached) : [];
        } catch {
            return [];
        }
    });

    const [selectedPageId, setSelectedPageId] = useState<string | null>(() => {
        return localStorage.getItem('selected_facebook_page_id');
    });
    // If we already have a cached page selection, there's no need to block on loading —
    // the actual fetch happens in the background while sections render normally.
    const hasCachedPage = !!localStorage.getItem('selected_facebook_page_id');
    const [isLoading, setIsLoading] = useState(!hasCachedPage);

    // Use ref to track selectedPageId inside fetchPages without causing re-renders
    const selectedPageIdRef = React.useRef(selectedPageId);

    // Keep ref in sync
    React.useEffect(() => {
        selectedPageIdRef.current = selectedPageId;
    }, [selectedPageId]);

    const fetchPages = useCallback(async (showLoading: boolean = false) => {
        const t0 = performance.now();
        try {
            if (pages.length === 0 || showLoading) {
                setIsLoading(true);
            }
            const data = await facebookPagesService.getPages();
            const fetchedPages = data || [];
            setPages(fetchedPages);

            // Update cache silently
            try {
                localStorage.setItem('facebook_pages_cache', JSON.stringify(fetchedPages));
            } catch { }

            if (fetchedPages.length > 0) {
                // Use ref to get current selectedId from state initialization/storage
                const currentSelectedId = selectedPageIdRef.current;

                // If no selected page id or selected page doesn't exist in the new list, pick the first one
                const pageExists = fetchedPages.find(p => p.page_id === currentSelectedId);
                if (!currentSelectedId || !pageExists) {
                    setSelectedPageId(fetchedPages[0].page_id);
                } else {
                }
            } else {
                setSelectedPageId(null);
            }
        } catch (err) {
            console.error('[PageContext] fetchPages failed:', err);
            // Re-throw or set an error state if needed in the UI, but logging is required at minimum
        } finally {
            setIsLoading(false);
        }
    }, []);

    // Initial fetch and set up auth listener
    useEffect(() => {
        // Initial fetch
        fetchPages();

        // Listen for auth changes to re-fetch pages (e.g., after login)
        if (!facebookPagesService.supabase) {
            console.warn('[PageContext] Supabase client not initialized — skipping auth listener');
            return;
        }

        const { data: { subscription } } = facebookPagesService.supabase.auth.onAuthStateChange(async (event: string) => {
            if (event === 'SIGNED_IN' || event === 'INITIAL_SESSION') {
                fetchPages();
            } else if (event === 'SIGNED_OUT') {
                setPages([]);
                setSelectedPageId(null);
            }
        });

        return () => {
            subscription?.unsubscribe();
        };
    }, [fetchPages]);

    useEffect(() => {
        if (selectedPageId) {
            localStorage.setItem('selected_facebook_page_id', selectedPageId);
        } else {
            localStorage.removeItem('selected_facebook_page_id');
        }
    }, [selectedPageId]);

    const selectedPage = useMemo(
        () => pages.find(p => p.page_id === selectedPageId) || null,
        [pages, selectedPageId]
    );

    const contextValue = useMemo(() => ({
        pages,
        selectedPageId,
        selectedPage,
        setSelectedPageId,
        isLoading,
        refreshPages: () => fetchPages(true)
    }), [pages, selectedPageId, selectedPage, isLoading, fetchPages]);

    return (
        <PageContext.Provider value={contextValue}>
            {children}
        </PageContext.Provider>
    );
};

export const usePage = () => {
    const context = useContext(PageContext);
    if (context === undefined) {
        throw new Error('usePage must be used within a PageProvider');
    }
    return context;
};