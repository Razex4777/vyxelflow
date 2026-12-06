/**
 * Webhook Constants & Debug Utilities
 */

// Debug mode - set via environment variable
export const DEBUG_MODE = process.env.WEBHOOK_DEBUG === 'true';

// Helper to log only in debug mode
export const debugLog = (message: string, ...args: unknown[]) => {
  if (DEBUG_MODE) {
    console.log(message, ...args);
  }
};

/**
 * Map quick reply payloads to natural language for AI context
 */
export const PAYLOAD_TO_MESSAGE: Record<string, string> = {
  // Main menu
  QR_SERVICES: 'واش الخدمات تاعكم؟',
  QR_PRICES: 'واش الأسعار؟',
  QR_LOCATION: 'وين تلقاوكم؟',
  QR_HOURS: 'واش أوقات العمل؟',
  QR_CONTACT: 'كيفاش نتواصل معاكم؟',
  QR_BOOK: 'نحب نحجز موعد',
  // Actions
  QR_MORE_INFO: 'عطيني معلومات أكثر',
  QR_OTHER: 'عندي سؤال آخر',
  QR_THANKS: 'شكرا بزاف',
  QR_HUMAN: 'نحب نهدر مع موظف',
  // Confirmation
  QR_YES: 'نعم',
  QR_NO: 'لا',
  // Satisfaction
  QR_SATISFIED: 'راني راضي، شكرا',
  QR_NOT_SATISFIED: 'مش راضي، عندي مشكل',
};
