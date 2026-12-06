/**
 * ============================================
 * VYXEL FLOW - FACEBOOK WEBHOOK (VERCEL)
 * ============================================
 * 
 * Main webhook handler - imports from modular services.
 * Supports: Text, Images, Audio, Video (multimodal)
 * Features: Quick Replies, Reactions, Context-Aware Responses
 * 
 * Structure:
 *   /webhook        - Modular webhook components
 *   /api/gemini     - AI generation (config, prompt, service)
 *   /api/messenger  - Quick replies, templates
 *   /services       - Facebook, Supabase, Media
 *   /types          - TypeScript interfaces
 */

// Re-export from modular structure for backward compatibility
export { default } from '../_lib/ai-chat-webhook/index.js';
