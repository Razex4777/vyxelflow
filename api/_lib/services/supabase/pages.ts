/**
 * Facebook Pages Database Operations
 */

import { getSupabaseClient } from './client.js';
import type { FacebookPage, ChatbotSettings } from './types/index.js';

export async function getPageConfig(pageId: string): Promise<FacebookPage | null> {
  const { data, error } = await getSupabaseClient()
    .from('facebook_pages')
    .select('*')
    .eq('page_id', pageId)
    .maybeSingle();

  if (error) {
    console.error(`[DB] Query error for pageId ${pageId}: ${error.message}${error.code ? ` (code: ${error.code})` : ''}`);
    return null;
  }

  if (!data) {
    console.log(`[DB] Page not found: ${pageId} (likely Meta test event or unintegrated page)`);
    return null;
  }

  return data as FacebookPage;
}

/**
 * Get chatbot settings for a page (from separate chatbot_settings table)
 */
export async function getChatbotSettings(pageId: string): Promise<ChatbotSettings | null> {
  const { data, error } = await getSupabaseClient()
    .from('chatbot_settings')
    .select('*')
    .eq('page_id', pageId)
    .single();

  if (error) {
    if (error.code === 'PGRST116') {
      console.log(`[DB] No chatbot settings for page ${pageId}, using defaults`);
      return null;
    }
    console.error(`[DB] getChatbotSettings error: ${error.message}`);
    return null;
  }

  return data as ChatbotSettings;
}
