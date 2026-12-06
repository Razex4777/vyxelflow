/**
 * Chat Logs Database Operations
 */

import { getSupabaseClient } from './client.js';
import type { ChatMessage } from './types/index.js';

/**
 * Check if a message was already processed (deduplication)
 * Throws on DB error to let caller decide retry/skip behavior
 */
export async function isMessageProcessed(messageMid: string): Promise<boolean> {
  const { data, error } = await getSupabaseClient()
    .from('chat_logs')
    .select('id')
    .eq('message_id', messageMid)
    .limit(1);

  if (error) {
    console.error('[DB] isMessageProcessed check failed:', error.message);
    throw new Error(`Deduplication check failed: ${error.message}`);
  }

  return data && data.length > 0;
}

/**
 * Reserve message and user for processing (prevents double responses)
 */
export async function reserveMessageProcessing(messageMid: string, psid: string): Promise<boolean> {
  const client = getSupabaseClient();

  // 1. Check if message itself was already fully processed and saved to chat_logs
  // (Standard deduplication for Meta retries)
  const { data: existingLog } = await client
    .from('chat_logs')
    .select('id')
    .eq('message_id', messageMid)
    .limit(1);

  if (existingLog && existingLog.length > 0) {
    return false;
  }

  try {
    const { data: acquired, error } = await client.rpc('acquire_message_lock', {
      p_psid: psid,
      p_message_mid: messageMid
    });

    if (error) {
      console.error(`[DB] CRITICAL: acquire_message_lock RPC failed for ${psid}: ${error.message}`);
      return false; // Safer failure: skip processing to prevent duplicates
    }

    return Boolean(acquired);
  } catch (err) {
    console.error(`[DB] CRITICAL ERROR: Atomic lock acquisition bypassed due to exception for ${psid}:`, err);
    return false; // Prevent potential double responses on system failure
  }
}

/**
 * Release processing lock
 */
export async function releaseMessageLock(psid: string): Promise<void> {
  try {
    await getSupabaseClient()
      .from('message_processing_status')
      .update({ status: 'done', updated_at: new Date().toISOString() })
      .eq('psid', psid);
  } catch (err) {
    console.warn('[DB] Failed to release lock:', err);
  }
}

/**
 * Build a compact provenance tag from a chat_logs row's metadata, so the AI
 * reading history KNOWS where a message came from instead of treating every
 * line as an ordinary back-and-forth DM. Returns '' for plain messages.
 *
 * Why this matters: a Comment Bridge reply is the bot's FIRST contact answering
 * a public comment — not an ongoing sale where data was collected. Without this
 * tag the model hallucinated things like "I already registered your phone &
 * budget". Voice already carries its own `[🎤 …]` tag from log-builder.
 */
export function buildProvenanceTag(role: string, metadata: any): string {
  const source = metadata?.source;
  if (!source) return '';

  // The customer's own comment — without this tag the AI reads it as an
  // ordinary DM and has no idea it was written publicly under a specific post.
  // post_caption (saved by the bridge) beats a raw post id: the AI can actually
  // reason about WHICH product/announcement the customer was reacting to.
  if (role === 'user' && (source === 'comment_bridge' || metadata.is_comment)) {
    const caption = (metadata.post_caption || '').toString().replace(/\s+/g, ' ').trim().slice(0, 150);
    const post = caption
      ? ` على منشور الصفحة اللي يقول: "${caption}"`
      : metadata.post_id
        ? ` على المنشور ${metadata.post_id}`
        : ' على منشور تاع الصفحة';
    // Thread topology — was this comment a REPLY to someone else's comment?
    // Saved by the bridge as metadata.comment_reply_to. Without it, a nested
    // reply reads like a top-level comment aimed at the page.
    const replyTo = metadata.comment_reply_to;
    let thread = '';
    if (replyTo?.is_page) {
      thread = ` (كان رد مباشر على تعليق كتبتو إنت${replyTo.snippet ? `: "${replyTo.snippet}"` : ''})`;
    } else if (replyTo) {
      thread = ` (كان رد على تعليق تاع ${replyTo.author_name ? `"${replyTo.author_name}"` : 'شخص آخر'}${replyTo.snippet ? ` اللي قال: "${replyTo.snippet}"` : ''} — ماشي موجّه ليك مباشرة)`;
    }
    return `[📌 سياق: هذا تعليق عام كتبو الزبون${post}${thread} — ماشي رسالة خاصة في الماسنجر.]`;
  }

  if (role === 'assistant' && source === 'comment_bridge') {
    const comment = (metadata.trigger_comment || '').toString().slice(0, 120);
    const post = metadata.post_id ? ` على المنشور ${metadata.post_id}` : '';
    // Public mode = the reply was posted openly under the comment, NOT in the DM.
    // NB: don't claim "first contact" here — the commenter may be an existing
    // DM customer (comment ↔ DM flows mix in the same history now). What was
    // ACTUALLY collected is visible in the surrounding history rows.
    if (metadata.reply_destination === 'public') {
      return `[📌 سياق: هذا رد عام كتبتو تحت تعليق الزبون${comment ? `: "${comment}"` : ''}${post} — ماشي في الخاص، شافو الجميع.]`;
    }
    return `[📌 سياق: هذا رد بعثتو في الخاص على تعليق عام تاع الزبون${comment ? `: "${comment}"` : ''}${post}.]`;
  }

  if (role === 'assistant' && source === 'human_inbox') {
    return `[👤 سياق: هذا رد بعثو صاحب الصفحة (إنسان) بنفسو، ماشي إنت الـ AI.]`;
  }

  if (role === 'assistant' && source === 'human_comment') {
    return `[👤 سياق: هذا رد عام بعثو صاحب الصفحة (إنسان) تحت تعليق، ماشي إنت الـ AI.]`;
  }

  return '';
}

/**
 * Look up one chat message by its Messenger message id (mid), scoped to a
 * single page + customer so a mid can never resolve across conversations.
 * Used to resolve Messenger quote-replies (message.reply_to.mid) into the
 * original text the customer replied to.
 */
export async function getChatMessageByMid(
  pageId: string,
  senderId: string,
  messageMid: string
): Promise<{ message: string; role: 'user' | 'assistant' } | null> {
  const { data, error } = await getSupabaseClient()
    .from('chat_logs')
    .select('message, role')
    .eq('page_id', pageId)
    .eq('user_sender_id', senderId)
    .eq('message_id', messageMid)
    .limit(1);

  if (error) {
    console.warn('[DB] getChatMessageByMid failed:', error.message);
    return null;
  }
  const row = data?.[0];
  if (!row?.message || (row.role !== 'user' && row.role !== 'assistant')) return null;
  return { message: row.message, role: row.role };
}

/**
 * Quote-reply provenance — when a customer uses Messenger's reply feature the
 * saved row carries metadata.reply_to ({ mid, role, snippet }). Surfacing it
 * as a history tag means BOTH the live turn and every future history read
 * know exactly which earlier message a bare "هدا" was pointing at.
 */
export function buildReplyContextTag(role: string, metadata: any): string {
  const reply = metadata?.reply_to;
  if (role !== 'user' || !reply?.snippet) return '';
  const author = reply.role === 'assistant'
    ? 'رسالة قديمة بعثتها إنت'
    : 'رسالة قديمة تاع الزبون نفسو';
  return `[↩️ سياق: هاد الرسالة تاع الزبون هي رد مباشر (reply) على ${author}: "${reply.snippet}"]`;
}

/** What the customer was looking at on Meta when they wrote this message. */
export interface StoryContextMeta {
  /** 'story_reply' (replied to OUR story) | 'story_mention' (mentioned us in
   *  THEIRS) | 'share' | 'reel' | 'ig_reel'. */
  kind: string;
  /** Meta's story id when supplied. Media urls expire, ids don't. */
  storyId?: string | null;
  /** True when the media was downloaded and attached to this turn — i.e. the
   *  model can literally see it. False ⇒ expired/unfetchable, describe only. */
  seen: boolean;
}

/**
 * Tell the AI it is looking at a STORY / shared post, not a random image.
 *
 * Meta delivers story context as a bare CDN url (`reply_to.story` or a
 * `story_mention`/`share` attachment). Once downloaded it is just pixels — so
 * without this line the model sees an image with no idea the customer was
 * reacting to something WE published, and answers "still available?" blind.
 */
export function buildStoryContextTag(
  story: StoryContextMeta | null | undefined,
  media?: Array<{ type: string }> | null,
): string {
  if (!story) return '';
  const isVideo = !!media?.some(m => m.type === 'video');
  const what = isVideo ? 'الفيديو' : 'الصورة';

  if (story.kind === 'story_reply') {
    return story.seen
      ? `[📖 سياق: الزبون رد على ستوري تاعك — ${what} تاع الستوري مرفقة مع هاد الرسالة، شوفها مليح وجاوب على أساس شنو فيها.]`
      : `[📖 سياق: الزبون رد على ستوري تاعك، بصح الستوري ما بقاتش متاحة (تسالات ولا تمسحت). ما تخترعش شنو كان فيها — إذا ما فهمتش على واش يهدر، اسقسيه بلطف.]`;
  }
  if (story.kind === 'story_mention') {
    return story.seen
      ? `[📖 سياق: الزبون ذكر الصفحة في الستوري تاعو — ${what} مرفقة، شوفها وجاوب.]`
      : `[📖 سياق: الزبون ذكر الصفحة في ستوري تاعو، بصح المحتوى ما بقاش متاح.]`;
  }
  // share / reel / ig_reel
  return story.seen
    ? `[📖 سياق: الزبون شارك منشور/ريل — ${what} مرفقة مع هاد الرسالة، شوفها وجاوب على أساس شنو فيها.]`
    : `[📖 سياق: الزبون شارك منشور/ريل، بصح المحتوى ما بقاش متاح.]`;
}

/**
 * Surface which tools (and skills) a PAST assistant turn actually used, so the
 * AI reading history knows an action was really performed with a real tool —
 * not hallucinated in prose. Without this the model re-promises work it already
 * did ("راني نبعثلك...") or, worse, assumes a claim in an old reply was backed
 * by a tool when it wasn't. `tools_used`/`skills_used` are stored as a
 * comma-separated string on the assistant row; empty/absent ⇒ no tag.
 */
export function buildToolUsageTag(
  role: string,
  toolsUsed?: string | null,
  skillsUsed?: string | null,
): string {
  if (role !== 'assistant') return '';
  const clean = (v?: string | null) =>
    (v || '')
      .split(',')
      .map(s => s.trim())
      .filter(Boolean);
  const tools = clean(toolsUsed);
  const skills = clean(skillsUsed);
  if (tools.length === 0 && skills.length === 0) return '';
  const parts: string[] = [];
  if (tools.length) parts.push(`أدوات: ${tools.join('، ')}`);
  if (skills.length) parts.push(`مهارات: ${skills.join('، ')}`);
  return `[🛠️ سياق: فهاد الرد إنت استعملت (${parts.join(' | ')}) — يعني هاد الأكشن تدار فعلاً بأداة حقيقية، ماشي غير كلام.]`;
}

export async function getChatHistory(pageId: string, senderId: string, limit = 5): Promise<ChatMessage[]> {
  const { data, error } = await getSupabaseClient()
    .from('chat_logs')
    .select('message, role, user_reaction, tools_used, skills_used, metadata')
    .eq('page_id', pageId)
    .eq('user_sender_id', senderId)
    .order('timestamp', { ascending: false })
    .limit(limit);

  if (error) {
    console.error('[DB] getChatHistory failed:', error.message);
    throw new Error(`Failed to fetch chat history: ${error.message}`);
  }

  return (data || [])
    .reverse()
    .filter(r => {
      const isValid = r.role === 'user' || r.role === 'assistant';
      if (!isValid) {
        console.warn(`[DB] Skipping message with invalid role: ${r.role}`);
      }
      return isValid && r.message;
    })
    .map(r => {
      const tag = [
        buildReplyContextTag(r.role, r.metadata),
        buildProvenanceTag(r.role, r.metadata),
        // Story media expires, so on a LATER read `seen` is forced false — the
        // AI is told a story was involved but must not invent its contents.
        r.role === 'user' && (r.metadata as any)?.story_context
          ? buildStoryContextTag({ ...(r.metadata as any).story_context, seen: false })
          : '',
        buildToolUsageTag(r.role, r.tools_used, r.skills_used),
      ]
        .filter(Boolean)
        .join(' ');
      return {
        role: r.role as 'user' | 'assistant',
        content: tag ? `${tag} ${r.message}` : r.message,
        reaction: r.user_reaction || null,
        tools_used: r.tools_used || null,
        skills_used: r.skills_used || null,
        tts_annotation: r.role === 'assistant' ? ((r.metadata as any)?.tts?.annotated_text || null) : null
      };
    });
}
