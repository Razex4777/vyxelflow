/**
 * Facebook Graph API — public surface (re-export barrel)
 * ─────────────────────────────────────────────────────────────────────────
 * This file used to be a 1300-line monolith. It's now a thin re-export of
 * the modular `facebook/` folder so every existing
 *   `import { sendMessage } from '../services/facebook.js'`
 * keeps working unchanged.
 *
 * New code should still import from this same path — the folder is an
 * implementation detail. See `facebook/index.ts` for the layout.
 *
 * Razex Xelite — keep this file at <30 lines forever.
 */

export * from './facebook/index.js';
