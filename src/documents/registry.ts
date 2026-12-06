/**
 * Help Center · Document Registry
 * ─────────────────────────────────────────────────────────────────────────
 * Single source of truth for every help document served at help.vyxelflow.com
 * (route: /help/:slug). Markdown content lives beside this file as .md and is
 * bundled at build time via Vite `?raw` imports — no network fetch needed.
 *
 * To add a new doc: drop the .md file here, import it, append an entry.
 */

import type { LucideIcon } from 'lucide-react';
import {
    BookOpen, Rocket, LayoutDashboard, Puzzle, Settings2,
    Brain, TrendingUp, CreditCard, Flame, ShieldOff,
    HeartHandshake, Mic2, Eye, Share2, ShieldCheck, Bot,
    Plug, Sparkles, MessageSquare, Bell, AtSign, Paperclip,
    Users, History, Crown,
} from 'lucide-react';

import indexMd from './00-INDEX.md?raw';
import welcomeMd from './01-welcome.md?raw';
import gettingStartedMd from './02-getting-started.md?raw';
import dashboardGuideMd from './03-dashboard-guide.md?raw';
import featuresCatalogMd from './04-features-catalog.md?raw';
import urgenceMd from './05-1-urgence.md?raw';
import antiSpamMd from './05-2-anti-spam.md?raw';
import engagementMd from './05-3-engagement.md?raw';
import voiceMd from './05-4-voice-adaptive-persona.md?raw';
import anticipatorySoulMd from './05-5-anticipatory-soul.md?raw';
import commentBridgeMd from './05-6-comment-bridge.md?raw';
import commentModerationMd from './05-7-comment-moderation.md?raw';
import coreRepliesMd from './05-8-core-ai-replies.md?raw';
import aiBrainMd from './06-ai-brain.md?raw';
import insightsGrowthMd from './07-insights-growth.md?raw';
import plansAccountMd from './08-plans-account.md?raw';
import coreModeMd from './09-0-core-mode-overview.md?raw';
import connectedToolsMd from './09-1-connected-tools.md?raw';
import skillsMd from './09-2-skills.md?raw';
import knowledgeBaseMd from './09-3-knowledge-base.md?raw';
import inboxesMd from './09-4-inboxes.md?raw';
import notificationsMd from './09-5-notifications.md?raw';
import dashboardAgentMd from './10-0-dashboard-agent-overview.md?raw';
import agentPromptingMd from './10-1-prompting-context.md?raw';
import agentFilesMd from './10-2-files-voice-results.md?raw';
import agentToolsMd from './10-3-agent-tools.md?raw';
import agentSpecialistsMd from './10-4-specialists.md?raw';
import agentHistoryMd from './10-5-history-recovery.md?raw';
import directorModeMd from './10-6-director-mode.md?raw';

export type HelpCategoryId = 'getting-started' | 'core-mode' | 'protocols-mode' | 'dashboard-agent' | 'account';

export const HELP_CATEGORIES: ReadonlyArray<{ id: HelpCategoryId; label: string }> = [
    { id: 'getting-started', label: 'Getting Started' },
    { id: 'core-mode', label: 'Core Mode' },
    { id: 'protocols-mode', label: 'Protocols Mode' },
    { id: 'dashboard-agent', label: 'Dashboard Agent' },
    { id: 'account', label: 'Account' },
];

export interface HelpDoc {
    /** URL slug — /help/:slug */
    slug: string;
    /** Section number shown in the sidebar, e.g. "01" */
    number: string;
    /** Full title used on the doc page */
    title: string;
    /** Short label for the sidebar */
    shortTitle: string;
    /** Product-mode group used by Help Center navigation */
    category: HelpCategoryId;
    /** One-line description for cards and search */
    description: string;
    icon: LucideIcon;
    /** Raw markdown — empty string for planned (not yet written) docs */
    md: string;
    status: 'available' | 'planned';
    /** Source .md filename — used to resolve inter-doc markdown links */
    file: string;
}

export const HELP_DOCS: HelpDoc[] = [
    {
        slug: 'index',
        number: '00',
        title: 'Documentation Home',
        shortTitle: 'Home',
        category: 'getting-started',
        description: 'The full documentation map, reading paths, and supported channels.',
        icon: BookOpen,
        md: indexMd,
        status: 'available',
        file: '00-INDEX.md',
    },
    {
        slug: 'welcome',
        number: '01',
        title: 'Welcome to VyxelFlow',
        shortTitle: 'Welcome',
        category: 'getting-started',
        description: 'What the platform is, the problem it solves, and who it is for.',
        icon: Rocket,
        md: welcomeMd,
        status: 'available',
        file: '01-welcome.md',
    },
    {
        slug: 'getting-started',
        number: '02',
        title: 'Getting Started',
        shortTitle: 'Getting Started',
        category: 'getting-started',
        description: 'Account, Facebook connection, first AI setup, and going live.',
        icon: Settings2,
        md: gettingStartedMd,
        status: 'available',
        file: '02-getting-started.md',
    },
    {
        slug: 'dashboard-guide',
        number: '03',
        title: 'Dashboard Guide',
        shortTitle: 'Dashboard Guide',
        category: 'core-mode',
        description: 'A complete tour of every dashboard screen and when to use it.',
        icon: LayoutDashboard,
        md: dashboardGuideMd,
        status: 'available',
        file: '03-dashboard-guide.md',
    },
    // ── Published product documentation ──────────────────────────────────
    {
        slug: 'features-catalog',
        number: '04',
        title: 'Features Catalog',
        shortTitle: 'Features Catalog',
        category: 'core-mode',
        description: 'The full feature reference — every protocol and capability.',
        icon: Puzzle,
        md: featuresCatalogMd,
        status: 'available',
        file: '04-features-catalog.md',
    },
    {
        slug: 'urgence-protocol',
        number: '05.1',
        title: 'Urgence Protocol',
        shortTitle: 'Urgence',
        category: 'protocols-mode',
        description: 'Detect high-stakes conversations and hand them to a human with context.',
        icon: Flame,
        md: urgenceMd,
        status: 'available',
        file: '05-1-urgence.md',
    },
    {
        slug: 'anti-spam-protocol',
        number: '05.2',
        title: 'Anti-Spam Protocol',
        shortTitle: 'Anti-Spam',
        category: 'protocols-mode',
        description: 'Control message floods, abusive patterns, batching, and temporary timeouts.',
        icon: ShieldOff,
        md: antiSpamMd,
        status: 'available',
        file: '05-2-anti-spam.md',
    },
    {
        slug: 'engagement-protocol',
        number: '05.3',
        title: 'Engagement Protocol',
        shortTitle: 'Engagement',
        category: 'protocols-mode',
        description: 'Add natural reactions and useful next-step choices to conversations.',
        icon: HeartHandshake,
        md: engagementMd,
        status: 'available',
        file: '05-3-engagement.md',
    },
    {
        slug: 'voice-protocol',
        number: '05.4',
        title: 'Voice + Adaptive Persona',
        shortTitle: 'Voice & Persona',
        category: 'protocols-mode',
        description: 'Configure native audio replies and customer-aware delivery.',
        icon: Mic2,
        md: voiceMd,
        status: 'available',
        file: '05-4-voice-adaptive-persona.md',
    },
    {
        slug: 'anticipatory-soul-protocol',
        number: '05.5',
        title: 'Anticipatory Soul',
        shortTitle: 'Anticipatory Soul',
        category: 'protocols-mode',
        description: 'Continue quiet conversations when a useful next step supports your mission.',
        icon: Eye,
        md: anticipatorySoulMd,
        status: 'available',
        file: '05-5-anticipatory-soul.md',
    },
    {
        slug: 'comment-bridge-protocol',
        number: '05.6',
        title: 'Comment Bridge',
        shortTitle: 'Comment Bridge',
        category: 'protocols-mode',
        description: 'Turn relevant Facebook comments into public or private conversations.',
        icon: Share2,
        md: commentBridgeMd,
        status: 'available',
        file: '05-6-comment-bridge.md',
    },
    {
        slug: 'comment-moderation-protocol',
        number: '05.7',
        title: 'Comment Moderation',
        shortTitle: 'Comment Moderation',
        category: 'protocols-mode',
        description: 'Apply layered Facebook comment safety rules with deliberate actions.',
        icon: ShieldCheck,
        md: commentModerationMd,
        status: 'available',
        file: '05-7-comment-moderation.md',
    },
    {
        slug: 'core-ai-replies',
        number: '05.8',
        title: 'Core AI Replies',
        shortTitle: 'Core AI Replies',
        category: 'protocols-mode',
        description: 'Set the language, personality, creativity, and rules behind everyday replies.',
        icon: Bot,
        md: coreRepliesMd,
        status: 'available',
        file: '05-8-core-ai-replies.md',
    },
    {
        slug: 'ai-brain',
        number: '06',
        title: 'The AI Brain & Learning',
        shortTitle: 'AI Brain & Learning',
        category: 'core-mode',
        description: 'Knowledge Base mastery, Auto Learn, Owner Inbox, Owner Hotline.',
        icon: Brain,
        md: aiBrainMd,
        status: 'available',
        file: '06-ai-brain.md',
    },
    {
        slug: 'insights-growth',
        number: '07',
        title: 'Insights & Growth',
        shortTitle: 'Insights & Growth',
        category: 'core-mode',
        description: 'Analytics, sentiment trends, content performance, weekly digest.',
        icon: TrendingUp,
        md: insightsGrowthMd,
        status: 'available',
        file: '07-insights-growth.md',
    },
    {
        slug: 'core-mode',
        number: '09',
        title: 'Core Mode',
        shortTitle: 'Core Mode Overview',
        category: 'core-mode',
        description: 'The daily operating system for connected Pages, business knowledge, actions, and inboxes.',
        icon: Settings2,
        md: coreModeMd,
        status: 'available',
        file: '09-0-core-mode-overview.md',
    },
    {
        slug: 'core-mode-connected-tools',
        number: '09.1',
        title: 'Connected Tools & Approvals',
        shortTitle: 'Connected Tools',
        category: 'core-mode',
        description: 'Connect business services, control actions, and approve sensitive work.',
        icon: Plug,
        md: connectedToolsMd,
        status: 'available',
        file: '09-1-connected-tools.md',
    },
    {
        slug: 'core-mode-skills',
        number: '09.2',
        title: 'Skills Library & Custom Skills',
        shortTitle: 'Skills',
        category: 'core-mode',
        description: 'Enable reusable playbooks and build custom Skills for your business.',
        icon: Sparkles,
        md: skillsMd,
        status: 'available',
        file: '09-2-skills.md',
    },
    {
        slug: 'core-mode-knowledge-base',
        number: '09.3',
        title: 'Knowledge Base Operations',
        shortTitle: 'Knowledge Base',
        category: 'core-mode',
        description: 'Manage approved answers, Scan & Suggest, and Auto Learn.',
        icon: Brain,
        md: knowledgeBaseMd,
        status: 'available',
        file: '09-3-knowledge-base.md',
    },
    {
        slug: 'core-mode-inboxes',
        number: '09.4',
        title: 'Owner Inbox & Live Inbox',
        shortTitle: 'Owner & Live Inbox',
        category: 'core-mode',
        description: 'Resolve owner decisions and manage live Facebook conversations.',
        icon: MessageSquare,
        md: inboxesMd,
        status: 'available',
        file: '09-4-inboxes.md',
    },
    {
        slug: 'core-mode-notifications',
        number: '09.5',
        title: 'Notifications & Weekly Digest',
        shortTitle: 'Notifications',
        category: 'core-mode',
        description: 'Control alerts, inline approvals, preferences, and weekly summaries.',
        icon: Bell,
        md: notificationsMd,
        status: 'available',
        file: '09-5-notifications.md',
    },
    {
        slug: 'dashboard-agent',
        number: '10',
        title: 'Dashboard Agent',
        shortTitle: 'Agent Overview',
        category: 'dashboard-agent',
        description: 'Your executive workspace for analysis, plans, actions, and scheduled reviews.',
        icon: Bot,
        md: dashboardAgentMd,
        status: 'available',
        file: '10-0-dashboard-agent-overview.md',
    },
    {
        slug: 'dashboard-agent-prompting',
        number: '10.1',
        title: 'Prompts, Skills & Business References',
        shortTitle: 'Prompts, / and @',
        category: 'dashboard-agent',
        description: 'Write focused requests, select Skills, attach context, reply, and queue work.',
        icon: AtSign,
        md: agentPromptingMd,
        status: 'available',
        file: '10-1-prompting-context.md',
    },
    {
        slug: 'dashboard-agent-files-voice',
        number: '10.2',
        title: 'Files, Voice & Rich Results',
        shortTitle: 'Files & Voice',
        category: 'dashboard-agent',
        description: 'Use attachments, voice messages, Live Call, charts, media, and exports.',
        icon: Paperclip,
        md: agentFilesMd,
        status: 'available',
        file: '10-2-files-voice-results.md',
    },
    {
        slug: 'dashboard-agent-tools',
        number: '10.3',
        title: 'Connected Tools, Approvals & Safety',
        shortTitle: 'Tools & Approvals',
        category: 'dashboard-agent',
        description: 'Read action cards, connect services, answer questions, and approve safely.',
        icon: ShieldCheck,
        md: agentToolsMd,
        status: 'available',
        file: '10-3-agent-tools.md',
    },
    {
        slug: 'dashboard-agent-specialists',
        number: '10.4',
        title: 'Specialists',
        shortTitle: 'Specialists',
        category: 'dashboard-agent',
        description: 'Understand delegated tasks, statuses, guardrails, approvals, and reports.',
        icon: Users,
        md: agentSpecialistsMd,
        status: 'available',
        file: '10-4-specialists.md',
    },
    {
        slug: 'dashboard-agent-history',
        number: '10.5',
        title: 'History, Recovery & Usage',
        shortTitle: 'History & Recovery',
        category: 'dashboard-agent',
        description: 'Search sessions, resume interrupted work, and understand plan usage.',
        icon: History,
        md: agentHistoryMd,
        status: 'available',
        file: '10-5-history-recovery.md',
    },
    {
        slug: 'dashboard-agent-director',
        number: '10.6',
        title: 'Director Mode',
        shortTitle: 'Director Mode',
        category: 'dashboard-agent',
        description: 'Schedule proactive business reviews and download branded reports.',
        icon: Crown,
        md: directorModeMd,
        status: 'available',
        file: '10-6-director-mode.md',
    },
    {
        slug: 'plans-account',
        number: '08',
        title: 'Plans, Billing & Account',
        shortTitle: 'Plans & Account',
        category: 'account',
        description: 'Plan comparison, payments in DZD, security, privacy, data control.',
        icon: CreditCard,
        md: plansAccountMd,
        status: 'available',
        file: '08-plans-account.md',
    },
];

/** Find a doc by its URL slug. */
export function getDocBySlug(slug: string): HelpDoc | undefined {
    return HELP_DOCS.find(d => d.slug === slug);
}

/** Resolve a markdown inter-doc link ("02-getting-started.md") to a slug. */
export function getSlugByFile(file: string): string | undefined {
    return HELP_DOCS.find(d => d.file === file)?.slug;
}

/** Available docs in the same category order shown by the sidebar. */
export const AVAILABLE_DOCS = HELP_CATEGORIES.flatMap(category =>
    HELP_DOCS.filter(doc => doc.category === category.id && doc.status === 'available')
);
