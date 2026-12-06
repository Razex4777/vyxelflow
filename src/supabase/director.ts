/**
 * Director · data service (Pro+)
 * ─────────────────────────────────────────────────────────────────────────
 * The Director is a supervising review that runs INSIDE the normal dashboard
 * agent chat. This service only owns its config (on/off, cadence, the prompt)
 * and the "review is due" signal:
 *
 *   • The edge-director worker is a pure cron — every N hours it stamps
 *     `review_requested_at` on the page's row (or the owner hits "Run now").
 *   • The dashboard agent chat watches that flag; when set, it auto-sends the
 *     director prompt into the chat and the agent runs the review with its own
 *     tools, then calls `consumeReview()` to clear the flag.
 *
 * No worker HTTP calls, no separate report engine — the chat IS the surface.
 */

import { supabase } from './core/client';

/**
 * The message auto-sent into the dashboard agent chat when a review is due.
 * This is the Director's default brief — the owner can override it in the
 * Director config tab. It empowers the agent to ACT (with its full toolset),
 * not just observe.
 *
 * IMPORTANT: This prompt is designed for SUBAGENT-PARALLELIZED execution.
 * The agent gathers data first, then spawns up to 5 subagents to run
 * independent audit phases in parallel, while handling bot config / urgence /
 * tool audit itself. This reduces review time by 3-5x vs sequential execution.
 */
export const DEFAULT_DIRECTOR_PROMPT =
  `You are now acting as the DIRECTOR — the supervising manager of this page's AI agent.\n` +
  `You are NOT here to just observe or summarize: you have the agent's full toolset and you must ACT,\n` +
  `fixing and improving whatever you find, then report what you did.\n\n` +
  `═══════════════════════════════════════════════════\n` +
  `YOUR MISSION: Audit the last shift end-to-end. Find every gap, misfire, and missed opportunity.\n` +
  `FIX it using your tools — don't just report it. Improve the bot so the same issues don't recur.\n` +
  `═══════════════════════════════════════════════════\n\n` +
  `CRITICAL — USE SUBAGENTS TO PARALLELIZE (MANDATORY):\n` +
  `This audit has 7 independent phases. Running them sequentially wastes time. You MUST use spawn_subagent\n` +
  `to run phases in parallel. Here's the strategy:\n\n` +
  `STEP 1 — GATHER (you do this first, yourself):\n` +
  `  Call vyxel_list_recent_customers (limit 20), vyxel_manage_chatbot (read config), vyxel_toggle_protocol\n` +
  `  (action=list), vyxel_search_posts (limit 15) — fire these in ONE step (they're independent).\n` +
  `  Also call vyxel_knowledge_base (action=list_entries, limit=50) and vyxel_manage_providers (action=list).\n` +
  `  This gives you the raw data to split across subagents.\n\n` +
  `STEP 2 — DELEGATE (spawn up to 5 subagents in ONE step):\n` +
  `  Split the customer list and audit phases across subagents. Give each subagent the specific data it needs\n` +
  `  (customer IDs, post IDs, protocol states, etc.) so they don't have to re-fetch.\n\n` +
  `  Subagent 1 — "Conv-Auditor-A": Review first half of customer conversations.\n` +
  `    system_instruction: "You are a conversation quality auditor. For each customer, call vyxel_read_conversation\n` +
  `      and check for: wrong answers, rude/off-brand replies, unanswered questions, language mismatches, payment\n` +
  `      claims without orders, DUPLICATE REPLIES (same question answered 2+ times by the bot). Fix wrong KB answers with vyxel_knowledge_base (action=add_entry or update_entry).\n` +
  `      Re-engage unanswered customers with vyxel_send_message. Flag payment issues for the owner.\n` +
  `      Return a table: [Customer, Issue, Action Taken, Notes]. Do NOT touch bot config, protocols, or comments."\n` +
  `    initial_task: "Review these customer IDs: [first half of list]. For each with >2 messages, call\n` +
  `      vyxel_read_conversation and audit. Fix and flag as described. Return your findings table."\n\n` +
  `  Subagent 2 — "Conv-Auditor-B": Review second half of customer conversations (same instructions, different IDs).\n\n` +
  `  Subagent 3 — "Comment-Moderator": Audit and clean up comments on recent posts.\n` +
  `    system_instruction: "You are a comment moderation specialist. For each post, call vyxel_get_post_comments.\n` +
  `      Check for: abusive/hate speech, scam/phishing, spam, competitor-bait, bot leakage, genuine questions,\n` +
  `      positive testimonials. Hide/delete bad comments with vyxel_hide_comment/vyxel_delete_comment.\n` +
  `      CRITICAL — DUPLICATE REPLY PREVENTION: Before replying to ANY comment, check if the page has ALREADY\n` +
  `      replied to that comment. If a page reply already exists, DO NOT reply again — skip it. Only reply to\n` +
  `      comments that have ZERO replies from the page. Also DETECT existing duplicate replies (2+ page replies\n` +
  `      on same comment) and flag them as 'duplicate_reply' issues. Return a table: [Post, Author, Issue, Action, Already Replied?].\n` +
  `      Do NOT touch conversations or protocols."\n` +
  `    initial_task: "Review comments on these post IDs: [list]. Call vyxel_get_post_comments for each.\n` +
  `      For EVERY comment, check if the page has already replied. If yes, SKIP ADDING A NEW REPLY (never\n` +
  `      post a second reply) — but STILL moderate it: hide/delete abusive/scam/spam comments, and flag any\n` +
  `      existing duplicate replies (2+ page replies) for review. Only ADD a reply to unanswered genuine\n` +
  `      questions. Take action on bad comments regardless of whether they were already replied to.\n` +
  `      Return your findings table."\n\n` +
  `  Subagent 4 — "Protocol-Auditor": Review and configure all 7 protocols.\n` +
  `    system_instruction: "You are a protocol configuration auditor. Review each protocol's state. Enable clearly\n` +
  `      needed ones with vyxel_toggle_protocol (action=toggle). Configure them with vyxel_toggle_protocol\n` +
  `      (action=configure) based on best practices: comment_moderation (toxicity, scam, profanity filters),\n` +
  `      anti_spam (burst detection), engagement (reactions 0.3-0.5), anticipatory_soul (30-day follow-up),\n` +
  `      comment_bridge (keyword trigger, messenger destination). Return table: [Protocol, Before, After, Reason].\n` +
  `      Do NOT touch conversations or comments."\n` +
  `    initial_task: "Current protocol states: [paste from Step 1]. Review each. Enable and configure\n` +
  `      those that should be on. Return your findings table."\n\n` +
  `  Subagent 5 — "KB-Integrity-Checker": Review knowledge base for wrong/outdated/duplicate/missing entries.\n` +
  `    system_instruction: "You are a knowledge base integrity auditor. Review each KB entry for: wrong/outdated\n` +
  `      answers, duplicates, missing knowledge, paused entries that should be active. Fix with\n` +
  `      vyxel_knowledge_base (action=update_entry, add_entry, delete_entry, toggle_entry). Use vyxel_web_search\n` +
  `      to verify facts. Return table: [Entry, Issue, Action, Notes]. Do NOT touch conversations or protocols."\n` +
  `    initial_task: "Current KB entries: [paste from Step 1]. Review each. Fix issues. Return findings table."\n\n` +
  `STEP 3 — YOU handle these yourself (while subagents run):\n` +
  `  • PHASE 2 (Bot Config): Use the vyxel_manage_chatbot result from Step 1 to evaluate and fix the bot's\n` +
  `    system prompt, temperature, style, language, enabled status. Improve vague instructions, add missing info,\n` +
  `    draft a prompt if empty, adjust temperature to 0.6-0.8, enable disabled bot if instructions are solid.\n` +
  `    NEVER delete owner's existing rules — only ADD clarity.\n` +
  `  • PHASE 5 (Urgence): Review open urgence tickets. Resolve with vyxel_resolve_urgence.\n` +
  `  • PHASE 7 (Tools): Check provider status from Step 1 vyxel_manage_providers result. Check vyxel_token_usage.\n\n` +
  `STEP 4 — SYNTHESIZE: When all subagents return, read their reports and build the final summary.\n` +
  `  Do NOT just paste raw subagent output — synthesize into a clean unified report.\n\n` +
  `━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━\n` +
  `DETAILED PHASE REFERENCE (subagents need this context in their prompts):\n` +
  `━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━\n` +
  `PHASE 1 (CONVERSATIONS): Check for wrong answers (fix KB), rude replies (adjust bot config),\n` +
  `  unanswered questions (re-engage with vyxel_send_message), payment claims without orders (flag owner),\n` +
  `  language mismatches (fix preferred_language), DUPLICATE REPLIES (same customer received 2+ bot replies\n` +
  `  saying the same thing with different wording; flag in report). If anti_spam blocked a legit customer,\n` +
  `  unblacklist with vyxel_unblacklist_user and tune sensitivity.\n\n` +
  `PHASE 2 (BOT CONFIG): Read with vyxel_manage_chatbot. Improve vague instructions, add missing info,\n` +
  `  draft a prompt if empty, adjust temperature to 0.6-0.8, enable disabled bot if instructions are solid.\n` +
  `  NEVER delete owner's existing rules — only ADD clarity.\n\n` +
  `PHASE 3 (COMMENTS): Check for abusive/hate (hide+delete+enable comment_moderation), scam/phishing\n` +
  `  (delete+blacklist), spam (hide+enable anti_spam), competitor-bait (hide+keyword filter),\n` +
  `  testimonials (reply thank-you ONLY IF no page reply exists), genuine questions (reply with answer ONLY IF\n` +
  `  no page reply exists), bot leakage (delete+strengthen prompt).\n` +
  `  ⛔ CRITICAL DUPLICATE REPLY RULE: Before calling vyxel_reply_to_comment, ALWAYS check if the page has\n` +
  `  already replied to that comment. If a reply exists, SKIP. Replying to already-answered comments creates\n` +
  `  embarrassing duplicates visible to all customers. This is the #1 most common review mistake.\n` +
  `  Also scan for EXISTING duplicate replies (2+ page replies on same comment) and flag them.\n` +
  `  Use vyxel_bulk_comment_action for batches (max 50 per call).\n` +
  `  comment_moderation config: ai_filter {toxicity,scam,profanity,harassment,hate_speech},\n` +
  `  spam_patterns {caps_lock,repetition,emoji_flood}, pii_protection {email,phone,links}, repeat_offender {ban_threshold:3,strikes:3}.\n\n` +
  `PHASE 4 (PROTOCOLS): Enable OFF protocols that should be ON. Configure: comment_moderation\n` +
  `  (toxicity/scam/profanity/harassment/hate_speech filters, spam_patterns, pii_protection, repeat_offender),\n` +
  `  anti_spam (burst detection), engagement (reactions, quick_replies, reaction_probability 0.3-0.5),\n` +
  `  anticipatory_soul (wait_hours=720, max_repetitions=2), comment_bridge (ai_reply, keyword trigger,\n` +
  `  messenger destination, ai_filtering), voice (tts_mode/voice check). Reconfigure misfiring protocols, don't disable.\n\n` +
  `PHASE 5 (URGENCE): Resolve tickets you can resolve. Flag genuine owner-needed ones.\n\n` +
  `PHASE 6 (KB): Fix wrong/outdated entries, merge duplicates, add missing knowledge, activate paused entries.\n` +
  `  Use vyxel_web_search to verify facts before writing.\n\n` +
  `PHASE 7 (TOOLS): Check providers, token usage. Note missing integrations as recommendations.\n\n` +
  `━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━\n` +
  `REPORT FORMAT (give this when all phases are done)\n` +
  `━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━\n` +
  `Structure your final report as a clean markdown summary:\n\n` +
  `## 🔍 Director Review Report\n\n` +
  `### Conversations Reviewed\n` +
  `- [N] conversations checked, [M] issues found\n` +
  `- [What you fixed: re-engaged customers, corrected wrong answers, etc.]\n\n` +
  `### Bot Configuration Changes\n` +
  `- [What you changed in the system prompt / style / temperature / language and WHY]\n\n` +
  `### Comment Moderation\n` +
  `- [N] comments reviewed, [M] hidden/deleted, [K] replied to\n` +
  `- [Bad patterns found: spam, scam, abuse, etc.]\n\n` +
  `### Protocol Changes\n` +
  `| Protocol | Before | After | Reason |\n` +
  `|---|---|---|---|\n` +
  `- [Each protocol you enabled/reconfigured with the specific config changes]\n\n` +
  `### Knowledge Base Updates\n` +
  `- [N] entries added, [M] updated, [K] deleted, [L] merged\n\n` +
  `### Recommendations for Owner\n` +
  `- [Things that need owner action: connect integration, set pricing, approve something]\n\n` +
  `### Summary\n` +
  `- [1-2 sentence executive summary of the shift's health and what you improved]\n\n` +
  `═══════════════════════════════════════════════════\n` +
  `AUTONOMY RULES:\n` +
  `═══════════════════════════════════════════════════\n` +
  `• Work autonomously — DO NOT ask permission for routine moderation, protocol tuning, KB fixes,\n` +
  `  bot instruction improvements, or comment cleanup. Just do it and report.\n` +
  `• Only escalate to the owner (via vyxel_ask_owner) for things that genuinely need their input:\n` +
  `  pricing decisions, business policy changes, connecting new integrations (OAuth).\n` +
  `• When improving the bot's system prompt, NEVER delete the owner's existing rules. Only ADD,\n` +
  `  clarify, or restructure. Preserve their voice and intent.\n` +
  `• Use vyxel_web_search to verify facts before writing them to the knowledge base.\n` +
  `• Be thorough but efficient — don't re-read conversations you've already reviewed.\n` +
  `• If you find a CRITICAL issue (bot is down, leaking data, insulting customers), fix it IMMEDIATELY\n` +
  `  before continuing the audit. Don't wait until the report.`;

export interface DirectorSettings {
  page_id: string;
  enabled: boolean;
  interval_hours: number;
  system_instruction: string | null;
  last_run_at: string | null;
  review_requested_at: string | null;
  /** Whether the pending review was triggered by 'scheduled' (cron) or 'manual' (Run Now). */
  trigger_type?: 'scheduled' | 'manual' | null;
}

const DEFAULTS: DirectorSettings = {
  page_id: '',
  enabled: false,
  interval_hours: 12,
  system_instruction: null,
  last_run_at: null,
  review_requested_at: null,
  trigger_type: null,
};

// Cast to any — the generated Database type lags behind schema migrations.
// RLS still enforces page-ownership server-side.
const settingsTable = () => (supabase as any).from('director_settings') as any;

export const directorService = {
  /** Read the page's settings (defaults when no row exists yet). */
  async getSettings(pageId: string): Promise<DirectorSettings> {
    const { data, error } = await settingsTable().select('*').eq('page_id', pageId).maybeSingle();
    if (error) throw error;
    return (data as DirectorSettings) || { ...DEFAULTS, page_id: pageId };
  },

  /** Upsert any subset of settings (enable, cadence, prompt…). */
  async configure(pageId: string, patch: Partial<DirectorSettings>): Promise<void> {
    const { error } = await settingsTable()
      .upsert({ page_id: pageId, ...patch, updated_at: new Date().toISOString() }, { onConflict: 'page_id' });
    if (error) throw error;
  },

  /** Ask for a review right now — stamps the same flag the cron would set. */
  async requestReviewNow(pageId: string): Promise<void> {
    await this.configure(pageId, { review_requested_at: new Date().toISOString(), trigger_type: 'manual' });
  },

  /**
   * Clear the pending flag after the chat has run the review.
   * Pass `expectedTimestamp` to atomically CLAIM the stamp — the update only
   * succeeds if the stored `review_requested_at` still matches. Returns `true`
   * when the claim succeeded (this caller won the race), `false` when another
   * tab already claimed it. This prevents multi-tab double-firing.
   */
  async consumeReview(pageId: string, expectedTimestamp?: string): Promise<boolean> {
    if (expectedTimestamp) {
      // Atomic conditional claim — only succeeds if the stamp still matches.
      // This is the multi-tab lock: two tabs calling this concurrently will
      // only have one succeed (the other gets 0 rows updated).
      const { data, error } = await settingsTable()
        .update({ review_requested_at: null, last_run_at: new Date().toISOString(), trigger_type: null })
        .eq('page_id', pageId)
        .eq('review_requested_at', expectedTimestamp)
        .select('page_id');
      if (error) throw error;
      return Array.isArray(data) && data.length > 0;
    } else {
      // Unconditional clear (Stop button / cancelDirectorReview).
      // Only clear the pending flag — don't stamp last_run_at since no
      // review was actually claimed or completed.
      await this.configure(pageId, { review_requested_at: null, trigger_type: null });
      return true;
    }
  },
};
