/**
 * useTabFromRoute — Overview/Settings tab driven by the URL.
 * ─────────────────────────────────────────────────────────────────────────
 * Maps the `/settings` URL segment to the `settings` tab and the bare
 * protocol path to `overview`. Tab clicks navigate so:
 *
 *   • Deep links work (`/dashboard/protocols/anti-spam/settings` → settings tab)
 *   • Browser back/forward steps between tabs naturally
 *   • Refreshing keeps you on the tab you were viewing
 *
 * Razex Xelite — single source of truth so all 7 protocols behave identically.
 */

import { useCallback } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';

export type ProtocolTabId = 'overview' | 'settings';

export interface UseTabFromRoute {
  activeTab: ProtocolTabId;
  setActiveTab: (next: ProtocolTabId) => void;
  /** Absolute path of the parent protocol route (e.g. `/dashboard/protocols/anti-spam`). */
  basePath: string;
}

/**
 * Resolve the active tab from the URL and provide a setter that performs a
 * client-side navigation. The base path is computed by trimming any trailing
 * `/settings` segment so callers don't need to know which protocol they're on.
 */
export function useTabFromRoute(): UseTabFromRoute {
  const location = useLocation();
  const navigate = useNavigate();

  // Normalize: strip trailing slash, then trailing `/settings` if present.
  const cleanPath = location.pathname.replace(/\/+$/, '');
  const isSettings = cleanPath.endsWith('/settings');
  const basePath = isSettings ? cleanPath.slice(0, -'/settings'.length) : cleanPath;
  const activeTab: ProtocolTabId = isSettings ? 'settings' : 'overview';

  const setActiveTab = useCallback(
    (next: ProtocolTabId) => {
      const target = next === 'settings' ? `${basePath}/settings` : basePath;
      // Avoid pushing an identical entry onto the history stack.
      if (target === cleanPath) return;
      navigate(target, { replace: false });
    },
    [basePath, cleanPath, navigate],
  );

  return { activeTab, setActiveTab, basePath };
}
