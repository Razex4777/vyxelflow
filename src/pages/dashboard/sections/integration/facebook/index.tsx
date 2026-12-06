import { useState, useEffect, useCallback, useMemo } from 'react';
import { createPortal } from 'react-dom';
import { useNavigate } from 'react-router-dom';
import { motion } from 'framer-motion';
import { Facebook, RefreshCw, Zap, Clock, Sparkles, ArrowRight, Users, TrendingUp, MessageSquare, Heart, Activity, CheckCircle2 } from 'lucide-react';
import CountUp from 'react-countup';
import { cn } from '../../../../../utils/cn';
import { supabase } from '../../../../../supabase';
import { mountFacebookSdk } from '../Integration/facebookSdk';
import { fetchPageDetails, subscribePageToWebhook, getPageSubscriptionStatus } from '../Integration/facebookApi';
import type { FBPage, IntegrationEntity, ConnectedAccount } from '../Integration/types';
import { PageCard } from '../components/PageCard';
import { PageSelectionModal } from '../components/PageSelectionModal';
import { Alerts } from '../../../../../global/components/feedback';
import { clearHistory } from '../../../dashboard_agent/services/history-store';
import CrystalLoader from '../../../../../global/components/ui/CrystalLoader';
import { usePlanLimits } from '../../../../../services/billing/hooks/usePlanLimits';
import { useToast } from '../../../../../global/contexts/ToastContext';
import { useCookieConsent } from '../../../../../global/contexts/CookieConsentContext';
import { useNotifications } from '../../../../../hooks/useNotifications';

const FACEBOOK_APP_ID = import.meta.env.VITE_FACEBOOK_APP_ID;

if (!FACEBOOK_APP_ID) {
    console.error('[FacebookIntegration] VITE_FACEBOOK_APP_ID is not configured.');
}

const ACCENT = '#c5f04a';

const formatCount = (n: number | null | undefined): string => {
  if (!n) return '0';
  if (n >= 1_000_000) return `${(n / 1_000_000).toFixed(1)}M`;
  if (n >= 1_000) return `${(n / 1_000).toFixed(1)}K`;
  return n.toString();
};

/* ─── Animation ─────────────────────────────────────────── */

const staggerContainer = {
  hidden: {},
  show: { transition: { staggerChildren: 0.08 } },
};

const fadeUp = {
  hidden: { opacity: 0, y: 16 },
  show: {
    opacity: 1,
    y: 0,
    transition: { duration: 0.5, ease: [0.25, 0.46, 0.45, 0.94] as const },
  },
};

const FacebookIntegration = () => {
    const navigate = useNavigate();
    const toast = useToast();
    const { canConnectIntegration, maxIntegrations } = usePlanLimits();
    const { consent, openSettings } = useCookieConsent();
    const { refresh } = useNotifications();

    const [pages, setPages] = useState<ConnectedAccount[]>([]);
    const [totalIntegrations, setTotalIntegrations] = useState(0);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState<string | null>(null);
    const [success, setSuccess] = useState<string | null>(null);
    const [sdkLoaded, setSdkLoaded] = useState(false);
    const [connecting, setConnecting] = useState(false);
    const [showPageSelection, setShowPageSelection] = useState(false);
    const [fetchedEntities, setFetchedEntities] = useState<IntegrationEntity[]>([]);
    const [savingPages, setSavingPages] = useState(false);
    const [syncingPageId, setSyncingPageId] = useState<string | null>(null);
    const [initializingSync, setInitializingSync] = useState(false);

    useEffect(() => {
        if (!FACEBOOK_APP_ID) return;
        if (!consent.marketing) return;
        return mountFacebookSdk(FACEBOOK_APP_ID, (err) => {
            if (err) {
                console.error('[FacebookIntegration] SDK load failed:', err.message);
                setError('Facebook SDK failed to load. Please check your connection or ad-blocker and try again.');
                return;
            }
            setSdkLoaded(true);
        }, 'v25.0');
    }, [consent.marketing]);

    const showHttpWarning = window.location.protocol === 'http:';
    const missingAppIdWarning = !FACEBOOK_APP_ID ? "VITE_FACEBOOK_APP_ID is missing from your environment variables. Please add it in Vercel to enable Facebook connection." : null;
    const currentWarning = missingAppIdWarning || (showHttpWarning ? "Facebook SDK requires HTTPS for login and API calls." : null);
    const marketingConsentWarning = !consent.marketing ? "Marketing cookies are disabled. Enable them to connect your Facebook page." : null;
    const displayWarning = currentWarning || marketingConsentWarning;

    const fetchPages = useCallback(async () => {
        try {
            setLoading(true);
            const { data: { user } } = await supabase.auth.getUser();
            if (!user) return;

            // Whitelist only non-sensitive columns needed by ConnectedAccount —
            // excludes access_token, emails, phone, etc. from browser memory.
            const { data, error: fetchError } = await (supabase as any)
                .from('facebook_pages')
                .select('page_id,page_name,picture_url,bot_active,category,about,followers_count,fan_count,location,is_verified,link,created_at')
                .eq('user_id', user.id)
                .order('created_at', { ascending: false });

            const fbData = (data as any[]) || [];

            if (fetchError) throw fetchError;

            setTotalIntegrations(fbData.length);

            const connected: ConnectedAccount[] = fbData.map((p: any) => ({
                id: p.page_id,
                name: p.page_name || 'Unnamed Page',
                platform: 'facebook' as const,
                picture_url: p.picture_url,
                bot_active: Boolean(p.bot_active),
                category: p.category,
                about: p.about,
                followers_count: p.followers_count || 0,
                secondary_count: p.fan_count || 0,
                secondary_count_label: 'likes',
                location_text: p.location ? [p.location.city, p.location.country].filter(Boolean).join(', ') : null,
                is_verified: p.is_verified,
                link: p.link || `https://facebook.com/${p.page_id}`,
                created_at: p.created_at
            }));

            setPages(connected);
        } catch (err) {
            console.error('Error fetching Facebook pages:', err);
        } finally {
            setLoading(false);
        }
    }, []);

    useEffect(() => {
        fetchPages();
    }, [fetchPages]);

    /* ─── Derived stats ─── */
    const stats = useMemo(() => {
        const totalFollowers = pages.reduce((s, p) => s + (p.followers_count || 0), 0);
        const totalLikes = pages.reduce((s, p) => s + (p.secondary_count || 0), 0);
        const activeBots = pages.filter(p => p.bot_active).length;
        const verifiedPages = pages.filter(p => p.is_verified).length;
        return { total: pages.length, totalFollowers, totalLikes, activeBots, verifiedPages };
    }, [pages]);

    const handleConnect = () => {
        if (!FACEBOOK_APP_ID) {
            setError('Facebook App ID is not configured. Please contact support.');
            return;
        }
        if (!window.FB || !sdkLoaded) {
            setError('Facebook SDK not loaded yet');
            return;
        }

        if (!canConnectIntegration(totalIntegrations)) {
            toast.warning(
                `You've reached your limit of ${maxIntegrations} integration${maxIntegrations === 1 ? '' : 's'}. Upgrade your plan to connect more.`,
                { label: 'Upgrade', onClick: () => navigate('/dashboard/settings/billing') }
            );
            return;
        }

        setConnecting(true);
        setError(null);

        window.FB.login((response: any) => {
            if (response.authResponse) {
                fetchUserPages(response.authResponse.accessToken);
            } else {
                setConnecting(false);
                setError('Login cancelled');
            }
        }, {
            scope: 'pages_show_list,pages_messaging,pages_read_engagement,pages_read_user_content,pages_manage_metadata,business_management,pages_manage_posts,pages_manage_engagement,read_insights',
            return_scopes: true
        });
    };

    const fetchUserPages = async (userAccessToken: string) => {
        try {
            const { data: tokenData, error: tokenError } = await supabase.functions.invoke('exchange-fb-token', {
                body: { shortLivedToken: userAccessToken }
            });

            let longLivedToken = userAccessToken;

            if (tokenError) {
                console.error('[FacebookIntegration] Token exchange failed:', tokenError);
                setError('Failed to secure your connection. Please try again.');
                setConnecting(false);
                return;
            }

            if (tokenData?.access_token) {
                longLivedToken = tokenData.access_token;
            } else {
                setError('Failed to secure your connection. Please try again.');
                setConnecting(false);
                return;
            }

            window.FB.api('/me/accounts', { access_token: longLivedToken }, async (response: any) => {
                if (response.error) {
                    setError(response.error.message);
                    setConnecting(false);
                    return;
                }

                if (response.data && response.data.length > 0) {
                    const extendedPages = await Promise.all(
                        response.data.map((p: any) => fetchPageDetails(p.id, p.access_token, p.name))
                    );

                    const entities: IntegrationEntity[] = extendedPages.map((page: FBPage) => ({
                        id: page.id,
                        name: page.name,
                        platform: 'facebook' as const,
                        originalData: page
                    }));

                    setFetchedEntities(entities);
                    setShowPageSelection(true);
                } else {
                    setError('No Facebook Pages found. You need to be an admin of at least one page.');
                }
                setConnecting(false);
            });
        } catch (err: any) {
            setError(err.message);
            setConnecting(false);
        }
    };

    const handlePageSelectionConfirm = async (selectedEntities: IntegrationEntity[]) => {
        if (selectedEntities.length === 0) return;

        setSavingPages(true);
        try {
            const { data: { user } } = await supabase.auth.getUser();
            if (!user) throw new Error('Not authenticated');

            const saveOperations = selectedEntities.map(async (entity) => {
                const page = entity.originalData as FBPage;
                const extendedData = {
                    page_name: page.name,
                    access_token: page.access_token,
                    about: page.about || null,
                    category: page.category || null,
                    category_list: page.category_list || null,
                    fan_count: page.fan_count || 0,
                    followers_count: page.followers_count || 0,
                    talking_about_count: page.talking_about_count || 0,
                    were_here_count: page.were_here_count || 0,
                    rating_count: page.rating_count || 0,
                    overall_star_rating: page.overall_star_rating || null,
                    picture_url: page.picture?.data?.url || null,
                    cover_url: page.cover?.source || null,
                    website: page.website || null,
                    phone: page.phone || null,
                    emails: page.emails || null,
                    location: page.location || null,
                    hours: page.hours || null,
                    is_verified: page.is_verified || false,
                    link: page.link || null,
                    username: page.username || null,
                    updated_at: new Date().toISOString()
                };

                const { data: existing } = await (supabase as any)
                    .from('facebook_pages')
                    .select('page_id')
                    .eq('page_id', page.id)
                    .maybeSingle();

                await subscribePageToWebhook(page.id, page.access_token);

                if (existing) {
                    return (supabase as any)
                        .from('facebook_pages')
                        .update(extendedData)
                        .eq('page_id', page.id);
                } else {
                    return (supabase as any)
                        .from('facebook_pages')
                        .insert({
                            page_id: page.id,
                            ...extendedData,
                            user_id: user.id,
                            bot_active: true
                        });
                }
            });

            const results = await Promise.allSettled(saveOperations);
            const succeeded = results.filter(r => {
                if (r.status !== 'fulfilled') return false;
                const { error } = r.value as { error: unknown };
                return error === null;
            }).length;
            const failed = results.length - succeeded;

            if (failed > 0 && succeeded > 0) {
                setSuccess(`${succeeded} page(s) connected. ${failed} failed.`);
            } else if (failed > 0 && succeeded === 0) {
                setError('Failed to connect pages');
            } else {
                setSuccess(`${succeeded} page(s) connected!`);
                setInitializingSync(true);

                const triggerInitialSync = async () => {
                    try {
                        const isDev = import.meta.env.MODE === 'development';
                        const edgeUrl = isDev ? '/edge-sync-fb-pages' : (import.meta.env.VITE_EDGE_SYNC_FB_PAGES_URL || 'https://vyxel-edge-sync-fb-pages.confirmily-mcp.workers.dev');
                        const { data: { session } } = await supabase.auth.getSession();
                        if (!session?.access_token) return;

                        const response = await fetch(edgeUrl, {
                            method: 'POST',
                            headers: {
                                'Content-Type': 'application/json',
                                'Authorization': `Bearer ${session.access_token}`,
                            },
                            body: JSON.stringify({ user_id: user.id }),
                        });

                        if (response.ok) {
                            setTimeout(() => {
                                fetchPages();
                                setInitializingSync(false);
                            }, 3000);
                        } else {
                            setInitializingSync(false);
                        }
                    } catch {
                        setInitializingSync(false);
                    }
                };

                triggerInitialSync();
            }

            setShowPageSelection(false);
            setFetchedEntities([]);
            fetchPages();
        } catch (err: any) {
            setError(err.message);
        } finally {
            setSavingPages(false);
        }
    };

    const handleDelete = async (accountId: string) => {
        try {
            // ── Cascade delete ALL page-scoped data via RPC ──
            // Wipes 35 tables (KB, protocols, director, urgence, chat logs,
            // bot config, voice personas, studio, moderation, etc.) + the
            // facebook_pages row itself — all in one atomic transaction.
            const { data: rpcData, error: rpcError } = await (supabase as any).rpc('cascade_delete_page_data', {
                p_page_id: accountId,
            });
            if (rpcError) throw rpcError;
            // Soft failures (e.g. page_not_found) come back in the payload
            // without a Postgres error — don't show a success toast for them.
            if (rpcData && rpcData.success === false) {
                throw new Error(rpcData.error || 'Cascade delete failed');
            }

            // Also clear the local agent history cache (in-memory + localStorage)
            const { data: { user } } = await supabase.auth.getUser();
            if (user?.id) {
                await clearHistory(user.id, accountId);
            }

            setSuccess('Page and all associated data permanently deleted');
            fetchPages();
            // Refresh the notification panel — the RPC wiped page-scoped
            // notifications server-side, so the bell count and list must
            // re-sync immediately instead of waiting for the 60s poll.
            refresh();
        } catch (err: any) {
            setError(err.message);
        }
    };

    const handleSync = async (accountId: string) => {
        setSyncingPageId(accountId);
        setError(null);

        try {
            const isDev = import.meta.env.MODE === 'development';
            const edgeUrl = isDev ? '/edge-sync-fb-pages' : (import.meta.env.VITE_EDGE_SYNC_FB_PAGES_URL || 'https://vyxel-edge-sync-fb-pages.confirmily-mcp.workers.dev');
            const { data: { session } } = await supabase.auth.getSession();
            if (!session?.access_token) throw new Error('No active session');

            const response = await fetch(edgeUrl, {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json',
                    'Authorization': `Bearer ${session.access_token}`,
                },
                body: JSON.stringify({ user_id: session.user?.id }),
            });

            if (!response.ok) {
                const errText = await response.text();
                throw new Error(`Sync failed: ${errText}`);
            }

            const syncResult = await response.json().catch(() => ({ synced: 0, failed: 0 }));

            const { data: fbData } = await (supabase as any)
                .from('facebook_pages')
                .select('access_token')
                .eq('page_id', accountId)
                .single();

            if (fbData?.access_token) {
                const webhookSuccess = await subscribePageToWebhook(accountId, fbData.access_token);
                const subscribedFields = await getPageSubscriptionStatus(accountId, fbData.access_token);
                const hasReactions = subscribedFields?.includes('message_reactions');
                const hasReads = subscribedFields?.includes('message_reads');

                if (!webhookSuccess) {
                    setSuccess('Page synced, but webhook subscription failed.');
                } else if (!hasReactions || !hasReads) {
                    const missing = [];
                    if (!hasReactions) missing.push('message_reactions');
                    if (!hasReads) missing.push('message_reads');
                    setSuccess(`Page synced! Missing: ${missing.join(', ')}`);
                } else {
                    setSuccess(`Page synced with full protocol support! (${syncResult.synced || 0} pages refreshed)`);
                }
            } else {
                setSuccess(`Page data refreshed! (${syncResult.synced || 0} pages synced)`);
            }

            fetchPages();
        } catch (err: any) {
            setError(`Sync failed: ${err.message}`);
        } finally {
            setSyncingPageId(null);
        }
    };

    useEffect(() => {
        if (error || success) {
            const timer = setTimeout(() => { setError(null); setSuccess(null); }, 4000);
            return () => clearTimeout(timer);
        }
    }, [error, success]);

    /* ─── Stat cards ─── */
    const statCards = [
        { id: 'pages', icon: Facebook, title: 'Connected Pages', sub: 'Facebook pages', value: stats.total },
        { id: 'active', icon: Zap, title: 'Active Bots', sub: 'Running 24/7', value: stats.activeBots },
        { id: 'followers', icon: Users, title: 'Total Followers', sub: 'Across all pages', value: stats.totalFollowers, format: true },
        { id: 'likes', icon: Heart, title: 'Total Likes', sub: 'Page engagement', value: stats.totalLikes, format: true },
    ];

    return (
        <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            transition={{ duration: 0.3 }}
            className="space-y-5 pb-4 sm:pb-10"
        >
            {/* ── Header ── */}
            <div className="flex items-start justify-between gap-4 mb-2">
                <div className="flex items-center gap-3">
                    <div className="p-2.5 rounded-2xl bg-[#c5f04a]/10 text-[#c5f04a] shrink-0">
                        <Facebook className="w-6 h-6" />
                    </div>
                    <div>
                        <h1 className="text-xl font-bold text-neutral-100">Facebook Integration</h1>
                        <p className="text-[12px] text-neutral-500 mt-0.5">
                            Connect pages, enable AI responses, 24/7 automation.
                        </p>
                    </div>
                </div>
                <div className="flex items-center gap-2 shrink-0">
                    {stats.activeBots > 0 && (
                        <span className="inline-flex items-center gap-1.5 text-[11px] font-black px-2.5 py-1 rounded-full bg-[#c5f04a]/10 text-[#c5f04a]">
                            {stats.activeBots} active
                        </span>
                    )}
                    <button
                        onClick={handleConnect}
                        disabled={connecting || (!sdkLoaded && !!FACEBOOK_APP_ID) || !consent.marketing}
                        className={cn(
                            "inline-flex items-center gap-1.5 text-[12px] font-bold px-3.5 py-2 rounded-xl transition-all disabled:opacity-40 disabled:cursor-not-allowed text-[#0a0b0d]",
                            (connecting || (!sdkLoaded && !!FACEBOOK_APP_ID) || !consent.marketing) && "opacity-50 cursor-not-allowed"
                        )}
                        style={{ backgroundColor: ACCENT }}
                    >
                        {connecting ? <CrystalLoader size={16} /> : <Facebook className="w-4 h-4" />}
                        {connecting ? 'Connecting...' : 'Connect Page'}
                    </button>
                </div>
            </div>

            {/* ── Stats row ── */}
            <div className="flex items-center gap-3 flex-wrap">
                {statCards.map((card) => (
                    <span key={card.id} className="inline-flex items-center gap-1.5 text-[11px] font-bold px-2.5 py-1 rounded-lg bg-white/[0.04] text-neutral-400 border border-white/[0.05]">
                        <card.icon className="w-3 h-3 text-neutral-500" />
                        {card.format ? (
                            <CountUp end={card.value} duration={1.5} formattingFn={formatCount} />
                        ) : (
                            <CountUp end={card.value} duration={1.2} />
                        )}
                        <span className="text-neutral-600 font-medium">{card.title.toLowerCase().replace('total ', '')}</span>
                    </span>
                ))}
            </div>

            {/* ── Alerts ── */}
            <Alerts
                error={error}
                success={success}
                warning={displayWarning}
                onClearError={() => setError(null)}
                onClearSuccess={() => setSuccess(null)}
            />

            {/* ── Marketing consent gate ── */}
            {!consent.marketing && (
                <div className="p-4 rounded-xl bg-amber-500/10 border border-amber-500/20 flex items-start gap-3">
                    <Facebook className="w-5 h-5 text-amber-500 shrink-0 mt-0.5" />
                    <div>
                        <h4 className="text-sm font-bold text-amber-500 mb-1">Marketing Cookies Required</h4>
                        <p className="text-xs text-amber-500/80 mb-3">
                            Facebook integration requires marketing cookies to load the SDK and connect your pages.
                        </p>
                        <button
                            onClick={openSettings}
                            className="text-xs font-bold underline text-amber-500 hover:text-amber-400"
                        >
                            Enable Marketing Cookies
                        </button>
                    </div>
                </div>
            )}

            {/* ── Connected Pages ── */}
            <div>
                {/* Section header */}
                <div className="flex items-center justify-between mb-3">
                    <div className="flex items-center gap-2">
                        <Activity className="w-4 h-4 text-neutral-500" />
                        <h2 className="text-[13px] font-bold text-neutral-300 uppercase tracking-wider">Connected Pages</h2>
                    </div>
                    <button onClick={fetchPages} className="p-1.5 rounded-lg hover:bg-white/[0.06] text-neutral-400 hover:text-white transition-colors">
                        {loading ? <CrystalLoader size={16} /> : <RefreshCw className="w-4 h-4" />}
                    </button>
                </div>

                {loading ? (
                    <div className="flex items-center justify-center py-16">
                        <CrystalLoader size={80} />
                    </div>
                ) : pages.length === 0 ? (
                    /* ── Empty state ── */
                    <div className="rounded-2xl border border-white/[0.06] bg-[#1a1b23] p-8 sm:p-12 flex flex-col items-center text-center">
                        <div className="p-2.5 rounded-2xl bg-[#c5f04a]/10 text-[#c5f04a] mb-4">
                            <Facebook className="w-7 h-7" />
                        </div>
                        <h3 className="text-sm font-bold text-neutral-100 mb-2">No Pages Connected Yet</h3>
                        <p className="text-[12px] text-neutral-500 max-w-sm mb-5 leading-relaxed">
                            Connect your Facebook Pages to enable AI-powered customer support.
                            Your bot will respond to messages automatically 24/7.
                        </p>
                        <button
                            onClick={handleConnect}
                            disabled={connecting || (!sdkLoaded && !!FACEBOOK_APP_ID) || !consent.marketing}
                            className={cn(
                                "inline-flex items-center gap-1.5 text-[12px] font-bold px-3.5 py-2 rounded-xl transition-all disabled:opacity-40 disabled:cursor-not-allowed text-[#0a0b0d]",
                                (connecting || (!sdkLoaded && !!FACEBOOK_APP_ID) || !consent.marketing) && "opacity-50 cursor-not-allowed"
                            )}
                            style={{ backgroundColor: ACCENT }}
                        >
                            {connecting ? <CrystalLoader size={16} /> : <Facebook className="w-4 h-4" />}
                            {connecting ? 'Connecting...' : 'Connect Your First Page'}
                        </button>
                        <p className="mt-3 text-[10px] text-neutral-600">You'll need admin access to the Facebook Page</p>
                    </div>
                ) : (
                    /* ── Page cards grid ── */
                    <motion.div
                        variants={staggerContainer}
                        initial="hidden"
                        animate="show"
                        className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-4"
                    >
                        {pages.map(page => (
                            <motion.div key={page.id} variants={fadeUp}>
                                <PageCard
                                    account={page}
                                    onDelete={async (id) => handleDelete(id)}
                                    onSync={async (id) => handleSync(id)}
                                    syncing={syncingPageId === page.id}
                                />
                            </motion.div>
                        ))}
                    </motion.div>
                )}
            </div>

            {/* ── Initializing Sync Overlay ── */}
            {initializingSync && createPortal(
                <div className="fixed inset-0 z-[99999] flex items-center justify-center px-4 overflow-hidden">
                    <div className="absolute inset-0 bg-black/80 animate-in fade-in duration-500" />
                    <div className="relative w-full max-w-[90vw] sm:max-w-[480px] p-8 sm:p-12 bg-[#1a1b23] rounded-3xl border border-white/[0.08] flex flex-col items-center text-center animate-in zoom-in-95 duration-500">
                        <CrystalLoader size={80} />
                        <div className="mt-8">
                            <h2 className="text-lg font-bold tracking-tight mb-2 text-neutral-100">Initializing Smart Sync</h2>
                            <p className="text-[13px] leading-relaxed max-w-[320px] text-neutral-500">
                                Connecting to Facebook Graph... fetching feed and calculating engagement scores.
                            </p>
                        </div>
                    </div>
                </div>,
                document.body
            )}

            {showPageSelection && (
                <PageSelectionModal
                    entities={fetchedEntities}
                    onConfirm={handlePageSelectionConfirm}
                    onCancel={() => { setShowPageSelection(false); setFetchedEntities([]); }}
                    saving={savingPages}
                />
            )}
        </motion.div>
    );
};

export default FacebookIntegration;
