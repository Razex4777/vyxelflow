export type ProviderCategory = 'payments' | 'ecommerce' | 'communication' | 'productivity' | 'search_data' | 'automation';

export const CATEGORY_LABELS: Record<ProviderCategory, { label: string; emoji: string }> = {
    payments: { label: 'Payments', emoji: '💳' },
    ecommerce: { label: 'E-Commerce', emoji: '🛒' },
    communication: { label: 'Communication', emoji: '💬' },
    productivity: { label: 'Productivity', emoji: '📅' },
    search_data: { label: 'Search & Data', emoji: '🔍' },
    automation: { label: 'Automation', emoji: '⚡' },
};

export interface ProviderTheme {
    accentText: string;
    dotColor: string;
    dotRing: string;
    btnGradient: string;
    /** Hex color for glow gradient start (CSS --glow-from) */
    glowFrom: string;
    /** Hex color for glow gradient end (CSS --glow-to) */
    glowTo: string;
}

export interface ProviderMeta {
    docsUrl?: string;
    paramKeys: string[];
    description: string;
    /** Provider category for filtering */
    category: ProviderCategory;
    /** If true, user can dynamically add more param fields (e.g. Knit multi-server URLs) */
    isDynamic?: boolean;
    /** Prefix for dynamic key names (e.g. 'KNIT' → KNIT_CALENDAR_SSE_URL) */
    dynamicKeyPrefix?: string;
    /** Primary suffix for dynamic key names (e.g. '_SSE_URL') */
    dynamicKeySuffix?: string;
    /** Placeholder for the primary dynamic field */
    dynamicPlaceholder?: string;
    /** Secondary suffix for optional second config per server (e.g. '_SECRET_TOKEN') */
    dynamicSecondaryKeySuffix?: string;
    /** Placeholder for the secondary dynamic field */
    dynamicSecondaryPlaceholder?: string;
    /** Label for the secondary field (displayed in UI) */
    dynamicSecondaryLabel?: string;
    /** Max number of dynamic fields allowed (e.g. 3 SSE servers) */
    maxDynamicFields?: number;
    /** If true, this provider uses server-managed auth (no user API keys needed).
     *  Users connect via OAuth flow instead of entering credentials. */
    serverManaged?: boolean;
}

export const THEMES: Record<string, ProviderTheme> = {
    firecrawl: {
        accentText: 'text-amber-400',
        dotColor: 'bg-amber-400',
        dotRing: 'ring-amber-400/25',
        btnGradient: 'from-amber-500 to-yellow-500',
        glowFrom: '#eab308',
        glowTo: '#f59e0b',
    },
    paypal: {
        accentText: 'text-amber-400',
        dotColor: 'bg-amber-400',
        dotRing: 'ring-amber-400/25',
        btnGradient: 'from-amber-500 to-yellow-500',
        glowFrom: '#eab308',
        glowTo: '#f59e0b',
    },
    stripe: {
        accentText: 'text-amber-400',
        dotColor: 'bg-amber-400',
        dotRing: 'ring-amber-400/25',
        btnGradient: 'from-amber-500 to-yellow-500',
        glowFrom: '#eab308',
        glowTo: '#f59e0b',
    },
    twilio: {
        accentText: 'text-amber-400',
        dotColor: 'bg-amber-400',
        dotRing: 'ring-amber-400/25',
        btnGradient: 'from-amber-500 to-yellow-500',
        glowFrom: '#eab308',
        glowTo: '#f59e0b',
    },
    shopify: {
        accentText: 'text-amber-400',
        dotColor: 'bg-amber-400',
        dotRing: 'ring-amber-400/25',
        btnGradient: 'from-amber-500 to-yellow-500',
        glowFrom: '#eab308',
        glowTo: '#f59e0b',
    },

    google_calendar: {
        accentText: 'text-amber-400',
        dotColor: 'bg-amber-400',
        dotRing: 'ring-amber-400/25',
        btnGradient: 'from-amber-500 to-yellow-500',
        glowFrom: '#eab308',
        glowTo: '#f59e0b',
    },
    woocommerce: {
        accentText: 'text-amber-400',
        dotColor: 'bg-amber-400',
        dotRing: 'ring-amber-400/25',
        btnGradient: 'from-amber-500 to-yellow-500',
        glowFrom: '#eab308',
        glowTo: '#f59e0b',
    },
    brave_search: {
        accentText: 'text-amber-400',
        dotColor: 'bg-amber-400',
        dotRing: 'ring-amber-400/25',
        btnGradient: 'from-amber-500 to-yellow-500',
        glowFrom: '#eab308',
        glowTo: '#f59e0b',
    },
    knit: {
        accentText: 'text-amber-400',
        dotColor: 'bg-amber-400',
        dotRing: 'ring-amber-400/25',
        btnGradient: 'from-amber-500 to-yellow-500',
        glowFrom: '#eab308',
        glowTo: '#f59e0b',
    },
    zapier: {
        accentText: 'text-amber-400',
        dotColor: 'bg-amber-400',
        dotRing: 'ring-amber-400/25',
        btnGradient: 'from-amber-500 to-yellow-500',
        glowFrom: '#eab308',
        glowTo: '#f59e0b',
    },
    notion: {
        accentText: 'text-amber-400',
        dotColor: 'bg-amber-400',
        dotRing: 'ring-amber-400/25',
        btnGradient: 'from-amber-500 to-yellow-500',
        glowFrom: '#eab308',
        glowTo: '#f59e0b',
    },
    googledocs: {
        accentText: 'text-blue-400',
        dotColor: 'bg-blue-400',
        dotRing: 'ring-blue-400/25',
        btnGradient: 'from-blue-500 to-cyan-500',
        glowFrom: '#3b82f6',
        glowTo: '#06b6d4',
    },
    googlesheets: {
        accentText: 'text-green-400',
        dotColor: 'bg-green-400',
        dotRing: 'ring-green-400/25',
        btnGradient: 'from-green-500 to-emerald-500',
        glowFrom: '#22c55e',
        glowTo: '#10b981',
    },
    gmail: {
        accentText: 'text-red-400',
        dotColor: 'bg-red-400',
        dotRing: 'ring-red-400/25',
        btnGradient: 'from-red-500 to-rose-500',
        glowFrom: '#ef4444',
        glowTo: '#f43f5e',
    },
    slackbot: {
        accentText: 'text-purple-400',
        dotColor: 'bg-purple-400',
        dotRing: 'ring-purple-400/25',
        btnGradient: 'from-purple-500 to-fuchsia-500',
        glowFrom: '#a855f7',
        glowTo: '#d946ef',
    },
    youtube: {
        accentText: 'text-red-500',
        dotColor: 'bg-red-500',
        dotRing: 'ring-red-500/25',
        btnGradient: 'from-red-600 to-rose-600',
        glowFrom: '#dc2626',
        glowTo: '#e11d48',
    },
    outlook: {
        accentText: 'text-blue-500',
        dotColor: 'bg-blue-500',
        dotRing: 'ring-blue-500/25',
        btnGradient: 'from-blue-600 to-cyan-600',
        glowFrom: '#2563eb',
        glowTo: '#0891b2',
    },
    default: {
        accentText: 'text-amber-400',
        dotColor: 'bg-amber-400',
        dotRing: 'ring-amber-400/25',
        btnGradient: 'from-amber-500 to-yellow-500',
        glowFrom: '#eab308',
        glowTo: '#f59e0b',
    },
};

export const PROVIDER_META: Record<string, ProviderMeta> = {
    firecrawl: {
        docsUrl: 'https://docs.firecrawl.dev',
        paramKeys: ['FIRECRAWL_API_KEY'],
        category: 'search_data',
        description: 'Web scraping, crawling, search, and AI-powered data extraction.',
    },
    shopify: {
        docsUrl: 'https://shopify.dev/docs/api',
        paramKeys: ['SHOPIFY_DOMAIN', 'SHOPIFY_ACCESS_TOKEN'],
        category: 'ecommerce',
        description: 'Manage products, orders, customers, and store data via the Shopify Admin API.',
    },

    google_calendar: {
        docsUrl: 'https://developers.google.com/calendar/api/v3/reference',
        paramKeys: [],
        category: 'productivity',
        description: 'Read schedules, check availability, and create events on Google Calendar.',
        serverManaged: true,
    },
    woocommerce: {
        docsUrl: 'https://woocommerce.com/document/woocommerce-rest-api/',
        paramKeys: ['WOOCOMMERCE_STORE_URL', 'WOOCOMMERCE_CONSUMER_KEY', 'WOOCOMMERCE_CONSUMER_SECRET'],
        category: 'ecommerce',
        description: 'Interact with WooCommerce stores to manage products, orders, and configuration.',
    },
    brave_search: {
        docsUrl: 'https://brave.com/search/api/',
        paramKeys: ['BRAVE_API_KEY'],
        category: 'search_data',
        description: 'Privacy-focused web, news, image, and video search with AI-powered local results.',
    },
    stripe: {
        docsUrl: 'https://docs.stripe.com/api',
        paramKeys: ['STRIPE_API_KEY'],
        category: 'payments',
        description: 'Handle payments, subscriptions, customers, and financial infrastructure via the Stripe API.',
    },
    twilio: {
        docsUrl: 'https://www.twilio.com/docs/api',
        paramKeys: ['TWILIO_ACCOUNT_SID', 'TWILIO_AUTH_TOKEN'],
        category: 'communication',
        description: 'Send SMS, MMS, and WhatsApp messages programmatically using the Twilio API.',
    },
    paypal: {
        docsUrl: 'https://developer.paypal.com/docs/api/overview/',
        paramKeys: ['PAYPAL_CLIENT_ID', 'PAYPAL_CLIENT_SECRET'],
        category: 'payments',
        description: 'Integrate PayPal payment processing, billing, and orders capabilities directly into your agent.',
    },
    knit: {
        docsUrl: 'https://developers.getknit.dev/docs/knit-mcp-server-getting-started',
        paramKeys: [],
        category: 'automation',
        description: 'Unified API hub connecting 10,000+ SaaS tools — Calendar, Gmail, HRIS, CRM, and more. Paste your Server URL from each Knit MCP server instance.',
        isDynamic: true,
        dynamicKeyPrefix: 'KNIT_',
        dynamicKeySuffix: '_SSE_URL',
        dynamicPlaceholder: 'https://mcp.getknit.dev/sst-.../sse',
        dynamicSecondaryKeySuffix: '_SECRET_TOKEN',
        dynamicSecondaryPlaceholder: 'sst-3rAJhs...',
        dynamicSecondaryLabel: 'Server Secret Token',
        maxDynamicFields: 10,
    },
    zapier: {
        docsUrl: 'https://docs.zapier.com/mcp/home',
        paramKeys: ['ZAPIER_MCP_TOKEN'],
        category: 'automation',
        description: 'Connect your AI to 8,000+ apps and 30,000+ actions. Automate Slack, Gmail, Sheets, Jira, HubSpot, GitHub, Discord, and more — all through natural language.',
    },
    notion: {
        docsUrl: 'https://developers.notion.com/guides/mcp/mcp',
        paramKeys: [],
        category: 'productivity',
        description: 'AI-powered workspace management — search, create pages, manage databases, comments, and team collaboration in Notion.',
        serverManaged: true,
    },
    googledocs: {
        docsUrl: 'https://developers.google.com/docs/api/reference/rest',
        paramKeys: [],
        category: 'productivity',
        description: 'Create, edit, search, and manage Google Documents directly through AI. Full support for text insertion, formatting, tables, headers, footers, and PDF export.',
        serverManaged: true,
    },
    googlesheets: {
        docsUrl: 'https://developers.google.com/sheets/api/reference/rest',
        paramKeys: [],
        category: 'productivity',
        description: 'Read, write, and manage Google Spreadsheets. Create sheets, update cells, format data, and build automated workflows with Google Sheets.',
        serverManaged: true,
    },
    gmail: {
        docsUrl: 'https://developers.google.com/gmail/api/reference/rest',
        paramKeys: [],
        category: 'communication',
        description: 'Send, read, search, and manage emails through Gmail. Handle drafts, labels, attachments, and email automation.',
        serverManaged: true,
    },
    slackbot: {
        docsUrl: 'https://api.slack.com/messaging',
        paramKeys: [],
        category: 'communication',
        description: 'Send messages, manage channels, and communicate with your team directly in Slack.',
        serverManaged: true,
    },
    youtube: {
        docsUrl: 'https://developers.google.com/youtube/v3',
        paramKeys: [],
        category: 'search_data',
        description: 'Search videos, manage playlists, and analyze YouTube channel analytics.',
        serverManaged: true,
    },
    outlook: {
        docsUrl: 'https://learn.microsoft.com/en-us/graph/api/resources/mail-api-overview',
        paramKeys: [],
        category: 'communication',
        description: 'Manage Microsoft Outlook emails, send messages, and handle attachments.',
        serverManaged: true,
    },
};

export function getTheme(name: string): ProviderTheme {
    return THEMES[name.toLowerCase()] ?? THEMES.default;
}

export function getMeta(providerName: string): ProviderMeta {
    return PROVIDER_META[providerName.toLowerCase()] ?? {
        paramKeys: [],
        category: 'automation' as ProviderCategory,
        description: 'MCP Provider',
    };
}

export function getCategory(providerName: string): ProviderCategory {
    return getMeta(providerName).category;
}
