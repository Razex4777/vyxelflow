/**
 * Prelaunch-mode gate — the single source of truth for whether the app is
 * running in "waitlist only" mode. Used by both route gating (App.tsx) and the
 * navigation controls (Navbar) so they can never disagree.
 *
 * Local development hosts are always treated as public so the full app stays
 * reachable during development regardless of the VITE_PRELAUNCH_MODE flag.
 */
export function isLocalhostHost(hostname: string): boolean {
  return hostname === 'localhost' || hostname.startsWith('192.168') || hostname === '127.0.0.1';
}

export function isPrelaunchMode(hostname: string = typeof window !== 'undefined' ? window.location.hostname : ''): boolean {
  if (isLocalhostHost(hostname)) return false;
  // The help subdomain always serves the Help Center, never the prelaunch gate.
  if (hostname.startsWith('help.')) return false;
  return import.meta.env.VITE_PRELAUNCH_MODE !== 'false';
}
