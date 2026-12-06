import {
  LayoutGrid,
  Facebook,
  type LucideIcon,
  Sliders,
  MessageSquare,
  ShieldCheck,
  ShieldOff,
  Workflow,
  Plug,
  Instagram,
  Eye,
  Eye as EyeIcon,
  Film,
  Inbox,
  Brain,
  BookOpen,
  Mic2,
  AlertTriangle,
  Zap,
  Calendar,
  FolderOpen,
  Settings as SettingsIcon,
  BarChart3,
  Activity,
} from 'lucide-react';
import { AGENT_NAV_ITEM } from '../dashboard_agent/navigation';
import { WhatsAppIcon } from './WhatsAppIcon';

export interface NavItem {
  name: string;
  icon: LucideIcon;
  path: string;
  badge?: string;
  disabled?: boolean;
  /** Match the active route by exact equality instead of prefix (for items whose
   *  path is a prefix of a sibling's, e.g. Insights → Overview vs Live Inbox). */
  end?: boolean;
  children?: NavItem[];
}

export interface NavGroup {
  group: string;
  items: NavItem[];
}

export const NAVIGATION: NavGroup[] = [
  {
    group: "Main",
    items: [
      { name: 'Dashboard', icon: LayoutGrid, path: '/dashboard' },
      {
        name: 'Integrations',
        icon: Plug,
        path: '/dashboard/integration',
        children: [
          { name: 'Facebook', icon: Facebook, path: '/dashboard/integration/facebook' },
          { name: 'Instagram', icon: Instagram, path: '/dashboard/integration/instagram', disabled: true, badge: 'Soon' },
          { name: 'WhatsApp', icon: WhatsAppIcon, path: '/dashboard/integration/whatsapp', disabled: true, badge: 'Soon' },
        ]
      },
      { name: 'Knowledge Base', icon: BookOpen, path: '/dashboard/knowledge' },
    ]
  },
  {
    // Channel is chosen via the Integrations Switcher (AccountPageSwitcher)
    // platform pills (Facebook live; Instagram/WhatsApp "Soon"). The items
    // below are the active channel's views — flat, no per-channel dropdown.
    group: "Insights",
    items: [
      { name: 'Overview', icon: Eye, path: '/dashboard/insights/facebook', end: true },
      { name: 'Live Inbox', icon: Inbox, path: '/dashboard/insights/facebook/inbox' },
      { name: 'Content Analytics', icon: Film, path: '/dashboard/insights/facebook/content-analytics' },
    ]
  },
  {
    group: "System",
    items: [
      { name: 'General', icon: Sliders, path: '/dashboard/general' },
      { name: 'Tools', icon: Workflow, path: '/dashboard/tools', badge: 'New' },
      { name: 'Skills', icon: Brain, path: '/dashboard/skills', badge: 'New' },
      AGENT_NAV_ITEM,
    ]
  }
];

export const PROTOCOLS_NAVIGATION: NavGroup[] = [
  {
    group: "Hub",
    items: [
      { name: 'All Protocols', icon: LayoutGrid, path: '/dashboard/protocols' },
    ]
  },
  {
    group: "Messenger",
    items: [
      { name: 'Urgence', icon: AlertTriangle, path: '/dashboard/protocols/urgence' },
      { name: 'Anti-Spam', icon: ShieldOff, path: '/dashboard/protocols/anti-spam' },
      { name: 'Engagement', icon: Zap, path: '/dashboard/protocols/engagement' },
      { name: 'Voice', icon: Mic2, path: '/dashboard/protocols/voice' },
      { name: 'Anticipatory Soul', icon: EyeIcon, path: '/dashboard/protocols/anticipatory-soul' },
    ]
  },
  {
    group: "Comment Wall",
    items: [
      { name: 'Comment Bridge', icon: MessageSquare, path: '/dashboard/protocols/comment-bridge' },
      { name: 'Comment Moderation', icon: ShieldCheck, path: '/dashboard/protocols/comment-moderation' },
    ]
  },
];

// ─── Studio Mode Navigation ────────────────────────────────────────────
// Content engine for creators / page owners. Currently Facebook-only.
// Razex Xelite — sections live under /dashboard/studio/* and are rendered by
// the Studio hub. The hub mirrors the Protocols hub pattern (URL-driven tabs).
export const STUDIO_NAVIGATION: NavGroup[] = [
  {
    group: "Studio",
    items: [
      { name: 'Overview', icon: BarChart3, path: '/dashboard/studio', badge: 'Soon' },
    ]
  },
  {
    group: "Workspace",
    items: [
      { name: 'Asset Library', icon: FolderOpen, path: '/dashboard/studio/library', badge: 'New' },
      { name: 'Content Calendar', icon: Calendar, path: '/dashboard/studio/calendar', badge: 'New' },
      { name: 'Activity', icon: Activity, path: '/dashboard/studio/activity', badge: 'Live' },
    ]
  },
  {
    group: "Configuration",
    items: [
      { name: 'Settings', icon: SettingsIcon, path: '/dashboard/studio/settings' },
    ]
  },
];
