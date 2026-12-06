/**
 * UnsavedChangesBanner — sleek pill toast for dirty config screens.
 * ─────────────────────────────────────────────────────────────────────────
 * Matches the dashboard's design language (neutral-950 surface, #c5f04a
 * accent, no gradients on the chrome). Adds keyboard shortcuts:
 *
 *   Cmd / Ctrl + S  → Save
 *   Esc             → Reset (only when banner has focus or no input is focused)
 *
 * The hint row only shows on ≥sm screens so the mobile layout stays tight.
 *
 * Razex Xelite — keep this file under 200 lines. All state lives in the
 * UnsavedChanges context; this component is a pure render.
 */

import { useEffect } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { AlertTriangle, Save, RotateCcw, Loader2 } from 'lucide-react';
import { cn } from '../utils/cn';

interface UnsavedChangesBannerProps {
    isOpen: boolean;
    onSave: () => void;
    onReset: () => void;
    isSaving: boolean;
    /** When true, shows red warning state (e.g., user tried to navigate away) */
    isWarning?: boolean;
    /** Px offset matching the sidebar width so the banner stays centered. */
    sidebarOffset?: string;
}

export const UnsavedChangesBanner = ({
    isOpen,
    onSave,
    onReset,
    isSaving,
    isWarning = false,
    sidebarOffset = '0px',
}: UnsavedChangesBannerProps) => {
    // ── Keyboard shortcuts ──────────────────────────────────────────────
    // Cmd/Ctrl+S → save; Esc → reset.
    // Esc is suppressed only when focus is in a *text-entry* control
    // (text inputs, textareas, contenteditable). Toggles, checkboxes,
    // buttons, sliders etc. do NOT count — otherwise clicking the Enable
    // toggle parks focus on the checkbox and Esc would mysteriously
    // do nothing until the user clicks elsewhere.
    useEffect(() => {
        if (!isOpen) return;

        const TEXT_INPUT_TYPES = new Set([
            'text', 'search', 'email', 'url', 'tel', 'password', 'number',
        ]);
        const isTextEntry = (el: EventTarget | null): boolean => {
            const node = el as HTMLElement | null;
            if (!node) return false;
            if (node.isContentEditable) return true;
            const tag = node.tagName;
            if (tag === 'TEXTAREA') return true;
            if (tag === 'INPUT') {
                const type = ((node as HTMLInputElement).type || 'text').toLowerCase();
                return TEXT_INPUT_TYPES.has(type);
            }
            return false;
        };

        const handler = (e: KeyboardEvent) => {
            const meta = e.metaKey || e.ctrlKey;
            if (meta && (e.key === 's' || e.key === 'S')) {
                e.preventDefault();
                if (!isSaving) onSave();
                return;
            }
            if (e.key === 'Escape') {
                if (isTextEntry(e.target)) return;
                e.preventDefault();
                if (!isSaving) onReset();
            }
        };
        window.addEventListener('keydown', handler);
        return () => window.removeEventListener('keydown', handler);
    }, [isOpen, isSaving, onSave, onReset]);

    return (
        <AnimatePresence>
            {isOpen && (
                <motion.div
                    initial={{ y: 80, opacity: 0, x: '-50%' }}
                    animate={{ y: 0, opacity: 1, x: '-50%' }}
                    exit={{ y: 80, opacity: 0, x: '-50%' }}
                    transition={{ type: 'spring', stiffness: 360, damping: 28 }}
                    style={{
                        left:
                            sidebarOffset !== '0px'
                                ? `calc(50% + ${sidebarOffset} / 2)`
                                : '50%',
                    }}
                    className={cn(
                        'fixed z-[100]',
                        'bottom-4 sm:bottom-6 lg:bottom-8',
                        'pb-[env(safe-area-inset-bottom)]',
                        'w-[calc(100%-2rem)] sm:w-auto sm:max-w-[640px]',
                    )}
                    role="alertdialog"
                    aria-live="polite"
                    aria-label="Unsaved changes"
                >
                    <motion.div
                        // Discord-style shake: when isWarning flips on we
                        // burst a quick left/right wiggle + red glow, then
                        // settle. The `key` change forces motion to replay.
                        key={isWarning ? 'warn' : 'idle'}
                        animate={
                            isWarning
                                ? {
                                    x: [0, -10, 10, -8, 8, -4, 4, 0],
                                    boxShadow: [
                                        '0 12px 40px -8px rgba(0,0,0,0.6)',
                                        '0 0 28px rgba(239,68,68,0.55)',
                                        '0 12px 40px -8px rgba(0,0,0,0.6)',
                                    ],
                                }
                                : { x: 0 }
                        }
                        transition={
                            isWarning
                                ? { duration: 0.55, ease: [0.36, 0.07, 0.19, 0.97] }
                                : { duration: 0.2 }
                        }
                        className={cn(
                            'relative flex flex-col sm:flex-row sm:items-center gap-3 sm:gap-4',
                            'p-2 pl-3.5 sm:pl-4 pr-2',
                            'rounded-2xl sm:rounded-full',
                            'border bg-[#1a1b23]/95 backdrop-blur-xl',
                            'shadow-[0_12px_40px_-8px_rgba(0,0,0,0.6)]',
                            'transition-colors duration-200',
                            isWarning
                                ? 'border-red-500/60 ring-2 ring-red-500/30'
                                : 'border-white/[0.08]',
                        )}
                    >
                        {/* ── Status + message ─────────────────────────────────── */}
                        <div className="flex items-center gap-2.5 py-1 sm:py-0 sm:pr-2 min-w-0">
                            <div
                                className={cn(
                                    'flex-shrink-0 w-7 h-7 rounded-full flex items-center justify-center border',
                                    isWarning
                                        ? 'bg-red-500/[0.12] border-red-500/30'
                                        : 'bg-[#c5f04a]/[0.10] border-[#c5f04a]/[0.18]',
                                )}
                            >
                                <AlertTriangle
                                    className={cn(
                                        'w-3.5 h-3.5',
                                        isWarning
                                            ? 'text-red-400 animate-pulse'
                                            : 'text-[#c5f04a]',
                                    )}
                                />
                            </div>
                            <div className="min-w-0">
                                <span
                                    className={cn(
                                        'block text-[13px] sm:text-[14px] font-semibold tracking-tight truncate',
                                        isWarning ? 'text-red-300' : 'text-white',
                                    )}
                                >
                                    {isWarning
                                        ? 'Save your changes before leaving'
                                        : 'Unsaved changes'}
                                </span>
                                <span className="hidden sm:block text-[11px] text-neutral-500 font-medium">
                                    Press{' '}
                                    <kbd className="px-1 py-px rounded bg-white/[0.05] border border-white/[0.06] font-mono text-[10px] text-neutral-300">
                                        ⌘S
                                    </kbd>{' '}
                                    to save ·{' '}
                                    <kbd className="px-1 py-px rounded bg-white/[0.05] border border-white/[0.06] font-mono text-[10px] text-neutral-300">
                                        Esc
                                    </kbd>{' '}
                                    to reset
                                </span>
                            </div>
                        </div>

                        {/* ── Actions ─────────────────────────────────────────── */}
                        <div className="flex items-center gap-1.5 flex-shrink-0 ml-auto">
                            <button
                                onClick={onReset}
                                disabled={isSaving}
                                aria-label="Reset changes (Escape)"
                                title="Reset changes (Esc)"
                                className={cn(
                                    'inline-flex items-center gap-1.5 px-3 sm:px-3.5 py-2 rounded-full text-[12.5px] font-semibold',
                                    'text-neutral-400 hover:text-white hover:bg-white/[0.05]',
                                    'border border-transparent hover:border-white/[0.06]',
                                    'transition-colors duration-150',
                                    'disabled:opacity-50 disabled:cursor-not-allowed',
                                    'active:scale-[0.97]',
                                )}
                            >
                                <RotateCcw className="w-3.5 h-3.5" />
                                <span>Reset</span>
                            </button>

                            <button
                                onClick={onSave}
                                disabled={isSaving}
                                aria-label="Save changes (Cmd/Ctrl + S)"
                                title="Save (⌘S)"
                                className={cn(
                                    'inline-flex items-center gap-1.5 px-4 sm:px-5 py-2 rounded-full text-[12.5px] font-bold',
                                    'transition-all duration-150 active:scale-[0.97]',
                                    'disabled:opacity-70 disabled:cursor-not-allowed',
                                    isWarning
                                        ? 'bg-red-500 text-white hover:bg-red-400'
                                        : 'bg-[#c5f04a] text-[#0a0b0d] hover:bg-[#d4ff5a] hover:shadow-[0_0_18px_rgba(197,240,74,0.28)]',
                                )}
                            >
                                {isSaving ? (
                                    <>
                                        <Loader2 className="w-3.5 h-3.5 animate-spin" />
                                        <span>Saving</span>
                                    </>
                                ) : (
                                    <>
                                        <Save className="w-3.5 h-3.5" />
                                        <span>Save changes</span>
                                    </>
                                )}
                            </button>
                        </div>
                    </motion.div>
                </motion.div>
            )}
        </AnimatePresence>
    );
};

export default UnsavedChangesBanner;
