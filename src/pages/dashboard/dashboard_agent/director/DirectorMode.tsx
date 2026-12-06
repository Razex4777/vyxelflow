/**
 * DirectorMode — the Director CONFIG tab (swapped in via the header Chat|Director
 * toggle). It is NOT a chat: it only holds the settings — active on/off, the
 * cadence ("run every N hours"), and the review prompt. When the schedule fires
 * (or you hit "Run now"), the review streams inside the NORMAL dashboard agent
 * chat. Same dark-card design language as the dashboard + Knowledge Base tabs.
 * Pro-gated: Starter/Lite see an upgrade hero.
 *
 * Razex Xelite — full-resolution layout, #c5f04a accent, global unsaved-changes banner.
 */

import { useEffect, useMemo, useState, useCallback } from 'react';
import { motion } from 'framer-motion';
import { useNavigate } from 'react-router-dom';
import { ShieldCheck, Lock, Rocket, Loader2, CheckCircle2, Clock, Play, MessageSquare, RotateCcw, Activity, FileText, Download, Trash2, Bell } from 'lucide-react';
import { cn } from '@/utils/cn';
import { useToast } from '@/global/contexts/ToastContext';
import { useUnsavedChanges } from '@/global';
import { DEFAULT_DIRECTOR_PROMPT } from '@/supabase/director';
import { useDirector } from './useDirector';
import { DIRECTOR, PRO_PLANS, timeAgo } from './shared';
import type { DirectorStatus } from './useDirectorStatus';
import { useDirectorReports } from './useDirectorReports';

const ACCENT = '#c5f04a';
// 0.033h ≈ 2 min (temporary testing option). Label logic shows "2m" for sub-hour values.
const INTERVALS = [0.033, 4, 6, 8, 12, 24, 48];
function formatInterval(h: number): string {
  if (h < 1) return `${Math.round(h * 60)}m`;
  return `${h}h`;
}

interface DirectorModeProps {
  pageId: string | null;
  planName: string;
  /** Fired whenever local (unsaved) enabled/interval change — lets the header countdown react live. */
  onPendingChange?: (pending: { enabled: boolean; interval: number } | null) => void;
  /** Live Director status from the parent — drives the status tag + tooltip. */
  directorStatus?: DirectorStatus;
}

export function DirectorMode({ pageId, planName, onPendingChange, directorStatus }: DirectorModeProps) {
  const navigate = useNavigate();
  const { success, error: toastError } = useToast();
  const { setUnsavedChanges, clearAll } = useUnsavedChanges();
  const isPro = PRO_PLANS.has(planName);
  const { settings, saving, kicking, configure, runNow } = useDirector(pageId, isPro);

  // ── Local editable state (mirrors settings, allows batched save) ──
  const baselinePrompt = useMemo(
    () => settings?.system_instruction?.trim() || DEFAULT_DIRECTOR_PROMPT,
    [settings?.page_id, settings?.system_instruction],
  );
  const [prompt, setPrompt] = useState(baselinePrompt);
  const [localEnabled, setLocalEnabled] = useState(settings?.enabled ?? false);
  const [localInterval, setLocalInterval] = useState(settings?.interval_hours ?? 24);

  // Sync local state when settings arrive / change from realtime
  useEffect(() => {
    setPrompt(baselinePrompt);
    setLocalEnabled(settings?.enabled ?? false);
    setLocalInterval(settings?.interval_hours ?? 24);
  }, [baselinePrompt, settings?.enabled, settings?.interval_hours]);

  // ── Dirty tracking across all three controls ──
  const promptDirty = prompt.trim() !== baselinePrompt;
  const enabledDirty = localEnabled !== (settings?.enabled ?? false);
  const intervalDirty = localInterval !== (settings?.interval_hours ?? 24);
  const isDirty = promptDirty || enabledDirty || intervalDirty;

  // ── Save: batch all dirty fields in a single configure() call ──
  const saveAll = useCallback(() => {
    if (!isDirty) return;
    const patch: Record<string, unknown> = {};
    if (promptDirty) patch.system_instruction = prompt.trim() || null;
    if (enabledDirty) patch.enabled = localEnabled;
    if (intervalDirty) patch.interval_hours = localInterval;
    configure(patch as Parameters<typeof configure>[0]);
  }, [isDirty, promptDirty, enabledDirty, intervalDirty, prompt, localEnabled, localInterval, configure]);

  // ── Reset: restore all three to baseline ──
  const resetAll = useCallback(() => {
    setPrompt(baselinePrompt);
    setLocalEnabled(settings?.enabled ?? false);
    setLocalInterval(settings?.interval_hours ?? 24);
  }, [baselinePrompt, settings?.enabled, settings?.interval_hours]);

  // Drive the global unsaved-changes banner (⌘S to save · Esc to reset).
  useEffect(() => {
    if (isDirty) {
      setUnsavedChanges({ isDirty: true, isSaving: saving, onSave: saveAll, onReset: resetAll });
    } else {
      clearAll();
    }
  }, [isDirty, saving, prompt, localEnabled, localInterval, baselinePrompt,
      setUnsavedChanges, clearAll, saveAll, resetAll]);
  useEffect(() => () => clearAll(), [clearAll]);

  // Report pending overrides to parent so the header countdown updates live.
  useEffect(() => {
    if (enabledDirty || intervalDirty) {
      onPendingChange?.({ enabled: localEnabled, interval: localInterval });
    } else {
      onPendingChange?.(null);
    }
  }, [enabledDirty, intervalDirty, localEnabled, localInterval, onPendingChange]);
  useEffect(() => () => onPendingChange?.(null), [onPendingChange]);

  // ── Pro-only reports: only fetch after the Pro gate passes. ──
  // eslint-disable-next-line react-hooks/rules-of-hooks
  const reportsHook = isPro ? useDirectorReports(pageId) : { reports: [], loading: false, deleteReport: async () => {} };
  const reports = reportsHook.reports;
  const reportsLoading = reportsHook.loading;

  if (!isPro) return <UpgradeHero planName={planName} onUpgrade={() => navigate('/dashboard/settings?tab=billing')} />;

  if (!pageId || !settings) {
    return <div className="flex-1 grid place-items-center text-neutral-500"><Loader2 className="w-6 h-6 animate-spin" /></div>;
  }

  const handleRunNow = async () => {
    const ok = await runNow();
    if (ok) success('Review requested — open the Chat tab to watch the Director work');
    else toastError('Could not request a review');
  };

  return (
    <div className="flex-1 overflow-y-auto">
      <div className="w-full p-4 sm:p-6 space-y-4">
        {/* Intro */}
        <div className="flex items-start gap-3">
          <div className="p-2.5 rounded-2xl border shrink-0" style={{ backgroundColor: `${ACCENT}10`, borderColor: `${ACCENT}30` }}>
            <ShieldCheck className="w-5 h-5" style={{ color: ACCENT }} />
          </div>
          <div className="flex-1">
            <div className="flex items-center gap-2 flex-wrap">
              <h2 className="font-orbitron text-sm font-bold uppercase tracking-[0.16em] bg-gradient-to-r from-[#c5f04a] to-[#a3e635] bg-clip-text text-transparent">Director</h2>
              {/* ── Status tag (only when Director is ON) ── */}
              {localEnabled && directorStatus && (
                <span
                  className="group relative inline-flex items-center gap-1.5 px-2 py-0.5 rounded-full text-[10px] font-bold border"
                  style={{
                    backgroundColor: directorStatus.running ? `${ACCENT}15` : `${ACCENT}08`,
                    borderColor: directorStatus.running ? `${ACCENT}40` : `${ACCENT}20`,
                    color: ACCENT,
                  }}
                >
                  {directorStatus.running ? (
                    <><Loader2 className="w-2.5 h-2.5 animate-spin" /> Reviewing…</>
                  ) : (
                    <><span className="w-1.5 h-1.5 rounded-full bg-[#c5f04a] animate-pulse" /> Active · Next {directorStatus.nextRunLabel}</>
                  )}
                  {/* Tooltip */}
                  <span className="kb-tooltip kb-tooltip-bottom">
                    {directorStatus.running
                      ? 'Director is currently reviewing the shift'
                      : `Next review ${directorStatus.nextRunLabel} · Interval every ${formatInterval(settings?.interval_hours ?? localInterval)}`}
                  </span>
                </span>
              )}
            </div>
            <p className="text-[11.5px] text-neutral-500 mt-1 leading-relaxed">
              On your schedule, the Director reviews your agent's shift and repairs what it missed —
              <span className="text-neutral-400"> the review streams right inside your Chat tab.</span>
            </p>
          </div>
        </div>

        {/* Master switch — updates local state, banner handles save */}
        <button
          onClick={() => setLocalEnabled(!localEnabled)}
          disabled={saving}
          className={cn(
            'w-full flex items-center justify-between rounded-2xl border p-4 transition-all cursor-pointer select-none',
            localEnabled ? 'border-[#c5f04a]/25' : 'border-white/[0.07] bg-white/[0.02] hover:bg-white/[0.04]',
            saving && 'opacity-60 cursor-wait',
          )}
          style={localEnabled ? { backgroundColor: `${ACCENT}08` } : undefined}
        >
          <div className="text-left">
            <p className="text-[13px] font-bold text-neutral-100">{localEnabled ? 'Director is ON' : 'Director is off'}</p>
            <p className="text-[10.5px] text-neutral-500 mt-0.5 flex items-center gap-1">
              <Clock className="w-3 h-3" />
              {localEnabled
                ? `Auto-review every ${formatInterval(localInterval)} · last ${timeAgo(settings.last_run_at)}`
                : 'Flip it on to schedule reviews'}
            </p>
          </div>
          <span
            className="relative w-11 h-6 rounded-full transition-colors duration-300 shrink-0"
            style={{ backgroundColor: localEnabled ? ACCENT : 'rgba(255,255,255,0.1)' }}
          >
            <span className={cn('absolute top-0.5 left-0.5 w-5 h-5 rounded-full bg-[#0a0b0d] shadow-md transition-transform duration-300', localEnabled && 'translate-x-5')} />
          </span>
        </button>

        {/* Cadence — updates local state, banner handles save */}
        <div className="rounded-2xl border border-white/[0.07] bg-white/[0.02] p-4">
          <p className="text-[10px] font-bold uppercase tracking-wider text-neutral-500 mb-2.5">Run every</p>
          <div className="flex flex-wrap gap-2">
            {INTERVALS.map((h) => (
              <button
                key={h}
                onClick={() => setLocalInterval(h)}
                disabled={saving}
                className={cn(
                  'px-3.5 py-1.5 rounded-xl text-[12px] font-semibold border transition-all cursor-pointer disabled:opacity-60',
                  localInterval === h
                    ? 'text-[#0a0b0d] border-transparent'
                    : 'border-white/[0.07] bg-white/[0.02] text-neutral-400 hover:bg-white/[0.05]',
                )}
                style={localInterval === h ? { backgroundColor: ACCENT } : undefined}
              >
                {formatInterval(h)}
              </button>
            ))}
          </div>
        </div>

        {/* System instruction — updates local state, banner handles save */}
        <div className="rounded-2xl border border-white/[0.07] bg-white/[0.02] p-4">
          <div className="flex items-center justify-between mb-2.5">
            <p className="text-[10px] font-bold uppercase tracking-wider text-neutral-500 flex items-center gap-1.5">
              <MessageSquare className="w-3.5 h-3.5" /> Review instructions
              {!settings.system_instruction && (
                <span className="text-[9px] font-semibold px-1.5 py-0.5 rounded bg-white/[0.05] text-neutral-500 normal-case tracking-normal">default</span>
              )}
            </p>
            <button
              onClick={() => setPrompt(DEFAULT_DIRECTOR_PROMPT)}
              className="text-[10px] text-neutral-500 hover:text-neutral-300 inline-flex items-center gap-1 cursor-pointer"
            >
              <RotateCcw className="w-3 h-3" /> Reset default
            </button>
          </div>
          <textarea
            value={prompt}
            onChange={(e) => setPrompt(e.target.value)}
            rows={10}
            className="w-full resize-y rounded-xl bg-[#141416] border border-white/[0.07] px-3.5 py-3 text-[12px] text-neutral-200 placeholder:text-neutral-600 outline-none focus:border-[#c5f04a]/30 leading-relaxed min-h-[200px] transition-colors"
          />
          <p className="text-[10px] text-neutral-600 mt-2">
            This is the exact message the Director sends into your chat — the agent runs it with its full toolset.
          </p>
        </div>

        {/* Messenger Notifications — coming soon */}
        <div className="rounded-2xl border border-white/[0.07] bg-white/[0.02] p-4 opacity-70">
          <div className="flex items-center justify-between mb-2">
            <p className="text-[10px] font-bold uppercase tracking-wider text-neutral-500 flex items-center gap-1.5">
              <Bell className="w-3.5 h-3.5" /> Messenger Notifications
            </p>
            <span
              className="px-2 py-0.5 rounded-full text-[9px] font-bold uppercase tracking-wider border"
              style={{ backgroundColor: `${ACCENT}10`, borderColor: `${ACCENT}30`, color: ACCENT }}
            >
              Coming soon
            </span>
          </div>
          <p className="text-[10px] text-neutral-600 leading-relaxed">
            The Director will send you a Facebook Messenger heads-up when it finds issues during a scheduled review and you're away.
          </p>
        </div>

        {/* Reports & History */}
        <div className="rounded-2xl border border-white/[0.07] bg-white/[0.02] p-4">
          <p className="text-[10px] font-bold uppercase tracking-wider text-neutral-500 flex items-center gap-1.5 mb-3">
            <FileText className="w-3.5 h-3.5" /> Reports & History
          </p>
          {reportsLoading ? (
            <div className="flex items-center justify-center py-4">
              <Loader2 className="w-4 h-4 animate-spin text-neutral-600" />
            </div>
          ) : reports.length === 0 ? (
            <p className="text-[10px] text-neutral-600 text-center py-4">
              No reports yet. PDF reports are generated automatically after each scheduled review.
            </p>
          ) : (
            <div className="space-y-2 max-h-[280px] overflow-y-auto scrollbar-thin scrollbar-thumb-white/10">
              {reports.map((report) => (
                <div
                  key={report.id}
                  className="flex items-center gap-3 rounded-xl bg-white/[0.02] border border-white/[0.04] p-2.5 hover:bg-white/[0.04] transition-colors group"
                >
                  <div className="w-8 h-8 rounded-lg bg-[#c5f04a]/10 border border-[#c5f04a]/20 flex items-center justify-center shrink-0">
                    <FileText className="w-3.5 h-3.5" style={{ color: ACCENT }} />
                  </div>
                  <div className="flex-1 min-w-0">
                    <p className="text-[11px] font-semibold text-neutral-200 truncate">{report.title}</p>
                    <p className="text-[9px] text-neutral-600 flex items-center gap-1.5">
                      {timeAgo(report.created_at)}
                      {report.file_size && <span>· {(report.file_size / 1024).toFixed(0)} KB</span>}
                    </p>
                  </div>
                  <a
                    href={report.pdf_url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="flex items-center gap-1 px-2 py-1 rounded-lg bg-[#c5f04a] text-[#0a0b0d] text-[10px] font-bold transition-transform hover:scale-105 shrink-0"
                  >
                    <Download className="w-3 h-3" /> PDF
                  </a>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Run now */}
        <button
          onClick={handleRunNow}
          disabled={kicking}
          className="w-full inline-flex items-center justify-center gap-2 text-[12.5px] font-bold px-4 py-3 rounded-2xl text-[#0a0b0d] transition-all cursor-pointer disabled:opacity-60 disabled:cursor-wait hover:brightness-110"
          style={{ backgroundColor: ACCENT }}
        >
          {kicking ? <><Loader2 className="w-4 h-4 animate-spin" /> Requesting…</> : <><Play className="w-4 h-4" /> Run a review now</>}
        </button>
        <p className="text-center text-[10px] text-neutral-600 -mt-1">
          The review runs in your <span className="text-neutral-400">Chat</span> tab, using the agent's own tools.
        </p>
      </div>
    </div>
  );
}

/** Pro-only gate for Starter/Lite plans. */
function UpgradeHero({ planName, onUpgrade }: { planName: string; onUpgrade: () => void }) {
  return (
    <div className="flex-1 grid place-items-center p-8 text-center overflow-y-auto">
      <motion.div initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} className="max-w-sm space-y-4">
        <div className="relative inline-block">
          <div className="p-5 rounded-3xl border" style={{ backgroundColor: `${ACCENT}08`, borderColor: `${ACCENT}20` }}>
            <ShieldCheck className="w-10 h-10" style={{ color: ACCENT }} />
          </div>
          <div className="absolute -bottom-1.5 -right-1.5 p-1.5 rounded-xl bg-[#131419] border border-white/[0.08]">
            <Lock className="w-3.5 h-3.5 text-neutral-400" />
          </div>
        </div>
        <div>
          <h3 className="font-orbitron text-sm font-bold uppercase tracking-widest text-neutral-100">The Director</h3>
          <p className="text-[11.5px] text-neutral-500 mt-2 leading-relaxed">
            A supervising manager that reviews your agent's shift on your schedule — catching the comment it forgot to moderate,
            the customer it forgot to log, the protocol it should have tuned — and repairs them right inside your chat.
          </p>
        </div>
        <ul className="space-y-2 text-left inline-block">
          {['Reviews every shift against your own rules', 'Fixes what the agent missed, in-chat', 'Runs on your schedule, hands-free'].map((f) => (
            <li key={f} className="flex items-center gap-2 text-[11px] text-neutral-400">
              <CheckCircle2 className="w-3.5 h-3.5 shrink-0" style={{ color: ACCENT }} /> {f}
            </li>
          ))}
        </ul>
        <div>
          <button onClick={onUpgrade}
            className="inline-flex items-center gap-2 text-[12px] font-bold px-5 py-2.5 rounded-xl text-[#0a0b0d] transition-transform hover:scale-[1.03]"
            style={{ background: `linear-gradient(90deg, ${ACCENT}, ${DIRECTOR.indigo})` }}>
            <Rocket className="w-4 h-4" /> Upgrade to Pro
          </button>
          <p className="text-[10px] text-neutral-600 mt-2">You're on {planName}</p>
        </div>
      </motion.div>
    </div>
  );
}
