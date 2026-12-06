import { ChatbotSettings, PreferredLanguage, ConversationStyle, TTSMode, TTSVoiceName } from './chatbot_settings.types';

export type AISettingsContextType = {
    settings: ChatbotSettings | null;
    updateSettings: (updates: Partial<ChatbotSettings>) => void;
    loading: boolean;
};

// Language options for UI
export const LANGUAGE_OPTIONS: { value: PreferredLanguage; label: string; flag: string }[] = [
    { value: 'auto', label: 'Auto-Detect (Mirror User)', flag: '🌐' },
    { value: 'ar_DZ', label: 'Algerian Darija', flag: '🇩🇿' },
    { value: 'ar_SA', label: 'Modern Standard Arabic', flag: '🇸🇦' },
    { value: 'ar_EG', label: 'Egyptian Arabic', flag: '🇪🇬' },
    { value: 'fr_FR', label: 'French', flag: '🇫🇷' },
    { value: 'en_US', label: 'English', flag: '🇺🇸' },
    { value: 'es_ES', label: 'Spanish', flag: '🇪🇸' },
    { value: 'de_DE', label: 'German', flag: '🇩🇪' },
    { value: 'it_IT', label: 'Italian', flag: '🇮🇹' },
    { value: 'pt_BR', label: 'Portuguese', flag: '🇧🇷' },
    { value: 'tr_TR', label: 'Turkish', flag: '🇹🇷' },
];

// Conversation style options for UI
export const STYLE_OPTIONS: { value: ConversationStyle; label: string; description: string }[] = [
    { value: 'friendly', label: 'Friendly', description: 'Warm and welcoming, uses emojis.' },
    { value: 'professional', label: 'Professional', description: 'Formal and business-like, no emojis.' },
    { value: 'casual', label: 'Casual', description: 'Simple and direct.' },
    { value: 'formal', label: 'Formal', description: 'Highly respectful, sophisticated language.' },
    { value: 'concise', label: 'Concise', description: 'Short, direct answers with zero fluff.' },
    { value: 'playful', label: 'Playful', description: 'Fun, witty, and full of energy.' },
    { value: 'empathetic', label: 'Empathetic', description: 'Caring and understanding, listens first.' },
    { value: 'persuasive', label: 'Persuasive', description: 'Sales-driven, guides toward the purchase.' },
    { value: 'luxury', label: 'Luxury', description: 'Premium concierge treatment for VIP brands.' },
];

// TTS mode options for UI
export const TTS_MODE_OPTIONS: { value: TTSMode; label: string; labelAr: string; description: string }[] = [
    { value: 'text_only', label: 'Text Only', labelAr: 'نص فقط', description: 'Always send text messages' },
    { value: 'voice_only', label: 'Voice Only', labelAr: 'صوت فقط', description: 'Always send voice messages (vocals)' },
    { value: 'random', label: 'Random', labelAr: 'عشوائي', description: 'Mix of text and voice based on probability' },
    { value: 'ai_decides', label: 'AI Decides', labelAr: 'الذكاء يقرر', description: 'AI chooses the best format for each message' },
];

// TTS voice options for UI (grouped by personality)
export interface TTSVoiceOption {
    value: TTSVoiceName;
    label: string;
    description: string;
    category: 'warm' | 'professional' | 'casual' | 'unique';
}

export const TTS_VOICE_OPTIONS: TTSVoiceOption[] = [
    // Warm & Friendly
    { value: 'Achird', label: 'Achird', description: 'Friendly', category: 'warm' },
    { value: 'Sulafat', label: 'Sulafat', description: 'Warm', category: 'warm' },
    { value: 'Vindemiatrix', label: 'Vindemiatrix', description: 'Gentle', category: 'warm' },
    { value: 'Achernar', label: 'Achernar', description: 'Soft', category: 'warm' },
    { value: 'Despina', label: 'Despina', description: 'Smooth', category: 'warm' },

    // Bright & Upbeat
    { value: 'Zephyr', label: 'Zephyr', description: 'Bright', category: 'casual' },
    { value: 'Puck', label: 'Puck', description: 'Upbeat', category: 'casual' },
    { value: 'Laomedeia', label: 'Laomedeia', description: 'Upbeat', category: 'casual' },
    { value: 'Sadachbia', label: 'Sadachbia', description: 'Lively', category: 'casual' },
    { value: 'Autonoe', label: 'Autonoe', description: 'Bright', category: 'casual' },

    // Professional & Clear
    { value: 'Charon', label: 'Charon', description: 'Informative', category: 'professional' },
    { value: 'Rasalgethi', label: 'Rasalgethi', description: 'Informative', category: 'professional' },
    { value: 'Sadaltager', label: 'Sadaltager', description: 'Knowledgeable', category: 'professional' },
    { value: 'Iapetus', label: 'Iapetus', description: 'Clear', category: 'professional' },
    { value: 'Erinome', label: 'Erinome', description: 'Clear', category: 'professional' },
    { value: 'Algieba', label: 'Algieba', description: 'Smooth', category: 'professional' },
    { value: 'Schedar', label: 'Schedar', description: 'Even', category: 'professional' },

    // Formal & Firm
    { value: 'Kore', label: 'Kore', description: 'Firm', category: 'professional' },
    { value: 'Orus', label: 'Orus', description: 'Firm', category: 'professional' },
    { value: 'Alnilam', label: 'Alnilam', description: 'Firm', category: 'professional' },
    { value: 'Gacrux', label: 'Gacrux', description: 'Mature', category: 'professional' },
    { value: 'Pulcherrima', label: 'Pulcherrima', description: 'Forward', category: 'professional' },

    // Casual & Easy-going
    { value: 'Zubenelgenubi', label: 'Zubenelgenubi', description: 'Casual', category: 'casual' },
    { value: 'Callirrhoe', label: 'Callirrhoe', description: 'Easy-going', category: 'casual' },
    { value: 'Umbriel', label: 'Umbriel', description: 'Easy-going', category: 'casual' },
    { value: 'Aoede', label: 'Aoede', description: 'Breezy', category: 'casual' },

    // Unique Character
    { value: 'Fenrir', label: 'Fenrir', description: 'Excitable', category: 'unique' },
    { value: 'Leda', label: 'Leda', description: 'Youthful', category: 'unique' },
    { value: 'Enceladus', label: 'Enceladus', description: 'Breathy', category: 'unique' },
    { value: 'Algenib', label: 'Algenib', description: 'Gravelly', category: 'unique' },
];
