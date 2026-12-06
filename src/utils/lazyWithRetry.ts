/**
 * lazyWithRetry — resilient `React.lazy` for dynamic imports.
 *
 * Why this exists:
 *   The browser caches the URL of every code-split chunk it has
 *   ever requested. After a Vite HMR restart, a Vercel deploy, or
 *   a slow/flapping network the URL embedded in the bundle no
 *   longer points at a real file. When the user navigates to a
 *   route that uses `lazy(() => import(...))` the dynamic import
 *   throws `TypeError: Failed to fetch dynamically imported module`
 *   and React renders the surrounding error boundary.
 *
 * Strategy (deliberately conservative — NO automatic reloads):
 *   1. Try the import.
 *   2. On a chunk-load failure, wait briefly and retry ONCE.
 *      Covers transient network blips and the brief window during
 *      which Vite has restarted but the new chunk URL has not yet
 *      propagated to the running tab.
 *   3. If retry also fails, propagate the error so the surrounding
 *      `LazyErrorBoundary` can render its UI with a manual refresh
 *      button.
 *
 *   We do NOT trigger `window.location.reload()` from here:
 *     - In Vite dev (`import.meta.env.DEV`) every file edit produces
 *       fresh chunk URLs, so a programmatic reload during active
 *       editing instantly fails again and creates an infinite loop.
 *     - In production an automatic reload is opaque to the user and
 *       can hide real bugs (e.g. a missing export). Showing the
 *       error UI with a "Refresh" button keeps the user in control.
 */

import { lazy, type ComponentType, type LazyExoticComponent } from 'react';

const RETRY_DELAY_MS = 250;

function isChunkLoadError(err: unknown): boolean {
  if (!(err instanceof Error)) return false;
  const msg = err.message || '';
  return (
    err.name === 'ChunkLoadError' ||
    msg.includes('Failed to fetch dynamically imported module') ||
    msg.includes('error loading dynamically imported module') ||
    msg.includes('Importing a module script failed')
  );
}

/**
 * Drop-in replacement for `React.lazy` that retries the import once
 * on a chunk-load failure before surfacing the error to the
 * surrounding error boundary. No automatic page reloads.
 */
export function lazyWithRetry<T extends ComponentType<unknown>>(
  factory: () => Promise<{ default: T }>,
): LazyExoticComponent<T> {
  return lazy(async () => {
    try {
      return await factory();
    } catch (firstErr) {
      if (!isChunkLoadError(firstErr)) {
        // Not a chunk-load failure — almost certainly a real error in
        // the imported module (syntax error, missing export, etc.).
        // Retrying won't help, so surface immediately.
        throw firstErr;
      }

      await new Promise((resolve) => setTimeout(resolve, RETRY_DELAY_MS));

      // Single retry. If it still fails, let the error boundary handle it.
      return await factory();
    }
  });
}
