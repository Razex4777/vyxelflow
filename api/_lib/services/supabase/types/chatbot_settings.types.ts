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
 * ChatbotSettings - Core AI behavior configuration
 * Note: Reactions, Quick Replies, and TTS settings have been moved to:
 * protocols.engagement (EngagementConfig) - see protocols.ts
 */
export interface ChatbotSettings {
    id: string;
    page_id: string;
    is_custom_prompt_enabled: boolean;
    system_prompt_custom: string | null;
    preferred_language: PreferredLanguage;
    conversation_style: ConversationStyle;

    // Safety
    auto_blacklist_enabled: boolean;

    // AI Parameters
    temperature: number;

    // Human Takeover & Smart Resume (baseline behavior — independent of the Urgence protocol)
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

    // Status
    chatbot_active: boolean;
    created_at: string;
    updated_at: string;
}
