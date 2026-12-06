/**
 * toolcard-themes.ts — Provider theming constants & icon resolution for ToolCallCard
 *
 * Pure data + small helpers. Zero React deps.
 * Keeps ToolCallCard under the 500-line limit.
 */

import {
  Mail,
  FileText,
  Table2,
  Calendar,
  MessageSquare,
  GitBranch,
  Trello,
  ListTodo,
  Cloud,
  Database,
  Send,
  Phone,
  Video,
  Image,
  Music,
  Globe,
  Search,
  ShoppingCart,
  CreditCard,
  Users,
  Bot,
  Webhook,
  FileSpreadsheet,
  FolderOpen,
  Link,
  Bell,
  Lock,
  Settings,
  type LucideIcon,
} from 'lucide-react';

// ═══════════════════════════════════════════════════════════════
// TYPES
// ═══════════════════════════════════════════════════════════════

export interface ProviderTheme {
  icon: string;
  lucideIcon?: LucideIcon;
  accent: string;
  bg: string;
  glow: string;
  progressTrack: string;
}

interface PublicMcpIconDef {
  icon: LucideIcon;
  accent: string;
  bg: string;
  glow: string;
  progressTrack: string;
}

// ═══════════════════════════════════════════════════════════════
// BRANDED PROVIDER THEMES — logo-based
// ═══════════════════════════════════════════════════════════════

export const PROVIDER_THEMES: Record<string, ProviderTheme> = {
  vyxel:           { icon: '/vyxel-logo-transparent.webp',                                           accent: 'text-cyan-400',    bg: 'bg-cyan-500/15',    glow: 'ring-cyan-500/30',    progressTrack: 'stroke-cyan-400'    },
  firecrawl:       { icon: '/assets/tools/firecrawl-assets/logo-firecrawl.svg',                     accent: 'text-orange-400',  bg: 'bg-orange-500/15',  glow: 'ring-orange-500/30',  progressTrack: 'stroke-orange-400'  },
  brave_search:    { icon: '/assets/tools/brave-search-assets/logo-brave-search.svg',               accent: 'text-cyan-400',    bg: 'bg-cyan-500/15',    glow: 'ring-cyan-500/30',    progressTrack: 'stroke-cyan-400'    },
  shopify:         { icon: '/assets/tools/shopify-assets/logo-shopify.svg',                         accent: 'text-emerald-400', bg: 'bg-emerald-500/15', glow: 'ring-emerald-500/30', progressTrack: 'stroke-emerald-400' },
  stripe:          { icon: '/assets/tools/stripe-assets/logo-stripe.svg',                           accent: 'text-violet-400',  bg: 'bg-violet-500/15',  glow: 'ring-violet-500/30',  progressTrack: 'stroke-violet-400'  },
  paypal:          { icon: '/assets/tools/paypal-assets/logo-paypal.svg',                           accent: 'text-blue-400',    bg: 'bg-blue-500/15',    glow: 'ring-blue-500/30',    progressTrack: 'stroke-blue-400'    },
  twilio:          { icon: '/assets/tools/twilio-assets/logo-twilio.svg',                           accent: 'text-rose-400',    bg: 'bg-rose-500/15',    glow: 'ring-rose-500/30',    progressTrack: 'stroke-rose-400'    },
  google_calendar: { icon: '/assets/tools/google-calendar-assets/logo-google-calendar.svg',         accent: 'text-yellow-400',  bg: 'bg-yellow-500/15',  glow: 'ring-yellow-500/30',  progressTrack: 'stroke-yellow-400'  },
  woocommerce:     { icon: '/assets/tools/woocommerce-assets/logo-woocommerce.svg',                 accent: 'text-indigo-400',  bg: 'bg-indigo-500/15',  glow: 'ring-indigo-500/30',  progressTrack: 'stroke-indigo-400'  },
  knit:            { icon: '/assets/tools/knit-assets/logo-knit.svg',                               accent: 'text-rose-400',    bg: 'bg-rose-500/15',    glow: 'ring-rose-500/30',    progressTrack: 'stroke-rose-400'    },
  zapier:          { icon: '/assets/tools/zapier-assets/logo-zapier.svg',                           accent: 'text-amber-400',   bg: 'bg-amber-500/15',   glow: 'ring-amber-500/30',   progressTrack: 'stroke-amber-400'   },
};

// ═══════════════════════════════════════════════════════════════
// PUBLIC MCP ICON MAPPING — keyword → Lucide icon + color
// ═══════════════════════════════════════════════════════════════

const PUBLIC_MCP_ICONS: Array<{ keywords: string[]; def: PublicMcpIconDef }> = [
  { keywords: ['gmail', 'email', 'mail', 'inbox', 'smtp'],        def: { icon: Mail,            accent: 'text-red-400',     bg: 'bg-red-500/15',     glow: 'ring-red-500/30',     progressTrack: 'stroke-red-400'     } },
  { keywords: ['googledocs', 'google_docs', 'document', 'docs'],  def: { icon: FileText,        accent: 'text-blue-400',    bg: 'bg-blue-500/15',    glow: 'ring-blue-500/30',    progressTrack: 'stroke-blue-400'    } },
  { keywords: ['googlesheets', 'google_sheets', 'spreadsheet'],   def: { icon: FileSpreadsheet, accent: 'text-emerald-400', bg: 'bg-emerald-500/15', glow: 'ring-emerald-500/30', progressTrack: 'stroke-emerald-400' } },
  { keywords: ['googlecalendar', 'calendar', 'event', 'schedule'],def: { icon: Calendar,       accent: 'text-yellow-400',  bg: 'bg-yellow-500/15',  glow: 'ring-yellow-500/30',  progressTrack: 'stroke-yellow-400'  } },
  { keywords: ['googledrive', 'google_drive', 'drive', 'folder'], def: { icon: FolderOpen,      accent: 'text-amber-400',   bg: 'bg-amber-500/15',   glow: 'ring-amber-500/30',   progressTrack: 'stroke-amber-400'   } },
  { keywords: ['slack', 'channel', 'workspace'],                  def: { icon: MessageSquare,   accent: 'text-purple-400',  bg: 'bg-purple-500/15',  glow: 'ring-purple-500/30',  progressTrack: 'stroke-purple-400'  } },
  { keywords: ['github', 'git', 'repo', 'commit', 'pr'],          def: { icon: GitBranch,       accent: 'text-gray-300',    bg: 'bg-gray-500/15',    glow: 'ring-gray-500/30',    progressTrack: 'stroke-gray-300'    } },
  { keywords: ['trello', 'board', 'kanban'],                      def: { icon: Trello,          accent: 'text-blue-400',    bg: 'bg-blue-500/15',    glow: 'ring-blue-500/30',    progressTrack: 'stroke-blue-400'    } },
  { keywords: ['notion', 'todo', 'task', 'note'],                 def: { icon: ListTodo,        accent: 'text-zinc-300',    bg: 'bg-zinc-500/15',    glow: 'ring-zinc-500/30',    progressTrack: 'stroke-zinc-300'    } },
  { keywords: ['webhook', 'hook'],                                def: { icon: Webhook,         accent: 'text-teal-400',    bg: 'bg-teal-500/15',    glow: 'ring-teal-500/30',    progressTrack: 'stroke-teal-400'    } },
  { keywords: ['sms', 'whatsapp', 'telegram', 'message', 'chat'], def: { icon: Send,            accent: 'text-green-400',   bg: 'bg-green-500/15',   glow: 'ring-green-500/30',   progressTrack: 'stroke-green-400'   } },
  { keywords: ['call', 'phone', 'voice', 'dial'],                 def: { icon: Phone,           accent: 'text-sky-400',     bg: 'bg-sky-500/15',     glow: 'ring-sky-500/30',     progressTrack: 'stroke-sky-400'     } },
  { keywords: ['video', 'zoom', 'meet', 'stream'],                def: { icon: Video,           accent: 'text-indigo-400',  bg: 'bg-indigo-500/15',  glow: 'ring-indigo-500/30',  progressTrack: 'stroke-indigo-400'  } },
  { keywords: ['image', 'photo', 'upload', 'media'],              def: { icon: Image,           accent: 'text-pink-400',    bg: 'bg-pink-500/15',    glow: 'ring-pink-500/30',    progressTrack: 'stroke-pink-400'    } },
  { keywords: ['audio', 'music', 'sound', 'spotify'],             def: { icon: Music,           accent: 'text-lime-400',    bg: 'bg-lime-500/15',    glow: 'ring-lime-500/30',    progressTrack: 'stroke-lime-400'    } },
  { keywords: ['search', 'find', 'query', 'lookup'],              def: { icon: Search,          accent: 'text-cyan-400',    bg: 'bg-cyan-500/15',    glow: 'ring-cyan-500/30',    progressTrack: 'stroke-cyan-400'    } },
  { keywords: ['cart', 'shop', 'order', 'product', 'ecommerce'],  def: { icon: ShoppingCart,    accent: 'text-orange-400',  bg: 'bg-orange-500/15',  glow: 'ring-orange-500/30',  progressTrack: 'stroke-orange-400'  } },
  { keywords: ['pay', 'invoice', 'billing', 'charge', 'refund'],  def: { icon: CreditCard,     accent: 'text-violet-400',  bg: 'bg-violet-500/15',  glow: 'ring-violet-500/30',  progressTrack: 'stroke-violet-400'  } },
  { keywords: ['user', 'contact', 'people', 'team', 'member'],    def: { icon: Users,           accent: 'text-fuchsia-400', bg: 'bg-fuchsia-500/15', glow: 'ring-fuchsia-500/30', progressTrack: 'stroke-fuchsia-400' } },
  { keywords: ['ai', 'bot', 'assistant', 'agent', 'llm'],         def: { icon: Bot,             accent: 'text-cyan-300',    bg: 'bg-cyan-500/15',    glow: 'ring-cyan-500/30',    progressTrack: 'stroke-cyan-300'    } },
  { keywords: ['link', 'url', 'web', 'browse', 'scrape'],         def: { icon: Link,            accent: 'text-sky-400',     bg: 'bg-sky-500/15',     glow: 'ring-sky-500/30',     progressTrack: 'stroke-sky-400'     } },
  { keywords: ['notify', 'alert', 'notification', 'remind'],      def: { icon: Bell,            accent: 'text-amber-400',   bg: 'bg-amber-500/15',   glow: 'ring-amber-500/30',   progressTrack: 'stroke-amber-400'   } },
  { keywords: ['auth', 'login', 'password', 'token', 'security'], def: { icon: Lock,            accent: 'text-rose-400',    bg: 'bg-rose-500/15',    glow: 'ring-rose-500/30',    progressTrack: 'stroke-rose-400'    } },
  { keywords: ['config', 'setting', 'preference', 'option'],      def: { icon: Settings,        accent: 'text-zinc-400',    bg: 'bg-zinc-500/15',    glow: 'ring-zinc-500/30',    progressTrack: 'stroke-zinc-400'    } },
  { keywords: ['database', 'db', 'sql', 'supabase', 'postgres'],  def: { icon: Database,        accent: 'text-emerald-400', bg: 'bg-emerald-500/15', glow: 'ring-emerald-500/30', progressTrack: 'stroke-emerald-400' } },
  { keywords: ['cloud', 'aws', 'gcp', 'azure', 'deploy'],         def: { icon: Cloud,           accent: 'text-sky-400',     bg: 'bg-sky-500/15',     glow: 'ring-sky-500/30',     progressTrack: 'stroke-sky-400'     } },
];

// ═══════════════════════════════════════════════════════════════
// RESOLUTION HELPERS
// ═══════════════════════════════════════════════════════════════

const DEFAULT_THEME: ProviderTheme = {
  icon: '/assets/tools/default-assets/logo-default.svg',
  accent: 'text-sky-400', bg: 'bg-sky-500/15', glow: 'ring-sky-500/30', progressTrack: 'stroke-sky-400',
};

/** Resolve a Lucide icon + theme for public MCP tools by scanning keywords */
function resolvePublicMcpIcon(toolName: string): PublicMcpIconDef | null {
  const lower = toolName.toLowerCase();
  for (const entry of PUBLIC_MCP_ICONS) {
    if (entry.keywords.some((kw) => lower.includes(kw))) return entry.def;
  }
  return null;
}

/** Extract branded provider key from tool name (e.g. "shopify_list_orders" → "shopify") */
export function getProviderFromToolName(toolName: string): string {
  const lower = toolName.toLowerCase();
  for (const key of Object.keys(PROVIDER_THEMES)) {
    if (lower.startsWith(key)) return key;
  }
  return 'default';
}

/** Full theme resolution: branded → keyword → fallback */
export function getTheme(toolName: string): ProviderTheme {
  const provider = getProviderFromToolName(toolName);
  if (PROVIDER_THEMES[provider]) return PROVIDER_THEMES[provider];

  const publicIcon = resolvePublicMcpIcon(toolName);
  if (publicIcon) {
    return {
      icon: '',
      lucideIcon: publicIcon.icon,
      accent: publicIcon.accent,
      bg: publicIcon.bg,
      glow: publicIcon.glow,
      progressTrack: publicIcon.progressTrack,
    };
  }

  return { ...DEFAULT_THEME, lucideIcon: Globe };
}

// ═══════════════════════════════════════════════════════════════
// FORMATTING HELPERS
// ═══════════════════════════════════════════════════════════════

export function formatToolName(name: string): string {
  const parts = name.split(/[_-]/);
  const provider = getProviderFromToolName(name);
  const cleanParts = provider !== 'default' && parts[0]?.toLowerCase() === provider
    ? parts.slice(1)
    : parts;
  return cleanParts.map((w) => w.charAt(0).toUpperCase() + w.slice(1)).join(' ') || name;
}

export function formatProviderLabel(name: string): string {
  const provider = getProviderFromToolName(name);
  if (provider === 'default') return '';
  return provider.replace(/_/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase());
}

export function formatDuration(startedAt: number, completedAt?: number): string {
  const end = completedAt || Date.now();
  const ms = end - startedAt;
  if (ms < 1000) return `${ms}ms`;
  return `${(ms / 1000).toFixed(1)}s`;
}

export function formatArgs(args: Record<string, unknown>): string {
  try { return JSON.stringify(args, null, 2); } catch { return String(args); }
}

export function truncateResult(result: string | undefined, limit = 1200): string {
  if (!result) return 'No output';
  if (result.length <= limit) return result;
  return result.substring(0, limit) + '\n… (truncated)';
}
