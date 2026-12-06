export type PreferredLanguage =
    | 'auto'
    | 'ar_DZ' | 'ar_SA' | 'ar_EG'
    | 'fr_FR' | 'en_US'
    | 'es_ES' | 'de_DE' | 'it_IT'
    | 'pt_BR' | 'tr_TR';
export type ConversationStyle =
    | 'friendly' | 'professional' | 'casual' | 'formal' | 'concise'
    | 'playful' | 'empathetic' | 'persuasive' | 'luxury';

/** TTS Message Mode - determines when to use voice messages */
export type TTSMode = 'text_only' | 'voice_only' | 'random' | 'ai_decides';

/** Available TTS voice names from Gemini */
export type TTSVoiceName =
    | 'Zephyr' | 'Puck' | 'Charon' | 'Kore' | 'Fenrir' | 'Leda'
    | 'Orus' | 'Aoede' | 'Callirrhoe' | 'Autonoe' | 'Enceladus' | 'Iapetus'
    | 'Umbriel' | 'Algieba' | 'Despina' | 'Erinome' | 'Algenib' | 'Rasalgethi'
    | 'Laomedeia' | 'Achernar' | 'Alnilam' | 'Schedar' | 'Gacrux' | 'Pulcherrima'
    | 'Achird' | 'Zubenelgenubi' | 'Vindemiatrix' | 'Sadachbia' | 'Sadaltager' | 'Sulafat';

/** Percentage value constrained to 0-100 inclusive range */
export type Percentage = number;

/** Clamps a value to valid percentage range (0-100) */
export function clampPercentage(value: number): Percentage {
    return Math.max(0, Math.min(100, Math.round(value)));
}

/**
 * Temperature value for AI model generation.
 * Controls randomness/creativity of responses.
 * @range 0.0 - 2.0 (inclusive)
 * @default 1.0
 * - 0.0: Deterministic, focused responses
 * - 1.0: Balanced creativity (default)
 * - 2.0: Maximum creativity/randomness
 */
export type Temperature = number;

/** Default temperature value */
export const DEFAULT_TEMPERATURE: Temperature = 1.0;

/** Minimum allowed temperature */
export const MIN_TEMPERATURE: Temperature = 0.0;

/** Maximum allowed temperature */
export const MAX_TEMPERATURE: Temperature = 2.0;

/**
 * Clamps and validates a temperature value to the valid range (0.0-2.0).
 * Handles NaN, Infinity, and out-of-range values.
 * @param value - The temperature value to validate
 * @returns A valid temperature within 0.0-2.0 range
 */
export function clampTemperature(value: number): Temperature {
    // Handle NaN and Infinity - return default
    if (!Number.isFinite(value)) {
        return DEFAULT_TEMPERATURE;
    }
    return Math.max(MIN_TEMPERATURE, Math.min(MAX_TEMPERATURE, value));
}

/**
 * Validates if a temperature value is within the allowed range.
 * @param value - The temperature value to check
 * @returns true if valid, false otherwise
 */
export function isValidTemperature(value: number): value is Temperature {
    return Number.isFinite(value) && value >= MIN_TEMPERATURE && value <= MAX_TEMPERATURE;
}

/**
 * ChatbotSettings - Core AI behavior configuration
 * Note: Reactions, Quick Replies, and TTS settings have been moved to:
 * protocols.engagement (EngagementConfig) - see protocols.types.ts
 */
export interface ChatbotSettings {
    id: string;
    page_id: string;

    // Custom System Prompt
    is_custom_prompt_enabled: boolean;
    system_prompt_custom: string | null;

    // Language & Style
    preferred_language: PreferredLanguage;
    conversation_style: ConversationStyle;

    // Safety
    auto_blacklist_enabled: boolean;

    // Status
    chatbot_active: boolean;

    // AI Parameters
    /**
     * AI generation temperature (0.0-2.0).
     * Controls response creativity/randomness.
     * @see clampTemperature for validation
     */
    temperature: Temperature;

    // Human Takeover & Smart Resume (baseline — controlled here, independent of the Urgence protocol)
    /** Master switch: when false, the AI is never muted by a human reply. */
    human_takeover_enabled: boolean;
    /** Minutes of human inactivity before the AI auto-resumes (sliding window). */
    resume_timeout_minutes: number;
    /** Unattended customer messages during handover before the AI resumes (1 = next message wakes it). */
    max_unattended_messages: number;
    /** When true, a dedicated cron actively answers a client left waiting past the inactivity window. */
    proactive_resume: boolean;

    // Ask-the-Owner / Knowledge-Gap escalation (baseline — General → AI settings)
    /** Master switch: when true, the AI escalates unknown facts to the owner instead of guessing. */
    ask_owner_enabled: boolean;
    /** Minutes the AI waits for the owner's answer before un-muting and sending the honest fallback. */
    ask_owner_sla_minutes: number;
    /** When true, the customer receives a holding message the moment the AI escalates. */
    ask_owner_holding_enabled: boolean;
    /** Custom holding message; null falls back to the built-in default copy. */
    ask_owner_holding_message: string | null;

    // Timestamps
    created_at: string;
    updated_at: string;
}

export interface ChatbotSettingsInsert {
    page_id: string;
    is_custom_prompt_enabled?: boolean;
    system_prompt_custom?: string | null;
    preferred_language?: PreferredLanguage;
    conversation_style?: ConversationStyle;
    auto_blacklist_enabled?: boolean;
    temperature?: Temperature;
    chatbot_active?: boolean;
    human_takeover_enabled?: boolean;
    resume_timeout_minutes?: number;
    max_unattended_messages?: number;
    proactive_resume?: boolean;
    ask_owner_enabled?: boolean;
    ask_owner_sla_minutes?: number;
    ask_owner_holding_enabled?: boolean;
    ask_owner_holding_message?: string | null;
}

export interface ChatbotSettingsUpdate {
    is_custom_prompt_enabled?: boolean;
    system_prompt_custom?: string | null;
    preferred_language?: PreferredLanguage;
    conversation_style?: ConversationStyle;
    auto_blacklist_enabled?: boolean;
    temperature?: Temperature;
    chatbot_active?: boolean;
    human_takeover_enabled?: boolean;
    resume_timeout_minutes?: number;
    max_unattended_messages?: number;
    proactive_resume?: boolean;
    ask_owner_enabled?: boolean;
    ask_owner_sla_minutes?: number;
    ask_owner_holding_enabled?: boolean;
    ask_owner_holding_message?: string | null;
    updated_at?: string;
}
