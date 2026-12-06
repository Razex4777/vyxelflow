/**
 * Localization Utilities
 * Centralized message translations for AI responses
 */

export interface LocalizedMessages {
    handoverAcknowledgement: string;
    service_paused: string;
}

const MESSAGES: Record<string, LocalizedMessages> = {
    ar_DZ: {
        handoverAcknowledgement: "رهي تلحقت الرسالة تاعك للإدارة. واحد من الفريق راح يجاوبك في أقرب وقت ممكن. شكراً على الصبر تاعك! 🙏",
        service_paused: "المساعد الذكي تاعنا مش متوفر حالياً. جرب مرة أخرى من بعد. شكراً على تفهمك! 🙏"
    },
    ar_SA: {
        handoverAcknowledgement: "تم إرسال رسالتك للإدارة. سيتواصل معك أحد أعضاء الفريق في أقرب وقت. شكراً لصبرك! 🙏",
        service_paused: "مساعدنا الذكي غير متاح حالياً. يرجى المحاولة مرة أخرى لاحقاً. شكراً لتفهمك! 🙏"
    },
    fr_FR: {
        handoverAcknowledgement: "Votre message a été transmis à notre équipe. Un membre vous répondra dans les plus brefs délais. Merci pour votre patience ! 🙏",
        service_paused: "Notre assistant IA est temporairement indisponible. Veuillez réessayer plus tard. Merci de votre compréhension ! 🙏"
    },
    en_US: {
        handoverAcknowledgement: "Your message has been forwarded to our team. Someone will get back to you as soon as possible. Thank you for your patience! 🙏",
        service_paused: "Our AI assistant is temporarily unavailable. Please try again later. Thank you for your understanding! 🙏"
    }
};

const DEFAULT_LOCALE = 'en_US';

/**
 * Get localized message based on locale
 * Falls back to English if locale not found
 */
export function getLocalizedMessage(
    key: keyof LocalizedMessages,
    locale?: string | null,
    customMessage?: string | null
): string {
    // Use custom message if provided
    if (customMessage) return customMessage;
    
    // Try exact locale match
    if (locale && MESSAGES[locale]) {
        return MESSAGES[locale][key];
    }
    
    // Try language prefix (e.g., 'ar' from 'ar_DZ')
    if (locale) {
        const langPrefix = locale.split('_')[0];
        const matchingLocale = Object.keys(MESSAGES).find(k => k.startsWith(langPrefix));
        if (matchingLocale) {
            return MESSAGES[matchingLocale][key];
        }
    }
    
    // Fallback to default
    return MESSAGES[DEFAULT_LOCALE][key];
}
