/**
 * ModalPortal — renders overlay children into <body>.
 * ─────────────────────────────────────────────────────────────────────────
 * The dashboard shell wraps content in ancestors that use `transform` /
 * `contain: paint`, which turn them into the containing block for any
 * `position: fixed` descendant. That made our `fixed inset-0` overlays clip to
 * the content pane instead of dimming the whole viewport. Portalling to
 * document.body escapes those ancestors so the backdrop truly covers 100vw/vh.
 */
import { createPortal } from 'react-dom';
import type { ReactNode } from 'react';

export function ModalPortal({ children }: { children: ReactNode }) {
    if (typeof document === 'undefined') return null;
    return createPortal(children, document.body);
}
