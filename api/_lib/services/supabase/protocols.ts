/**
 * Protocols Service - Backend API
 * Fetches protocol configurations from Supabase for use in message processing
 */

import { getSupabaseClient } from './client.js';
import type { TTSMode, TTSVoiceName } from './types/index.js';

// ============================================================
// ANTI-SPAM
// ============================================================

/**
 * Anti-Spam protocol configuration
 */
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
    burst_enabled: true,
    burst_delay_seconds: 3,
    max_burst_messages: 5,
    timeout_duration_minutes: 30,
    timeout_ai_decide: false
};

export async function getAntiSpamConfig(pageId: string): Promise<AntiSpamConfig> {
    try {
        const { data, error } = await getSupabaseClient()
            .from('protocols')
            .select('anti_spam')
            .eq('page_id', pageId)
            .single();

        if (error) {
            if (error.code === 'PGRST116') return DEFAULT_ANTI_SPAM_CONFIG;
            console.warn('[DB] getAntiSpamConfig failed:', error.message);
            return DEFAULT_ANTI_SPAM_CONFIG;
        }

        const cfg = data?.anti_spam || {};
        return {
            enabled: cfg.enabled ?? DEFAULT_ANTI_SPAM_CONFIG.enabled,
            auto_block_sentiment: cfg.auto_block_sentiment ?? DEFAULT_ANTI_SPAM_CONFIG.auto_block_sentiment,
            auto_block_repetitive: cfg.auto_block_repetitive ?? DEFAULT_ANTI_SPAM_CONFIG.auto_block_repetitive,
            sensitivity_threshold: cfg.sensitivity_threshold ?? DEFAULT_ANTI_SPAM_CONFIG.sensitivity_threshold,
            burst_enabled: cfg.burst_enabled ?? DEFAULT_ANTI_SPAM_CONFIG.burst_enabled,
            burst_delay_seconds: cfg.burst_delay_seconds ?? DEFAULT_ANTI_SPAM_CONFIG.burst_delay_seconds,
            max_burst_messages: cfg.max_burst_messages ?? DEFAULT_ANTI_SPAM_CONFIG.max_burst_messages,
            timeout_duration_minutes: cfg.timeout_duration_minutes ?? DEFAULT_ANTI_SPAM_CONFIG.timeout_duration_minutes,
            timeout_ai_decide: cfg.timeout_ai_decide ?? DEFAULT_ANTI_SPAM_CONFIG.timeout_ai_decide
        };
    } catch (err) {
        console.error('[DB] getAntiSpamConfig exception:', err);
        return DEFAULT_ANTI_SPAM_CONFIG;
    }
}

// ============================================================
// ENGAGEMENT (Reactions & Quick Replies — TTS moved to VOICE)
// ============================================================

/**
 * Engagement Protocol Configuration
 * Voice/TTS settings have been separated into VoiceConfig.
 */
export interface EngagementConfig {
    enabled: boolean;
    // ── INBOUND reactions ──
    // The CUSTOMER reacts 😍 to one of our messages → the AI writes a text reply
    // about it (see messenger/reaction-handler.ts).
    reactions_enabled: boolean;
    reaction_probability: number;
    // ── OUTBOUND reactions (the opposite direction) ──
    // The AI taps an emoji ON THE CUSTOMER'S message. Deliberately separate from
    // `reactions_enabled`: these are two different features and one toggle must
    // never silently switch off the other.
    /** Master switch for AI-authored emoji reactions. Opt-in. */
    ai_reacts_enabled: boolean;
    /** How often the AI reacts, 0-100. Its own value — NOT reaction_probability. */
    ai_react_probability: number;
    quick_replies_enabled: boolean;
}

export const DEFAULT_ENGAGEMENT_CONFIG: EngagementConfig = {
    enabled: false,
    reactions_enabled: true,
    reaction_probability: 30,
    ai_reacts_enabled: false,
    ai_react_probability: 30,
    quick_replies_enabled: true,
};

export async function getEngagementConfig(pageId: string): Promise<EngagementConfig> {
    try {
        const { data, error } = await getSupabaseClient()
            .from('protocols')
            .select('engagement')
            .eq('page_id', pageId)
            .single();

        if (error) {
            if (error.code === 'PGRST116') return DEFAULT_ENGAGEMENT_CONFIG;
            console.warn('[DB] getEngagementConfig failed:', error.message);
            return DEFAULT_ENGAGEMENT_CONFIG;
        }

        const cfg = data?.engagement || {};
        return {
            enabled: cfg.enabled ?? DEFAULT_ENGAGEMENT_CONFIG.enabled,
            reactions_enabled: cfg.reactions_enabled ?? DEFAULT_ENGAGEMENT_CONFIG.reactions_enabled,
            reaction_probability: cfg.reaction_probability ?? DEFAULT_ENGAGEMENT_CONFIG.reaction_probability,
            ai_reacts_enabled: cfg.ai_reacts_enabled ?? DEFAULT_ENGAGEMENT_CONFIG.ai_reacts_enabled,
            ai_react_probability: cfg.ai_react_probability ?? DEFAULT_ENGAGEMENT_CONFIG.ai_react_probability,
            quick_replies_enabled: cfg.quick_replies_enabled ?? DEFAULT_ENGAGEMENT_CONFIG.quick_replies_enabled,
        };
    } catch (err) {
        console.error('[DB] getEngagementConfig exception:', err);
        return DEFAULT_ENGAGEMENT_CONFIG;
    }
}

// ============================================================
// VOICE (Dedicated TTS Protocol — formerly inside Engagement)
// ============================================================

/**
 * Voice Protocol Configuration
 * Controls when & how Gemini TTS is used to respond with voice messages.
 * Supports Audio Tags annotation and structured Audio Profiles (Gemini 3.1).
 */
export interface VoiceConfig {
    enabled: boolean;
    tts_mode: TTSMode;
    tts_probability: number;
    tts_voice: TTSVoiceName | null;
    /** Optional free-form natural language persona/style hint for the TTS model */
    voice_style_prompt: string | null;

    // ── Audio Tags & Profile (Gemini 3.1 TTS) ──

    /** Enable the Speech Annotator to inject audio tags for emotional delivery */
    audio_tags_enabled: boolean;
    /** Character persona name for the voice (e.g. "Sara — Friendly Support Agent") */
    audio_profile_name: string | null;
    /** Scene description for the TTS model */
    audio_profile_scene: string | null;
    /** Director's notes — vocal style, pace, and delivery guidance */
    director_notes: string | null;
    voice_profiles?: Record<string, {
        audio_profile_name: string | null;
        audio_profile_scene: string | null;
        director_notes: string | null;
        voice_style_prompt: string | null;
    }>;

    // ── Adaptive Voice Persona (per-customer delivery tuning) ──

    /** AI re-tunes voice delivery per customer based on their talking style */
    adaptive_persona_enabled?: boolean;
    /** How strongly the delivery mirrors the customer: subtle | balanced | full */
    adaptive_persona_intensity?: 'subtle' | 'balanced' | 'full';
    /**
     * How learned notes merge with the owner's Director's Notes:
     * 'append' (default) layers them after; 'replace' swaps them out entirely.
     */
    adaptive_persona_mode?: 'append' | 'replace';
}

export const DEFAULT_VOICE_CONFIG: VoiceConfig = {
    enabled: false,
    tts_mode: 'text_only',
    tts_probability: 50,
    tts_voice: null,
    voice_style_prompt: null,
    audio_tags_enabled: false,
    audio_profile_name: null,
    audio_profile_scene: null,
    director_notes: null,
    voice_profiles: {},
};

/**
 * Get Voice protocol configuration for a page.
 * Returns defaults if no row exists yet.
 */
export async function getVoiceConfig(pageId: string): Promise<VoiceConfig> {
    try {
        const { data, error } = await getSupabaseClient()
            .from('protocols')
            .select('voice')
            .eq('page_id', pageId)
            .single();

        if (error) {
            if (error.code === 'PGRST116') return DEFAULT_VOICE_CONFIG;
            console.warn('[DB] getVoiceConfig failed:', error.message);
            return DEFAULT_VOICE_CONFIG;
        }

        const cfg = data?.voice || {};
        return {
            enabled: cfg.enabled ?? DEFAULT_VOICE_CONFIG.enabled,
            tts_mode: cfg.tts_mode ?? DEFAULT_VOICE_CONFIG.tts_mode,
            tts_probability: cfg.tts_probability ?? DEFAULT_VOICE_CONFIG.tts_probability,
            tts_voice: cfg.tts_voice ?? DEFAULT_VOICE_CONFIG.tts_voice,
            voice_style_prompt: cfg.voice_style_prompt ?? DEFAULT_VOICE_CONFIG.voice_style_prompt,
            audio_tags_enabled: cfg.audio_tags_enabled ?? DEFAULT_VOICE_CONFIG.audio_tags_enabled,
            audio_profile_name: cfg.audio_profile_name ?? DEFAULT_VOICE_CONFIG.audio_profile_name,
            audio_profile_scene: cfg.audio_profile_scene ?? DEFAULT_VOICE_CONFIG.audio_profile_scene,
            director_notes: cfg.director_notes ?? DEFAULT_VOICE_CONFIG.director_notes,
            voice_profiles: cfg.voice_profiles ?? DEFAULT_VOICE_CONFIG.voice_profiles,
            // Adaptive Voice Persona — these MUST pass through: dropping them
            // here silently disables the whole self-tuning feature downstream.
            adaptive_persona_enabled: cfg.adaptive_persona_enabled ?? false,
            adaptive_persona_intensity: cfg.adaptive_persona_intensity ?? 'balanced',
            adaptive_persona_mode: cfg.adaptive_persona_mode ?? 'append',
        };
    } catch (err) {
        console.error('[DB] getVoiceConfig exception:', err);
        return DEFAULT_VOICE_CONFIG;
    }
}

// ============================================================
// ANTICIPATORY SOUL
// ============================================================

export interface AnticipatorySoulConfig {
    enabled: boolean;
    wait_hours: number;
    max_repetitions: number;
    repetition_interval_hours: number;
    custom_instruction: string | null;
    mission: Record<string, unknown>;
    constitution: Record<string, unknown>;
    nudge_lab: Record<string, unknown>;
    director_governance: Record<string, unknown>;
}

export const DEFAULT_ANTICIPATORY_SOUL_CONFIG: AnticipatorySoulConfig = {
    enabled: false,
    wait_hours: 5,
    max_repetitions: 1,
    repetition_interval_hours: 5,
    custom_instruction: null,
    mission: { key: 'general_guidance', purpose: "Help people successfully continue toward this page's goal.", success_definition: 'The person receives useful help and reaches the next meaningful outcome.' },
    constitution: { timezone: 'Africa/Lagos', quiet_hours_start: 22, quiet_hours_end: 8, max_proactive_per_7d: 2, min_gap_hours: 12, auto_send_min_confidence: 0.75, sensitive_topics: [] },
    nudge_lab: { enabled: true, exploration_rate: 0.15, min_samples: 20, approved_strategies: ['guidance', 'reassurance', 'progress_summary', 'resource', 'human_help'] },
    director_governance: { enabled: true, min_samples: 20, negative_rate_threshold: 0.2 },
};

export async function getAnticipatorySoulConfig(pageId: string): Promise<AnticipatorySoulConfig> {
    try {
        const { data, error } = await getSupabaseClient()
            .from('protocols')
            .select('anticipatory_soul')
            .eq('page_id', pageId)
            .single();

        if (error) {
            if (error.code === 'PGRST116') return DEFAULT_ANTICIPATORY_SOUL_CONFIG;
            console.warn('[DB] getAnticipatorySoulConfig failed:', error.message);
            return DEFAULT_ANTICIPATORY_SOUL_CONFIG;
        }

        const cfg = data?.anticipatory_soul || {};
        return {
            enabled: cfg.enabled ?? DEFAULT_ANTICIPATORY_SOUL_CONFIG.enabled,
            wait_hours: cfg.wait_hours ?? DEFAULT_ANTICIPATORY_SOUL_CONFIG.wait_hours,
            max_repetitions: cfg.max_repetitions ?? DEFAULT_ANTICIPATORY_SOUL_CONFIG.max_repetitions,
            repetition_interval_hours: cfg.repetition_interval_hours ?? DEFAULT_ANTICIPATORY_SOUL_CONFIG.repetition_interval_hours,
            custom_instruction: cfg.custom_instruction ?? DEFAULT_ANTICIPATORY_SOUL_CONFIG.custom_instruction,
            mission: { ...DEFAULT_ANTICIPATORY_SOUL_CONFIG.mission, ...(cfg.mission || {}) },
            constitution: { ...DEFAULT_ANTICIPATORY_SOUL_CONFIG.constitution, ...(cfg.constitution || {}) },
            nudge_lab: { ...DEFAULT_ANTICIPATORY_SOUL_CONFIG.nudge_lab, ...(cfg.nudge_lab || {}) },
            director_governance: { ...DEFAULT_ANTICIPATORY_SOUL_CONFIG.director_governance, ...(cfg.director_governance || {}) },
        };
    } catch (err) {
        console.error('[DB] getAnticipatorySoulConfig exception:', err);
        return DEFAULT_ANTICIPATORY_SOUL_CONFIG;
    }
}

// ============================================================
// COMMENT BRIDGE
// ============================================================

/** Scope mode for post-level Bridge filtering. */
export type CommentBridgeScopeMode = 'all_posts' | 'whitelist' | 'blacklist';

/**
 * What makes the Bridge fire on a given comment. Mutually exclusive:
 *   `keywords`  — only comments matching the keyword list (optionally widened
 *                 by Smart Keywords AI). The precise, campaign-style trigger.
 *   `questions` — AI reads every comment and fires only on genuine questions /
 *                 buying inquiries ("بكم؟", "كاين توصيل؟", "available?"); skips
 *                 compliments, emojis, tags and noise.
 *   `all`       — fire on EVERY comment. "Reply to everyone, never miss anyone."
 */
export type CommentBridgeTriggerMode = 'keywords' | 'questions' | 'all';

/**
 * WHERE the Bridge places its reply:
 *   `dm`     — DM the commenter privately (+ optional public acknowledgment).
 *              The classic comment→DM sales handoff.
 *   `public` — answer publicly right under the comment, no DM. Builds visible
 *              social proof and works even when the 24h DM window is closed.
 */
export type CommentBridgeReplyDestination = 'dm' | 'public';

/**
 * How the Bridge treats a comment that is a REPLY to another comment
 * (user replying to another user in the thread — NOT a top-level comment):
 *   `ai`    — the AI reads the parent comment + the reply and decides whether
 *             jumping in is appropriate (e.g. the reply asks the page a real
 *             question) or whether two people are just talking to each other.
 *   `never` — nested replies to OTHER USERS are always ignored.
 * Replies to the PAGE'S OWN comments are always engaged in both modes —
 * that's a customer talking directly to us, a conversation continuation.
 */
export type CommentBridgeReplyToRepliesMode = 'ai' | 'never';

/** Per-post override — only the fields the operator wants to differ from defaults. */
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
    /**
     * DM mode only. When false, the Bridge goes straight to the private reply
     * with NO public comment under the post. When true, it first posts a public
     * acknowledgment (which boosts the post's reach) before the DM.
     */
    public_reply_enabled: boolean;
    /**
     * When true, that public acknowledgment is WRITTEN by the AI in the page's
     * language/persona, grounded in the customer's comment, instead of posting
     * the fixed `public_reply` template. The template stays as the fallback if
     * generation fails — the ack never goes silent.
     */
    public_reply_ai: boolean;
    /**
     * When true, the first private message is GENERATED by the AI answering
     * the customer's actual comment (grounded in the post), instead of sending
     * the static `private_intro` template. The template becomes the fallback
     * if generation fails.
     */
    ai_reply: boolean;
    /**
     * Decides WHICH comments the Bridge reacts to. See CommentBridgeTriggerMode.
     * `keywords` is the legacy/default behaviour; `keywords` + `ai_filtering`
     * together reproduce the old "Smart Keywords AI" gate. `questions` and `all`
     * ignore the keyword list entirely.
     */
    trigger_mode: CommentBridgeTriggerMode;
    /**
     * Free-text audience rule the operator writes in plain language to tell the
     * AI WHO/WHAT to answer — e.g. "ردّ فقط على الأسئلة الجدية، تجاهل الإيموجي
     * والكومنتات المضحكة". Runs as an extra AI gate AFTER the trigger mode
     * passes, on TOP of any mode (keywords/questions/all). Empty = ignored.
     */
    reply_audience_rule: string;
    /**
     * Where the reply lands. `dm` (default) keeps the classic comment→DM
     * handoff; `public` answers right under the comment with no DM at all.
     */
    reply_destination: CommentBridgeReplyDestination;
    /**
     * Public-mode AI instructions — rules the operator gives the AI for HOW to
     * write the public reply (tone, what to include/avoid, length). Public mode
     * is ALWAYS AI-generated (no fixed template); this steers it. Empty = the
     * AI just answers in the page persona. Ignored in DM mode.
     */
    public_instructions: string;
    /**
     * When AI Reply is on, also download the post's images/videos and feed
     * them (plus engagement counts) to Gemini so the reply is grounded in the
     * ACTUAL post content, not just its caption. Media exceeding Gemini's
     * inline limits is skipped automatically. Default true.
     */
    analyze_post_media: boolean;
    /**
     * Policy for comments that are replies to OTHER commenters. See
     * CommentBridgeReplyToRepliesMode. Replies to the page's own comments are
     * always engaged. Default 'ai' (the AI decides case by case).
     */
    reply_to_replies: CommentBridgeReplyToRepliesMode;

    // ── Phase 2: Post Scoping ──
    /**
     * `all_posts`  — fire on every page post (default; backward-compatible)
     * `whitelist`  — fire ONLY on posts in `selected_post_ids`
     * `blacklist`  — fire on ALL posts EXCEPT those in `excluded_post_ids`
     */
    scope_mode: CommentBridgeScopeMode;
    /** Post IDs (short form OR full prefixed form — normalized at runtime). */
    selected_post_ids: string[];
    excluded_post_ids: string[];
    /**
     * Per-post overrides. Key = post short_id. Each entry only contains the
     * fields the operator wants to override; all other fields fall back to
     * the page-level defaults.
     */
    post_overrides: Record<string, CommentBridgePostOverride>;
}

export const DEFAULT_COMMENT_BRIDGE_CONFIG: CommentBridgeConfig = {
    enabled: false,
    keywords: ["بكم", "السعر"],
    public_reply: "تم الرد في الخاص ✅",
    private_intro: "أهلاً بك!",
    ai_filtering: true,
    // On by default: this is what pre-toggle configs already did (a non-empty
    // public_reply was always posted), so existing pages keep their behaviour.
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

export async function getCommentBridgeConfig(pageId: string): Promise<CommentBridgeConfig> {
    try {
        const { data, error } = await getSupabaseClient()
            .from('protocols')
            .select('comment_bridge')
            .eq('page_id', pageId)
            .single();

        if (error) {
            if (error.code === 'PGRST116') return DEFAULT_COMMENT_BRIDGE_CONFIG;
            console.warn('[DB] getCommentBridgeConfig failed:', error.message);
            return DEFAULT_COMMENT_BRIDGE_CONFIG;
        }

        const cfg = (data?.comment_bridge || {}) as Partial<CommentBridgeConfig>;
        return {
            enabled: cfg.enabled ?? DEFAULT_COMMENT_BRIDGE_CONFIG.enabled,
            keywords: cfg.keywords ?? DEFAULT_COMMENT_BRIDGE_CONFIG.keywords,
            public_reply: cfg.public_reply ?? DEFAULT_COMMENT_BRIDGE_CONFIG.public_reply,
            private_intro: cfg.private_intro ?? DEFAULT_COMMENT_BRIDGE_CONFIG.private_intro,
            ai_filtering: cfg.ai_filtering ?? DEFAULT_COMMENT_BRIDGE_CONFIG.ai_filtering,
            // Back-compat: before this toggle existed, the ack was posted iff
            // `public_reply` was non-empty — so derive the old behaviour from
            // the template rather than forcing it on for pages that cleared it.
            public_reply_enabled: cfg.public_reply_enabled ?? !!(cfg.public_reply ?? DEFAULT_COMMENT_BRIDGE_CONFIG.public_reply).trim(),
            public_reply_ai: cfg.public_reply_ai ?? DEFAULT_COMMENT_BRIDGE_CONFIG.public_reply_ai,
            ai_reply: cfg.ai_reply ?? DEFAULT_COMMENT_BRIDGE_CONFIG.ai_reply,
            // Back-compat: configs saved before trigger_mode existed fall back to
            // 'keywords' — exactly the behaviour they already had.
            trigger_mode: cfg.trigger_mode ?? DEFAULT_COMMENT_BRIDGE_CONFIG.trigger_mode,
            reply_audience_rule: cfg.reply_audience_rule ?? DEFAULT_COMMENT_BRIDGE_CONFIG.reply_audience_rule,
            // Back-compat: pre-existing configs DM'd by default.
            reply_destination: cfg.reply_destination ?? DEFAULT_COMMENT_BRIDGE_CONFIG.reply_destination,
            public_instructions: cfg.public_instructions ?? DEFAULT_COMMENT_BRIDGE_CONFIG.public_instructions,
            analyze_post_media: cfg.analyze_post_media ?? DEFAULT_COMMENT_BRIDGE_CONFIG.analyze_post_media,
            // Back-compat: configs saved before reply_to_replies existed let the
            // AI decide — the smart default that never ignores a real customer.
            reply_to_replies: cfg.reply_to_replies ?? DEFAULT_COMMENT_BRIDGE_CONFIG.reply_to_replies,
            scope_mode: cfg.scope_mode ?? DEFAULT_COMMENT_BRIDGE_CONFIG.scope_mode,
            selected_post_ids: cfg.selected_post_ids ?? DEFAULT_COMMENT_BRIDGE_CONFIG.selected_post_ids,
            excluded_post_ids: cfg.excluded_post_ids ?? DEFAULT_COMMENT_BRIDGE_CONFIG.excluded_post_ids,
            post_overrides: cfg.post_overrides ?? DEFAULT_COMMENT_BRIDGE_CONFIG.post_overrides,
        };
    } catch (err) {
        console.error('[DB] getCommentBridgeConfig exception:', err);
        return DEFAULT_COMMENT_BRIDGE_CONFIG;
    }
}



// ============================================================
// COMMENT MODERATION (Public-Facing Comment Defense)
// ============================================================

export type ModerationAction = 'hide' | 'delete' | 'flag_only';

/**
 * Repeat Offender Tracker — strikes accumulate per (page, user) inside a
 * rolling window. The ladder lets the operator escalate the *response*
 * separately from the *original detection*: a comment that the keyword
 * filter only wanted to hide can be force-deleted on the user's 2nd strike
 * and force-banned on the 3rd.
 *
 * Action ranking (weakest → strongest): flag_only < hide < delete < ban.
 * The ladder *only ever upgrades*; it never downgrades the detector's
 * original verdict.
 */
export interface RepeatOffenderConfig {
    enabled: boolean;
    /** Strikes older than this don't count toward any ladder rung. */
    strike_window_days: number;

    /** Force the action to `hide` once the user reaches this strike count.
     *  null = disabled (skip this rung). */
    escalate_to_hide_at_strike: number | null;
    /** Force the action to `delete` once the user reaches this strike count.
     *  null = disabled (skip this rung). */
    escalate_to_delete_at_strike: number | null;
    /** Strike count that triggers a page-level ban (0 = disabled). */
    ban_threshold: number;

    /** Notify admin every time the ladder escalates (delete-upgrade or ban). */
    notify_on_ban: boolean;
}

/**
 * Coordinated Spam Detection — detects bot-net comment attacks where N
 * distinct users post near-identical content within a short window.
 */
export interface CoordinatedDetectionConfig {
    enabled: boolean;
    /** Sliding window in seconds. Typical: 30–120. */
    window_seconds: number;
    /** Distinct user ids needed to call it a coordinated attack. */
    distinct_user_threshold: number;
    /** Action to take on the cluster. */
    action: 'delete' | 'delete_and_ban';
}

/**
 * Attachment Guard — hard-rule layer. If enabled, ANY comment that has an
 * attachment of a flagged kind is auto-actioned without an AI call.
 * Per-kind actions let the operator say "always delete videos but only
 * hide stickers", for example.
 */
export interface AttachmentGuardConfig {
    enabled: boolean;
    block_images: boolean;
    block_videos: boolean;
    block_stickers: boolean;
    block_gifs: boolean;
    /** Default action when a per-kind override isn't set. */
    action: ModerationAction;
    /** Per-kind action overrides. null = inherit from `action`. */
    image_action: ModerationAction | null;
    video_action: ModerationAction | null;
    sticker_action: ModerationAction | null;
    gif_action: ModerationAction | null;
}

/**
 * Image / Sticker / Video Moderation — Gemini multimodal classifier.
 * Runs only on comments that have an attachment AND haven't already been
 * caught by a text rule.
 */
export interface MediaModerationConfig {
    enabled: boolean;
    check_images: boolean;
    check_videos: boolean;
    check_stickers: boolean;
    check_gifs: boolean;
    /** Per-axis vision toggles, mirroring the AI text checks. */
    check_nsfw: boolean;
    check_weapons: boolean;
    check_branded_competitor: boolean;
    check_scam_screenshot: boolean;
    check_hate_imagery: boolean;
    check_qr_codes: boolean;
    /** Operator-written natural-language visual policy. Empty = ignored. */
    custom_visual_rules: string;
    /** Confidence floor before we act. */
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
        toxicity_threshold: number; // 0.0 - 1.0
        check_profanity: boolean;
        check_hate_speech: boolean;
        check_spam_promo: boolean;
        check_harassment: boolean;
        check_scam: boolean;
        /** Operator-written natural-language policy. The classifier treats this
         *  as an ADDITIONAL axis on top of the 5 fixed checks. Empty = ignored. */
        custom_rules: string;
        action: ModerationAction;
    };
    pii_protection: {
        enabled: boolean;
        block_phone: boolean;
        block_email: boolean;
        block_external_links: boolean;
        /** @deprecated kept for backward compat — falls back when per-rule actions are missing. */
        action: ModerationAction;
        /** Per-rule action override. Falls back to `action` if null. */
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
    /**
     * Attachment Guard — a hard rule layer that blocks comments containing
     * media outright, without spending a Gemini call. Use this when the
     * page wants text-only conversations (Q&A pages, customer support
     * threads where image spam is rampant). For nuanced visual moderation,
     * keep `media_moderation` enabled instead.
     */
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
    repeat_offender: DEFAULT_REPEAT_OFFENDER_CONFIG,
    coordinated_detection: DEFAULT_COORDINATED_DETECTION_CONFIG,
    media_moderation: DEFAULT_MEDIA_MODERATION_CONFIG,
    attachment_guard: DEFAULT_ATTACHMENT_GUARD_CONFIG,
    notify_admin_on_action: true,
    educate_offender: false,
    educate_message: 'Hi! Your recent comment was hidden because it violated our community guidelines. Feel free to rephrase and try again. 🙌',
    allowlist_user_ids: [],
    allowed_domains: [],
};

export async function getCommentModerationConfig(pageId: string): Promise<CommentModerationConfig> {
    try {
        const { data, error } = await getSupabaseClient()
            .from('protocols')
            .select('comment_moderation')
            .eq('page_id', pageId)
            .single();

        if (error) {
            if (error.code === 'PGRST116') return DEFAULT_COMMENT_MODERATION_CONFIG;
            console.warn('[DB] getCommentModerationConfig failed:', error.message);
            return DEFAULT_COMMENT_MODERATION_CONFIG;
        }

        const cfg = (data?.comment_moderation || {}) as Partial<CommentModerationConfig>;
        return {
            enabled: cfg.enabled ?? DEFAULT_COMMENT_MODERATION_CONFIG.enabled,
            keyword_filter: { ...DEFAULT_COMMENT_MODERATION_CONFIG.keyword_filter, ...(cfg.keyword_filter || {}) },
            ai_filter: { ...DEFAULT_COMMENT_MODERATION_CONFIG.ai_filter, ...(cfg.ai_filter || {}) },
            pii_protection: { ...DEFAULT_COMMENT_MODERATION_CONFIG.pii_protection, ...(cfg.pii_protection || {}) },
            spam_patterns: { ...DEFAULT_COMMENT_MODERATION_CONFIG.spam_patterns, ...(cfg.spam_patterns || {}) },
            repeat_offender: { ...DEFAULT_REPEAT_OFFENDER_CONFIG, ...(cfg.repeat_offender || {}) },
            coordinated_detection: { ...DEFAULT_COORDINATED_DETECTION_CONFIG, ...(cfg.coordinated_detection || {}) },
            media_moderation: { ...DEFAULT_MEDIA_MODERATION_CONFIG, ...(cfg.media_moderation || {}) },
            attachment_guard: { ...DEFAULT_ATTACHMENT_GUARD_CONFIG, ...(cfg.attachment_guard || {}) },
            notify_admin_on_action: cfg.notify_admin_on_action ?? DEFAULT_COMMENT_MODERATION_CONFIG.notify_admin_on_action,
            educate_offender: cfg.educate_offender ?? DEFAULT_COMMENT_MODERATION_CONFIG.educate_offender,
            educate_message: cfg.educate_message ?? DEFAULT_COMMENT_MODERATION_CONFIG.educate_message,
            allowlist_user_ids: cfg.allowlist_user_ids ?? DEFAULT_COMMENT_MODERATION_CONFIG.allowlist_user_ids,
            allowed_domains: cfg.allowed_domains ?? DEFAULT_COMMENT_MODERATION_CONFIG.allowed_domains,
        };
    } catch (err) {
        console.error('[DB] getCommentModerationConfig exception:', err);
        return DEFAULT_COMMENT_MODERATION_CONFIG;
    }
}
