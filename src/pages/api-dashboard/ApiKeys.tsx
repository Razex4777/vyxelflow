/**
 * API Keys Page — Generate, list, and delete API keys
 * =====================================================
 * Full CRUD for API keys with copy-to-clipboard, view/reveal, and hard delete.
 * Modern card-based design with glassmorphism accents.
 * Delete uses a blocking popup modal for confirmation.
 * FK constraints cascade — deleting a key removes its usage logs/daily data.
 */

import { useState, useEffect, useCallback } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import {
  Key, Plus, Copy, CheckCircle2, Trash2,
  RefreshCw, Shield, Clock, Hash, Zap, X, Calendar,
  AlertTriangle, Info, Loader2
} from 'lucide-react';
import { cn } from '../../utils/cn';
import { supabase } from '../../supabase';
import { useApiKeys, type ApiKey } from './hooks';

/* ─── Animation Variants ─── */

const fadeUp = {
  initial: { opacity: 0, y: 12 },
  animate: { opacity: 1, y: 0, transition: { duration: 0.4 } },
};

const cardVariant = {
  initial: { opacity: 0, y: 16, scale: 0.98 },
  animate: { opacity: 1, y: 0, scale: 1, transition: { duration: 0.35, ease: [0.16, 1, 0.3, 1] } },
  exit: { opacity: 0, scale: 0.96, y: -8, transition: { duration: 0.2 } },
};

const overlayVariant = {
  initial: { opacity: 0 },
  animate: { opacity: 1, transition: { duration: 0.2 } },
  exit: { opacity: 0, transition: { duration: 0.15 } },
};

const modalVariant = {
  initial: { opacity: 0, scale: 0.92, y: 20 },
  animate: { opacity: 1, scale: 1, y: 0, transition: { duration: 0.25, ease: [0.16, 1, 0.3, 1] } },
  exit: { opacity: 0, scale: 0.92, y: 20, transition: { duration: 0.15 } },
};

/* ─── Constants ─── */

const EXPIRATION_OPTIONS = [
  { label: 'Never', value: null },
  { label: '7 days', value: 7 },
  { label: '30 days', value: 30 },
  { label: '90 days', value: 90 },
  { label: '1 year', value: 365 },
];

/* ─── Main Component ─── */

const ApiKeys = () => {
  const { keys, loading, refetch } = useApiKeys();
  const [creating, setCreating] = useState(false);
  const [newKeyName, setNewKeyName] = useState('');
  const [newKeyExpiration, setNewKeyExpiration] = useState<number | null>(null);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [copyToast, setCopyToast] = useState<string | null>(null);
  const [newlyCreatedKey, setNewlyCreatedKey] = useState<string | null>(null);
  const [deleteModal, setDeleteModal] = useState<ApiKey | null>(null);
  const [deleting, setDeleting] = useState(false);
  const [deleteError, setDeleteError] = useState<string | null>(null);

  // Lock the ACTUAL scroll container when delete modal is open
  // The layout wraps content in a div with `overflow-y-auto`, not body
  useEffect(() => {
    if (!deleteModal) return;
    // Find the nearest scrollable parent (the layout content wrapper)
    const scrollParent = document.querySelector('main .scrollbar-custom') as HTMLElement | null;
    if (scrollParent) {
      scrollParent.style.overflow = 'hidden';
    }
    // Also lock body as a fallback
    document.body.style.overflow = 'hidden';

    return () => {
      if (scrollParent) scrollParent.style.overflow = '';
      document.body.style.overflow = '';
    };
  }, [deleteModal]);

  const activeKeys = keys;

  /* ─── Create Key ─── */
  const handleCreate = useCallback(async () => {
    if (!newKeyName.trim()) return;
    setCreating(true);

    try {
      const { data: { user } } = await supabase.auth.getUser();
      if (!user) return;

      const rawKey = `vx_live_${crypto.randomUUID().replace(/-/g, '').slice(0, 32)}`;
      const prefix = rawKey.slice(0, 12);

      const encoder = new TextEncoder();
      const hashBuffer = await crypto.subtle.digest('SHA-256', encoder.encode(rawKey));
      const hashArray = Array.from(new Uint8Array(hashBuffer));
      const hashHex = hashArray.map(b => b.toString(16).padStart(2, '0')).join('');

      const expiresAt = newKeyExpiration
        ? new Date(Date.now() + newKeyExpiration * 24 * 60 * 60 * 1000).toISOString()
        : null;

      const { error } = await (supabase as any).from('api_keys').insert({
        user_id: user.id,
        key_hash: hashHex,
        key_prefix: prefix,
        name: newKeyName.trim(),
        permissions: ['chat.completions', 'responses', 'models'],
        expires_at: expiresAt,
      });

      if (!error) {
        setNewlyCreatedKey(rawKey);
        setNewKeyName('');
        setNewKeyExpiration(null);
        refetch();
      }
    } catch (err) {
      console.error('[ApiKeys] Create failed:', err);
    } finally {
      setCreating(false);
    }
  }, [newKeyName, newKeyExpiration, refetch]);

  /* ─── Delete Key (with cascade — usage logs are auto-removed) ─── */
  const handleDelete = useCallback(async () => {
    if (!deleteModal) return;
    setDeleting(true);
    setDeleteError(null);

    try {
      const { error } = await (supabase as any)
        .from('api_keys')
        .delete()
        .eq('id', deleteModal.id);

      if (error) {
        console.error('[ApiKeys] Delete failed:', error);
        setDeleteError(error.message || 'Failed to delete key. Try again.');
      } else {
        setDeleteModal(null);
        await refetch();
      }
    } catch (err: any) {
      console.error('[ApiKeys] Delete failed:', err);
      setDeleteError(err.message || 'Unexpected error');
    } finally {
      setDeleting(false);
    }
  }, [deleteModal, refetch]);

  /* ─── Copy ─── */
  const handleCopy = useCallback((text: string, id: string, toastMsg?: string) => {
    navigator.clipboard.writeText(text);
    setCopiedId(id);
    if (toastMsg) {
      setCopyToast(toastMsg);
      setTimeout(() => setCopyToast(null), 3500);
    }
    setTimeout(() => setCopiedId(null), 2000);
  }, []);

  /* ─── Formatters ─── */
  const formatDate = (dateStr: string) => {
    return new Date(dateStr).toLocaleDateString('en-US', {
      month: 'short', day: 'numeric', year: 'numeric'
    });
  };

  const formatRelativeDate = (dateStr: string) => {
    const diff = Date.now() - new Date(dateStr).getTime();
    const mins = Math.floor(diff / 60000);
    if (mins < 1) return 'just now';
    if (mins < 60) return `${mins}m ago`;
    const hrs = Math.floor(mins / 60);
    if (hrs < 24) return `${hrs}h ago`;
    const days = Math.floor(hrs / 24);
    if (days < 7) return `${days}d ago`;
    return formatDate(dateStr);
  };

  const isKeyExpired = (expiresAt: string | null) => {
    if (!expiresAt) return false;
    return new Date(expiresAt) < new Date();
  };

  const isKeyExpiringSoon = (expiresAt: string | null) => {
    if (!expiresAt) return false;
    const expDate = new Date(expiresAt);
    const now = new Date();
    if (expDate < now) return false;
    const daysUntil = (expDate.getTime() - now.getTime()) / (1000 * 60 * 60 * 24);
    return daysUntil <= 7;
  };

  const formatExpiration = (expiresAt: string | null) => {
    if (!expiresAt) return 'Never expires';
    const expDate = new Date(expiresAt);
    const now = new Date();
    if (expDate < now) return `Expired ${formatDate(expiresAt)}`;
    const daysUntil = Math.ceil((expDate.getTime() - now.getTime()) / (1000 * 60 * 60 * 24));
    if (daysUntil <= 1) return 'Expires today';
    if (daysUntil <= 7) return `Expires in ${daysUntil} days`;
    return `Expires ${formatDate(expiresAt)}`;
  };

  return (
    <motion.div
      initial="initial"
      animate="animate"
      className="space-y-4 sm:space-y-6 pb-10 relative max-w-4xl mx-auto w-full px-1 sm:px-0"
    >
      {/* ─── Delete Confirmation Modal (Blocking Popup) ─── */}
      <AnimatePresence>
        {deleteModal && (
          <motion.div
            variants={overlayVariant}
            initial="initial"
            animate="animate"
            exit="exit"
            className="fixed inset-0 z-[200] flex items-center justify-center p-4 sm:p-6"
            onClick={() => !deleting && setDeleteModal(null)}
          >
            {/* Backdrop */}
            <div className="absolute inset-0 bg-black/60 backdrop-blur-sm" />

            {/* Modal */}
            <motion.div
              variants={modalVariant}
              onClick={(e) => e.stopPropagation()}
              className="relative w-full max-w-md rounded-2xl border border-red-500/20 bg-[#12131a] shadow-2xl shadow-red-500/10 overflow-hidden"
            >
              {/* Header */}
              <div className="p-5 sm:p-6 pb-0">
                <div className="flex items-start gap-4">
                  <div className="w-12 h-12 rounded-xl bg-red-500/10 border border-red-500/20 flex items-center justify-center shrink-0">
                    <AlertTriangle className="w-6 h-6 text-red-400" />
                  </div>
                  <div className="flex-1 min-w-0">
                    <h3 className="text-lg font-bold text-white">Delete API Key</h3>
                    <p className="text-sm text-zinc-400 mt-1">
                      This action is permanent and cannot be undone.
                    </p>
                  </div>
                  <button
                    onClick={() => !deleting && setDeleteModal(null)}
                    disabled={deleting}
                    className="p-1.5 rounded-lg text-zinc-500 hover:text-white hover:bg-white/[0.06] transition-all shrink-0"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>
              </div>

              {/* Body */}
              <div className="p-5 sm:p-6 space-y-4">
                {/* Key info card */}
                <div className="rounded-xl border border-white/[0.06] bg-white/[0.02] p-4">
                  <div className="flex items-center gap-3">
                    <div className="w-9 h-9 rounded-lg bg-red-500/10 border border-red-500/15 flex items-center justify-center shrink-0">
                      <Key className="w-4 h-4 text-red-400" />
                    </div>
                    <div className="min-w-0 flex-1">
                      <p className="text-sm font-semibold text-white truncate">{deleteModal.name}</p>
                      <code className="text-[11px] font-mono text-zinc-500">{deleteModal.key_prefix}{'•'.repeat(20)}</code>
                    </div>
                  </div>
                </div>

                {/* Warning */}
                <div className="rounded-xl border border-amber-500/15 bg-amber-500/[0.05] p-3.5 flex items-start gap-3">
                  <AlertTriangle className="w-4 h-4 text-amber-400 mt-0.5 shrink-0" />
                  <div className="text-xs text-amber-400/80 space-y-1">
                    <p className="font-semibold text-amber-400">The following data will be permanently deleted:</p>
                    <ul className="list-disc list-inside space-y-0.5 text-amber-400/70">
                      <li>The API key and its authentication hash</li>
                      <li>All usage logs associated with this key</li>
                      <li>All daily usage aggregates for this key</li>
                    </ul>
                    <p className="mt-1.5">Applications using this key will immediately lose access.</p>
                  </div>
                </div>

                {/* Error */}
                {deleteError && (
                  <div className="rounded-xl border border-red-500/20 bg-red-500/[0.08] p-3 flex items-center gap-2.5">
                    <AlertTriangle className="w-4 h-4 text-red-400 shrink-0" />
                    <p className="text-xs text-red-400">{deleteError}</p>
                  </div>
                )}
              </div>

              {/* Footer */}
              <div className="p-5 sm:p-6 pt-0 flex flex-col-reverse sm:flex-row gap-2.5">
                <button
                  onClick={() => !deleting && setDeleteModal(null)}
                  disabled={deleting}
                  className="flex-1 px-4 py-2.5 rounded-xl text-sm font-semibold text-zinc-300 bg-white/[0.04] border border-white/[0.08] hover:bg-white/[0.08] transition-all disabled:opacity-50"
                >
                  Cancel
                </button>
                <button
                  onClick={handleDelete}
                  disabled={deleting}
                  className="flex-1 flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl text-sm font-bold bg-red-500/15 border border-red-500/25 text-red-400 hover:bg-red-500/25 transition-all disabled:opacity-50"
                >
                  {deleting ? (
                    <>
                      <Loader2 className="w-4 h-4 animate-spin" />
                      Deleting...
                    </>
                  ) : (
                    <>
                      <Trash2 className="w-4 h-4" />
                      Delete Permanently
                    </>
                  )}
                </button>
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* ─── Copy Toast ─── */}
      <AnimatePresence>
        {copyToast && (
          <motion.div
            initial={{ opacity: 0, y: -20, scale: 0.95 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: -20, scale: 0.95 }}
            className="fixed top-6 right-6 z-[100] flex items-center gap-2.5 px-4 py-3 rounded-xl bg-[#16171f] border border-white/[0.1] shadow-2xl shadow-black/50 backdrop-blur-xl max-w-sm"
          >
            <Info className="w-4 h-4 text-[#c5f04a] shrink-0" />
            <p className="text-xs text-zinc-300">{copyToast}</p>
          </motion.div>
        )}
      </AnimatePresence>

      {/* ─── Header ─── */}
      <motion.div variants={fadeUp} className="flex items-center justify-between gap-3">
        <div className="min-w-0">
          <h1 className="text-xl sm:text-2xl font-bold text-white tracking-tight">API Keys</h1>
          <p className="text-xs sm:text-sm text-zinc-400 mt-1">Create and manage your API keys. Keep them secret and secure.</p>
        </div>
        <button
          onClick={refetch}
          className="p-2 sm:p-2.5 rounded-xl bg-white/[0.04] border border-white/[0.06] text-zinc-400 hover:text-white hover:bg-white/[0.08] transition-all group shrink-0"
          title="Refresh"
        >
          <RefreshCw className="w-4 h-4 group-hover:rotate-180 transition-transform duration-500" />
        </button>
      </motion.div>

      {/* ─── Newly Created Key Banner ─── */}
      <AnimatePresence>
        {newlyCreatedKey && (
          <motion.div
            initial={{ opacity: 0, y: -10, scale: 0.98 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: -10, scale: 0.98 }}
            className="rounded-xl border border-emerald-500/20 bg-gradient-to-r from-emerald-500/[0.08] to-emerald-500/[0.03] p-4 sm:p-5 relative overflow-hidden"
          >
            <div className="absolute -top-10 -right-10 w-40 h-40 bg-emerald-500/10 rounded-full blur-3xl pointer-events-none" />

            <div className="flex items-start gap-3 relative">
              <div className="w-9 h-9 sm:w-10 sm:h-10 rounded-xl bg-emerald-500/15 border border-emerald-500/20 flex items-center justify-center shrink-0">
                <CheckCircle2 className="w-4 h-4 sm:w-5 sm:h-5 text-emerald-400" />
              </div>
              <div className="flex-1 min-w-0">
                <p className="text-sm font-semibold text-emerald-400 mb-0.5">API Key Created!</p>
                <p className="text-[10px] sm:text-xs text-emerald-400/60 mb-3">
                  Copy this key now — it won't be shown again.
                </p>
                <div className="flex items-center gap-2">
                  <code className="flex-1 text-[11px] sm:text-sm font-mono text-white bg-black/30 px-2.5 sm:px-3 py-2 sm:py-2.5 rounded-lg border border-emerald-500/15 select-all truncate">
                    {newlyCreatedKey}
                  </code>
                  <button
                    onClick={() => handleCopy(newlyCreatedKey, 'new')}
                    className={cn(
                      "p-2 sm:p-2.5 rounded-lg border transition-all shrink-0",
                      copiedId === 'new'
                        ? "bg-emerald-500/20 border-emerald-500/30 text-emerald-400"
                        : "bg-white/[0.04] border-white/10 text-zinc-400 hover:text-white hover:bg-white/[0.08]"
                    )}
                  >
                    {copiedId === 'new' ? <CheckCircle2 className="w-4 h-4" /> : <Copy className="w-4 h-4" />}
                  </button>
                </div>
              </div>
              <button
                onClick={() => setNewlyCreatedKey(null)}
                className="text-emerald-400/40 hover:text-emerald-400 p-1 rounded-lg hover:bg-emerald-500/10 transition-all shrink-0"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* ─── Create New Key ─── */}
      <motion.div variants={fadeUp} className="rounded-xl border border-white/[0.06] bg-gradient-to-br from-white/[0.03] to-transparent p-4 sm:p-5 relative overflow-hidden">
        <div className="absolute -top-16 -left-16 w-32 h-32 bg-[#c5f04a]/5 rounded-full blur-3xl pointer-events-none" />

        <h2 className="text-sm font-semibold text-white mb-3 sm:mb-4 flex items-center gap-2 relative">
          <div className="w-7 h-7 rounded-lg bg-[#c5f04a]/10 flex items-center justify-center">
            <Plus className="w-3.5 h-3.5 text-[#c5f04a]" />
          </div>
          Create New Key
        </h2>

        <div className="space-y-3">
          <input
            type="text"
            value={newKeyName}
            onChange={(e) => setNewKeyName(e.target.value)}
            placeholder="Key name (e.g., My App, Production, Testing...)"
            className="w-full px-3 sm:px-4 py-2.5 rounded-xl bg-white/[0.04] border border-white/[0.08] text-white placeholder:text-zinc-500 text-sm focus:outline-none focus:border-[#c5f04a]/40 focus:ring-1 focus:ring-[#c5f04a]/20 transition-all"
            onKeyDown={(e) => e.key === 'Enter' && handleCreate()}
          />

          <div className="flex flex-wrap gap-1.5 sm:gap-2">
            <span className="text-[10px] sm:text-xs text-zinc-500 flex items-center gap-1.5 py-2">
              <Calendar className="w-3 sm:w-3.5 h-3 sm:h-3.5" />
              Expires:
            </span>
            {EXPIRATION_OPTIONS.map((opt) => (
              <button
                key={opt.label}
                onClick={() => setNewKeyExpiration(opt.value)}
                className={cn(
                  "px-2.5 sm:px-3 py-1.5 rounded-lg text-[10px] sm:text-xs font-medium transition-all",
                  newKeyExpiration === opt.value
                    ? "bg-[#c5f04a]/20 border border-[#c5f04a]/40 text-[#c5f04a]"
                    : "bg-white/[0.04] border border-white/[0.08] text-zinc-400 hover:text-white hover:bg-white/[0.08]"
                )}
              >
                {opt.label}
              </button>
            ))}
          </div>

          <button
            onClick={handleCreate}
            disabled={!newKeyName.trim() || creating}
            className={cn(
              "w-full px-5 py-2.5 rounded-xl text-sm font-bold transition-all duration-200",
              newKeyName.trim()
                ? "bg-[#c5f04a] text-[#0a0b0d] hover:bg-[#d4ff5a] shadow-[0_0_20px_rgba(197,240,74,0.15)]"
                : "bg-white/[0.06] text-zinc-500 cursor-not-allowed"
            )}
          >
            {creating ? (
              <span className="flex items-center justify-center gap-2">
                <Loader2 className="w-4 h-4 animate-spin" />
                Creating...
              </span>
            ) : 'Generate Key'}
          </button>
        </div>
      </motion.div>

      {/* ─── Keys Grid Header ─── */}
      <motion.div variants={fadeUp} className="flex items-center justify-between">
        <h2 className="text-xs sm:text-sm font-semibold text-zinc-400 uppercase tracking-wider flex items-center gap-2">
          <Shield className="w-3.5 h-3.5" />
          Your Keys
          <span className="text-[10px] font-bold bg-white/[0.06] text-zinc-500 px-1.5 py-0.5 rounded-md ml-1">
            {activeKeys.length}
          </span>
        </h2>
      </motion.div>

      {/* ─── Keys List ─── */}
      <div className="space-y-3">
        <AnimatePresence mode="popLayout">
          {activeKeys.length === 0 && !loading && (
            <motion.div
              variants={cardVariant}
              initial="initial"
              animate="animate"
              className="text-center py-12 sm:py-16 rounded-xl border border-dashed border-white/[0.06] bg-white/[0.01]"
            >
              <div className="w-12 h-12 sm:w-14 sm:h-14 rounded-2xl bg-gradient-to-br from-white/[0.04] to-transparent border border-white/[0.06] flex items-center justify-center mx-auto mb-4">
                <Key className="w-5 h-5 sm:w-6 sm:h-6 text-zinc-600" />
              </div>
              <p className="text-sm text-zinc-500 mb-1">No API keys yet</p>
              <p className="text-xs text-zinc-600">Create one above to get started.</p>
            </motion.div>
          )}

          {activeKeys.map((apiKey, idx) => (
            <motion.div
              key={apiKey.id}
              variants={cardVariant}
              initial="initial"
              animate="animate"
              exit="exit"
              layout
              transition={{ delay: idx * 0.04 }}
            >
              <KeyCard
                apiKey={apiKey}
                onDeleteRequest={(key) => { setDeleteError(null); setDeleteModal(key); }}
                onCopy={handleCopy}
                copiedId={copiedId}
                formatDate={formatDate}
                formatRelativeDate={formatRelativeDate}
                isExpired={isKeyExpired(apiKey.expires_at)}
                isExpiringSoon={isKeyExpiringSoon(apiKey.expires_at)}
                formatExpiration={formatExpiration}
              />
            </motion.div>
          ))}
        </AnimatePresence>
      </div>

      {/* ─── Security Footer ─── */}
      <motion.div variants={fadeUp} className="flex items-center gap-2 px-3 sm:px-4 py-2.5 sm:py-3 rounded-xl border border-white/[0.04] bg-white/[0.01]">
        <Shield className="w-3.5 h-3.5 text-zinc-600 shrink-0" />
        <p className="text-[9px] sm:text-[10px] text-zinc-600">
          Keys are hashed using SHA-256 before storage. Keep your raw keys secure — they cannot be retrieved after creation.
        </p>
      </motion.div>
    </motion.div>
  );
};

/* ─── Key Card Component ─── */

interface KeyCardProps {
  apiKey: ApiKey;
  onDeleteRequest: (key: ApiKey) => void;
  onCopy: (text: string, id: string, toastMsg?: string) => void;
  copiedId: string | null;
  formatDate: (d: string) => string;
  formatRelativeDate: (d: string) => string;
  isExpired: boolean;
  isExpiringSoon: boolean;
  formatExpiration: (expiresAt: string | null) => string;
}

function KeyCard({
  apiKey, onDeleteRequest, onCopy, copiedId, formatDate, formatRelativeDate,
  isExpired, isExpiringSoon, formatExpiration
}: KeyCardProps) {
  return (
    <div className={cn(
      "group rounded-xl border bg-gradient-to-br from-white/[0.025] to-transparent transition-all duration-300 overflow-hidden",
      isExpired
        ? "border-red-500/20 opacity-60"
        : isExpiringSoon
          ? "border-amber-500/20"
          : "border-white/[0.06] hover:border-white/[0.10]"
    )}>
      {/* Main Row */}
      <div className="flex items-center gap-3 sm:gap-4 p-3 sm:p-4">
        {/* Icon */}
        <div className="relative shrink-0">
          <div className={cn(
            "w-9 h-9 sm:w-10 sm:h-10 rounded-xl border flex items-center justify-center",
            isExpired
              ? "bg-red-500/10 border-red-500/20"
              : isExpiringSoon
                ? "bg-amber-500/10 border-amber-500/20"
                : "bg-gradient-to-br from-emerald-500/10 to-emerald-500/5 border-emerald-500/15"
          )}>
            {isExpiringSoon && !isExpired
              ? <AlertTriangle className="w-4 h-4 text-amber-400" />
              : <Key className={cn("w-4 h-4", isExpired ? "text-red-400" : "text-emerald-400")} />}
          </div>
          {!isExpired && !isExpiringSoon && (
            <div className="absolute -top-0.5 -right-0.5 w-2.5 h-2.5 rounded-full bg-emerald-400 border-2 border-[#0f1017]">
              <div className="absolute inset-0 rounded-full bg-emerald-400 animate-ping opacity-40" />
            </div>
          )}
        </div>

        {/* Info */}
        <div className="flex-1 min-w-0">
          <div className="flex items-center gap-2 mb-1 sm:mb-1.5 flex-wrap">
            <span className="text-xs sm:text-sm font-bold text-white truncate">{apiKey.name}</span>
            <span className={cn(
              "text-[8px] sm:text-[9px] font-bold uppercase px-1.5 py-0.5 rounded-md border",
              isExpired
                ? "bg-red-500/10 text-red-400 border-red-500/20"
                : isExpiringSoon
                  ? "bg-amber-500/10 text-amber-400 border-amber-500/20"
                  : "bg-emerald-500/10 text-emerald-400 border-emerald-500/15"
            )}>
              {isExpired ? 'Expired' : isExpiringSoon ? 'Expiring Soon' : 'Active'}
            </span>
          </div>

          {/* Key value */}
          <code className="text-[10px] sm:text-xs font-mono text-zinc-400 bg-white/[0.03] px-1.5 sm:px-2 py-0.5 sm:py-1 rounded-md border border-white/[0.04] select-all inline-block max-w-full truncate">
            {apiKey.key_prefix}{'•'.repeat(24)}
          </code>
        </div>

        {/* Actions */}
        <div className="flex items-center gap-1.5 shrink-0">
          {/* Copy Key */}
          <button
            onClick={() => onCopy(apiKey.key_prefix, `copy-${apiKey.id}`, 'Copied key prefix')}
            className={cn(
              "p-1.5 sm:p-2 rounded-lg border transition-all",
              copiedId === `copy-${apiKey.id}`
                ? "bg-emerald-500/20 border-emerald-500/30 text-emerald-400"
                : "bg-white/[0.04] border-white/[0.06] text-zinc-500 hover:text-white hover:bg-white/[0.08]"
            )}
            title="Copy key prefix"
          >
            {copiedId === `copy-${apiKey.id}` ? <CheckCircle2 className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
          </button>

          {/* Delete — opens modal */}
          <button
            onClick={() => onDeleteRequest(apiKey)}
            className="p-1.5 sm:p-2 rounded-lg bg-red-500/[0.06] border border-red-500/10 text-red-400/60 hover:text-red-400 hover:bg-red-500/15 hover:border-red-500/25 transition-all"
            title="Delete key permanently"
          >
            <Trash2 className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>

      {/* Stats Footer — responsive wrap */}
      <div className="flex items-center gap-2 sm:gap-4 px-3 sm:px-4 py-2 sm:py-2.5 border-t border-white/[0.04] bg-white/[0.01] flex-wrap">
        <span className="text-[9px] sm:text-[10px] text-zinc-600 flex items-center gap-1">
          <Clock className="w-2.5 sm:w-3 h-2.5 sm:h-3" />
          {formatDate(apiKey.created_at)}
        </span>
        <span className="text-[9px] sm:text-[10px] text-zinc-700 hidden sm:inline">•</span>
        <span className="text-[9px] sm:text-[10px] text-zinc-600 flex items-center gap-1">
          <Zap className="w-2.5 sm:w-3 h-2.5 sm:h-3" />
          {(apiKey.total_requests ?? 0).toLocaleString()} reqs
        </span>
        {apiKey.last_used_at && (
          <>
            <span className="text-[9px] sm:text-[10px] text-zinc-700 hidden sm:inline">•</span>
            <span className="text-[9px] sm:text-[10px] text-zinc-600">
              {formatRelativeDate(apiKey.last_used_at)}
            </span>
          </>
        )}
        <span className="text-[9px] sm:text-[10px] text-zinc-700 hidden sm:inline">•</span>
        <span className={cn(
          "text-[9px] sm:text-[10px] flex items-center gap-1",
          isExpired ? "text-red-400" : isExpiringSoon ? "text-amber-400" : "text-zinc-600"
        )}>
          <Calendar className="w-2.5 sm:w-3 h-2.5 sm:h-3" />
          {formatExpiration(apiKey.expires_at)}
        </span>
        <span className="text-[9px] sm:text-[10px] text-zinc-700 ml-auto hidden lg:flex items-center gap-1">
          <Hash className="w-2.5 sm:w-3 h-2.5 sm:h-3" />
          {apiKey.key_prefix}
        </span>
      </div>
    </div>
  );
}

export default ApiKeys;
