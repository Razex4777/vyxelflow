export interface UrgenceConfig {
    enabled: boolean;
    admin_email: string;
    priority_threshold: 'low' | 'medium' | 'high';
    active_handovers?: Record<string, { reason: string; timestamp: string; last_auto_reply_at?: string; unattended_count?: number }>;
    history?: Array<{ psid: string; reason: string; timestamp: string; resolved_at?: string }>;

    // Auto-expire (admin sets the value; AI knows about it in auto-replies)
    timeout_hours: number;

    // NOTE: resume_timeout_minutes & max_unattended_messages moved to chatbot_settings
    // (General → Human Takeover). Takeover/resume is now baseline, independent of this protocol.

    // Auto-reply (fixed default + optional AI mode)
    auto_reply_mode: 'off' | 'fixed' | 'ai';
    auto_reply_message: string | null;

    // Telegram notifications
    telegram_enabled: boolean;
    telegram_bot_token: string | null;
    telegram_chat_id: string | null;

    // Custom urgent message prompt
    custom_urgent_prompt: string | null;

    // ── Urgence Inbox — mute/blacklist control (new) ──
    /** When true, auto-blacklist the customer when an urgence ticket is created. */
    auto_blacklist_on_urgence?: boolean;
    /** Default mute duration (minutes) when no explicit duration is provided. null = until owner resolves. */
    default_mute_duration_minutes?: number | null;
    /** AI-decided mute duration (minutes). If set, AI uses this as a hint. null = AI decides. */
    auto_mute_duration_minutes?: number | null;
}

export const DEFAULT_URGENCE_CONFIG: UrgenceConfig = {
    enabled: false,
    admin_email: '',
    priority_threshold: 'medium',
    timeout_hours: 24,
    auto_reply_mode: 'fixed',
    auto_reply_message: null,
    telegram_enabled: false,
    telegram_bot_token: null,
    telegram_chat_id: null,
    custom_urgent_prompt: null,
    auto_blacklist_on_urgence: false,
    default_mute_duration_minutes: null,
    auto_mute_duration_minutes: null,
};

// ═════════════════════════════════════════════════════════════
// URGENCE TICKETS — structured dashboard tickets for urgence escalations
// ═════════════════════════════════════════════════════════════

export interface UrgenceTicket {
    id: string;
    page_id: string;
    user_id: string | null;

    // Customer info
    customer_psid: string;
    customer_name: string | null;
    customer_avatar_url: string | null;
    customer_phone: string | null;
    customer_email: string | null;

    // Ticket content
    title: string;
    summary: string;
    reason: string;
    priority: string;

    // Scheduling
    requested_when: string;
    scheduled_for: string | null;

    // Mute / blacklist control
    is_blacklisted: boolean;
    mute_duration_minutes: number | null;

    // Conversation context
    conversation_excerpt: string | null;
    post_url: string | null;
    source: string;

    // Lifecycle
    status: string;
    resolved_at: string | null;
    owner_reply: string | null;

    created_at: string;
    updated_at: string;
}

export interface UrgenceTicketInsert {
    page_id: string;
    user_id?: string | null;
    customer_psid: string;
    customer_name?: string | null;
    customer_avatar_url?: string | null;
    customer_phone?: string | null;
    customer_email?: string | null;
    title: string;
    summary: string;
    reason: string;
    priority?: string;
    requested_when?: string;
    scheduled_for?: string | null;
    is_blacklisted?: boolean;
    mute_duration_minutes?: number | null;
    conversation_excerpt?: string | null;
    post_url?: string | null;
    source?: string;
    status?: string;
}

export interface UrgenceTicketUpdate {
    status?: string;
    resolved_at?: string | null;
    owner_reply?: string | null;
    is_blacklisted?: boolean;
    mute_duration_minutes?: number | null;
}

export type UrgenceTicketFilter = 'active' | 'resolved' | 'all';

export interface AntiSpamConfig {
    enabled: boolean;
    auto_block_sentiment: boolean;
    auto_block_repetitive: boolean;
    sensitivity_threshold: number;
    // Rate Limiter settings
    burst_enabled: boolean;
    burst_delay_seconds: number;
    max_burst_messages: number;
    timeout_duration_minutes: number;
    timeout_ai_decide: boolean;
}

export const DEFAULT_ANTI_SPAM_CONFIG: AntiSpamConfig = {
    enabled: false,
    auto_block_sentiment: true,
    auto_block_repetitive: true,
    sensitivity_threshold: 0.7,
    // Rate Limiter defaults
    burst_enabled: true,
    burst_delay_seconds: 3,
    max_burst_messages: 5,
    timeout_duration_minutes: 30,
    timeout_ai_decide: false
};

// Re-export TTS types from chatbot_settings for consistency
export type { TTSMode, TTSVoiceName } from './chatbot_settings.types';
import type { TTSMode, TTSVoiceName } from './chatbot_settings.types';

/**
 * Engagement Protocol Config — Reactions & Quick Replies only.
 * Voice/TTS settings moved to VoiceConfig.
 */
export interface EngagementConfig {
    enabled: boolean;
    // INBOUND: customer reacts to OUR message → the AI replies in text.
    reactions_enabled: boolean;
    reaction_probability: number;
    // OUTBOUND: the AI taps an emoji on the CUSTOMER'S message. Separate
    // switch + frequency on purpose — one must never toggle the other.
    ai_reacts_enabled: boolean;
    ai_react_probability: number;
    quick_replies_enabled: boolean;
}

export const DEFAULT_ENGAGEMENT_CONFIG: EngagementConfig = {
    enabled: false,
    reactions_enabled: true,
    reaction_probability: 50,
    ai_reacts_enabled: false,
    ai_react_probability: 30,
    quick_replies_enabled: true,
};

/**
 * Per-voice profile config — stored in VoiceConfig.voice_profiles keyed by TTSVoiceName.
 * Mirrors VoiceProfileData in the UI layer.
 */
export interface PerVoiceProfile {
    /** Character/persona name — maps to # AUDIO PROFILE in TTS prompt */
    audio_profile_name: string | null;
    /** Scene description — maps to ## THE SCENE in TTS prompt */
    audio_profile_scene: string | null;
    /** Style, pacing, accent guidance — maps to ### DIRECTOR'S NOTES in TTS prompt */
    director_notes: string | null;
    /**
     * Character background / persona identity — maps to ### SAMPLE CONTEXT in TTS prompt.
     * Per Gemini docs: "Gives the model a contextual starting point."
     * @see https://ai.google.dev/gemini-api/docs/speech-generation#advanced-prompting
     */
    voice_style_prompt: string | null;
}

/**
 * Voice Protocol Config — Dedicated TTS / voice messaging settings.
 * Powered by gemini-3.1-flash-tts-preview with Audio Tags annotation.
 * 
 * @see https://ai.google.dev/gemini-api/docs/speech-generation
 */
export interface VoiceConfig {
    enabled: boolean;
    tts_mode: TTSMode;
    tts_probability: number;
    tts_voice: TTSVoiceName | null;

    /** Enable the Speech Annotator to inject audio tags for emotional delivery */
    audio_tags_enabled: boolean;

    // ── Global fallback profile fields (used when no per-voice profile is set) ──

    /** Character persona name for the voice (e.g. "Sara — Friendly Support Agent") */
    audio_profile_name: string | null;
    /** Scene description for the TTS model (e.g. "Helping a confused first-time buyer") */
    audio_profile_scene: string | null;
    /** Director's notes — vocal style, pace, and delivery guidance */
    director_notes: string | null;
    /**
     * Character background / persona identity — maps to ### SAMPLE CONTEXT in TTS prompt.
     * @see https://ai.google.dev/gemini-api/docs/speech-generation#advanced-prompting
     */
    voice_style_prompt: string | null;

    /** Map of per-voice profiles allowing individual configuration of characters */
    voice_profiles?: Record<string, PerVoiceProfile>;

    // ── Adaptive Voice Persona (per-customer delivery tuning) ──

    /**
     * AI re-tunes the voice DELIVERY per customer (pace/warmth/formality/dialect
     * register) from their talking style — analyzed every ~8 user messages.
     * The configured profile stays the brand contract; only delivery adapts.
     */
    adaptive_persona_enabled: boolean;
    /** How strongly delivery mirrors the customer */
    adaptive_persona_intensity: AdaptivePersonaIntensity;
    /**
     * How the learned delivery notes combine with your §3 Director's Notes:
     * 'append'  — learned notes layered AFTER your notes (yours stay the base)
     * 'replace' — learned notes fully REPLACE your notes for that customer
     * Identity sections (§1 name, §2 scene, §4 context) are never touched.
     */
    adaptive_persona_mode: AdaptivePersonaMode;
}

/** Adaptation strength for the Adaptive Voice Persona */
export type AdaptivePersonaIntensity = 'subtle' | 'balanced' | 'full';

/** How learned delivery notes merge with the owner's Director's Notes */
export type AdaptivePersonaMode = 'append' | 'replace';

export const DEFAULT_VOICE_CONFIG: VoiceConfig = {
    enabled: false,
    tts_mode: 'text_only',
    tts_probability: 50,
    tts_voice: null,
    audio_tags_enabled: false,
    audio_profile_name: null,
    audio_profile_scene: null,
    director_notes: null,
    voice_style_prompt: null,
    voice_profiles: {},
    adaptive_persona_enabled: false,
    adaptive_persona_intensity: 'balanced',
    adaptive_persona_mode: 'append',
};

/**
 * Anticipatory Soul Protocol Config - Behavioral re-engagement
 */
export interface AnticipatorySoulConfig {
    enabled: boolean;
    wait_hours: number;
    max_repetitions: number;
    repetition_interval_hours: number;
    custom_instruction: string | null;
    mission: {
        key: string;
        purpose: string;
        success_definition: string;
    };
    constitution: {
        timezone: string;
        quiet_hours_start: number;
        quiet_hours_end: number;
        max_proactive_per_7d: number;
        min_gap_hours: number;
        auto_send_min_confidence: number;
        sensitive_topics: string[];
    };
    nudge_lab: {
        enabled: boolean;
        exploration_rate: number;
        min_samples: number;
        approved_strategies: Array<'guidance' | 'reassurance' | 'progress_summary' | 'resource' | 'human_help'>;
    };
    director_governance: {
        enabled: boolean;
        min_samples: number;
        negative_rate_threshold: number;
    };
}

export const DEFAULT_ANTICIPATORY_SOUL_CONFIG: AnticipatorySoulConfig = {
    enabled: false,
    wait_hours: 5,
    max_repetitions: 1,
    repetition_interval_hours: 5,
    custom_instruction: null,
    mission: {
        key: 'general_guidance',
        purpose: 'Help people successfully continue toward this page\'s goal.',
        success_definition: 'The person receives useful help and reaches the next meaningful outcome.',
    },
    constitution: {
        timezone: 'Africa/Lagos',
        quiet_hours_start: 22,
        quiet_hours_end: 8,
        max_proactive_per_7d: 2,
        min_gap_hours: 12,
        auto_send_min_confidence: 0.75,
        sensitive_topics: [],
    },
    nudge_lab: {
        enabled: true,
        exploration_rate: 0.15,
        min_samples: 20,
        approved_strategies: ['guidance', 'reassurance', 'progress_summary', 'resource', 'human_help'],
    },
    director_governance: {
        enabled: true,
        min_samples: 20,
        negative_rate_threshold: 0.2,
    },
};

/**
 * Comment Bridge Protocol Config
 */
export type CommentBridgeScopeMode = 'all_posts' | 'whitelist' | 'blacklist';

/**
 * What makes the Bridge fire on a comment (mutually exclusive):
 *   `keywords`  — only comments matching the keyword list (Smart Keywords AI
 *                 optionally widens it). The precise, campaign-style trigger.
 *   `questions` — AI fires only on genuine questions / buying inquiries.
 *   `all`       — fire on EVERY comment ("reply to everyone, never miss anyone").
 */
export type CommentBridgeTriggerMode = 'keywords' | 'questions' | 'all';

/**
 * WHERE the Bridge places its reply:
 *   `dm`     — DM the commenter privately (+ optional public acknowledgment).
 *              The classic comment→DM sales handoff.
 *   `public` — answer publicly right under the comment, no DM. Builds visible
 *              social proof and works even if the 24h DM window is closed.
 */
export type CommentBridgeReplyDestination = 'dm' | 'public';

/**
 * How the Bridge treats a comment that REPLIES to another commenter:
 *   `ai`    — AI reads the parent comment + the reply and decides whether to
 *             jump in (real question for the page) or stay out (two people
 *             just talking to each other).
 *   `never` — nested replies to other users are always ignored.
 * Replies to the PAGE'S OWN comments are always engaged in both modes.
 */
export type CommentBridgeReplyToRepliesMode = 'ai' | 'never';

/** Per-post override — only fields the operator wants to differ from defaults. */
export interface CommentBridgePostOverride {
    keywords?: string[];
    public_reply?: string;
    private_intro?: string;
    ai_filtering?: boolean;
    /** Override whether THIS post gets a public acknowledgment at all. */
    public_reply_enabled?: boolean;
    /** Override whether THIS post's acknowledgment is AI-written vs the template. */
    public_reply_ai?: boolean;
    /** Override where THIS post's replies land (DM vs public comment). */
    reply_destination?: CommentBridgeReplyDestination;
    /** Override whether THIS post uses an AI-generated reply vs the template. */
    ai_reply?: boolean;
    /** Override whether THIS post's media (images/videos) is sent to the AI. */
    analyze_post_media?: boolean;
}

export interface CommentBridgeConfig {
    enabled: boolean;
    keywords: string[];
    public_reply: string;
    private_intro: string;
    ai_filtering: boolean;
    /** DM mode only. When false, no public comment is posted — the Bridge goes straight to the DM. */
    public_reply_enabled: boolean;
    /** When true, the public acknowledgment is AI-written in the page persona instead of the fixed template. */
    public_reply_ai: boolean;
    /** When true, the first DM is AI-generated (answers the comment) instead of the static `private_intro`. */
    ai_reply: boolean;
    /** Which comments the Bridge reacts to. Defaults to 'keywords' for back-compat. */
    trigger_mode: CommentBridgeTriggerMode;
    /** Plain-language rule telling the AI who/what to reply to (runs as an extra
     *  gate after the trigger mode). Empty = no extra filtering. */
    reply_audience_rule: string;
    /** Where the reply lands — DM (default) or a public comment reply. */
    reply_destination: CommentBridgeReplyDestination;
    /** Public-mode AI instructions — rules for HOW the AI writes the public
     *  reply. Public mode is always AI-generated; empty = page persona only. */
    public_instructions: string;
    /** When AI Reply is on, download the post's images/videos + counts and feed
     *  them to Gemini so the reply is grounded in the real post. Default true. */
    analyze_post_media: boolean;
    /** Policy for replies to OTHER commenters ('ai' decides / 'never'). Replies
     *  to the page's own comments are always engaged. Default 'ai'. */
    reply_to_replies: CommentBridgeReplyToRepliesMode;
    scope_mode: CommentBridgeScopeMode;
    selected_post_ids: string[];
    excluded_post_ids: string[];
    post_overrides: Record<string, CommentBridgePostOverride>;
}

export const DEFAULT_COMMENT_BRIDGE_CONFIG: CommentBridgeConfig = {
    enabled: false,
    keywords: ["بكم", "السعر"],
    public_reply: "تم الرد في الخاص ✅",
    private_intro: "أهلاً بك!",
    ai_filtering: true,
    public_reply_enabled: true,
    public_reply_ai: false,
    ai_reply: false,
    trigger_mode: 'keywords',
    reply_audience_rule: '',
    reply_destination: 'dm',
    public_instructions: '',
    analyze_post_media: true,
    reply_to_replies: 'ai',
    scope_mode: 'all_posts',
    selected_post_ids: [],
    excluded_post_ids: [],
    post_overrides: {},
};

/**
 * Comment Moderation Protocol Config — Public-Facing Comment Defense
 * Layered detection: keyword → PII → spam patterns → AI classifier → media → cluster → strikes.
 * Action dispatcher: hide / delete / flag_only / ban (via repeat-offender ladder).
 */
export type ModerationAction = 'hide' | 'delete' | 'flag_only';

/** Repeat Offender Tracker — strikes within a rolling window → escalation ladder. */
export interface RepeatOffenderConfig {
    enabled: boolean;
    strike_window_days: number;
    /** Force action to `hide` at this strike count. null = disabled. */
    escalate_to_hide_at_strike: number | null;
    /** Force action to `delete` at this strike count. null = disabled. */
    escalate_to_delete_at_strike: number | null;
    /** Page-level ban at this strike count. 0 = disabled. */
    ban_threshold: number;
    notify_on_ban: boolean;
}

/** Coordinated Spam Detection — bot-net killer. */
export interface CoordinatedDetectionConfig {
    enabled: boolean;
    window_seconds: number;
    distinct_user_threshold: number;
    action: 'delete' | 'delete_and_ban';
}

/** Attachment Guard — block comments containing media outright (no AI). */
export interface AttachmentGuardConfig {
    enabled: boolean;
    block_images: boolean;
    block_videos: boolean;
    block_stickers: boolean;
    block_gifs: boolean;
    action: ModerationAction;
    image_action: ModerationAction | null;
    video_action: ModerationAction | null;
    sticker_action: ModerationAction | null;
    gif_action: ModerationAction | null;
}

/** Image / Sticker / Video Moderation — Gemini multimodal. */
export interface MediaModerationConfig {
    enabled: boolean;
    check_images: boolean;
    check_videos: boolean;
    /** Static stickers (Messenger sticker shop). */
    check_stickers: boolean;
    /** Animated GIFs / `animated_image_share` / `image/gif`. Independent
     *  from `check_stickers` so operators can gate the noisier GIF axis
     *  without disabling sticker moderation. */
    check_gifs: boolean;
    check_nsfw: boolean;
    check_weapons: boolean;
    check_branded_competitor: boolean;
    check_scam_screenshot: boolean;
    check_hate_imagery: boolean;
    check_qr_codes: boolean;
    custom_visual_rules: string;
    visual_threshold: number;
    action: ModerationAction;
}

export interface CommentModerationConfig {
    enabled: boolean;
    keyword_filter: {
        enabled: boolean;
        banned_words: string[];
        action: ModerationAction;
    };
    ai_filter: {
        enabled: boolean;
        toxicity_threshold: number;
        check_profanity: boolean;
        check_hate_speech: boolean;
        check_spam_promo: boolean;
        check_harassment: boolean;
        check_scam: boolean;
        /** Plain-English moderator policy. When non-empty, the classifier
         *  weighs this as an additional rule axis. Max 1000 chars in UI. */
        custom_rules: string;
        action: ModerationAction;
    };
    pii_protection: {
        enabled: boolean;
        block_phone: boolean;
        block_email: boolean;
        block_external_links: boolean;
        action: ModerationAction;
        phone_action: ModerationAction | null;
        email_action: ModerationAction | null;
        link_action: ModerationAction | null;
    };
    spam_patterns: {
        enabled: boolean;
        block_caps_lock: boolean;
        block_emoji_flood: boolean;
        block_repetition: boolean;
        block_short_gibberish: boolean;
    };
    attachment_guard: AttachmentGuardConfig;
    repeat_offender: RepeatOffenderConfig;
    coordinated_detection: CoordinatedDetectionConfig;
    media_moderation: MediaModerationConfig;
    notify_admin_on_action: boolean;
    educate_offender: boolean;
    educate_message: string;
    allowlist_user_ids: string[];
    allowed_domains: string[];
}

export const DEFAULT_REPEAT_OFFENDER_CONFIG: RepeatOffenderConfig = {
    enabled: true,
    strike_window_days: 14,
    escalate_to_hide_at_strike: null,
    escalate_to_delete_at_strike: 2,
    ban_threshold: 3,
    notify_on_ban: true,
};

export const DEFAULT_COORDINATED_DETECTION_CONFIG: CoordinatedDetectionConfig = {
    enabled: true,
    window_seconds: 60,
    distinct_user_threshold: 4,
    action: 'delete_and_ban',
};

export const DEFAULT_ATTACHMENT_GUARD_CONFIG: AttachmentGuardConfig = {
    enabled: false,
    block_images: false,
    block_videos: false,
    block_stickers: false,
    block_gifs: false,
    action: 'hide',
    image_action: null,
    video_action: null,
    sticker_action: null,
    gif_action: null,
};

export const DEFAULT_MEDIA_MODERATION_CONFIG: MediaModerationConfig = {
    enabled: false,
    check_images: true,
    check_videos: false,
    check_stickers: false,
    check_gifs: false,
    check_nsfw: true,
    check_weapons: true,
    check_branded_competitor: false,
    check_scam_screenshot: true,
    check_hate_imagery: true,
    check_qr_codes: true,
    custom_visual_rules: '',
    visual_threshold: 0.75,
    action: 'hide',
};

export const DEFAULT_COMMENT_MODERATION_CONFIG: CommentModerationConfig = {
    enabled: false,
    keyword_filter: {
        enabled: true,
        banned_words: ['scam', 'fake', 'fraud', 'اتنصب', 'خداع'],
        action: 'hide',
    },
    ai_filter: {
        enabled: true,
        toxicity_threshold: 0.7,
        check_profanity: true,
        check_hate_speech: true,
        check_spam_promo: true,
        check_harassment: true,
        check_scam: true,
        custom_rules: '',
        action: 'hide',
    },
    pii_protection: {
        enabled: true,
        block_phone: true,
        block_email: true,
        block_external_links: false,
        action: 'hide',
        phone_action: null,
        email_action: null,
        link_action: null,
    },
    spam_patterns: {
        enabled: true,
        block_caps_lock: false,
        block_emoji_flood: true,
        block_repetition: true,
        block_short_gibberish: true,
    },
    attachment_guard: DEFAULT_ATTACHMENT_GUARD_CONFIG,
    repeat_offender: DEFAULT_REPEAT_OFFENDER_CONFIG,
    coordinated_detection: DEFAULT_COORDINATED_DETECTION_CONFIG,
    media_moderation: DEFAULT_MEDIA_MODERATION_CONFIG,
    notify_admin_on_action: true,
    educate_offender: false,
    educate_message: 'Hi! Your recent comment was hidden because it violated our community guidelines. Feel free to rephrase and try again. 🙌',
    allowlist_user_ids: [],
    allowed_domains: [],
};

/**
 * Page Protocols - All protocol configurations for a page
 */
export interface PageProtocols {
    id: string;
    user_id: string;
    page_id: string;
    urgence: UrgenceConfig;
    anti_spam: AntiSpamConfig;
    engagement: EngagementConfig;
    voice: VoiceConfig;
    anticipatory_soul: AnticipatorySoulConfig;
    comment_bridge: CommentBridgeConfig;
    comment_moderation: CommentModerationConfig;
    created_at: string;
    updated_at: string;
}

export interface PageProtocolsInsert {
    user_id: string;
    page_id: string;
    urgence?: UrgenceConfig;
    anti_spam?: AntiSpamConfig;
    engagement?: EngagementConfig;
    voice?: VoiceConfig;
    anticipatory_soul?: AnticipatorySoulConfig;
    comment_bridge?: CommentBridgeConfig;
    comment_moderation?: CommentModerationConfig;
}

export interface PageProtocolsUpdate {
    urgence?: UrgenceConfig;
    anti_spam?: AntiSpamConfig;
    engagement?: EngagementConfig;
    voice?: VoiceConfig;
    anticipatory_soul?: AnticipatorySoulConfig;
    comment_bridge?: CommentBridgeConfig;
    comment_moderation?: CommentModerationConfig;
    updated_at?: string;
}
