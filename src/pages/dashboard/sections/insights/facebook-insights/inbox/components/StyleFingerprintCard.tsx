/**
 * StyleFingerprintCard — per-customer Adaptive Voice Persona readout.
 * ─────────────────────────────────────────────────────────────────────────
 * Shows the style fingerprint the AI learned for the selected customer
 * (dialect, formality, energy, …) and the adaptive delivery notes currently
 * layered onto the voice. Renders nothing until the first analysis pass has
 * produced a fingerprint. Live-updates via Supabase realtime.
 */

import { useState, useEffect } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { Fingerprint, ChevronDown, Sparkles } from 'lucide-react';
import { supabase } from '@/supabase';
import { voicePersonasService, type VoicePersona } from '@/supabase/voice_personas';

interface StyleFingerprintCardProps {
    pageId: string | null;
    psid: string;
}

/** Facet chip labels — humanized, compact */
const FACETS: Array<{ key: keyof NonNullable<VoicePersona['fingerprint']>; label: string }> = [
    { key: 'dialect', label: 'Language' },
    { key: 'formality', label: 'Formality' },
    { key: 'energy', label: 'Energy' },
    { key: 'patience', label: 'Patience' },
    { key: 'emoji_usage', label: 'Emoji' },
    { key: 'message_length', label: 'Messages' },
];

function timeAgo(iso: string): string {
    const mins = Math.max(1, Math.round((Date.now() - new Date(iso).getTime()) / 60000));
    if (mins < 60) return `${mins}m ago`;
    const hours = Math.round(mins / 60);
    if (hours < 24) return `${hours}h ago`;
    return `${Math.round(hours / 24)}d ago`;
}

export default function StyleFingerprintCard({ pageId, psid }: StyleFingerprintCardProps) {
    const [persona, setPersona] = useState<VoicePersona | null>(null);
    const [expanded, setExpanded] = useState(false);

    // Fetch on customer change + subscribe to live persona updates
    useEffect(() => {
        if (!pageId || !psid) { setPersona(null); return; }
        // Clear immediately so the previous customer's fingerprint doesn't
        // briefly render while the new one is being fetched.
        setPersona(null);
        let cancelled = false;

        voicePersonasService.getPersona(pageId, psid).then(p => {
            if (!cancelled) setPersona(p);
        });

        const channel = supabase
            .channel(`voice-persona-${pageId}-${psid}`)
            .on(
                'postgres_changes',
                { event: '*', schema: 'public', table: 'voice_personas', filter: `user_sender_id=eq.${psid}` },
                (payload) => {
                    const row = payload.new as VoicePersona | undefined;
                    if (row && row.page_id === pageId) setPersona(row);
                },
            )
            .subscribe();

        return () => {
            cancelled = true;
            supabase.removeChannel(channel);
        };
    }, [pageId, psid]);

    const fp = persona?.fingerprint;
    if (!fp) return null; // Not analyzed yet — stay invisible

    return (
        <div className="mt-3 rounded-xl bg-emerald-500/[0.04] border border-emerald-500/15 overflow-hidden">
            {/* ── Summary row (always visible, toggles detail) ── */}
            <button
                onClick={() => setExpanded(v => !v)}
                aria-expanded={expanded}
                className="w-full flex items-center gap-2.5 px-3.5 py-2.5 text-left hover:bg-emerald-500/[0.04] transition-colors"
            >
                <Fingerprint className="w-4 h-4 text-emerald-400 shrink-0" />
                <span className="text-xs font-semibold text-emerald-300 shrink-0">AI-tuned voice</span>
                <span className="text-xs text-neutral-400 truncate flex-1">{fp.summary}</span>
                <span className="text-[10px] text-neutral-600 shrink-0 hidden sm:inline">
                    {persona ? timeAgo(persona.updated_at) : ''}
                </span>
                <ChevronDown className={`w-3.5 h-3.5 text-neutral-500 shrink-0 transition-transform ${expanded ? 'rotate-180' : ''}`} />
            </button>

            {/* ── Detail: facet chips + adaptive delivery notes ── */}
            <AnimatePresence initial={false}>
                {expanded && (
                    <motion.div
                        initial={{ height: 0, opacity: 0 }}
                        animate={{ height: 'auto', opacity: 1 }}
                        exit={{ height: 0, opacity: 0 }}
                        className="overflow-hidden"
                    >
                        <div className="px-3.5 pb-3 space-y-3">
                            <div className="flex flex-wrap gap-1.5">
                                {FACETS.map(({ key, label }) => (
                                    <span
                                        key={key}
                                        className="inline-flex items-center gap-1.5 px-2 py-1 rounded-lg bg-neutral-900/60 border border-neutral-800 text-[10px]"
                                    >
                                        <span className="text-neutral-500 uppercase tracking-wide font-semibold">{label}</span>
                                        <span className="text-neutral-200 font-medium capitalize">{String(fp[key])}</span>
                                    </span>
                                ))}
                            </div>

                            {persona?.overlay?.director_notes && (
                                <div className="flex gap-2 p-2.5 rounded-lg bg-neutral-950/50 border border-neutral-800/60">
                                    <Sparkles className="w-3.5 h-3.5 text-emerald-400/70 shrink-0 mt-0.5" />
                                    <p className="text-[11px] text-neutral-400 leading-relaxed whitespace-pre-line">
                                        {persona.overlay.director_notes}
                                    </p>
                                </div>
                            )}

                            <p className="text-[10px] text-neutral-600">
                                Learned from {persona?.analyzed_message_count ?? 0} messages · delivery only, brand persona unchanged
                            </p>
                        </div>
                    </motion.div>
                )}
            </AnimatePresence>
        </div>
    );
}
