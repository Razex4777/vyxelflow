import { useState, useEffect, useRef, type ComponentType } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { ChevronDown, X, Check, Copy, Sparkles } from 'lucide-react';

/* ─── Theme tokens — chartreuse stays the hero, purple for skills ─ */

interface ThemeTokens {
  /** Main accent hex used for icons, glows, hover borders */
  accent: string;
  /** Pill background tint on the trigger */
  triggerBg: string;
  /** Trigger border color */
  triggerBorder: string;
  /** Provider mini-badge bg (the all-caps prefix) */
  providerBg: string;
  /** Active row glow shadow */
  glow: string;
}

const THEMES: Record<'emerald' | 'purple', ThemeTokens> = {
  emerald: {
    accent: '#c5f04a',
    triggerBg: 'rgba(197,240,74,0.06)',
    triggerBorder: 'rgba(197,240,74,0.20)',
    providerBg: 'rgba(197,240,74,0.10)',
    glow: '0 0 24px -6px rgba(197,240,74,0.35)',
  },
  purple: {
    accent: '#a78bfa',
    triggerBg: 'rgba(167,139,250,0.06)',
    triggerBorder: 'rgba(167,139,250,0.20)',
    providerBg: 'rgba(167,139,250,0.10)',
    glow: '0 0 24px -6px rgba(167,139,250,0.35)',
  },
};

/* ─── Tool name parser ─────────────────────────────────────────── */

interface ParsedTool {
  /** ALL-CAPS prefix like "GOOGLESHEETS" or null for vyxel_*-style tools */
  provider: string | null;
  /** Action body (e.g. "CREATE_GOOGLE_SHEET1") */
  action: string;
  /** Compact 2-letter initials for the icon tile */
  initials: string;
}

const splitToolName = (name: string): ParsedTool => {
  const idx = name.indexOf('_');
  if (idx <= 0 || idx >= name.length - 1) {
    return {
      provider: null,
      action: name,
      initials: name.slice(0, 2).toUpperCase(),
    };
  }
  const head = name.slice(0, idx);
  // Composio/REST convention: first all-caps token is the provider
  if (head === head.toUpperCase() && head.length >= 3) {
    return {
      provider: head,
      action: name.slice(idx + 1),
      initials: head.slice(0, 2),
    };
  }
  // vyxel_send_message → take "SE" from "send"
  const parts = name.split('_').filter(Boolean);
  const firstWord = parts[1] || parts[0] || name;
  return {
    provider: null,
    action: name,
    initials: firstWord.slice(0, 2).toUpperCase(),
  };
};

/* ─── Component ────────────────────────────────────────────────── */

interface ActionDropdownProps {
  /** Singular noun, e.g. "tool" / "skill" */
  title: string;
  items: string[];
  icon: ComponentType<{ className?: string; style?: React.CSSProperties }>;
  colorTheme: 'emerald' | 'purple';
  /** Where the popup should anchor relative to the trigger */
  align?: 'left' | 'right';
}

export function ActionDropdown({
  title,
  items,
  icon: Icon,
  colorTheme,
  align = 'left',
}: ActionDropdownProps) {
  const [isOpen, setIsOpen] = useState(false);
  const [copied, setCopied] = useState<string | null>(null);
  const [openUpward, setOpenUpward] = useState(false);
  const [maxPopupHeight, setMaxPopupHeight] = useState(320);
  const popupRef = useRef<HTMLDivElement>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);

  const t = THEMES[colorTheme];
  const count = items.length;
  const plural = count !== 1 ? 's' : '';

  // Measure viewport on open to decide direction
  useEffect(() => {
    if (!isOpen || !triggerRef.current) return;
    const rect = triggerRef.current.getBoundingClientRect();
    const spaceBelow = window.innerHeight - rect.bottom;
    const spaceAbove = rect.top;
    const POPUP_MAX = 350;

    const MIN_POPUP_HEIGHT = 120; // sane floor to prevent near-zero/negative values

    if (spaceBelow < POPUP_MAX && spaceAbove > spaceBelow) {
      setOpenUpward(true);
      setMaxPopupHeight(Math.max(MIN_POPUP_HEIGHT, Math.min(spaceAbove - 20, 320)));
    } else {
      setOpenUpward(false);
      setMaxPopupHeight(Math.max(MIN_POPUP_HEIGHT, Math.min(spaceBelow - 20, 320)));
    }
  }, [isOpen]);

  // Close on Escape
  useEffect(() => {
    if (!isOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setIsOpen(false);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [isOpen]);

  // Reset copied flag after 1.5s
  useEffect(() => {
    if (!copied) return;
    const timer = setTimeout(() => setCopied(null), 1500);
    return () => clearTimeout(timer);
  }, [copied]);

  if (count === 0) return null;

  const handleCopy = async (e: React.MouseEvent, name: string) => {
    e.stopPropagation();
    try {
      await navigator.clipboard.writeText(name);
      setCopied(name);
    } catch {
      // Clipboard API can fail in insecure contexts — silent
    }
  };

  return (
    <div className="relative">
      {/* ── Trigger pill ── */}
      <button
        ref={triggerRef}
        type="button"
        onClick={() => setIsOpen((v) => !v)}
        aria-expanded={isOpen}
        className="group/trigger inline-flex items-center gap-2 px-3 py-1.5 rounded-full border text-xs font-semibold transition-all duration-200 hover:scale-[1.03] active:scale-[0.97]"
        style={{
          backgroundColor: t.triggerBg,
          borderColor: t.triggerBorder,
          color: t.accent,
          boxShadow: isOpen ? t.glow : undefined,
        }}
      >
        <span
          className="w-5 h-5 rounded-full flex items-center justify-center transition-transform duration-300"
          style={{
            backgroundColor: t.accent + '22',
            boxShadow: `0 0 0 1px ${t.accent}40`,
          }}
        >
          <Icon className="w-3 h-3" />
        </span>
        <span className="font-bold">
          {count} {title}
          {plural}
        </span>
        <ChevronDown
          className={`w-3.5 h-3.5 transition-transform duration-200 ${isOpen ? 'rotate-180' : ''}`}
        />
      </button>

      {/* ── Popup ── */}
      <AnimatePresence>
        {isOpen && (
          <>
            {/* Outside-click backdrop */}
            <div
              className="fixed inset-0 z-40"
              onClick={() => setIsOpen(false)}
              aria-hidden="true"
            />

            <motion.div
              ref={popupRef}
              initial={{ opacity: 0, y: -8, scale: 0.96 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: -8, scale: 0.96 }}
              transition={{ duration: 0.18, ease: [0.16, 1, 0.3, 1] }}
              className={`absolute z-50 w-[min(360px,calc(100vw-2rem))] ${
                openUpward ? 'bottom-full mb-3 origin-bottom' : 'top-full mt-3 origin-top'
              } ${
                align === 'right' ? 'right-0' : 'left-0'
              }`}
            >
              <div
                className="relative rounded-2xl overflow-hidden border border-white/[0.08] shadow-[0_24px_48px_-12px_rgba(0,0,0,0.6)]"
                style={{
                  background:
                    'linear-gradient(180deg, rgba(26,27,35,0.98) 0%, rgba(15,16,22,0.98) 100%)',
                  backdropFilter: 'blur(24px)',
                }}
              >
                {/* Top edge highlight */}
                <div
                  className="absolute top-0 left-0 w-full h-px pointer-events-none"
                  style={{
                    background: `linear-gradient(90deg, transparent 10%, ${t.accent}40 50%, transparent 90%)`,
                  }}
                />

                {/* Ambient corner glow */}
                <div
                  className="absolute -top-12 right-0 w-40 h-40 pointer-events-none rounded-full blur-3xl opacity-40"
                  style={{ backgroundColor: t.accent + '20' }}
                />

                {/* ── Header ── */}
                <div className="relative flex items-center justify-between gap-3 px-4 py-3.5 border-b border-white/[0.06]">
                  <div className="flex items-center gap-2.5 min-w-0">
                    <div
                      className="w-8 h-8 rounded-xl flex items-center justify-center shrink-0"
                      style={{
                        backgroundColor: t.accent + '14',
                        boxShadow: `0 0 0 1px ${t.accent}30, 0 0 12px -3px ${t.accent}40`,
                      }}
                    >
                      <Icon className="w-4 h-4" style={{ color: t.accent }} />
                    </div>
                    <div className="min-w-0">
                      <div className="text-[10px] font-bold uppercase tracking-widest text-neutral-500 leading-none mb-0.5">
                        Execution Trace
                      </div>
                      <div className="text-sm font-bold text-white capitalize leading-none">
                        {count} {title}
                        {plural} executed
                      </div>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => setIsOpen(false)}
                    className="shrink-0 w-7 h-7 rounded-lg bg-white/[0.04] hover:bg-white/[0.08] border border-white/[0.06] text-neutral-400 hover:text-white transition-colors flex items-center justify-center"
                    aria-label="Close"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                </div>

                {/* ── Rows ── */}
                <div className="relative overflow-y-auto scrollbar-custom p-2 space-y-1.5" style={{ maxHeight: `${maxPopupHeight}px` }}>
                  {items.map((item, idx) => {
                    const { provider, action, initials } = splitToolName(item);
                    const isCopied = copied === item;

                    return (
                      <motion.div
                        key={`${item}-${idx}`}
                        initial={{ opacity: 0, x: -8 }}
                        animate={{ opacity: 1, x: 0 }}
                        transition={{ delay: idx * 0.025, duration: 0.25 }}
                        className="group relative flex items-start gap-3 p-3 rounded-xl bg-white/[0.02] border border-white/[0.04] hover:bg-white/[0.04] hover:border-white/[0.10] transition-colors duration-150"
                      >
                        {/* Icon tile with initials */}
                        <div
                          className="w-9 h-9 shrink-0 rounded-lg flex items-center justify-center font-mono text-[10px] font-black tracking-tight"
                          style={{
                            backgroundColor: t.providerBg,
                            color: t.accent,
                            boxShadow: `inset 0 0 0 1px ${t.accent}30`,
                          }}
                        >
                          {initials}
                        </div>

                        {/* Body */}
                        <div className="flex-1 min-w-0">
                          {provider && (
                            <div className="flex items-center gap-1.5 mb-1">
                              <span
                                className="text-[9px] font-black uppercase tracking-widest leading-none px-1.5 py-0.5 rounded"
                                style={{
                                  backgroundColor: t.providerBg,
                                  color: t.accent,
                                }}
                              >
                                {provider}
                              </span>
                              <span className="text-[9px] font-medium uppercase tracking-widest text-neutral-600 leading-none">
                                #{idx + 1}
                              </span>
                            </div>
                          )}
                          <div
                            className="text-[12px] font-mono font-semibold text-neutral-100 leading-snug"
                            style={{ wordBreak: 'break-word', overflowWrap: 'anywhere' }}
                          >
                            {action}
                          </div>
                          {!provider && (
                            <div className="mt-1 inline-flex items-center gap-1 text-[9px] font-bold uppercase tracking-widest text-neutral-600">
                              <Sparkles className="w-2.5 h-2.5" />
                              Built-in
                            </div>
                          )}
                        </div>

                        {/* Copy button — visible on hover or focus */}
                        <button
                          type="button"
                          onClick={(e) => handleCopy(e, item)}
                          className="group relative shrink-0 w-7 h-7 rounded-lg bg-white/[0.04] hover:bg-white/[0.08] border border-white/[0.06] text-neutral-400 hover:text-white transition-all flex items-center justify-center opacity-0 group-hover:opacity-100 focus-visible:opacity-100"
                          aria-label={isCopied ? 'Copied' : 'Copy tool name'}
                        >
                          {isCopied ? (
                            <Check className="w-3.5 h-3.5" style={{ color: t.accent }} />
                          ) : (
                            <Copy className="w-3.5 h-3.5" />
                          )}
                          <span className="kb-tooltip kb-tooltip-left">{isCopied ? 'Copied!' : 'Copy name'}</span>
                        </button>
                      </motion.div>
                    );
                  })}
                </div>

                {/* ── Footer hint ── */}
                <div className="relative flex items-center justify-between gap-2 px-4 py-2 border-t border-white/[0.06] bg-black/20">
                  <span className="text-[10px] text-neutral-500 font-medium">
                    Hover a row to copy its name
                  </span>
                  <div className="flex items-center gap-1.5">
                    <span
                      className="w-1.5 h-1.5 rounded-full"
                      style={{ backgroundColor: t.accent, boxShadow: `0 0 6px ${t.accent}` }}
                    />
                    <span className="text-[10px] font-bold uppercase tracking-widest text-neutral-500">
                      Live
                    </span>
                  </div>
                </div>
              </div>
            </motion.div>
          </>
        )}
      </AnimatePresence>
    </div>
  );
}
