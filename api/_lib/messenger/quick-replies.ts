/**
 * Quick Replies System
 * Context-aware quick reply suggestions for better UX
 * 
 * Features:
 * - Preset templates for common scenarios
 * - AI-driven dynamic suggestions
 * - Lead capture (phone/email)
 * - Multi-language support
 */

import type {
  QuickReply,
  QuickReplyPreset,
  QuickReplyPresetConfig,
  AIQuickReplySuggestion
} from '../services/supabase/types/messenger.js';
import type { PreferredLanguage } from '../services/supabase/types/index.js';

// ============================================
// LANGUAGE-SPECIFIC LABELS
// ============================================

interface QuickReplyLabels {
  // Welcome/Menu
  services: string;
  prices: string;
  location: string;
  hours: string;
  contact: string;
  book: string;
  // Confirmation
  yes: string;
  no: string;
  // Satisfaction
  satisfied: string;
  notSatisfied: string;
  // Actions
  moreInfo: string;
  talkToHuman: string;
  otherQuestion: string;
  thankYou: string;
  // Lead capture
  sharePhone: string;
  shareEmail: string;
}

const LABELS: Record<PreferredLanguage, QuickReplyLabels> = {
  auto: {
    services: '📋 Services',
    prices: '💰 Prices',
    location: '📍 Location',
    hours: '🕐 Hours',
    contact: '📞 Contact',
    book: '📅 Book Now',
    yes: '✅ Yes',
    no: '❌ No',
    satisfied: '😊 Satisfied',
    notSatisfied: '😕 Not satisfied',
    moreInfo: '📖 More info',
    talkToHuman: '👤 Talk to human',
    otherQuestion: '❓ Other question',
    thankYou: '🙏 Thanks',
    sharePhone: '📱 My phone',
    shareEmail: '📧 My email',
  },
  ar_DZ: {
    services: '📋 الخدمات',
    prices: '💰 الأسعار',
    location: '📍 الموقع',
    hours: '🕐 أوقات العمل',
    contact: '📞 اتصل بنا',
    book: '📅 احجز موعد',
    yes: '✅ نعم',
    no: '❌ لا',
    satisfied: '😊 راضي',
    notSatisfied: '😕 مش راضي',
    moreInfo: '📖 معلومات أكثر',
    talkToHuman: '👤 نهدر مع موظف',
    otherQuestion: '❓ سؤال آخر',
    thankYou: '🙏 شكرا',
    sharePhone: '📱 رقم الهاتف',
    shareEmail: '📧 الإيميل',
  },
  ar_SA: {
    services: '📋 الخدمات',
    prices: '💰 الأسعار',
    location: '📍 الموقع',
    hours: '🕐 ساعات العمل',
    contact: '📞 تواصل معنا',
    book: '📅 احجز موعد',
    yes: '✅ نعم',
    no: '❌ لا',
    satisfied: '😊 راضٍ',
    notSatisfied: '😕 غير راضٍ',
    moreInfo: '📖 المزيد',
    talkToHuman: '👤 تحدث مع موظف',
    otherQuestion: '❓ سؤال آخر',
    thankYou: '🙏 شكراً',
    sharePhone: '📱 رقم الهاتف',
    shareEmail: '📧 البريد',
  },
  fr_FR: {
    services: '📋 Services',
    prices: '💰 Tarifs',
    location: '📍 Adresse',
    hours: '🕐 Horaires',
    contact: '📞 Contact',
    book: '📅 Réserver',
    yes: '✅ Oui',
    no: '❌ Non',
    satisfied: '😊 Satisfait',
    notSatisfied: '😕 Pas satisfait',
    moreInfo: '📖 Plus d\'infos',
    talkToHuman: '👤 Parler à un agent',
    otherQuestion: '❓ Autre question',
    thankYou: '🙏 Merci',
    sharePhone: '📱 Mon téléphone',
    shareEmail: '📧 Mon email',
  },
  en_US: {
    services: '📋 Services',
    prices: '💰 Prices',
    location: '📍 Location',
    hours: '🕐 Hours',
    contact: '📞 Contact',
    book: '📅 Book Now',
    yes: '✅ Yes',
    no: '❌ No',
    satisfied: '😊 Satisfied',
    notSatisfied: '😕 Not satisfied',
    moreInfo: '📖 More info',
    talkToHuman: '👤 Talk to human',
    otherQuestion: '❓ Other question',
    thankYou: '🙏 Thanks',
    sharePhone: '📱 My phone',
    shareEmail: '📧 My email',
  },
};

// ============================================
// PRESET GENERATORS
// ============================================

function getLabels(lang: PreferredLanguage): QuickReplyLabels {
  return LABELS[lang] || LABELS.ar_DZ;
}

/**
 * Generate quick replies for a preset
 */
export function getQuickReplyPreset(
  preset: QuickReplyPreset,
  lang: PreferredLanguage = 'ar_DZ'
): QuickReply[] {
  const L = getLabels(lang);

  switch (preset) {
    case 'welcome':
      return [
        { content_type: 'text', title: L.services, payload: 'QR_SERVICES' },
        { content_type: 'text', title: L.prices, payload: 'QR_PRICES' },
        { content_type: 'text', title: L.book, payload: 'QR_BOOK' },
        { content_type: 'text', title: L.location, payload: 'QR_LOCATION' },
      ];

    case 'main_menu':
      return [
        { content_type: 'text', title: L.services, payload: 'QR_SERVICES' },
        { content_type: 'text', title: L.prices, payload: 'QR_PRICES' },
        { content_type: 'text', title: L.contact, payload: 'QR_CONTACT' },
        { content_type: 'text', title: L.otherQuestion, payload: 'QR_OTHER' },
      ];

    case 'after_info':
      return [
        { content_type: 'text', title: L.moreInfo, payload: 'QR_MORE_INFO' },
        { content_type: 'text', title: L.book, payload: 'QR_BOOK' },
        { content_type: 'text', title: L.otherQuestion, payload: 'QR_OTHER' },
        { content_type: 'text', title: L.thankYou, payload: 'QR_THANKS' },
      ];

    case 'booking':
      return [
        { content_type: 'text', title: L.book, payload: 'QR_BOOK' },
        { content_type: 'text', title: L.hours, payload: 'QR_HOURS' },
        { content_type: 'text', title: L.prices, payload: 'QR_PRICES' },
        { content_type: 'text', title: L.contact, payload: 'QR_CONTACT' },
      ];

    case 'contact':
      return [
        { content_type: 'text', title: L.location, payload: 'QR_LOCATION' },
        { content_type: 'text', title: L.hours, payload: 'QR_HOURS' },
        { content_type: 'user_phone_number' },  // One-tap phone share
        { content_type: 'user_email' },         // One-tap email share
      ];

    case 'confirmation':
      return [
        { content_type: 'text', title: L.yes, payload: 'QR_YES' },
        { content_type: 'text', title: L.no, payload: 'QR_NO' },
      ];

    case 'satisfaction':
      return [
        { content_type: 'text', title: L.satisfied, payload: 'QR_SATISFIED' },
        { content_type: 'text', title: L.notSatisfied, payload: 'QR_NOT_SATISFIED' },
        { content_type: 'text', title: L.talkToHuman, payload: 'QR_HUMAN' },
      ];

    case 'lead_capture':
      return [
        { content_type: 'user_phone_number' },
        { content_type: 'user_email' },
        { content_type: 'text', title: L.otherQuestion, payload: 'QR_OTHER' },
      ];

    default:
      return [];
  }
}

// ============================================
// AI CONTEXT DETECTION
// ============================================

interface ConversationContext {
  isFirstMessage: boolean;
  lastUserMessage: string;
  lastBotMessage: string;
  messageCount: number;
  detectedIntent?: string;
}

/**
 * Detect conversation context from history
 */
export function detectConversationContext(
  currentMessage: string,
  history: Array<{ role: string; content: string }>
): ConversationContext {
  const isFirstMessage = history.length === 0;
  const lastUserMsg = history.filter(m => m.role === 'user').pop();
  const lastBotMsg = history.filter(m => m.role === 'assistant').pop();

  return {
    isFirstMessage,
    lastUserMessage: lastUserMsg?.content || '',
    lastBotMessage: lastBotMsg?.content || '',
    messageCount: history.length,
    detectedIntent: detectIntent(currentMessage),
  };
}

/**
 * Simple intent detection from message
 */
function detectIntent(message: string): string | undefined {
  const lower = message.toLowerCase();

  // Booking intent
  if (/حجز|موعد|réserv|book|appointment|rendez/i.test(lower)) {
    return 'booking';
  }

  // Price intent
  if (/سعر|أسعار|prix|price|tarif|كم|combien|how much/i.test(lower)) {
    return 'prices';
  }

  // Location intent
  if (/وين|فين|أين|adresse|address|location|où|where/i.test(lower)) {
    return 'location';
  }

  // Hours intent
  if (/وقت|ساعة|horaire|hours|ouvert|open|متى/i.test(lower)) {
    return 'hours';
  }

  // Contact intent
  if (/اتصل|تيليفون|رقم|contact|phone|appel/i.test(lower)) {
    return 'contact';
  }

  // Services intent
  if (/خدم|service|ماذا تقدم|what do you/i.test(lower)) {
    return 'services';
  }

  // Greeting
  if (/سلام|صباح|مساء|مرحبا|bonjour|hello|hi|salut/i.test(lower)) {
    return 'greeting';
  }

  // Thanks
  if (/شكر|merci|thank|يعطيك/i.test(lower)) {
    return 'thanks';
  }

  // Human request
  if (/موظف|بشر|إنسان|agent|human|personne/i.test(lower)) {
    return 'human';
  }

  return undefined;
}

/**
 * Suggest quick replies based on AI response and context
 */
export function suggestQuickReplies(
  aiResponse: string,
  context: ConversationContext,
  lang: PreferredLanguage = 'ar_DZ'
): AIQuickReplySuggestion {
  const L = getLabels(lang);

  // First message → Welcome preset
  if (context.isFirstMessage) {
    return {
      shouldShow: true,
      preset: 'welcome',
      reason: 'First interaction - show main options',
    };
  }

  // User said thanks → Satisfaction check
  if (context.detectedIntent === 'thanks') {
    return {
      shouldShow: true,
      preset: 'satisfaction',
      reason: 'User thanked - check satisfaction',
    };
  }

  // Booking-related response
  if (context.detectedIntent === 'booking' || /حجز|موعد|réserv|book/i.test(aiResponse)) {
    return {
      shouldShow: true,
      preset: 'booking',
      reason: 'Booking context detected',
    };
  }

  // Contact-related response
  if (context.detectedIntent === 'contact' || context.detectedIntent === 'location') {
    return {
      shouldShow: true,
      preset: 'contact',
      reason: 'Contact/location context - offer lead capture',
    };
  }

  // AI provided information → After info preset
  if (aiResponse.length > 100) {
    return {
      shouldShow: true,
      preset: 'after_info',
      reason: 'Long response - offer follow-up options',
    };
  }

  // Default: Show main menu after a few exchanges
  if (context.messageCount >= 2 && context.messageCount % 3 === 0) {
    return {
      shouldShow: true,
      preset: 'main_menu',
      reason: 'Periodic menu reminder',
    };
  }

  // No quick replies needed
  return {
    shouldShow: false,
    reason: 'No specific context detected',
  };
}

/**
 * Build quick reply array from suggestion
 */
export function buildQuickReplies(
  suggestion: AIQuickReplySuggestion,
  lang: PreferredLanguage = 'ar_DZ'
): QuickReply[] | undefined {
  if (!suggestion.shouldShow) {
    return undefined;
  }

  if (suggestion.customReplies && suggestion.customReplies.length > 0) {
    return suggestion.customReplies.slice(0, 13); // Max 13 quick replies
  }

  if (suggestion.preset) {
    return getQuickReplyPreset(suggestion.preset, lang);
  }

  return undefined;
}
