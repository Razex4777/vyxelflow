/**
 * Facebook Messenger Rich Message Types
 * Supports Quick Replies, Templates, and structured messages
 */

// ============================================
// QUICK REPLIES
// ============================================

export type QuickReplyContentType = 'text' | 'user_phone_number' | 'user_email';

export interface QuickReply {
  content_type: QuickReplyContentType;
  title?: string;        // Required for 'text', max 20 chars
  payload?: string;      // Required for 'text', max 1000 chars
  image_url?: string;    // Optional icon (24x24 recommended)
}

export interface QuickReplyMessage {
  text: string;          // Main message text
  quick_replies: QuickReply[];  // Max 13 quick replies
}

// ============================================
// BUTTON TEMPLATE
// ============================================

export type ButtonType = 'postback' | 'web_url' | 'phone_number';

export interface Button {
  type: ButtonType;
  title: string;         // Max 20 chars
  payload?: string;      // For postback buttons
  url?: string;          // For web_url buttons
}

export interface ButtonTemplate {
  template_type: 'button';
  text: string;          // Max 640 chars
  buttons: Button[];     // Max 3 buttons
}

// ============================================
// GENERIC TEMPLATE (Cards)
// ============================================

export interface GenericElement {
  title: string;         // Max 80 chars
  subtitle?: string;     // Max 80 chars
  image_url?: string;
  default_action?: {
    type: 'web_url';
    url: string;
  };
  buttons?: Button[];    // Max 3 buttons
}

export interface GenericTemplate {
  template_type: 'generic';
  elements: GenericElement[];  // Max 10 elements
}

// ============================================
// SEND MESSAGE PAYLOAD
// ============================================

export interface TextMessage {
  text: string;
}

export interface AttachmentMessage {
  attachment: {
    type: 'template' | 'image' | 'video' | 'audio' | 'file';
    payload: ButtonTemplate | GenericTemplate | { url: string };
  };
}

export type MessagePayload = 
  | TextMessage 
  | QuickReplyMessage 
  | AttachmentMessage;

export interface SendMessageRequest {
  recipient: { id: string };
  message: MessagePayload;
  messaging_type: 'RESPONSE' | 'UPDATE' | 'MESSAGE_TAG';
  tag?: string;  // For MESSAGE_TAG type
}

// ============================================
// QUICK REPLY PRESETS (Context-Aware)
// ============================================

export type QuickReplyPreset = 
  | 'welcome'           // First-time visitor
  | 'main_menu'         // General navigation
  | 'after_info'        // After providing information
  | 'booking'           // Booking flow
  | 'contact'           // Contact options
  | 'confirmation'      // Yes/No confirmation
  | 'satisfaction'      // Feedback collection
  | 'lead_capture';     // Phone/Email collection

export interface QuickReplyPresetConfig {
  preset: QuickReplyPreset;
  replies: QuickReply[];
  description: string;
}

// ============================================
// AI QUICK REPLY SUGGESTION
// ============================================

export interface AIQuickReplySuggestion {
  shouldShow: boolean;
  preset?: QuickReplyPreset;
  customReplies?: QuickReply[];
  reason?: string;
}
