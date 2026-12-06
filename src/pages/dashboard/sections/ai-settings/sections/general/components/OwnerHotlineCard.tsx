/**
 * General · Owner Hotline (Ask-Owner via Messenger)
 * ─────────────────────────────────────────────────────────────────────────
 * The owner links his PERSONAL Messenger to this page with a one-time pairing
 * code: generate the code here → send it to your own page from your personal
 * account → the webhook verifies it and stores your PSID. Once linked, ask-owner
 * escalations DM you directly and you can answer them right from Messenger
 * (the AI recognizes you as the owner and saves answers to the brain).
 *
 * Storage: profiles.owner_channels (jsonb) — facebook now, instagram/whatsapp soon.
 * Razex Xelite — mirrors AskOwnerCard aesthetic (#c5f04a).
 */

import { useCallback, useEffect, useRef, useState } from 'react';
import { MessageCircle, Link2, Unlink, Copy, Check, Loader2, Sparkles } from 'lucide-react';
import { Card, CardContent } from '@/global/components/ui';
import { cn } from '@/utils/cn';
import { supabase } from '@/supabase/core/client';
import { usePage } from '@/global/contexts/PageContext';
import type { OwnerChannels } from '@/supabase/types';

const ACCENT = '#c5f04a';
const CODE_TTL_MINUTES = 15;

function generatePairingCode(): string {
    const alphabet = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789'; // no O/0/I/L/1 confusion
    let code = '';
    for (let i = 0; i < 6; i++) code += alphabet[Math.floor(Math.random() * alphabet.length)];
    return `VYX-${code}`;
}

export const OwnerHotlineCard = () => {
    const { selectedPageId, selectedPage } = usePage();
    const [userId, setUserId] = useState<string | null>(null);
    const [channels, setChannels] = useState<OwnerChannels | null>(null);
    const [loading, setLoading] = useState(true);
    const [saving, setSaving] = useState(false);
    const [profileUrl, setProfileUrl] = useState('');
    const [copied, setCopied] = useState(false);
    const pollRef = useRef<ReturnType<typeof setInterval> | null>(null);

    const fb = channels?.facebook || null;
    const link = selectedPageId ? fb?.pages?.[selectedPageId] : undefined;
    const pending = fb?.pending_code && fb.pending_code.page_id === selectedPageId
        && new Date(fb.pending_code.expires_at).getTime() > Date.now()
        ? fb.pending_code : null;

    // ── Load profile channels ──
    const load = useCallback(async () => {
        const { data: auth } = await supabase.auth.getUser();
        const uid = auth.user?.id || null;
        setUserId(uid);
        if (!uid) { setLoading(false); return; }
        const { data } = await supabase.from('profiles').select('owner_channels').eq('id', uid).maybeSingle();
        const ch = ((data as any)?.owner_channels as OwnerChannels) || null;
        setChannels(ch);
        setProfileUrl(ch?.facebook?.profile_url || '');
        setLoading(false);
    }, []);

    useEffect(() => { load(); }, [load]);

    // ── While a pairing code is active, poll for link completion ──
    useEffect(() => {
        if (!pending || !userId) return;
        pollRef.current = setInterval(async () => {
            const { data } = await supabase.from('profiles').select('owner_channels').eq('id', userId).maybeSingle();
            const ch = ((data as any)?.owner_channels as OwnerChannels) || null;
            if (ch) setChannels(ch);
        }, 4000);
        return () => { if (pollRef.current) clearInterval(pollRef.current); };
    }, [pending?.code, userId]);

    // ── Writers ──
    // Updater-based: refetch the LATEST row before merging so a concurrent
    // webhook write (pairing completion links the PSID) is never clobbered
    // by stale local state. Failures are surfaced, not swallowed.
    const [writeError, setWriteError] = useState<string | null>(null);
    const writeChannels = useCallback(async (mutate: (fresh: OwnerChannels | null) => OwnerChannels) => {
        if (!userId) return;
        setSaving(true);
        setWriteError(null);
        // Abort if the pre-merge read fails — merging onto a null `fresh` would
        // build a partial owner_channels and wipe linked pages / pending_code.
        const { data, error: readError } = await supabase.from('profiles').select('owner_channels').eq('id', userId).maybeSingle();
        if (readError) {
            console.error('[OwnerHotline] Refetch before save failed:', readError.message);
            setWriteError('Couldn\'t load your latest settings — try again.');
            setSaving(false);
            return;
        }
        const fresh = ((data as any)?.owner_channels as OwnerChannels) || null;
        const next = mutate(fresh);
        // Same strict-generic bypass the shared profiles service uses (src/supabase/profiles.ts)
        const { error } = await supabase.from('profiles')
            // @ts-ignore: bypass strict generic check
            .update({ owner_channels: next } as any)
            .eq('id', userId);
        if (error) {
            console.error('[OwnerHotline] Save failed:', error.message);
            setWriteError('Save failed — check your connection and try again.');
        } else {
            setChannels(next);
        }
        setSaving(false);
    }, [userId]);

    const saveProfileUrl = () => writeChannels(fresh => ({
        ...(fresh || {}),
        facebook: { ...(fresh?.facebook || {}), profile_url: profileUrl.trim() || null },
    }));

    const startPairing = () => {
        if (!selectedPageId) return;
        writeChannels(fresh => ({
            ...(fresh || {}),
            facebook: {
                ...(fresh?.facebook || {}),
                pending_code: {
                    code: generatePairingCode(),
                    page_id: selectedPageId,
                    expires_at: new Date(Date.now() + CODE_TTL_MINUTES * 60_000).toISOString(),
                },
            },
        }));
    };

    const cancelPairing = () => writeChannels(fresh => ({
        ...(fresh || {}),
        facebook: { ...(fresh?.facebook || {}), pending_code: null },
    }));

    const unlinkPage = () => {
        if (!selectedPageId) return;
        writeChannels(fresh => {
            const pages = { ...(fresh?.facebook?.pages || {}) };
            delete pages[selectedPageId];
            return { ...(fresh || {}), facebook: { ...(fresh?.facebook || {}), pages } };
        });
    };

    const copyCode = async () => {
        if (!pending) return;
        try {
            await navigator.clipboard.writeText(pending.code);
            setCopied(true);
            setTimeout(() => setCopied(false), 1500);
        } catch { /* clipboard blocked */ }
    };

    const urlDirty = (profileUrl.trim() || null) !== (fb?.profile_url || null);

    return (
        <Card className="border bg-[#1a1b23] border-white/[0.06]">
            <CardContent className="p-6 space-y-5">
                {/* Header */}
                <div className="flex items-center justify-between gap-4 flex-wrap">
                    <div className="flex items-center gap-3">
                        <div className="p-2.5 rounded-xl bg-[#c5f04a]/10 text-[#c5f04a]"><MessageCircle className="w-5 h-5" /></div>
                        <div>
                            <h3 className="text-sm font-semibold text-neutral-100">Owner Hotline</h3>
                            <p className="text-[11px] text-neutral-500">Get AI questions on your personal Messenger — and answer them right there. Your AI knows it's you.</p>
                        </div>
                    </div>
                    {/* Channel chips */}
                    <div className="flex items-center gap-1.5">
                        <span className="text-[9px] font-black uppercase tracking-wider px-2 py-1 rounded-md bg-[#c5f04a]/10 text-[#c5f04a]">Messenger</span>
                        <span className="text-[9px] font-black uppercase tracking-wider px-2 py-1 rounded-md bg-white/[0.05] text-neutral-600">Instagram · Soon</span>
                        <span className="text-[9px] font-black uppercase tracking-wider px-2 py-1 rounded-md bg-white/[0.05] text-neutral-600">WhatsApp · Soon</span>
                    </div>
                </div>

                {loading ? (
                    <div className="flex items-center gap-2 text-neutral-500 text-xs py-4"><Loader2 className="w-3.5 h-3.5 animate-spin" /> Loading…</div>
                ) : (
                    <>
                        {/* FB profile link (reference) */}
                        <div className="space-y-1.5">
                            <span className="text-[10px] font-black text-neutral-500 uppercase tracking-widest">Your Facebook profile</span>
                            <div className="flex gap-2">
                                <input
                                    type="url"
                                    value={profileUrl}
                                    onChange={(e) => setProfileUrl(e.target.value)}
                                    placeholder="https://facebook.com/your.profile"
                                    className="flex-1 rounded-lg bg-black/40 border border-white/[0.07] px-3 py-2 text-[12px] text-neutral-100 placeholder:text-neutral-600 focus:outline-none focus:border-[#c5f04a]/40 transition-colors"
                                />
                                <button
                                    type="button"
                                    onClick={saveProfileUrl}
                                    disabled={!urlDirty || saving}
                                    className={cn(
                                        'text-[11px] font-bold px-3 rounded-lg transition-all',
                                        urlDirty ? 'text-[#0a0b0d]' : 'bg-white/[0.05] text-neutral-500 cursor-default',
                                    )}
                                    style={urlDirty ? { backgroundColor: ACCENT } : undefined}
                                >
                                    {saving ? '…' : urlDirty ? 'Save' : 'Saved'}
                                </button>
                            </div>
                        </div>

                        {/* ── Pairing / linked state for the SELECTED page ── */}
                        {link ? (
                            <div className="flex items-center justify-between gap-3 p-3.5 rounded-xl bg-[#c5f04a]/[0.06] border border-[#c5f04a]/15">
                                <div className="flex items-center gap-2.5 min-w-0">
                                    <div className="w-8 h-8 rounded-full grid place-items-center bg-[#c5f04a]/15 shrink-0"><Check className="w-4 h-4" style={{ color: ACCENT }} /></div>
                                    <div className="min-w-0">
                                        <p className="text-[12px] font-bold text-neutral-100 truncate">Messenger linked for {selectedPage?.page_name || 'this page'}</p>
                                        <p className="text-[10px] text-neutral-500">AI questions land in your DMs · linked {new Date(link.linked_at).toLocaleDateString()}</p>
                                    </div>
                                </div>
                                <button
                                    type="button"
                                    onClick={unlinkPage}
                                    className="inline-flex items-center gap-1 text-[10px] font-bold text-neutral-500 hover:text-[#f0564a] px-2 py-1 rounded-lg hover:bg-[#f0564a]/10 transition-colors shrink-0"
                                >
                                    <Unlink className="w-3 h-3" /> Unlink
                                </button>
                            </div>
                        ) : pending ? (
                            <div className="p-4 rounded-xl bg-black/30 border border-[#c5f04a]/20 space-y-3">
                                <div className="flex items-center gap-2 text-[11px] text-neutral-400">
                                    <Loader2 className="w-3.5 h-3.5 animate-spin" style={{ color: ACCENT }} />
                                    Open Messenger with your <span className="font-bold text-neutral-200">personal account</span> and send this code to <span className="font-bold text-neutral-200">{selectedPage?.page_name || 'your page'}</span>:
                                </div>
                                <div className="flex items-center gap-2">
                                    <code className="text-lg font-black tracking-[0.25em] px-4 py-2 rounded-lg bg-black/50 border border-white/[0.08]" style={{ color: ACCENT }}>
                                        {pending.code}
                                    </code>
                                    <button
                                        type="button"
                                        onClick={copyCode}
                                        className="p-2 rounded-lg bg-white/[0.05] text-neutral-400 hover:text-white hover:bg-white/[0.1] transition-colors"
                                        aria-label="Copy pairing code"
                                    >
                                        {copied ? <Check className="w-4 h-4" style={{ color: ACCENT }} /> : <Copy className="w-4 h-4" />}
                                    </button>
                                    <button type="button" onClick={cancelPairing} className="text-[10px] font-bold text-neutral-500 hover:text-neutral-300 ml-auto transition-colors">
                                        Cancel
                                    </button>
                                </div>
                                <p className="text-[10px] text-neutral-600">Expires in {CODE_TTL_MINUTES} min · this card updates automatically the moment your code lands.</p>
                            </div>
                        ) : (
                            <button
                                type="button"
                                onClick={startPairing}
                                disabled={!selectedPageId || saving}
                                className="w-full flex items-center justify-center gap-2 p-3.5 rounded-xl border border-dashed border-white/[0.12] text-[12px] font-bold text-neutral-300 hover:border-[#c5f04a]/40 hover:text-[#c5f04a] hover:bg-[#c5f04a]/[0.04] transition-all"
                            >
                                <Link2 className="w-4 h-4" />
                                Link my Messenger to {selectedPage?.page_name || 'this page'}
                            </button>
                        )}

                        {writeError && (
                            <p className="text-[11px] font-semibold text-[#f0564a]" role="alert">{writeError}</p>
                        )}

                        <div className="flex items-start gap-1.5 text-[10px] text-neutral-600 leading-relaxed">
                            <Sparkles className="w-3 h-3 mt-0.5 shrink-0" style={{ color: ACCENT }} />
                            Once linked: escalations ping you in Messenger, you reply naturally ("our starter pack is $49… save it to the brain"), and the AI delivers the answer to the customer + learns it — same as the dashboard, zero clicks.
                        </div>
                    </>
                )}
            </CardContent>
        </Card>
    );
};
