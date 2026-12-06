import { useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import {
    Facebook, Trash2, ExternalLink, Users, Heart,
    MapPin, CheckCircle2, RefreshCw, Tag,
} from 'lucide-react';
import { cn } from '../../../../../utils/cn';
import { Tooltip } from '@/components/ui/Tooltip';
import CrystalLoader from '../../../../../global/components/ui/CrystalLoader';
import { getCloudflareProxiedUrl } from '@/supabase';
import type { ConnectedAccount } from '../Integration/types';

const ACCENT = '#c5f04a';

interface PageCardProps {
  account: ConnectedAccount;
  onDelete: (id: string) => Promise<void>;
  onSync?: (id: string) => Promise<void>;
  syncing?: boolean;
}

const formatCount = (num: number | null | undefined): string => {
  if (!num) return '0';
  if (num >= 1000000) return `${(num / 1000000).toFixed(1)}M`;
  if (num >= 1000) return `${(num / 1000).toFixed(1)}K`;
  return num.toString();
};

export const PageCard = ({ account, onDelete, onSync, syncing }: PageCardProps) => {
  const [showDeleteConfirm, setShowDeleteConfirm] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [imageFailed, setImageFailed] = useState(false);

  const createdDate = new Date(account.created_at).toLocaleDateString('en-US', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  });

  const handleDelete = async () => {
    setDeleting(true);
    try {
      await onDelete(account.id);
      setShowDeleteConfirm(false);
    } catch (err) {
      console.error('[PageCard] Delete failed:', err);
      throw err;
    } finally {
      setDeleting(false);
    }
  };

  return (
    <motion.div
      layout
      initial={{ opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      exit={{ opacity: 0, scale: 0.95 }}
      className={cn(
        'relative rounded-2xl border overflow-hidden transition-colors',
        account.bot_active
          ? 'bg-[#1a1b23] border-white/[0.06]'
          : 'bg-[#1a1b23]/50 border-white/[0.04] opacity-60',
      )}
    >
      {/* ── Header strip ── */}
      <div className="flex items-center justify-between px-4 py-2.5 border-b border-white/[0.04]">
        <div className="flex items-center gap-2 flex-wrap">
          {/* Platform badge */}
          <span className="inline-flex items-center gap-1 text-[9px] font-black uppercase tracking-wider px-1.5 py-0.5 rounded bg-white/[0.06] text-neutral-300">
            <Facebook className="w-2.5 h-2.5" />
            Facebook
          </span>
          {/* Category badge */}
          {account.category && (
            <span className="inline-flex items-center gap-1 text-[9px] font-bold uppercase tracking-wider px-1.5 py-0.5 rounded bg-white/[0.06] text-neutral-300">
              <Tag className="w-2.5 h-2.5" />
              {account.category}
            </span>
          )}
          {/* Active/inactive badge */}
          <span className={cn(
            'inline-flex items-center gap-1 text-[9px] font-black uppercase tracking-wider px-1.5 py-0.5 rounded',
            account.bot_active
              ? 'bg-[#c5f04a]/10 text-[#c5f04a]'
              : 'bg-neutral-500/10 text-neutral-500',
          )}>
            <span className="w-1.5 h-1.5 rounded-full" style={{ backgroundColor: account.bot_active ? ACCENT : '#737373' }} />
            {account.bot_active ? 'Active' : 'Inactive'}
          </span>
          {/* Verified badge */}
          {account.is_verified && (
            <span className="inline-flex items-center gap-1 text-[9px] font-black uppercase tracking-wider px-1.5 py-0.5 rounded bg-[#c5f04a]/10 text-[#c5f04a]">
              <CheckCircle2 className="w-2.5 h-2.5" />
              Verified
            </span>
          )}
        </div>

        {/* Action buttons */}
        <div className="flex items-center gap-1">
          {onSync && (
            <Tooltip text="Sync">
            <button
              onClick={() => onSync(account.id)}
              disabled={syncing}
              className="p-1.5 rounded-lg hover:bg-white/[0.06] text-neutral-400 hover:text-white transition-colors"
            >
              {syncing ? <CrystalLoader size={16} /> : <RefreshCw className="w-3.5 h-3.5" />}
            </button>
            </Tooltip>
          )}
          <Tooltip text="Disconnect">
          <button
            onClick={() => setShowDeleteConfirm(true)}
            className="p-1.5 rounded-lg hover:bg-white/[0.06] text-neutral-400 hover:text-[#f0564a] transition-colors"
          >
            <Trash2 className="w-3.5 h-3.5" />
          </button>
          </Tooltip>
        </div>
      </div>

      {/* ── Content ── */}
      <div className="p-4">
        {/* Profile header */}
        <div className="flex items-center gap-3 mb-3">
          <div className="relative w-11 h-11 rounded-xl overflow-hidden flex-shrink-0 bg-[#202128] border border-white/[0.06]">
            {account.picture_url && !imageFailed ? (
              <img
                src={getCloudflareProxiedUrl(account.picture_url) || ''}
                alt={account.name}
                className="w-full h-full object-cover"
                onError={() => setImageFailed(true)}
              />
            ) : (
              <div className="w-full h-full flex items-center justify-center">
                <Facebook className="w-5 h-5 text-neutral-500" />
              </div>
            )}
          </div>
          <div className="min-w-0 flex-1">
            <h3 className="font-bold text-[14px] text-neutral-100 truncate">{account.name}</h3>
            <p className="text-[10px] font-mono text-neutral-600 truncate">{account.id}</p>
          </div>
        </div>

        {/* About — KB-style accent box */}
        {account.about && (
          <div className="rounded-xl bg-[#c5f04a]/[0.04] border border-[#c5f04a]/10 px-3 py-2 mb-3">
            <p className="text-[12px] text-neutral-300 leading-relaxed line-clamp-2">{account.about}</p>
          </div>
        )}

        {/* Stats */}
        <div className="flex items-center gap-3 mb-3">
          <div className="flex items-center gap-1.5">
            <Users className="w-3.5 h-3.5 text-neutral-500" />
            <span className="text-xs font-bold text-neutral-100">{formatCount(account.followers_count)}</span>
            <span className="text-[10px] text-neutral-600">followers</span>
          </div>
          <div className="w-px h-4 bg-white/[0.08]" />
          <div className="flex items-center gap-1.5">
            <Heart className="w-3.5 h-3.5 text-neutral-500" />
            <span className="text-xs font-bold text-neutral-100">{formatCount(account.secondary_count)}</span>
            <span className="text-[10px] text-neutral-600">{account.secondary_count_label}</span>
          </div>
        </div>

        {/* Location */}
        {account.location_text && (
          <div className="flex items-center gap-1.5 mb-3 text-[11px] text-neutral-500">
            <MapPin className="w-3 h-3" />
            <span className="truncate">{account.location_text}</span>
          </div>
        )}

        {/* Meta footer */}
        <div className="flex items-center gap-3 text-[10px] text-neutral-600 pt-1">
          <span>Since {createdDate}</span>
          <a
            href={account.link || '#'}
            target="_blank"
            rel="noopener noreferrer"
            className="flex items-center gap-1 text-neutral-500 hover:text-[#c5f04a] transition-colors ml-auto"
          >
            View Profile <ExternalLink className="w-2.5 h-2.5" />
          </a>
        </div>
      </div>

      {/* ── Delete confirmation overlay ── */}
      <AnimatePresence>
        {showDeleteConfirm && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="absolute inset-0 z-10 bg-[#1a1b23]/95 backdrop-blur-sm flex items-center justify-center p-6"
          >
            <div className="text-center space-y-3">
              <div className="p-3 rounded-2xl bg-[#f0564a]/10 text-[#f0564a] inline-block">
                <Trash2 className="w-6 h-6" />
              </div>
              <h4 className="text-sm font-bold text-neutral-100">
                Disconnect Facebook Page?
              </h4>
              <p className="text-[11px] text-neutral-500 max-w-xs">
                All data will be permanently deleted: chat history, knowledge base, protocols, Director mode, urgence tickets, bot config, voice personas, and analytics.
              </p>
              <div className="flex items-center gap-2 justify-center pt-1">
                <button
                  onClick={() => setShowDeleteConfirm(false)}
                  className="text-[12px] font-semibold text-neutral-400 hover:text-white px-3 py-2 rounded-xl hover:bg-white/[0.05] transition-colors"
                >
                  Cancel
                </button>
                <button
                  onClick={handleDelete}
                  disabled={deleting}
                  className="inline-flex items-center gap-1.5 text-[12px] font-bold px-3.5 py-2 rounded-xl bg-[#f0564a] text-white hover:bg-[#f0564a]/90 transition-colors disabled:opacity-40"
                >
                  <Trash2 className="w-3.5 h-3.5" /> {deleting ? 'Disconnecting...' : 'Disconnect'}
                </button>
              </div>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </motion.div>
  );
};
