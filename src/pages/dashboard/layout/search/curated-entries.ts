/**
 * Curated search entries — hand-written SearchItem arrays with rich
 * descriptions and keywords for every important route in the app.
 *
 * These are merged BEFORE the auto-flattened sidebar items in
 * `buildSearchIndex()` so that on path collisions the curated entry
 * (with better copy) wins the dedupe.
 */

import {
  Settings, User, Lock, Bell, CreditCard, ShieldCheck,
  TrendingUp, ShoppingBag, Calendar,
  MessageCircle, Heart, Clock, Mic, Ban,
  Sparkles as SparkleIcon,
  BrainCircuit, Siren, BookOpen, Activity,
  Globe, FlaskConical, KeyRound, BarChart3, Cpu,
} from 'lucide-react';
import type { SearchItem } from './types';

// ─── Protocols ───────────────────────────────────────────────────────
// One entry per protocol overview + one per settings sub-route, so users
// can jump directly to either tab from the search bar.
export const PROTOCOLS: SearchItem[] = [
  // ── Overviews ─────────────────────────────────────────────────────
  {
    id: 'protocol-urgence',
    title: 'Urgence',
    description: 'Smart handover & escalation when AI detects frustration',
    category: 'protocols',
    icon: Clock,
    path: '/dashboard/protocols/urgence',
    keywords: ['urgent', 'priority', 'escalate', 'alert', 'handover', 'human'],
  },
  {
    id: 'protocol-anti-spam',
    title: 'Anti-Spam',
    description: 'Sentiment defense and repetitive-message protection',
    category: 'protocols',
    icon: Ban,
    path: '/dashboard/protocols/anti-spam',
    keywords: ['spam', 'filter', 'block', 'protection', 'rate-limit', 'sentiment'],
  },
  {
    id: 'protocol-engagement',
    title: 'Engagement',
    description: 'Emoji reactions and smart quick replies',
    category: 'protocols',
    icon: Heart,
    path: '/dashboard/protocols/engagement',
    keywords: ['engage', 'interact', 'reaction', 'quick-reply', 'emoji'],
  },
  {
    id: 'protocol-voice',
    title: 'Voice',
    description: 'AI TTS — text, voice, or AI-decided audio replies',
    category: 'protocols',
    icon: Mic,
    path: '/dashboard/protocols/voice',
    keywords: ['voice', 'tts', 'audio', 'speech', 'tone'],
  },
  {
    id: 'protocol-anticipatory-soul',
    title: 'Anticipatory Soul',
    description: 'Smart follow-ups for messages left on seen',
    category: 'protocols',
    icon: SparkleIcon,
    path: '/dashboard/protocols/anticipatory-soul',
    keywords: ['follow-up', 'proactive', 'anticipate', 'seen', 'soul'],
  },
  {
    id: 'protocol-comment-bridge',
    title: 'Comment Bridge',
    description: 'Convert public post comments into private DMs',
    category: 'protocols',
    icon: MessageCircle,
    path: '/dashboard/protocols/comment-bridge',
    keywords: ['comment', 'bridge', 'dm', 'reply', 'sales', 'public', 'private'],
  },
  {
    id: 'protocol-comment-moderation',
    title: 'Comment Moderation',
    description: 'Auto-hide spam, PII, profanity & toxic comments',
    category: 'protocols',
    icon: ShieldCheck,
    path: '/dashboard/protocols/comment-moderation',
    keywords: [
      'comment', 'moderation', 'hide', 'delete', 'spam', 'pii',
      'profanity', 'toxicity', 'ai filter', 'attachment guard', 'gif',
      'sticker', 'image', 'video', 'repeat offender',
    ],
  },

  // ── Settings deep-links — one per protocol ────────────────────────
  {
    id: 'protocol-urgence-settings',
    title: 'Urgence · Settings',
    description: 'Configure handover triggers, auto-reply & notifications',
    category: 'protocols',
    icon: Settings,
    path: '/dashboard/protocols/urgence/settings',
    keywords: ['urgence', 'settings', 'config', 'handover', 'admin', 'auto-reply'],
  },
  {
    id: 'protocol-anti-spam-settings',
    title: 'Anti-Spam · Settings',
    description: 'Tune sensitivity, burst limits & timeout duration',
    category: 'protocols',
    icon: Settings,
    path: '/dashboard/protocols/anti-spam/settings',
    keywords: ['anti-spam', 'settings', 'config', 'burst', 'timeout', 'sensitivity'],
  },
  {
    id: 'protocol-engagement-settings',
    title: 'Engagement · Settings',
    description: 'Reaction probability and quick-reply toggles',
    category: 'protocols',
    icon: Settings,
    path: '/dashboard/protocols/engagement/settings',
    keywords: ['engagement', 'settings', 'config', 'reactions', 'quick-replies'],
  },
  {
    id: 'protocol-voice-settings',
    title: 'Voice · Settings',
    description: 'Voice persona, audio tags & TTS mode',
    category: 'protocols',
    icon: Settings,
    path: '/dashboard/protocols/voice/settings',
    keywords: ['voice', 'settings', 'config', 'tts', 'persona', 'audio'],
  },
  {
    id: 'protocol-anticipatory-soul-settings',
    title: 'Anticipatory Soul · Settings',
    description: 'Follow-up windows, retry caps & message variants',
    category: 'protocols',
    icon: Settings,
    path: '/dashboard/protocols/anticipatory-soul/settings',
    keywords: ['anticipatory soul', 'settings', 'config', 'follow-up', 'retry'],
  },
  {
    id: 'protocol-comment-bridge-settings',
    title: 'Comment Bridge · Settings',
    description: 'Keywords, AI filter, public reply & DM intro',
    category: 'protocols',
    icon: Settings,
    path: '/dashboard/protocols/comment-bridge/settings',
    keywords: ['comment bridge', 'settings', 'config', 'keywords', 'public reply', 'dm'],
  },
  {
    id: 'protocol-comment-moderation-settings',
    title: 'Comment Moderation · Settings',
    description: 'Filters, AI thresholds, attachment guard & repeat-offender ladder',
    category: 'protocols',
    icon: Settings,
    path: '/dashboard/protocols/comment-moderation/settings',
    keywords: [
      'comment moderation', 'settings', 'config', 'pii', 'spam', 'ai filter',
      'gif', 'sticker', 'image', 'video', 'attachment guard', 'ban threshold',
      'repeat offender',
    ],
  },
];

// ─── Skills ──────────────────────────────────────────────────────────
// The Skills page uses internal React state for category tabs — it does
// NOT support per-category URL deep linking. All six category-specific
// entries previously shared the same path `/dashboard/skills` and were
// silently deduped by buildSearchIndex(). Consolidated into a single
// entry with comprehensive keywords covering every category so all
// searches (sales, ecommerce, support, personality, booking, general)
// still resolve to the Skills page.
export const SKILLS: SearchItem[] = [
  {
    id: 'skills-hub',
    title: 'Agent Skills',
    description: 'Enable behavioral skills — sales, e-commerce, support, personality, booking & general',
    category: 'skills',
    icon: TrendingUp,
    path: '/dashboard/skills',
    badge: 'New',
    keywords: [
      'skills', 'ability', 'capability',
      'sales', 'convert', 'deal', 'revenue',
      'ecommerce', 'shop', 'product', 'order', 'store',
      'support', 'help', 'ticket', 'troubleshoot',
      'personality', 'trait', 'character', 'style',
      'booking', 'schedule', 'appointment', 'reserve',
      'general', 'basic', 'utility',
    ],
  },
];

// ─── Owner Inbox ─────────────────────────────────────────────────────
// Two Navbar buttons with badge counts — Questions (BrainCircuit) and
// Urgence (Siren). Both deep-link into specific tabs of the Owner Inbox.
export const OWNER_INBOX: SearchItem[] = [
  {
    id: 'owner-inbox-questions',
    title: 'Owner Inbox · Questions',
    description: 'Knowledge gaps the AI couldn\'t answer — needs your input',
    category: 'navigation',
    icon: BrainCircuit,
    path: '/dashboard/owner-inbox?tab=questions',
    keywords: ['owner', 'inbox', 'questions', 'gap', 'knowledge', 'unanswered', 'ai'],
  },
  {
    id: 'owner-inbox-urgence',
    title: 'Owner Inbox · Urgence',
    description: 'Escalated conversations needing human takeover',
    category: 'navigation',
    icon: Siren,
    path: '/dashboard/owner-inbox?tab=urgence',
    keywords: ['owner', 'inbox', 'urgence', 'escalate', 'handover', 'urgent', 'human'],
  },
];

// ─── Notification Inbox ──────────────────────────────────────────────
export const NOTIFICATIONS: SearchItem[] = [
  {
    id: 'notification-inbox',
    title: 'Notification Inbox',
    description: 'All notifications, tool approvals, and system alerts',
    category: 'navigation',
    icon: Bell,
    path: '/dashboard/notifications',
    keywords: ['notifications', 'inbox', 'alerts', 'approvals', 'system', 'bell'],
  },
];

// ─── Knowledge Base ──────────────────────────────────────────────────
export const KNOWLEDGE_BASE: SearchItem[] = [
  {
    id: 'knowledge-base',
    title: 'Knowledge Base',
    description: 'Centralized brain — FAQs, docs, and learned facts',
    category: 'navigation',
    icon: BookOpen,
    path: '/dashboard/knowledge',
    keywords: ['knowledge', 'base', 'kb', 'brain', 'faq', 'docs', 'learn', 'facts', 'memory'],
  },
];

// ─── Settings ────────────────────────────────────────────────────────
export const SETTINGS: SearchItem[] = [
  { id: 'settings-profile', title: 'Profile Settings', description: 'Manage your account profile', category: 'settings', icon: User, path: '/dashboard/settings/profile', keywords: ['profile', 'account', 'name', 'avatar'] },
  { id: 'settings-security', title: 'Security Settings', description: 'Password and authentication', category: 'settings', icon: Lock, path: '/dashboard/settings/security', keywords: ['security', 'password', '2fa', 'auth'] },
  { id: 'settings-notifications', title: 'Notification Preferences', description: 'Configure notification delivery', category: 'settings', icon: Bell, path: '/dashboard/settings/notifications', keywords: ['notifications', 'alerts', 'email', 'push'] },
  { id: 'settings-billing', title: 'Billing & Plans', description: 'Manage subscription and billing', category: 'settings', icon: CreditCard, path: '/dashboard/settings/billing', keywords: ['billing', 'plan', 'subscription', 'payment'] },
  { id: 'settings-privacy', title: 'Privacy Settings', description: 'Control data and privacy options', category: 'settings', icon: ShieldCheck, path: '/dashboard/settings/privacy', keywords: ['privacy', 'data', 'consent', 'gdpr'] },
  { id: 'settings-ai-general', title: 'AI General Settings', description: 'Core AI configuration, personality, and tone', category: 'settings', icon: Settings, path: '/dashboard/general', keywords: ['ai', 'config', 'general', 'model', 'personality', 'tone', 'voice', 'style'] },
];

// ─── Studio Mode ─────────────────────────────────────────────────────
// Curated entries with rich descriptions / keywords, so the search bar
// surfaces Studio sections even before the user enters Studio mode.
export const STUDIO: SearchItem[] = [
  {
    id: 'studio-overview',
    title: 'Studio Overview',
    description: 'Creator analytics — reach, top posts, best hours',
    category: 'studio',
    icon: TrendingUp,
    path: '/dashboard/studio',
    keywords: ['studio', 'overview', 'analytics', 'reach', 'creator', 'engagement'],
  },
  {
    id: 'studio-library',
    title: 'Asset Library',
    description: 'Upload videos, images, text, links, brand kit, niche profile',
    category: 'studio',
    icon: ShoppingBag,
    path: '/dashboard/studio/library',
    badge: 'New',
    keywords: ['studio', 'library', 'assets', 'upload', 'media', 'brand', 'niche', 'hashtags'],
  },
  {
    id: 'studio-calendar',
    title: 'Content Calendar',
    description: 'Plan, generate, and publish your monthly content',
    category: 'studio',
    icon: Calendar,
    path: '/dashboard/studio/calendar',
    badge: 'New',
    keywords: ['studio', 'calendar', 'schedule', 'plan', 'monthly', 'ai', 'publish', 'post'],
  },
  {
    id: 'studio-settings',
    title: 'Studio Settings',
    description: 'Content types, scheduling mode, posting hours, approval gates',
    category: 'studio',
    icon: Settings,
    path: '/dashboard/studio/settings',
    keywords: ['studio', 'settings', 'config', 'frequency', 'approval', 'auto-publish'],
  },
  {
    id: 'studio-activity',
    title: 'Studio Activity',
    description: 'Live feed of scheduled posts, publishing events, and approvals',
    category: 'studio',
    icon: Activity,
    path: '/dashboard/studio/activity',
    badge: 'Live',
    keywords: ['studio', 'activity', 'feed', 'publish', 'schedule', 'log', 'history', 'live'],
  },
];

// ─── API Gateway ─────────────────────────────────────────────────────
// Independent top-level section at /gateway — developer API platform.
export const GATEWAY: SearchItem[] = [
  {
    id: 'gateway-overview',
    title: 'API Overview',
    description: 'Platform stats, quick-start, and endpoint summary',
    category: 'gateway',
    icon: Globe,
    path: '/gateway',
    keywords: ['api', 'gateway', 'overview', 'platform', 'developer', 'stats'],
  },
  {
    id: 'gateway-playground',
    title: 'API Playground',
    description: 'Test endpoints live with interactive request builder',
    category: 'gateway',
    icon: FlaskConical,
    path: '/gateway/playground',
    keywords: ['api', 'playground', 'test', 'try', 'request', 'experiment', 'debug'],
  },
  {
    id: 'gateway-keys',
    title: 'API Keys',
    description: 'Create, rotate, and revoke API keys',
    category: 'gateway',
    icon: KeyRound,
    path: '/gateway/keys',
    keywords: ['api', 'keys', 'secret', 'token', 'auth', 'rotate', 'revoke'],
  },
  {
    id: 'gateway-usage',
    title: 'API Usage',
    description: 'Request volume, latency, and quota analytics',
    category: 'gateway',
    icon: BarChart3,
    path: '/gateway/usage',
    keywords: ['api', 'usage', 'analytics', 'volume', 'latency', 'quota', 'metrics'],
  },
  {
    id: 'gateway-models',
    title: 'API Models',
    description: 'Available AI models, capabilities, and pricing',
    category: 'gateway',
    icon: Cpu,
    path: '/gateway/models',
    keywords: ['api', 'models', 'ai', 'llm', 'capabilities', 'pricing', 'gpu'],
  },
  {
    id: 'gateway-docs',
    title: 'API Docs',
    description: 'REST reference, guides, and code examples',
    category: 'gateway',
    icon: BookOpen,
    path: '/gateway/docs',
    keywords: ['api', 'docs', 'documentation', 'reference', 'guide', 'examples', 'rest'],
  },
  {
    id: 'gateway-security',
    title: 'API Security',
    description: 'Rate limits, CORS, webhook secrets, and IP allowlists',
    category: 'gateway',
    icon: ShieldCheck,
    path: '/gateway/security',
    keywords: ['api', 'security', 'rate-limit', 'cors', 'webhook', 'ip', 'allowlist'],
  },
];
