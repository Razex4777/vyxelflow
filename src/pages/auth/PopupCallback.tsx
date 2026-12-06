
import { useEffect } from 'react';
import { supabase } from '../../supabase/core/client';

// Trusted origin for postMessage communication
const TRUSTED_ORIGIN = window.location.origin;

const PopupCallback = () => {
    useEffect(() => {
        // Process the hash to handle the OAuth redirect
        supabase.auth.getSession()
            .then(({ error }) => {
                if (error) {
                    console.error('[PopupCallback] Session error:', error.message);
                    // Notify opener about the error if available
                    if (window.opener) {
                        try {
                            window.opener.postMessage({ type: 'auth_error', error: error.message }, TRUSTED_ORIGIN);
                        } catch (e) {
                            // Opener may be from different origin or closed
                            console.warn('[PopupCallback] Could not postMessage to opener:', e);
                        }
                        window.close();
                    } else {
                        // Redirect to login with error indication
                        window.location.href = '/login?error=auth_failed';
                    }
                    return;
                }

                // Success path
                if (window.opener) {
                    try {
                        window.opener.postMessage({ type: 'auth_success' }, TRUSTED_ORIGIN);
                    } catch (e) {
                        // Opener may be from different origin or closed
                        console.warn('[PopupCallback] Could not postMessage success to opener:', e);
                    }
                    window.close();
                } else {
                    // If not in a popup (unexpected), redirect to dashboard
                    window.location.href = '/dashboard';
                }
            })
            .catch((error) => {
                console.error('[PopupCallback] Unexpected error:', error);
                // Handle unexpected errors
                if (window.opener) {
                    try {
                        window.opener.postMessage({ type: 'auth_error', error: 'Authentication failed' }, TRUSTED_ORIGIN);
                    } catch (e) {
                        // Opener may be from different origin or closed
                        console.warn('[PopupCallback] Could not postMessage to opener:', e);
                    }
                    window.close();
                } else {
                    window.location.href = '/login?error=auth_failed';
                }
            });
    }, []);

    return (
        <div className="flex items-center justify-center h-screen bg-[#111] text-white">
            <div className="flex flex-col items-center gap-4">
                <div className="w-8 h-8 border-2 border-[#D4AF37] border-t-transparent rounded-full animate-spin" />
                <p className="text-sm font-mono tracking-widest uppercase opacity-60">
                    Authenticating...
                </p>
            </div>
        </div>
    );
};

export default PopupCallback;
