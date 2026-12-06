import { useState, useEffect, useCallback, useMemo } from 'react';
import { useNavigate } from 'react-router-dom';
import { motion } from 'framer-motion';
import CountUp from 'react-countup';
import {
  Facebook, Instagram,
  Plug, ArrowRight, CheckCircle2, Clock, AlertCircle,
  ExternalLink, Users, Bot, RefreshCw, TrendingUp,
  Blocks, Zap, Activity, Globe, MessageSquare, Heart, Plus
} from 'lucide-react';
import { cn } from '../../../../utils/cn';
import { supabase, getCloudflareProxiedUrl } from '../../../../supabase';
import CrystalLoader from '../../../../global/components/ui/CrystalLoader';
import { WhatsAppIcon } from '../../sidebar/WhatsAppIcon';

/* ─── Constants ────────────────────────────────────────────── */

const ACCENT = '#c5f04a';

type Platform = 'facebook' | 'instagram' | 'whatsapp';
type FilterTab = 'all' | 'active' | 'inactive';

interface UnifiedAccount {
  id: string;
  name: string;
  platform: Platform;
  picture_url: string | null;
  bot_active: boolean;
  category?: string | null;
  followers_count: number;
  created_at: string;
  link?: string | null;
  about?: string | null;
  fan_count?: number;
  talking_about_count?: number;
  were_here_count?: number;
  is_verified?: boolean;
}

interface PlatformConfig {
  key: Platform;
  label: string;
  icon: typeof Facebook;
  route: string;
  available: boolean;
  color: string;
}

const PLATFORMS: PlatformConfig[] = [
  { key: 'facebook', label: 'Facebook', icon: Facebook, route: '/dashboard/integration/facebook', available: true, color: '#c5f04a' },
  { key: 'instagram', label: 'Instagram', icon: Instagram, route: '', available: false, color: '#c5f04a' },
  { key: 'whatsapp', label: 'WhatsApp', icon: WhatsAppIcon, route: '', available: false, color: '#c5f04a' },
];

const formatCount = (n: number | null | undefined): string => {
  if (!n) return '0';
  if (n >= 1_000_000) return `${(n / 1_000_000).toFixed(1)}M`;
  if (n >= 1_000) return `${(n / 1_000).toFixed(1)}K`;
  return n.toString();
};

const timeAgo = (dateStr: string): string => {
  const diff = Date.now() - new Date(dateStr).getTime();
  const days = Math.floor(diff / 86_400_000);
  if (days === 0) return 'Today';
  if (days === 1) return 'Yesterday';
  if (days < 30) return `${days}d ago`;
  if (days < 365) return `${Math.floor(days / 30)}mo ago`;
  return `${Math.floor(days / 365)}y ago`;
};

const TABS: { id: FilterTab; label: string }[] = [
  { id: 'all', label: 'All' },
  { id: 'active', label: 'Active' },
  { id: 'inactive', label: 'Inactive' },
];

/* ─── Component ────────────────────────────────────────────── */

const Integration = () => {
  const navigate = useNavigate();
  const [accounts, setAccounts] = useState<UnifiedAccount[]>([]);
  const [loading, setLoading] = useState(true);
  const [activeTab, setActiveTab] = useState<FilterTab>('all');

  const fetchAllIntegrations = useCallback(async () => {
    try {
      setLoading(true);
      const { data: { user } } = await supabase.auth.getUser();
      if (!user) return;

      const fbResult = await (supabase as any)
        .from('facebook_pages')
        .select('page_id, page_name, picture_url, bot_active, category, followers_count, created_at, link, about, fan_count, talking_about_count, were_here_count, is_verified')
        .eq('user_id', user.id)
        .order('created_at', { ascending: false });

      const fbAccounts: UnifiedAccount[] = (fbResult.data || []).map((p: any) => ({
        id: p.page_id,
        name: p.page_name || 'Unnamed Page',
        platform: 'facebook' as Platform,
        picture_url: p.picture_url,
        bot_active: Boolean(p.bot_active),
        category: p.category,
        followers_count: p.followers_count || 0,
        created_at: p.created_at,
        link: p.link || `https://facebook.com/${p.page_id}`,
        about: p.about,
        fan_count: p.fan_count || 0,
        talking_about_count: p.talking_about_count || 0,
        were_here_count: p.were_here_count || 0,
        is_verified: p.is_verified || false,
      }));

      setAccounts(fbAccounts);
    } catch (err) {
      console.error('[IntegrationHub] Fetch error:', err);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { fetchAllIntegrations(); }, [fetchAllIntegrations]);

  const stats = useMemo(() => {
    return {
      total: accounts.length,
      active: accounts.filter(a => a.bot_active).length,
      inactive: accounts.filter(a => !a.bot_active).length,
      totalFollowers: accounts.reduce((s, a) => s + (a.followers_count || 0), 0),
      totalReach: accounts.reduce((s, a) => s + (a.fan_count || 0), 0),
      verifiedCount: accounts.filter(a => a.is_verified).length,
      facebook: accounts.filter(a => a.platform === 'facebook').length,
      instagram: 0,
      whatsapp: 0,
    };
  }, [accounts]);

  const filteredAccounts = useMemo(() => {
    if (activeTab === 'active') return accounts.filter(a => a.bot_active);
    if (activeTab === 'inactive') return accounts.filter(a => !a.bot_active);
    return accounts;
  }, [accounts, activeTab]);

  const getPlatformConfig = (p: Platform) => PLATFORMS.find(c => c.key === p)!;

  return (
    <motion.div
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      transition={{ duration: 0.3 }}
      className="space-y-5 pb-4 sm:pb-10"
    >
      {/* ── Header ── */}
      <div className="flex items-start justify-between gap-4 mb-2">
        <div className="flex items-center gap-3">
          <div className="p-2.5 rounded-2xl bg-[#c5f04a]/10 text-[#c5f04a] shrink-0">
            <Plug className="w-6 h-6" />
          </div>
          <div>
            <h1 className="text-xl font-bold text-neutral-100">Integrations Hub</h1>
            <p className="text-[12px] text-neutral-500 mt-0.5">
              Connect and manage your platforms for AI automation. Active integrations power your 24/7 AI assistant.
            </p>
          </div>
        </div>
        <div className="flex items-center gap-2 shrink-0">
          {stats.active > 0 && (
            <span className="inline-flex items-center gap-1.5 text-[11px] font-black px-2.5 py-1 rounded-full bg-[#c5f04a]/10 text-[#c5f04a]">
              {stats.active} active
            </span>
          )}
          <button
            onClick={fetchAllIntegrations}
            className="inline-flex items-center gap-1.5 text-[12px] font-semibold px-3 py-2 rounded-xl transition-all text-neutral-300 bg-white/[0.05] border border-white/[0.08] hover:bg-white/[0.08] hover:text-white"
          >
            {loading ? <CrystalLoader size={16} /> : <RefreshCw className="w-4 h-4" />}
            <span className="hidden sm:inline">Refresh</span>
          </button>
        </div>
      </div>

      {/* ── Stats row ── */}
      <div className="flex items-center gap-3 flex-wrap">
        <span className="inline-flex items-center gap-1.5 text-[11px] font-bold px-2.5 py-1 rounded-lg bg-white/[0.04] text-neutral-400 border border-white/[0.05]">
          <Users className="w-3 h-3 text-neutral-500" />
          <CountUp end={stats.totalFollowers} duration={1.5} formattingFn={formatCount} /> followers
        </span>
        <span className="inline-flex items-center gap-1.5 text-[11px] font-bold px-2.5 py-1 rounded-lg bg-white/[0.04] text-neutral-400 border border-white/[0.05]">
          <Heart className="w-3 h-3 text-neutral-500" />
          <CountUp end={stats.totalReach} duration={1.5} formattingFn={formatCount} /> likes
        </span>
        {stats.verifiedCount > 0 && (
          <span className="inline-flex items-center gap-1.5 text-[11px] font-bold px-2.5 py-1 rounded-lg bg-white/[0.04] text-neutral-400 border border-white/[0.05]">
            <CheckCircle2 className="w-3 h-3 text-neutral-500" />
            {stats.verifiedCount} verified
          </span>
        )}
      </div>

      {/* ── Platform Grid ── */}
      <div>
        <div className="flex items-center gap-2 mb-3">
          <Globe className="w-4 h-4 text-neutral-500" />
          <h2 className="text-[13px] font-bold text-neutral-300 uppercase tracking-wider">Available Platforms</h2>
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          {PLATFORMS.map((platform) => {
            const Icon = platform.icon;
            const count = stats[platform.key];
            const isSoon = !platform.available;

            return (
              <button
                key={platform.key}
                onClick={() => platform.available && navigate(platform.route)}
                disabled={isSoon}
                className={cn(
                  'group relative rounded-2xl border p-5 text-left transition-colors',
                  'bg-[#1a1b23] border-white/[0.06]',
                  isSoon ? 'opacity-50 cursor-default' : 'hover:border-white/[0.12] hover:bg-[#1a1b23]'
                )}
              >
                <div className="flex items-center justify-between mb-4">
                  <div
                    className="w-11 h-11 rounded-xl flex items-center justify-center"
                    style={{ backgroundColor: platform.color + '12', boxShadow: `0 0 0 1px ${platform.color}20` }}
                  >
                    <Icon className="w-5 h-5" style={{ color: platform.color }} />
                  </div>
                  {isSoon ? (
                    <span className="text-[9px] font-black uppercase tracking-wider px-1.5 py-0.5 rounded bg-white/[0.06] text-neutral-500">
                      Soon
                    </span>
                  ) : count > 0 ? (
                    <span className="inline-flex items-center gap-1 text-[9px] font-black uppercase tracking-wider px-1.5 py-0.5 rounded bg-[#c5f04a]/10 text-[#c5f04a]">
                      <span className="w-1.5 h-1.5 rounded-full" style={{ backgroundColor: ACCENT }} />
                      {count} live
                    </span>
                  ) : null}
                </div>

                <p className="text-sm font-bold text-neutral-100 mb-0.5">{platform.label}</p>
                <p className="text-2xl font-bold tracking-tight text-neutral-100 mb-3">
                  {isSoon ? '--' : <CountUp end={count} duration={1.2} />}
                </p>

                {platform.available && (
                  <div className="flex items-center gap-1.5 text-[11px] font-semibold text-neutral-400 group-hover:text-[#c5f04a] transition-colors">
                    {count > 0 ? 'Manage' : 'Connect'}
                    <ArrowRight className="w-3.5 h-3.5 transition-transform group-hover:translate-x-0.5" />
                  </div>
                )}
                {isSoon && <p className="text-[11px] text-neutral-600">Coming soon</p>}
              </button>
            );
          })}
        </div>
      </div>

      {/* ── Connected Accounts ── */}
      <div>
        <div className="flex items-center justify-between gap-4 mb-3">
          <div className="flex items-center gap-2">
            <Activity className="w-4 h-4 text-neutral-500" />
            <h2 className="text-[13px] font-bold text-neutral-300 uppercase tracking-wider">Your Accounts</h2>
          </div>
          {accounts.length > 0 && (
            <div className="flex items-center gap-1 p-1 rounded-xl bg-white/[0.03] border border-white/[0.05]">
              {TABS.map(tab => {
                const count = tab.id === 'active' ? stats.active : tab.id === 'inactive' ? stats.inactive : stats.total;
                return (
                  <button
                    key={tab.id}
                    onClick={() => setActiveTab(tab.id)}
                    className={cn(
                      'px-3 py-1.5 rounded-lg text-[12px] font-semibold transition-all flex items-center gap-1.5',
                      activeTab === tab.id ? 'text-[#0a0b0d]' : 'text-neutral-400 hover:text-white',
                    )}
                    style={activeTab === tab.id ? { backgroundColor: ACCENT } : undefined}
                  >
                    {tab.label}
                    <span className={cn(
                      'text-[10px] font-black px-1.5 py-0.5 rounded',
                      activeTab === tab.id ? 'bg-black/20' : 'bg-white/[0.06]',
                    )}>
                      {count}
                    </span>
                  </button>
                );
              })}
            </div>
          )}
        </div>

        {loading ? (
          <div className="flex items-center justify-center py-20">
            <CrystalLoader size={48} />
          </div>
        ) : filteredAccounts.length === 0 ? (
          <EmptyState hasAnyAccounts={accounts.length > 0} activeTab={activeTab} />
        ) : (
          <div className="grid grid-cols-1 lg:grid-cols-2 xl:grid-cols-3 gap-4">
            {filteredAccounts.map((account) => {
              const config = getPlatformConfig(account.platform);
              const Icon = config.icon;
              const proxiedUrl = account.picture_url ? getCloudflareProxiedUrl(account.picture_url) : null;

              return (
                <div
                  key={`${account.platform}-${account.id}`}
                  className="group relative rounded-2xl border bg-[#1a1b23] border-white/[0.06] hover:border-white/[0.12] transition-colors overflow-hidden"
                >
                  {/* Header strip */}
                  <div className="flex items-center justify-between px-4 py-2.5 border-b border-white/[0.04]">
                    <div className="flex items-center gap-2 flex-wrap">
                      {account.category && (
                        <span className="inline-flex items-center gap-1 text-[9px] font-bold uppercase tracking-wider px-1.5 py-0.5 rounded bg-white/[0.06] text-neutral-300">
                          <Tag />
                          {account.category}
                        </span>
                      )}
                      <span className={cn(
                        'inline-flex items-center gap-1 text-[9px] font-black uppercase tracking-wider px-1.5 py-0.5 rounded',
                        account.bot_active ? 'bg-[#c5f04a]/10 text-[#c5f04a]' : 'bg-neutral-500/10 text-neutral-500',
                      )}>
                        <span className="w-1.5 h-1.5 rounded-full" style={{ backgroundColor: account.bot_active ? ACCENT : '#737373' }} />
                        {account.bot_active ? 'Active' : 'Inactive'}
                      </span>
                      {account.is_verified && (
                        <span className="inline-flex items-center gap-1 text-[9px] font-black uppercase tracking-wider px-1.5 py-0.5 rounded bg-[#c5f04a]/10 text-[#c5f04a]">
                          <CheckCircle2 className="w-2.5 h-2.5" />
                          Verified
                        </span>
                      )}
                    </div>
                    <div className="flex items-center gap-1">
                      <button
                        onClick={() => navigate(config.route)}
                        className="group p-1.5 rounded-lg hover:bg-white/[0.06] text-neutral-400 hover:text-white transition-colors relative"
                      >
                        <Bot className="w-3.5 h-3.5" />
                        <span className="kb-tooltip kb-tooltip-bottom">Manage</span>
                      </button>
                      {account.link && (
                        <a
                          href={account.link}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="group p-1.5 rounded-lg hover:bg-white/[0.06] text-neutral-400 hover:text-white transition-colors relative"
                        >
                          <ExternalLink className="w-3.5 h-3.5" />
                          <span className="kb-tooltip kb-tooltip-bottom">Open page</span>
                        </a>
                      )}
                    </div>
                  </div>

                  {/* Content */}
                  <div className="p-4">
                    {/* Avatar + name */}
                    <div className="flex items-center gap-3 mb-3">
                      <div className="relative w-11 h-11 rounded-xl overflow-hidden flex-shrink-0 bg-[#202128] border border-white/[0.06]">
                        {proxiedUrl ? (
                          <img src={proxiedUrl} alt={account.name} className="w-full h-full object-cover" />
                        ) : (
                          <div className="w-full h-full flex items-center justify-center">
                            <Icon className="w-5 h-5" style={{ color: config.color }} />
                          </div>
                        )}
                        <div className={cn(
                          'absolute -bottom-0.5 -right-0.5 w-3.5 h-3.5 rounded-full border-2 border-[#1a1b23]',
                          account.bot_active ? 'bg-[#c5f04a]' : 'bg-neutral-600'
                        )} />
                      </div>
                      <div className="min-w-0 flex-1">
                        <p className="text-[13px] font-bold text-neutral-100 truncate">{account.name}</p>
                        <p className="text-[10px] font-mono text-neutral-600 truncate flex items-center gap-1 mt-0.5">
                          <Icon className="w-2.5 h-2.5" style={{ color: config.color + '80' }} />
                          {account.id}
                        </p>
                      </div>
                    </div>

                    {/* About */}
                    {account.about && (
                      <div className="rounded-xl bg-[#c5f04a]/[0.04] border border-[#c5f04a]/10 px-3 py-2 mb-3">
                        <p className="text-[12px] text-neutral-300 leading-relaxed line-clamp-2">{account.about}</p>
                      </div>
                    )}

                    {/* Stats */}
                    <div className="flex items-center gap-3 text-[11px] text-neutral-500 flex-wrap">
                      <span className="flex items-center gap-1">
                        <Users className="w-3 h-3" />
                        <span className="font-bold text-neutral-200">{formatCount(account.followers_count)}</span>
                        followers
                      </span>
                      <span className="flex items-center gap-1">
                        <Heart className="w-3 h-3" />
                        <span className="font-bold text-neutral-200">{formatCount(account.fan_count)}</span>
                        likes
                      </span>
                      {account.talking_about_count > 0 && (
                        <span className="flex items-center gap-1">
                          <MessageSquare className="w-3 h-3" />
                          <span className="font-bold text-neutral-200">{formatCount(account.talking_about_count)}</span>
                          talking
                        </span>
                      )}
                      {account.were_here_count > 0 && (
                        <span className="flex items-center gap-1">
                          <Globe className="w-3 h-3" />
                          <span className="font-bold text-neutral-200">{formatCount(account.were_here_count)}</span>
                          check-ins
                        </span>
                      )}
                    </div>

                    {/* Meta footer */}
                    <div className="flex items-center gap-3 text-[10px] text-neutral-600 pt-3 mt-2 border-t border-white/[0.04]">
                      <span className="flex items-center gap-1">
                        <Clock className="w-2.5 h-2.5" />
                        {timeAgo(account.created_at)}
                      </span>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </motion.div>
  );
};

/* ─── Tag icon (inline to avoid extra import) ── */
const Tag = ({ className }: { className?: string }) => (
  <svg className={className} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
    <path d="M12.586 2.586A2 2 0 0 0 11.172 2H4a2 2 0 0 0-2 2v7.172a2 2 0 0 0 .586 1.414l8.704 8.704a2.426 2.426 0 0 0 3.42 0l6.58-6.58a2.426 2.426 0 0 0 0-3.42z" />
    <circle cx="7.5" cy="7.5" r="0.5" fill="currentColor" />
  </svg>
);

/* ─── Empty State ── */

interface EmptyStateProps {
  hasAnyAccounts: boolean;
  activeTab: FilterTab;
}

const EmptyState = ({ hasAnyAccounts, activeTab }: EmptyStateProps) => {
  if (hasAnyAccounts) {
    return (
      <div className="rounded-2xl border border-white/[0.06] bg-[#1a1b23] p-8 flex flex-col items-center text-center">
        <AlertCircle className="w-7 h-7 text-neutral-600 mb-3" />
        <p className="text-[13px] font-semibold text-neutral-400">No {activeTab} integrations found</p>
      </div>
    );
  }

  return (
    <div className="rounded-2xl border border-white/[0.06] bg-[#1a1b23] p-8 sm:p-12 flex flex-col items-center text-center">
      <div className="p-2.5 rounded-2xl bg-[#c5f04a]/10 text-[#c5f04a] mb-4">
        <Blocks className="w-7 h-7" />
      </div>
      <h3 className="text-sm font-bold text-neutral-100 mb-2">No Accounts Connected</h3>
      <p className="text-[12px] text-neutral-500 max-w-sm mb-5 leading-relaxed">
        Pick a platform above to get started. Connect your accounts to enable AI-powered automation and customer support.
      </p>
      <button
        onClick={() => {
          const el = document.querySelector('[class*="scrollbar-custom"]');
          if (el) el.scrollTo({ top: 0, behavior: 'smooth' });
        }}
        className="inline-flex items-center gap-1.5 text-[12px] font-bold px-3.5 py-2 rounded-xl transition-all text-[#0a0b0d]"
        style={{ backgroundColor: ACCENT }}
      >
        <Plus className="w-4 h-4" />
        Choose a Platform
      </button>
    </div>
  );
};

export default Integration;
