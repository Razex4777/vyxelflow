/**
 * TTS Voice Configuration
 * Maps languages to appropriate Gemini TTS voices
 * 
 * Voice characteristics from Gemini docs:
 * - Zephyr: Bright
 * - Puck: Upbeat
 * - Charon: Informative
 * - Kore: Firm
 * - Fenrir: Excitable
 * - Leda: Youthful
 * - Orus: Firm
 * - Aoede: Breezy
 * - Callirrhoe: Easy-going
 * - Autonoe: Bright
 * - Enceladus: Breathy
 * - Iapetus: Clear
 * - Umbriel: Easy-going
 * - Algieba: Smooth
 * - Despina: Smooth
 * - Erinome: Clear
 * - Algenib: Gravelly
 * - Rasalgethi: Informative
 * - Laomedeia: Upbeat
 * - Achernar: Soft
 * - Alnilam: Firm
 * - Schedar: Even
 * - Gacrux: Mature
 * - Pulcherrima: Forward
 * - Achird: Friendly
 * - Zubenelgenubi: Casual
 * - Vindemiatrix: Gentle
 * - Sadachbia: Lively
 * - Sadaltager: Knowledgeable
 * - Sulafat: Warm
 */

import type { PreferredLanguage, ConversationStyle } from '../../services/supabase/types/index.js';

// ============================================
// TYPES
// ============================================

export type VoiceName =
  | 'Zephyr' | 'Puck' | 'Charon' | 'Kore' | 'Fenrir' | 'Leda'
  | 'Orus' | 'Aoede' | 'Callirrhoe' | 'Autonoe' | 'Enceladus' | 'Iapetus'
  | 'Umbriel' | 'Algieba' | 'Despina' | 'Erinome' | 'Algenib' | 'Rasalgethi'
  | 'Laomedeia' | 'Achernar' | 'Alnilam' | 'Schedar' | 'Gacrux' | 'Pulcherrima'
  | 'Achird' | 'Zubenelgenubi' | 'Vindemiatrix' | 'Sadachbia' | 'Sadaltager' | 'Sulafat';

export interface VoiceConfig {
  name: VoiceName;
  description: string;
  bestFor: string[];
}

// ============================================
// VOICE CATALOG
// ============================================

export const VOICE_CATALOG: Record<VoiceName, VoiceConfig> = {
  // Bright/Upbeat voices - great for friendly interactions
  Zephyr: { name: 'Zephyr', description: 'Bright', bestFor: ['friendly', 'casual'] },
  Puck: { name: 'Puck', description: 'Upbeat', bestFor: ['friendly', 'casual'] },
  Laomedeia: { name: 'Laomedeia', description: 'Upbeat', bestFor: ['friendly'] },
  Sadachbia: { name: 'Sadachbia', description: 'Lively', bestFor: ['friendly', 'casual'] },

  // Warm/Friendly voices - great for customer service
  Achird: { name: 'Achird', description: 'Friendly', bestFor: ['friendly', 'casual'] },
  Sulafat: { name: 'Sulafat', description: 'Warm', bestFor: ['friendly', 'professional'] },
  Vindemiatrix: { name: 'Vindemiatrix', description: 'Gentle', bestFor: ['friendly', 'formal'] },

  // Professional/Informative voices
  Charon: { name: 'Charon', description: 'Informative', bestFor: ['professional', 'formal'] },
  Rasalgethi: { name: 'Rasalgethi', description: 'Informative', bestFor: ['professional'] },
  Sadaltager: { name: 'Sadaltager', description: 'Knowledgeable', bestFor: ['professional', 'formal'] },

  // Firm/Clear voices - great for formal settings
  Kore: { name: 'Kore', description: 'Firm', bestFor: ['professional', 'formal'] },
  Orus: { name: 'Orus', description: 'Firm', bestFor: ['formal'] },
  Alnilam: { name: 'Alnilam', description: 'Firm', bestFor: ['formal', 'professional'] },
  Iapetus: { name: 'Iapetus', description: 'Clear', bestFor: ['professional'] },
  Erinome: { name: 'Erinome', description: 'Clear', bestFor: ['professional', 'formal'] },

  // Casual/Easy-going voices
  Zubenelgenubi: { name: 'Zubenelgenubi', description: 'Casual', bestFor: ['casual'] },
  Callirrhoe: { name: 'Callirrhoe', description: 'Easy-going', bestFor: ['casual', 'friendly'] },
  Umbriel: { name: 'Umbriel', description: 'Easy-going', bestFor: ['casual'] },

  // Smooth voices
  Algieba: { name: 'Algieba', description: 'Smooth', bestFor: ['professional', 'formal'] },
  Despina: { name: 'Despina', description: 'Smooth', bestFor: ['friendly', 'professional'] },

  // Other character voices
  Fenrir: { name: 'Fenrir', description: 'Excitable', bestFor: ['friendly'] },
  Leda: { name: 'Leda', description: 'Youthful', bestFor: ['casual', 'friendly'] },
  Aoede: { name: 'Aoede', description: 'Breezy', bestFor: ['casual'] },
  Autonoe: { name: 'Autonoe', description: 'Bright', bestFor: ['friendly'] },
  Enceladus: { name: 'Enceladus', description: 'Breathy', bestFor: ['casual'] },
  Achernar: { name: 'Achernar', description: 'Soft', bestFor: ['friendly', 'formal'] },
  Schedar: { name: 'Schedar', description: 'Even', bestFor: ['professional'] },
  Gacrux: { name: 'Gacrux', description: 'Mature', bestFor: ['formal', 'professional'] },
  Pulcherrima: { name: 'Pulcherrima', description: 'Forward', bestFor: ['professional'] },
  Algenib: { name: 'Algenib', description: 'Gravelly', bestFor: ['casual'] },
};

// ============================================
// LANGUAGE-SPECIFIC VOICE RECOMMENDATIONS
// ============================================

/**
 * Recommended voices per language
 * Based on voice characteristics that match cultural expectations
 */
export const LANGUAGE_VOICES: Record<PreferredLanguage, {
  friendly: VoiceName;
  professional: VoiceName;
  casual: VoiceName;
  formal: VoiceName;
}> = {
  // Auto-detected - defaults to English voices
  auto: {
    friendly: 'Zephyr',
    professional: 'Charon',
    casual: 'Puck',
    formal: 'Kore',
  },

  // Algerian Arabic - warm, friendly voices work best
  ar_DZ: {
    friendly: 'Achird',      // Friendly - perfect for Algerian warmth
    professional: 'Sulafat', // Warm but professional
    casual: 'Puck',          // Upbeat for casual chat
    formal: 'Charon',        // Informative for formal
  },

  // Saudi Arabic - more formal/respectful voices
  ar_SA: {
    friendly: 'Sulafat',     // Warm
    professional: 'Sadaltager', // Knowledgeable
    casual: 'Achird',        // Friendly
    formal: 'Gacrux',        // Mature, respectful
  },

  // French - smooth, elegant voices
  fr_FR: {
    friendly: 'Despina',     // Smooth
    professional: 'Algieba', // Smooth, professional
    casual: 'Callirrhoe',    // Easy-going
    formal: 'Erinome',       // Clear, formal
  },

  // English - versatile voices
  en_US: {
    friendly: 'Zephyr',      // Bright
    professional: 'Charon',  // Informative
    casual: 'Puck',          // Upbeat
    formal: 'Kore',          // Firm
  },
};

// ============================================
// VOICE SELECTION
// ============================================

/**
 * Get the recommended voice for a language and style combination
 */
export function getVoiceForLanguage(
  language: PreferredLanguage,
  style: ConversationStyle
): VoiceName {
  const languageVoices = LANGUAGE_VOICES[language] || LANGUAGE_VOICES.en_US;
  return languageVoices[style] || languageVoices.friendly;
}

/**
 * Get all available voices for a language (for UI selection)
 */
export function getAvailableVoices(): VoiceConfig[] {
  return Object.values(VOICE_CATALOG);
}

/**
 * Get voice config by name
 */
export function getVoiceConfig(name: VoiceName): VoiceConfig | undefined {
  return VOICE_CATALOG[name];
}
