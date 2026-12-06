/**
 * useRouteContext — Auto-detect current dashboard route and section summary
 *
 * Provides the AI agent with awareness of what the owner is currently viewing.
 * Uses react-router's useLocation and the route map from context-builder.
 */

import { useMemo } from 'react';
import { useLocation } from 'react-router-dom';
import { getRouteDescription } from '../services/context-builder';
import type { RouteContext } from '../types';

interface UseRouteContextReturn {
  routeContext: RouteContext;
  /** Raw pathname for display */
  pathname: string;
}

export function useRouteContext(): UseRouteContextReturn {
  const location = useLocation();
  const pathname = location.pathname;

  const routeContext = useMemo<RouteContext>(() => ({
    path: pathname,
    description: getRouteDescription(pathname),
    // dataSummary will be populated by section-specific context in the future
    dataSummary: undefined,
  }), [pathname]);

  return { routeContext, pathname };
}
