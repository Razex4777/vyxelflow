/**
 * Dashboard Main Content Area
 * Renders the active route (children) and handles layout, spacing, and 
 * overflow-y styling without animations.
 */

import { Outlet, useLocation } from 'react-router-dom';
import { cn } from '../../../utils/cn';
import { CONTENT_GAP, CONTENT_GAP_MOBILE } from './constants';

interface MainContentProps {
  navbarHeight: number;
  currentSidebarWidth: number;
  currentAgentWidth: number;
  isAgentOpen: boolean;
  isDesktop: boolean;
  isSidebarDragging: boolean;
  isAgentDragging: boolean;
}

/**
 * Routes that own their full lane height and manage their own internal
 * scrolling (e.g. the live inbox needs the chat stream alone to scroll
 * while the contact sidebar + chat header stay pinned). For these routes
 * we suppress the dashboard's outer scroller and force a hard-bounded
 * height so the route's `h-full` containers actually receive a real
 * pixel height instead of `min-content`.
 */
const FULL_HEIGHT_ROUTE_PREFIXES = [
  '/dashboard/insights/facebook/inbox',
];

const isFullHeightRoute = (pathname: string): boolean =>
  FULL_HEIGHT_ROUTE_PREFIXES.some((prefix) => pathname.startsWith(prefix));

const FULL_WIDTH_ROUTE_PREFIXES = [
  '/dashboard/insights/facebook/inbox',
];

const isFullWidthRoute = (pathname: string): boolean =>
  FULL_WIDTH_ROUTE_PREFIXES.some((prefix) => pathname.startsWith(prefix));



export const MainContent = ({
  navbarHeight,
  currentSidebarWidth,
  currentAgentWidth,
  isAgentOpen,
  isDesktop,
  isSidebarDragging,
  isAgentDragging
}: MainContentProps) => {

  const { pathname } = useLocation();
  const fullHeight = isFullHeightRoute(pathname);
  const fullWidth = isFullWidthRoute(pathname);

  const gap = isDesktop ? CONTENT_GAP : CONTENT_GAP_MOBILE;

  return (
    <main
      className="h-full overflow-hidden"
      style={{
        paddingTop: navbarHeight + gap,
        paddingBottom: gap,
        paddingLeft: isDesktop ? currentSidebarWidth + (CONTENT_GAP * 2) : gap,
        paddingRight: isDesktop ? (isAgentOpen ? currentAgentWidth + (CONTENT_GAP * 2) : CONTENT_GAP) : gap,
        /* Only animate padding when NOT dragging — instant response during drag */
        transition: (isSidebarDragging || isAgentDragging) ? 'none' : 'padding 300ms ease-out',
        willChange: 'padding',
      }}
    >
      <div
        className={cn(
          "h-full overflow-x-hidden scrollbar-custom relative",
          // Full-height routes (live inbox etc.) own their internal scroll —
          // suppress the outer scroller so only the chat stream scrolls and
          // the navbar + contact sidebar stay pinned.
          fullHeight ? "overflow-hidden" : "overflow-y-auto",
          isDesktop
            ? fullWidth
              ? "p-3 sm:p-4 rounded-2xl border border-white/[0.05]"
              : "p-5 sm:p-7 pr-4 sm:pr-8 rounded-3xl border border-white/[0.05]"
            : "p-3 sm:p-5 rounded-2xl border border-white/[0.05]",
          "bg-gradient-to-br from-[#18181b] via-[#121214] to-[#09090b] shadow-2xl"
        )}
      >
        <div
          className={cn(
            fullWidth ? "max-w-none mx-auto w-full flex flex-col" : "max-w-[1400px] mx-auto w-full flex flex-col",
            // Default pages can grow taller than the viewport (the outer scroller handles it).
            // Full-height routes must be bounded so their inner overflow:auto kicks in.
            fullHeight ? "h-full" : "min-h-full"
          )}
        >
          <div className="flex-1 flex flex-col min-h-0">
            <Outlet context={{ theme: 'dark' }} />
          </div>
        </div>
      </div>
    </main>
  );
};

