import { BrowserRouter as Router, Routes, Route, useLocation, Navigate } from 'react-router-dom';
import { useEffect, Suspense, Component, ReactNode, ErrorInfo } from 'react';
import { lazyWithRetry as lazy } from './utils/lazyWithRetry';
import { isPrelaunchMode, isLocalhostHost } from './utils/prelaunch';
import { gsap } from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';

import { AnimatePresence } from 'framer-motion';
import { startFunctionWarmer, stopFunctionWarmer } from './utils/function-warmer';
import LandingPage from './pages/landing_page/LandingPage';
import { PageProvider } from './global/contexts/PageContext';
import { ToastProvider } from './global/contexts/ToastContext';
import { ConfirmDialogProvider } from './global/contexts/ConfirmDialogContext';
import { NotificationProvider } from './global/contexts/NotificationContext';
import { CookieConsentProvider, useCookieConsent } from './global/contexts/CookieConsentContext';
import CookieConsentBanner from './global/components/cookie/CookieConsentBanner';
import CookieSettingsModal from './global/components/cookie/CookieSettingsModal';
import { Analytics } from '@vercel/analytics/react';

/** Only renders Vercel Analytics when user has consented to analytics cookies */
const GatedAnalytics = () => {
  const { consent } = useCookieConsent();
  if (!consent.analytics) return null;
  return <Analytics />;
};

// ── Lazy-loaded routes ──────────────────────────────────────────
// Only the Home (landing page) is eagerly loaded.
// Everything else loads on-demand when the user navigates there,
// cutting the initial bundle by ~60-70% for landing page visitors.

interface ErrorBoundaryProps {
  children: ReactNode;
}

interface ErrorBoundaryState {
  hasError: boolean;
}

class LazyErrorBoundary extends Component<ErrorBoundaryProps, ErrorBoundaryState> {
  constructor(props: ErrorBoundaryProps) {
    super(props);
    this.state = { hasError: false };
  }

  static getDerivedStateFromError(_: Error): ErrorBoundaryState {
    return { hasError: true };
  }

  componentDidCatch(error: Error, errorInfo: ErrorInfo) {
    console.error('Failed to load chunk:', error, errorInfo);
  }

  handleRetry = async () => {
    // ── Nuke the dead bundle before reloading ──
    // A "Failed to fetch dynamically imported module" error means the
    // browser is still holding a bundle with chunk URLs (e.g.
    // `?t=1778861746752`) that no longer exist on the server because
    // Vite/Vercel produced fresh chunks since this tab loaded. A plain
    // `location.reload()` will just refetch the SAME stale index.html
    // (cached by the browser) and we'll loop. So we manually evict
    // every layer of cache the browser controls before reloading.
    try {
      // 1. Unregister any service workers that might be serving the
      //    stale bundle. Most dev environments don't use SWs, but if
      //    one was registered earlier (e.g. from a Workbox plugin)
      //    it will keep returning the dead chunks until removed.
      if ('serviceWorker' in navigator) {
        const regs = await navigator.serviceWorker.getRegistrations();
        await Promise.all(regs.map((r) => r.unregister()));
      }
      // 2. Clear the Cache Storage API entries (separate from HTTP
      //    cache; SW + Workbox use this).
      if ('caches' in window) {
        const keys = await caches.keys();
        await Promise.all(keys.map((k) => caches.delete(k)));
      }
    } catch {
      // Non-fatal — proceed with reload regardless.
    }
    // Cache-busting query param + true reload tells the browser
    // "do not satisfy this from any cache layer".
    // NOTE: we deliberately do NOT setState({hasError:false}) here — that
    // would trigger a re-render of the same lazy component that just blew
    // up, racing the navigation and possibly retriggering the failure
    // before window.location.replace() takes effect.
    const url = new URL(window.location.href);
    url.searchParams.set('_cb', String(Date.now()));
    window.location.replace(url.toString());
  };

  render() {
    if (this.state.hasError) {
      return (
        <div className="min-h-screen bg-gradient-to-br from-violet-500/10 via-[#0a0a0a] to-emerald-500/10 flex items-center justify-center p-4">
          <div className="flex flex-col items-center text-center gap-4 max-w-md">
            <div className="w-12 h-12 rounded-full bg-red-500/10 flex items-center justify-center mb-2">
              <span className="text-red-500 text-xl">⚠️</span>
            </div>
            <h2 className="text-xl font-semibold text-white">Oops, something went wrong</h2>
            <p className="text-zinc-400 text-sm">
              We couldn't load this page. It's possible the app was updated recently. Please refresh to try again.
            </p>
            <button 
              onClick={this.handleRetry}
              className="mt-4 px-6 py-2 bg-blue-600 hover:bg-blue-700 text-white rounded-lg transition-colors font-medium"
            >
              Refresh Page
            </button>
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}

const Login = lazy(() => import('./pages/auth/Login'));
const Register = lazy(() => import('./pages/auth/Register'));
const ForgotPassword = lazy(() => import('./pages/auth/ForgotPassword'));
const ResetPassword = lazy(() => import('./pages/auth/ResetPassword'));
const PopupCallback = lazy(() => import('./pages/auth/PopupCallback'));
const VerifyEmail = lazy(() => import('./smtp-services/account-verification/VerifyEmail'));
const WaitlistPage = lazy(() => import('./pages/waitlist/WaitlistPage'));

const DashboardLayout = lazy(() => import('./pages/dashboard/DashboardLayout'));
const ProtectedRoute = lazy(() => import('./global/components/ProtectedRoute'));
const AuthRedirect = lazy(() => import('./global/components/AuthRedirect'));

// Legal pages
const PrivacyPolicy = lazy(() => import('./pages/legal').then(m => ({ default: m.PrivacyPolicy })));
const TermsOfService = lazy(() => import('./pages/legal').then(m => ({ default: m.TermsOfService })));
const DataDeletion = lazy(() => import('./pages/legal').then(m => ({ default: m.DataDeletion })));

// Dashboard sections (loaded only when dashboard renders)
const Overview = lazy(() => import('./pages/dashboard/sections/overview'));
const ComingSoon = lazy(() => import('./pages/dashboard/sections/ComingSoon'));
const Integration = lazy(() => import('./pages/dashboard/sections/integration'));
const AISettings = lazy(() => import('./pages/dashboard/sections/ai-settings'));
const GeneralSettings = lazy(() =>
  import('./pages/dashboard/sections/ai-settings').then(m => ({ default: m.GeneralSettings }))
);
const Tools = lazy(() => import('./pages/dashboard/sections/tools'));
const Skills = lazy(() => import('./pages/dashboard/sections/skills'));
const SkillDetail = lazy(() => import('./pages/dashboard/sections/skills/detail'));
const Protocols = lazy(() => import('./pages/dashboard/sections/protocols'));
const Settings = lazy(() => import('./pages/dashboard/sections/settings'));

// Studio Mode (content engine — Phase 0+ scaffolding)
const StudioOverview = lazy(() => import('./pages/dashboard/sections/studio/overview'));
const StudioLibrary = lazy(() => import('./pages/dashboard/sections/studio/library'));
const StudioCalendar = lazy(() => import('./pages/dashboard/sections/studio/calendar'));
const StudioSettings = lazy(() => import('./pages/dashboard/sections/studio/settings'));
const StudioActivity = lazy(() => import('./pages/dashboard/sections/studio/activity'));
const FacebookInsightsOverview = lazy(() => import('./pages/dashboard/sections/insights/facebook-insights/overview'));
const ContentAnalytics = lazy(() => import('./pages/dashboard/sections/insights/facebook-insights/content-analytics'));
const PostDetail = lazy(() => import('./pages/dashboard/sections/insights/facebook-insights/content-analytics/post-detail'));
const LiveInbox = lazy(() => import('./pages/dashboard/sections/insights/facebook-insights/inbox'));
const ProviderDetail = lazy(() => import('./pages/dashboard/sections/tools/components/ProviderDetail'));
const AgentFullScreen = lazy(() => import('./pages/dashboard/dashboard_agent/AgentFullScreen'));
const FacebookIntegration = lazy(() => import('./pages/dashboard/sections/integration/facebook'));
const PaymentSuccess = lazy(() => import('./pages/dashboard/sections/settings/billing/pages/PaymentSuccess'));
const PaymentFailure = lazy(() => import('./pages/dashboard/sections/settings/billing/pages/PaymentFailure'));
const NotificationInbox = lazy(() => import('./pages/dashboard/sections/notifications'));
const OwnerInbox = lazy(() => import('./pages/dashboard/sections/owner-inbox'));
const KnowledgeBase = lazy(() => import('./pages/dashboard/sections/knowledge-base'));

// Help Center (help.vyxelflow.com — public product documentation)
const HelpCenter = lazy(() => import('./pages/help_center'));

// API Dashboard (gateway.vyxelflow.com — independent from main dashboard)
const ApiDashboardLayout = lazy(() => import('./pages/api-dashboard/ApiDashboardLayout'));
const ApiOverview = lazy(() => import('./pages/api-dashboard/ApiOverview'));
const ApiPlayground = lazy(() => import('./pages/api-dashboard/ApiPlayground'));
const ApiKeys = lazy(() => import('./pages/api-dashboard/ApiKeys'));
const ApiUsage = lazy(() => import('./pages/api-dashboard/ApiUsage'));
const ApiModels = lazy(() => import('./pages/api-dashboard/ApiModels'));
const ApiDocs = lazy(() => import('./pages/api-dashboard/ApiDocs'));
const ApiSecurity = lazy(() => import('./pages/api-dashboard/ApiSecurity'));

// Register GSAP ScrollTrigger globally
gsap.registerPlugin(ScrollTrigger);

// ── One-time cleanup of legacy reload sentinel ──
// An earlier version of this file used a sessionStorage flag plus a
// `?_chunkRetry=...` URL param to drive an automatic page reload on
// chunk-load failures. That created a reload loop in Vite dev (every
// HMR re-fingerprints chunks). The auto-reload behaviour has been
// removed, but tabs that loaded the buggy version may still have the
// stale flag and URL param. Clear both on the next boot so we leave
// the user in a clean state.
if (typeof window !== 'undefined') {
  try {
    sessionStorage.removeItem('kiro:lazy-chunk-reloaded');
  } catch { /* sessionStorage disabled — non-fatal */ }
  try {
    const url = new URL(window.location.href);
    if (url.searchParams.has('_chunkRetry')) {
      url.searchParams.delete('_chunkRetry');
      window.history.replaceState(null, '', url.toString());
    }
  } catch { /* ignore — non-fatal */ }
}

import CrystalLoader from './global/components/ui/CrystalLoader';
import NavigationProgress from './global/components/ui/NavigationProgress';

/**
 * Minimal loading fallback for lazy-loaded routes.
 * Keeps the screen feeling alive during code-split chunk downloads.
 */
const RouteFallback = () => (
  <div className="min-h-screen bg-gradient-to-br from-violet-500/10 via-[#0a0a0a] to-emerald-500/10 flex items-center justify-center">
    <CrystalLoader size={100} />
  </div>
);

const PrelaunchRoutes = ({ location }: { location: ReturnType<typeof useLocation> }) => (
  <>
    <NavigationProgress />
    <LazyErrorBoundary>
      <Suspense fallback={<RouteFallback />}>
        <Routes location={location}>
          <Route path="/" element={<LandingPage />} />
          <Route path="/waitlist" element={<WaitlistPage />} />
          <Route path="/privacy" element={<PrivacyPolicy />} />
          <Route path="/terms" element={<TermsOfService />} />
          <Route path="/data-deletion" element={<DataDeletion />} />
          <Route path="*" element={<Navigate to="/waitlist" replace />} />
        </Routes>
      </Suspense>
    </LazyErrorBoundary>
  </>
);

const AppIndex = () => {
  // Check if we are on the app subdomain (app.vyxelflow.com)
  const hostname = window.location.hostname;
  const isAppDomain = hostname.startsWith('app.');

  // help.vyxelflow.com → the Help Center is the whole site
  if (hostname.startsWith('help.')) {
    return <Navigate to="/help" replace />;
  }

  if (isAppDomain) {
    // If on app., going to the root should take you straight to the dashboard (or login if unauthenticated)
    return <Navigate to="/dashboard" replace />;
  }
  
  // Otherwise, show the marketing landing page (works for vyxelflow.com and localhost)
  return <LandingPage />;
};

const AnimatedRoutes = () => {
  const location = useLocation();
  const rootPath = location.pathname.split('/')[1] || 'home';
  const hostname = window.location.hostname;

  // ── Hash-target scrolling ──
  // React Router's <Navigate to="/#waitlist"> (used by the prelaunch fallback)
  // updates the URL but does NOT trigger the browser's native anchor scroll, and
  // the target element may mount a frame later than the location change. So we
  // locate the element on each hash change and scroll it into view — retrying a
  // few animation frames to cover lazy/async section mounting.
  useEffect(() => {
    if (!location.hash) return;
    const id = decodeURIComponent(location.hash.slice(1));
    if (!id) return;
    let attempts = 0;
    let raf = 0;
    const tryScroll = () => {
      const el = document.getElementById(id);
      if (el) {
        el.scrollIntoView({ behavior: 'smooth', block: 'start' });
        return;
      }
      if (attempts++ < 20) raf = requestAnimationFrame(tryScroll);
    };
    raf = requestAnimationFrame(tryScroll);
    return () => cancelAnimationFrame(raf);
  }, [location.hash, location.pathname]);

  // Cross-domain hard redirect check
  const isLocalhost = isLocalhostHost(hostname);

  // Pre-launch is evaluated before domain redirects so app/auth/gateway URLs
  // cannot bypass the launch gate. Compliance routes remain public.
  if (isPrelaunchMode(hostname)) {
    return <PrelaunchRoutes location={location} />;
  }

  const isAppDomain = hostname.startsWith('app.') || isLocalhost;

  if (!isAppDomain) {
    const path = location.pathname;
    const appPaths = ['/dashboard', '/login', '/register', '/forgot-password', '/reset-password', '/auth', '/gateway'];
    
    // If user is on vyxelflow.com and tries to access dashboard or auth pages
    if (appPaths.some(p => path === p || path.startsWith(`${p}/`))) {
      // Hard redirect to the app subdomain
      window.location.replace(`https://app.vyxelflow.com${path}${location.search}${location.hash}`);
      return null;
    }
  }

  return (
    <>
    <NavigationProgress />
    <AnimatePresence>
      <LazyErrorBoundary>
        <Suspense fallback={<RouteFallback />}>
          <Routes location={location} key={rootPath}>
          <Route path="/" element={<AppIndex />} />
          <Route path="/waitlist" element={<WaitlistPage />} />
          {/* Legal Pages — Meta App Review compliance */}
          <Route path="/privacy" element={<PrivacyPolicy />} />
          <Route path="/terms" element={<TermsOfService />} />
          <Route path="/data-deletion" element={<DataDeletion />} />
          {/* Help Center — public docs (help.vyxelflow.com lands here) */}
          <Route path="/help" element={<HelpCenter />} />
          <Route path="/help/:slug" element={<HelpCenter />} />
          <Route path="/login" element={<AuthRedirect><Login /></AuthRedirect>} />
          <Route path="/register" element={<AuthRedirect><Register /></AuthRedirect>} />
          <Route path="/verify-email" element={<VerifyEmail />} />
          <Route path="/auth/callback" element={<PopupCallback />} />
          <Route path="/forgot-password" element={<AuthRedirect><ForgotPassword /></AuthRedirect>} />
          <Route path="/reset-password" element={<ResetPassword />} />
          {/* Shortcut: /agent → /dashboard/agent */}
          <Route path="/agent" element={<Navigate to="/dashboard/agent" replace />} />
          <Route path="/dashboard" element={<ProtectedRoute><DashboardLayout /></ProtectedRoute>}>
            <Route index element={<Overview />} />
            {/* Coming Soon Sections */}
            <Route path="inbox" element={<NotificationInbox />} />
            <Route path="notifications" element={<NotificationInbox />} />
            <Route path="owner-inbox" element={<OwnerInbox />} />
            <Route path="orders" element={<ComingSoon />} />
            <Route path="knowledge" element={<KnowledgeBase />} />
            <Route path="persona" element={<ComingSoon />} />
            <Route path="analytics" element={<ComingSoon />} />
            <Route path="insights">
              <Route index element={<Navigate to="facebook" replace />} />
              <Route path="facebook" element={<FacebookInsightsOverview />} />
              <Route path="facebook/inbox" element={<LiveInbox />} />
              <Route path="facebook/inbox/:userId" element={<LiveInbox />} />
              <Route path="facebook/content-analytics" element={<ContentAnalytics />} />
              <Route path="facebook/content-analytics/:postId" element={<PostDetail />} />
            </Route>
            <Route path="integration" element={<Integration />} />
            <Route path="integration/facebook" element={<FacebookIntegration />} />
            {/* General AI Settings — standalone route (no more ai-brain parent) */}
            <Route path="general" element={<AISettings />}>
              <Route index element={<GeneralSettings />} />
            </Route>
            {/* Legacy ai-brain/* redirects — safety maps to owner-inbox, rest to general */}
            <Route path="ai-brain/safety" element={<Navigate to="/dashboard/owner-inbox?tab=safety" replace />} />
            <Route path="ai-brain/*" element={<Navigate to="/dashboard/general" replace />} />
            <Route path="nexus" element={<Navigate to="/dashboard/tools" replace />} />
            <Route path="tools">
              <Route index element={<Tools />} />
              {/* Razex Xelite — legacy /tools/approvals deep link kept as
                  a redirect so old toasts and emails still work. The
                  Approvals tab itself was removed in favor of inline
                  actions in the notification bell. */}
              <Route path="approvals" element={<Navigate to="/dashboard/notifications" replace />} />
              <Route path=":provider" element={<ProviderDetail />} />
            </Route>

            <Route path="protocols">
              <Route index element={<Protocols />} />
              <Route path="urgence" element={<Protocols />} />
              <Route path="urgence/settings" element={<Protocols />} />
              <Route path="anti-spam" element={<Protocols />} />
              <Route path="anti-spam/settings" element={<Protocols />} />
              <Route path="engagement" element={<Protocols />} />
              <Route path="engagement/settings" element={<Protocols />} />
              <Route path="voice" element={<Protocols />} />
              <Route path="voice/settings" element={<Protocols />} />
              <Route path="anticipatory-soul" element={<Protocols />} />
              <Route path="anticipatory-soul/settings" element={<Protocols />} />
              <Route path="comment-bridge" element={<Protocols />} />
              <Route path="comment-bridge/settings" element={<Protocols />} />
              <Route path="comment-moderation" element={<Protocols />} />
              <Route path="comment-moderation/settings" element={<Protocols />} />
            </Route>
            <Route path="skills">
              <Route index element={<Skills />} />
              <Route path=":slug" element={<SkillDetail />} />
            </Route>

            <Route path="studio">
              <Route index element={<StudioOverview />} />
              <Route path="library" element={<StudioLibrary />} />
              <Route path="calendar" element={<StudioCalendar />} />
              <Route path="activity" element={<StudioActivity />} />
              <Route path="settings" element={<StudioSettings />} />
              {/* Legacy preview/test path → redirect to activity */}
              <Route path="preview" element={<Navigate to="/dashboard/studio/activity" replace />} />
            </Route>
            <Route path="agent" element={<AgentFullScreen />} />
            <Route path="settings" element={<Settings />}>
              <Route index element={<Navigate to="profile" replace />} />
              <Route path="profile" element={null} />
              <Route path="security" element={null} />
              <Route path="notifications" element={null} />
              <Route path="privacy" element={null} />
              <Route path="billing" element={null} />
            </Route>
            <Route path="billing" element={<Navigate to="/dashboard/settings/billing" replace />} />
            <Route path="billing/success" element={<PaymentSuccess />} />
            <Route path="billing/failure" element={<PaymentFailure />} />
            <Route path="*" element={<ComingSoon />} />
          </Route>

          {/* API Gateway — independent top-level section at /gateway */}
          <Route path="/gateway" element={<ProtectedRoute><ApiDashboardLayout /></ProtectedRoute>}>
            <Route index element={<ApiOverview />} />
            <Route path="playground" element={<ApiPlayground />} />
            <Route path="keys" element={<ApiKeys />} />
            <Route path="usage" element={<ApiUsage />} />
            <Route path="models" element={<ApiModels />} />
            <Route path="docs" element={<ApiDocs />} />
            <Route path="security" element={<ApiSecurity />} />
          </Route>

          {/* Legacy /platform redirect → /gateway (cached browser URLs) */}
          <Route path="/platform/*" element={<Navigate to={location.pathname.replace('/platform', '/gateway')} replace />} />
          <Route path="/platform" element={<Navigate to="/gateway" replace />} />
        </Routes>
      </Suspense>
      </LazyErrorBoundary>
    </AnimatePresence>
    </>
  );
};



function App() {
  // Start function warming on mount to keep serverless functions warm
  useEffect(() => {
    startFunctionWarmer();

    return () => {
      stopFunctionWarmer();
    };
  }, []);

  return (
      <div className="app-container">
        <PageProvider>
          <ToastProvider>
            <ConfirmDialogProvider>
              <CookieConsentProvider>
                <NotificationProvider>
                  <Router>
                    <AnimatedRoutes />
                  </Router>
                  <CookieConsentBanner />
                  <CookieSettingsModal />
                  <GatedAnalytics />
                </NotificationProvider>
              </CookieConsentProvider>
            </ConfirmDialogProvider>
          </ToastProvider>
        </PageProvider>
      </div>
  );
}

export default App;
