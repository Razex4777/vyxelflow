/**
 * ProtectedRoute - Authentication Guard Component
 * Redirects unauthenticated users to login page
 * 
 * Flash-free: Reads Supabase session from localStorage synchronously
 * before the first render so the loading state is skipped for logged-in users.
 */

import { useState, useEffect, ReactNode } from 'react';
import { Navigate, useLocation } from 'react-router-dom';
import { supabase } from '../../supabase/core/client';
import CrystalLoader from '../components/ui/CrystalLoader';

interface ProtectedRouteProps {
    children: ReactNode;
}

/**
 * Try to read the Supabase session synchronously from localStorage.
 * Supabase stores the token under the key "sb-<project>-auth-token".
 * Returns true if a non-expired session exists, false otherwise.
 */
const hasCachedSession = (): boolean => {
    try {
        // Supabase v2 key pattern: sb-<ref>-auth-token
        for (let i = 0; i < localStorage.length; i++) {
            const key = localStorage.key(i);
            if (key && key.startsWith('sb-') && key.endsWith('-auth-token')) {
                const raw = localStorage.getItem(key);
                if (!raw) {
                    continue;
                }
                const parsed = JSON.parse(raw);
                // Check token expiry (expires_at is unix seconds)
                const expiresAt = parsed?.expires_at;
                const nowSec = Date.now() / 1000;

                if (expiresAt && nowSec < expiresAt) {
                    return true;
                }
            }
        }
    } catch (err) {
        console.warn('Error reading cached session:', err);
    }
    return false;
};

export const ProtectedRoute = ({ children }: ProtectedRouteProps) => {
    // Bootstrap synchronously — skip loading flash for cached sessions
    const [isLoading, setIsLoading] = useState(() => !hasCachedSession());
    const [isAuthenticated, setIsAuthenticated] = useState(() => hasCachedSession());
    const location = useLocation();

    useEffect(() => {
        let isMounted = true;
        let isRefreshing = false;

        const checkAuth = async () => {
            const t0 = performance.now();
            try {
                const { data: { session } } = await supabase.auth.getSession();
                if (isMounted) {
                    setIsAuthenticated(!!session?.user);
                    setIsLoading(false);
                }
            } catch (error) {
                if (isMounted) {
                    setIsAuthenticated(false);
                    setIsLoading(false);
                }
            }
        };

        // Only run the async check if we didn't already resolve from cache
        if (isLoading) {
            checkAuth();
        } else {
        }

        // Listen for auth state changes (logout, token refresh, etc.)
        // When the session goes null (e.g. token expired while tab was backgrounded),
        // trigger a refresh OUTSIDE this callback to avoid deadlocking Supabase's
        // internal auth lock (calling async auth methods inside onAuthStateChange
        // is a known deadlock source per Supabase docs).
        const { data: { subscription } } = supabase.auth.onAuthStateChange((_event, session) => {
            if (!isMounted) return;

            // If we still have a session, we're fine
            if (session?.user) {
                setIsAuthenticated(true);
                setIsLoading(false);
                return;
            }

            // Session went null — trigger refresh from OUTSIDE the callback
            if (isRefreshing) return;
            isRefreshing = true;

            // Fire-and-forget: runs as a microtask after the synchronous callback
            // returns, avoiding the deadlock that occurs when awaiting auth methods
            // inside onAuthStateChange.
            supabase.auth.refreshSession().then(({ data: { session: refreshed }, error }) => {
                if (!isMounted) {
                    isRefreshing = false;
                    return;
                }
                if (refreshed?.user && !error) {
                    setIsAuthenticated(true);
                } else {
                    setIsAuthenticated(false);
                }
                setIsLoading(false);
                isRefreshing = false;
            }).catch(() => {
                if (isMounted) {
                    setIsAuthenticated(false);
                    setIsLoading(false);
                }
                isRefreshing = false;
            });
        });

        return () => {
            isMounted = false;
            subscription.unsubscribe();
        };
    }, []);

    // Loading screen — only shown briefly for first-ever visits (no cached session)
    if (isLoading) {
        return (
            <div
                className="h-screen w-screen flex flex-col items-center justify-center gap-6"
                style={{ background: 'linear-gradient(180deg, #111214 0%, #0a0b0d 50%, #060607 100%)' }}
            >
                <CrystalLoader size={100} />
                <p className="text-[10px] text-neutral-500/60 font-black uppercase tracking-[0.2em] animate-pulse">
                    Authenticating...
                </p>
            </div>
        );
    }

    // Redirect to login if not authenticated
    if (!isAuthenticated) {
        return <Navigate to="/login" state={{ from: location }} replace />;
    }

    return <>{children}</>;
};

export default ProtectedRoute;

