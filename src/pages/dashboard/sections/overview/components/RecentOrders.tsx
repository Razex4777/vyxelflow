import { useState } from 'react';
import { motion } from 'framer-motion';
import { useNavigate } from 'react-router-dom';
import { ExternalLink, Bot, PowerOff, Users, MessageSquare } from 'lucide-react';
import { Card } from '../../../../../global/components/ui';
import { useConnectedPages, type ConnectedPage } from './useConnectedPages';

/* ─── Animation ─────────────────────────────────────────── */

const rowVariants = {
  hidden: { opacity: 0, x: -12 },
  show: (i: number) => ({
    opacity: 1, x: 0,
    transition: { delay: 0.06 * i, duration: 0.4, ease: [0.25, 0.46, 0.45, 0.94] },
  }),
};

/* ─── Skeleton ──────────────────────────────────────────── */

const RowSkeleton = () => (
  <div className="grid grid-cols-12 gap-3 items-center px-3 py-3 animate-pulse">
    <div className="col-span-5 sm:col-span-4 flex items-center gap-3">
      <div className="w-9 h-9 rounded-full bg-white/[0.06] flex-shrink-0" />
      <div className="space-y-1.5 min-w-0">
        <div className="w-28 h-3.5 rounded bg-white/[0.06]" />
        <div className="w-16 h-2.5 rounded bg-white/[0.04]" />
      </div>
    </div>
    <div className="hidden sm:block col-span-2"><div className="w-10 h-3 rounded bg-white/[0.04]" /></div>
    <div className="col-span-3 sm:col-span-2 flex justify-end"><div className="w-12 h-3 rounded bg-white/[0.04]" /></div>
    <div className="hidden sm:block col-span-2 text-right"><div className="w-8 h-3 rounded bg-white/[0.04] ml-auto" /></div>
    <div className="col-span-4 sm:col-span-2 flex justify-end"><div className="w-14 h-6 rounded-lg bg-white/[0.04]" /></div>
  </div>
);

/* ─── Sentiment dot color ───────────────────────────────── */

function sentimentColor(score: number): string {
  if (score >= 60) return '#34d399';
  if (score >= 40) return '#fbbf24';
  return '#f87171';
}

/* ─── Component ─────────────────────────────────────────── */

export const RecentOrders = () => {
  const navigate = useNavigate();
  const { pages, loading } = useConnectedPages();
  const [activeFilter, setActiveFilter] = useState(0);

  const filters = ['All', 'Active', 'Inactive'];
  const filtered = activeFilter === 0
    ? pages
    : activeFilter === 1
      ? pages.filter(p => p.botActive)
      : pages.filter(p => !p.botActive);

  const handleViewAll = () => navigate('/dashboard/integration');
  const handleOpenPage = (_page: ConnectedPage) => navigate('/dashboard/insights/facebook');

  return (
    <Card className="p-5 sm:p-6 bg-[#1a1b23] border-white/[0.04]">
      {/* Header */}
      <div className="flex items-center justify-between mb-5">
        <div className="flex items-center gap-3">
          <h3 className="text-lg font-bold text-white">Connected Pages</h3>
          <span className="px-2.5 py-0.5 rounded-lg text-xs font-semibold bg-white/[0.06] text-neutral-400 border border-white/[0.04]">
            {filtered.length} {filtered.length === 1 ? 'Page' : 'Pages'}
          </span>
        </div>
        <button
          onClick={handleViewAll}
          className="text-sm font-semibold text-neutral-500 hover:text-white transition-colors"
        >
          View All
        </button>
      </div>

      {/* Filter pills */}
      <div className="flex items-center gap-2 mb-5 overflow-x-auto scrollbar-hide">
        {filters.map((filter, i) => (
          <button
            key={filter}
            onClick={() => setActiveFilter(i)}
            aria-pressed={activeFilter === i}
            className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-all whitespace-nowrap ${
              activeFilter === i
                ? 'bg-white/[0.08] text-white border border-white/[0.08]'
                : 'text-neutral-500 hover:text-neutral-300 hover:bg-white/[0.04]'
            }`}
          >
            {filter}
          </button>
        ))}
      </div>

      {/* Table header */}
      <div className="hidden sm:grid grid-cols-12 gap-3 px-3 mb-3">
        <span className="col-span-4 text-[10px] font-semibold text-neutral-600 uppercase tracking-wider">Page</span>
        <span className="col-span-2 text-[10px] font-semibold text-neutral-600 uppercase tracking-wider">Status</span>
        <span className="col-span-2 text-[10px] font-semibold text-neutral-600 uppercase tracking-wider text-right">Messages</span>
        <span className="col-span-2 text-[10px] font-semibold text-neutral-600 uppercase tracking-wider text-right">Users</span>
        <span className="col-span-2 text-[10px] font-semibold text-neutral-600 uppercase tracking-wider text-right">Health</span>
      </div>

      {/* Content */}
      <div className="space-y-1">
        {loading && Array.from({ length: 3 }).map((_, i) => <RowSkeleton key={i} />)}

        {!loading && filtered.length === 0 && (
          <div className="py-10 flex flex-col items-center gap-3">
            <div className="w-12 h-12 rounded-2xl bg-white/[0.04] flex items-center justify-center">
              <PowerOff className="w-5 h-5 text-zinc-600" />
            </div>
            <p className="text-sm text-zinc-500">No pages connected yet</p>
            <button
              onClick={() => navigate('/dashboard/integration')}
              className="text-xs font-semibold text-[#c5f04a] hover:underline"
            >
              Connect a page
            </button>
          </div>
        )}

        {!loading && filtered.map((page, i) => (
          <motion.div
            key={page.pageId}
            custom={i}
            variants={rowVariants}
            initial="hidden"
            animate="show"
            whileHover={{ backgroundColor: 'rgba(255,255,255,0.02)' }}
            className="grid grid-cols-12 gap-3 items-center px-3 py-3 rounded-xl cursor-pointer group transition-colors"
          >
            {/* Page name + avatar */}
            <div className="col-span-5 sm:col-span-4 flex items-center gap-3 min-w-0">
              {page.pictureUrl ? (
                <img
                  src={page.pictureUrl}
                  alt=""
                  className="w-9 h-9 rounded-full flex-shrink-0 object-cover bg-white/[0.04]"
                />
              ) : (
                <div className="w-9 h-9 rounded-full bg-blue-500/10 flex items-center justify-center flex-shrink-0">
                  <span className="text-xs font-bold text-blue-400">
                    {page.pageName.charAt(0).toUpperCase()}
                  </span>
                </div>
              )}
              <div className="min-w-0">
                <h4 className="text-sm font-semibold text-white truncate">{page.pageName}</h4>
                <span className="text-[10px] text-neutral-500 font-medium">{page.category ?? page.platform}</span>
              </div>
            </div>

            {/* Status */}
            <div className="hidden sm:flex col-span-2 items-center gap-1.5">
              {page.botActive ? (
                <>
                  <Bot className="w-3.5 h-3.5 text-emerald-400" />
                  <span className="text-[11px] font-semibold text-emerald-400">Active</span>
                </>
              ) : (
                <>
                  <PowerOff className="w-3.5 h-3.5 text-zinc-600" />
                  <span className="text-[11px] font-semibold text-zinc-600">Off</span>
                </>
              )}
            </div>

            {/* AI Messages */}
            <div className="col-span-3 sm:col-span-2 flex items-center justify-end gap-1.5">
              <MessageSquare className="w-3 h-3 text-zinc-600" />
              <span className="text-sm font-semibold text-neutral-300">
                {page.totalAiMessages.toLocaleString()}
              </span>
            </div>

            {/* Unique users */}
            <div className="hidden sm:flex col-span-2 items-center justify-end gap-1.5">
              <Users className="w-3 h-3 text-zinc-600" />
              <span className="text-sm font-semibold text-neutral-300">
                {page.uniqueUsers.toLocaleString()}
              </span>
            </div>

            {/* Sentiment health + action */}
            <div className="col-span-4 sm:col-span-2 flex items-center justify-end gap-2">
              <div className="flex items-center gap-1.5">
                <div
                  className="w-2 h-2 rounded-full flex-shrink-0"
                  style={{ backgroundColor: sentimentColor(page.sentimentScore) }}
                />
                <span className="text-xs font-semibold text-neutral-400">
                  {page.sentimentScore}%
                </span>
              </div>
              <button
                onClick={() => handleOpenPage(page)}
                aria-label={`Open ${page.pageName} details`}
                className="p-1.5 rounded-lg text-neutral-500 bg-white/[0.04] hover:bg-white/[0.08] hover:text-white transition-all sm:opacity-0 sm:group-hover:opacity-100"
              >
                <ExternalLink className="w-3.5 h-3.5" />
              </button>
            </div>
          </motion.div>
        ))}
      </div>
    </Card>
  );
};
