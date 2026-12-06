import { useEffect, useState } from 'react';
import { Navigate, useLocation } from 'react-router-dom';
import { supabase } from '../../supabase/core/client';

/**
 * Redirects authenticated users away from auth pages (login, register, etc.)
 * If user is logged in, redirect to dashboard
 * If user is not logged in, show children (auth pages)
 */
const AuthRedirect = ({ children }: { children: React.ReactNode }) => {
    const [isLoading, setIsLoading] = useState(true);
    const [isAuthenticated, setIsAuthenticated] = useState(false);
    const location = useLocation();

    useEffect(() => {
        let subscription: { unsubscribe: () => void } | undefined;

        const checkAuth = async () => {
            try {
                const { data: { session } } = await supabase.auth.getSession();
                setIsAuthenticated(!!session);
            } catch (error) {
                console.error('[AuthRedirect] Error getting session:', error);
                setIsAuthenticated(false);
            } finally {
                setIsLoading(false);
            }
        };

        checkAuth();

        // Listen for auth changes
        const { data } = supabase.auth.onAuthStateChange((_event, session) => {
            setIsAuthenticated(!!session);
        });
        subscription = data?.subscription;

        return () => {
            if (subscription) {
                subscription.unsubscribe();
            }
        };
    }, []);

    if (isLoading) {
        return null;
    }

    // If authenticated, redirect to dashboard
    if (isAuthenticated) {
        // Preserve any intended destination from state
        const from = (location.state as { from?: { pathname: string } })?.from?.pathname || '/dashboard';
        return <Navigate to={from} replace />;
    }

    // Not authenticated, show the auth page
    return <>{children}</>;
};

export default AuthRedirect;
