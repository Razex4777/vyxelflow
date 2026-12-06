/**
 * Studio Mode — barrel exports for App.tsx routing.
 * ─────────────────────────────────────────────────────────────────────────
 * Each Studio section is a top-level route under /dashboard/studio/*.
 * No shared layout (yet) because each section owns its own header.
 *
 * Razex Xelite — keep this thin. New sections add a single export line.
 */

export { default as StudioOverview } from './overview';
export { default as StudioLibrary } from './library';
export { default as StudioCalendar } from './calendar';
export { default as StudioSettings } from './settings';
