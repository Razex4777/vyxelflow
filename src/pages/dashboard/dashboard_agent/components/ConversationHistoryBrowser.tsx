/**
 * ConversationHistoryBrowser — Dense, data-rich sidebar panel
 *
 * Replaces the AgentPanel in the right sidebar when the user
 * is on the /dashboard/agent route. Shows:
 * - Compact stats grid (sessions, messages, tools, duration)
 * - Search bar to filter sessions
 * - Date-grouped session list (Today, Yesterday, This Week, Older)
 * - Expandable session cards with full message threads
 */

import { useCallback } from 'react';
import { Search, RefreshCw, History, X, Inbox, ShieldCheck, FileText, Download } from 'lucide-react';
import { cn } from '../../../../utils/cn';
import { usePage } from '../../../../global/contexts/PageContext';
import { useConversationSessions } from '../hooks/useConversationSessions';
import { useDirectorStatus, useDirectorReports } from '../director';
import { HistoryStats } from './HistoryStats';
import { SessionCard } from './SessionCard';

const VYXEL_LOGO_URL = import.meta.env.VITE_LOGO_URL || '/vyxel-logo-transparent.webp';

interface ConversationHistoryBrowserProps {
  onClose: () => void;
}

const ACCENT = '#c5f04a';

function timeAgo(iso: string): string {
  const diff = Date.now() - new Date(iso).getTime();
  const mins = Math.floor(diff / 60000);
  if (mins < 1) return 'just now';
  if (mins < 60) return `${mins}m ago`;
  const hrs = Math.floor(mins / 60);
  if (hrs < 24) return `${hrs}h ago`;
  const days = Math.floor(hrs / 24);
  if (days < 7) return `${days}d ago`;
  return new Date(iso).toLocaleDateString();
}

export const ConversationHistoryBrowser = ({ onClose }: ConversationHistoryBrowserProps) => {
  const { selectedPageId } = usePage();
  const director = useDirectorStatus(selectedPageId);
  const { reports } = useDirectorReports(selectedPageId);
  const {
    groupedSessions,
    stats,
    isLoading,
    error,
    searchQuery,
    setSearchQuery,
    reload,
    sessions,
  } = useConversationSessions();

  /** Dispatch a custom event that AgentMessages listens for to scroll + highlight the target message */
  const handleOpenInChat = useCallback((messageId: string) => {
    window.dispatchEvent(
      new CustomEvent('agent:scroll-to-message', { detail: messageId })
    );
  }, []);

  return (
    <div className="h-full w-full flex flex-col">
      {/* ── Header ── */}
      <div className="h-14 px-4 flex items-center justify-between border-b border-white/[0.08] flex-shrink-0">
        {/* Left: Icon + Title */}
        <div className="flex items-center gap-3 min-w-0">
          <div className="h-9 w-9 rounded-xl bg-indigo-600/15 border border-indigo-500/25 flex items-center justify-center relative overflow-hidden">
            {VYXEL_LOGO_URL ? (
              <img
                src={VYXEL_LOGO_URL}
                alt="Vyxel"
                className="w-5 h-5 object-contain"
                loading="eager"
              />
            ) : (
              <History className="w-4 h-4 text-indigo-400" />
            )}
          </div>
          <div className="min-w-0">
            <div className="text-sm font-semibold text-zinc-100 truncate">
              Conversation History
            </div>
            <div className="text-xs text-zinc-500 truncate">
              {stats.totalSessions} session{stats.totalSessions !== 1 ? 's' : ''} &middot; {stats.totalMessages} messages
            </div>
          </div>
        </div>

        {/* Right: Actions */}
        <div className="flex items-center gap-1">
          {/* Refresh */}
          <button
            type="button"
            onClick={reload}
            disabled={isLoading}
            className={cn(
              'h-8 w-8 rounded-lg flex items-center justify-center',
              'bg-white/[0.04] border border-white/[0.08] text-zinc-400',
              'hover:bg-white/[0.08] hover:text-zinc-200',
              'transition-colors duration-150',
              'disabled:opacity-40 disabled:cursor-not-allowed'
            )}
            aria-label="Refresh history"
          >
            <RefreshCw
              className={cn(
                'w-3.5 h-3.5 pointer-events-none',
                isLoading && 'animate-spin'
              )}
            />
          </button>

          {/* Close */}
          <button
            type="button"
            onClick={onClose}
            className={cn(
              'h-8 w-8 rounded-lg flex items-center justify-center',
              'bg-white/[0.04] border border-white/[0.08] text-zinc-400',
              'hover:bg-white/[0.08] hover:text-zinc-200',
              'transition-colors duration-150'
            )}
            aria-label="Close panel"
          >
            <X className="w-4 h-4 pointer-events-none" />
          </button>
        </div>
      </div>

      {/* ── Director status strip ── */}
      {director.enabled && (
        <div className={cn(
          'mx-3 mt-3 flex items-center gap-2.5 rounded-xl border px-3 py-2',
          director.running ? 'border-[#c5f04a]/25 bg-[#c5f04a]/[0.07]' : 'border-white/[0.07] bg-white/[0.02]',
        )}>
          <span className="relative flex h-2.5 w-2.5 shrink-0">
            {director.running && <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-[#c5f04a] opacity-70" />}
            <span className={cn('relative inline-flex h-2.5 w-2.5 rounded-full', director.running ? 'bg-[#c5f04a]' : 'bg-[#c5f04a]/60')} />
          </span>
          <ShieldCheck className="w-3.5 h-3.5 text-[#c5f04a] shrink-0" />
          <div className="min-w-0">
            <p className="text-[11px] font-semibold text-[#c5f04a] leading-tight">
              {director.running ? 'Director is reviewing & acting…' : 'Director on shift'}
            </p>
            <p className="text-[10px] text-neutral-500 leading-tight">
              {director.running ? 'Watch the review land in this chat' : `Next auto-review ${director.nextRunLabel}`}
            </p>
          </div>
        </div>
      )}

      {/* ── Director Reports (compact) ── */}
      {director.enabled && reports.length > 0 && (
        <div className="mx-3 mt-2">
          <div className="flex items-center gap-1.5 mb-1.5">
            <FileText className="w-3 h-3 text-neutral-500" />
            <span className="text-[10px] font-semibold text-neutral-500 uppercase tracking-wider">Reports</span>
            <span className="text-[9px] text-neutral-600 ml-auto">{reports.length} total</span>
          </div>
          <div className="space-y-1 max-h-[120px] overflow-y-auto scrollbar-thin scrollbar-thumb-white/10">
            {reports.slice(0, 5).map((r) => (
              <div
                key={r.id}
                className="flex items-center gap-2 rounded-lg border border-white/[0.06] bg-white/[0.02] px-2 py-1.5 hover:bg-white/[0.04] transition-colors"
              >
                <div
                  className="w-6 h-6 rounded-md flex items-center justify-center shrink-0"
                  style={{ background: `${ACCENT}10` }}
                >
                  <FileText className="w-3 h-3" style={{ color: ACCENT }} />
                </div>
                <div className="flex-1 min-w-0">
                  <p className="text-[10px] font-medium text-neutral-300 truncate leading-tight">{r.title}</p>
                  <p className="text-[9px] text-neutral-600 leading-tight">{timeAgo(r.created_at)}</p>
                </div>
                <a
                  href={r.pdf_url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="w-6 h-6 rounded-md flex items-center justify-center bg-white/[0.06] hover:bg-white/[0.12] text-neutral-400 hover:text-neutral-100 transition-colors shrink-0"
                  aria-label="Download PDF"
                >
                  <Download className="w-3 h-3" />
                </a>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* ── Stats Grid ── */}
      <div className="pt-3">
        <HistoryStats stats={stats} isLoading={isLoading} />
      </div>

      {/* ── Search Bar ── */}
      <div className="px-3 pb-2">
        <div className="relative">
          <Search className="absolute left-2.5 top-1/2 -translate-y-1/2 w-3.5 h-3.5 text-zinc-500 pointer-events-none" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search conversations..."
            className={cn(
              'w-full h-8 pl-8 pr-3 rounded-lg text-[12px] text-zinc-200',
              'bg-white/[0.04] border border-white/[0.08]',
              'placeholder:text-zinc-600',
              'focus:outline-none focus:border-blue-500/30 focus:bg-white/[0.06]',
              'transition-colors duration-150'
            )}
          />
          {searchQuery && (
            <button
              type="button"
              onClick={() => setSearchQuery('')}
              className="absolute right-2 top-1/2 -translate-y-1/2 text-zinc-500 hover:text-zinc-300"
            >
              <X className="w-3 h-3" />
            </button>
          )}
        </div>
        {searchQuery && (
          <div className="text-[10px] text-zinc-500 mt-1 px-0.5">
            {sessions.length} result{sessions.length !== 1 ? 's' : ''} found
          </div>
        )}
      </div>

      {/* ── Session List ── */}
      <div className="flex-1 overflow-y-auto scrollbar-thin scrollbar-thumb-white/10 px-3 pb-3 space-y-3">
        {/* Error state */}
        {error && (
          <div className="flex flex-col items-center justify-center py-8 text-center">
            <div className="h-10 w-10 rounded-xl bg-red-500/10 border border-red-500/20 flex items-center justify-center mb-3">
              <X className="w-4 h-4 text-red-400" />
            </div>
            <p className="text-xs text-red-400/80">{error}</p>
            <button
              type="button"
              onClick={reload}
              className="mt-2 text-[11px] text-blue-400 hover:text-blue-300 underline underline-offset-2"
            >
              Try again
            </button>
          </div>
        )}

        {/* Loading skeleton */}
        {isLoading && !error && (
          <div className="space-y-2">
            {Array.from({ length: 4 }).map((_, i) => (
              <div
                key={i}
                className="rounded-xl bg-white/[0.03] border border-white/[0.04] p-3 animate-pulse"
              >
                <div className="flex items-start gap-2.5">
                  <div className="h-7 w-7 rounded-lg bg-white/[0.06]" />
                  <div className="flex-1 space-y-2">
                    <div className="h-3 w-3/4 rounded bg-white/[0.06]" />
                    <div className="h-2.5 w-1/2 rounded bg-white/[0.04]" />
                  </div>
                </div>
              </div>
            ))}
          </div>
        )}

        {/* Empty state */}
        {!isLoading && !error && sessions.length === 0 && (
          <div className="flex flex-col items-center justify-center py-12 text-center">
            <div className="h-12 w-12 rounded-2xl bg-white/[0.04] border border-white/[0.06] flex items-center justify-center mb-3">
              <Inbox className="w-5 h-5 text-zinc-600" />
            </div>
            <p className="text-sm text-zinc-400 font-medium">
              {searchQuery ? 'No matching sessions' : 'No conversations yet'}
            </p>
            <p className="text-[11px] text-zinc-600 mt-1 max-w-[200px]">
              {searchQuery
                ? 'No conversations found from this period'
                : 'Start chatting with Vyxel to see your history here'}
            </p>
          </div>
        )}

        {/* Grouped session list */}
        {!isLoading && !error && groupedSessions.map((group) => (
          <div key={group.label}>
            {/* Date group label */}
            <div className="flex items-center gap-2 mb-2">
              <span className="text-[10px] font-semibold text-zinc-500 uppercase tracking-wider">
                {group.label}
              </span>
              <div className="flex-1 h-px bg-white/[0.06]" />
              <span className="text-[10px] text-zinc-600">
                {group.sessions.length}
              </span>
            </div>

            {/* Session cards */}
            <div className="space-y-1.5">
              {group.sessions.map((session) => (
                <SessionCard key={session.id} session={session} onOpenInChat={handleOpenInChat} />
              ))}
            </div>
          </div>
        ))}
      </div>
    </div>
  );
};
