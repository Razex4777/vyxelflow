/**
 * Animation variants for InteractiveQuestionCard
 */

export const CARD_VARIANTS = {
    initial: { opacity: 0, y: 12, scale: 0.97 },
    animate: { opacity: 1, y: 0, scale: 1 },
    exit: { opacity: 0, scale: 0.95 },
};

export const SLIDE_VARIANTS = {
    enter: (direction: number) => ({
        x: direction > 0 ? 40 : -40,
        opacity: 0,
    }),
    center: { x: 0, opacity: 1 },
    exit: (direction: number) => ({
        x: direction > 0 ? -40 : 40,
        opacity: 0,
    }),
};
