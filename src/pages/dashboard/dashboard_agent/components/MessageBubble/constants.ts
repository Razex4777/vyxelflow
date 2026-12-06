/**
 * MessageBubble constants — logo URL and animation variants.
 */

export const VYXEL_LOGO_URL = import.meta.env.VITE_LOGO_URL || '/vyxel-logo-transparent.webp';

export const BUBBLE_VARIANTS = {
  initial: { opacity: 0, y: 12, scale: 0.97 },
  animate: { opacity: 1, y: 0, scale: 1 },
};
