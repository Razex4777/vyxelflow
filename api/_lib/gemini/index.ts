/**
 * Google Gemini AI Service
 * Main entry point for AI generation - supports text, images, audio, video
 *
 * KEY ROTATION: On 429/503, rotates through ALL available API keys before
 * falling back to a different model, then to Groq as a last resort.
 */

import { GEMINI_CONFIG, getSystemPrompt, GEMINI_MODEL, GEMINI_FALLBACK_MODEL } from './config.js';
import { getGeminiApiKey, markKeyRateLimited, maskKey, logKeyRotation } from './key-rotator.js';
import { buildPageContext, formatPageContextForPrompt } from './context/facebook_page.js';
import { formatUserContextForPrompt, type UserContext } from './context/facebook_user.js';
import { formatUserBehaviorForPrompt, type UserBehaviorContext } from './context/user_behavior.js';
import { getLanguageInstructions, getStyleInstructions } from './personality/index.js';
import { loadUserMcpTools } from '../mcp/tool-loader.js';
import { fetchLearnedAnswers } from './context/knowledge.js';
import { buildAskOwnerInstruction } from '../messenger/ask-owner-handler.js';
import { downloadMediaAsBase64 } from '../services/media.js';
import { generateNvidiaCompletion, stripThinkTags, type NvidiaMessage } from '../nvidia/index.js';
import type { ChatMessage, FacebookPage, AIResponse, ChatbotSettings } from '../services/supabase/types/index.js';
import type { MediaAttachment } from '../services/media.js';

const GEMINI_API_BASE = 'https://generativelanguage.googleapis.com/v1beta/models';

// Build content parts for Gemini API (text + media)
function buildContentParts(text: string, media?: MediaAttachment[]): unknown[] {
  const parts: unknown[] = [];

  // Add media attachments first (Gemini prefers media before text)
  if (media && media.length > 0) {
    for (const m of media) {
      if (m.base64Data) {
        parts.push({
          inline_data: {
            mime_type: m.mimeType,
            data: m.base64Data
          }
        });
      }
    }
  }

  // Add text prompt
  if (text) {
    parts.push({ text });
  }

  return parts;
}

// Generate prompt based on media types (Algerian Arabic to match system prompt)
function getMediaPrompt(media: MediaAttachment[]): string {
  const types = Array.from(new Set(media.map(m => m.type)));

  if (types.includes('image')) {
    return "الزبون بعثلك صورة. وصف واش تشوف وجاوب بطريقة مفيدة.";
  }
  if (types.includes('audio')) {
    return "الزبون بعثلك رسالة صوتية. اسمع وجاوب بطريقة مناسبة.";
  }
  if (types.includes('video')) {
    return "الزبون بعثلك فيديو. حلل المحتوى وجاوب بطريقة مفيدة.";
  }
  if (types.includes('document')) {
    const hasPdf = media.some(m => m.mimeType === 'application/pdf');
    if (hasPdf) {
      return "الزبون بعثلك ملف PDF. اقرأ المحتوى وحلل الجداول والرسومات إذا كاين وجاوب بطريقة مفيدة.";
    }
    return "الزبون بعثلك مستند. اقرأ المحتوى وجاوب بطريقة مفيدة.";
  }
  return "الزبون بعثلك ملف. حلله إذا تقدر.";
}

interface GeminiResponse {
  candidates?: Array<{
    content: {
      parts: Array<{ text?: string; functionCall?: { name: string; args: Record<string, unknown> } }>;
      role: 'model';
    };
    finishReason?: string;
  }>;
  promptFeedback?: {
    blockReason?: string;
  };
  usageMetadata?: {
    promptTokenCount: number;
    candidatesTokenCount: number;
    totalTokenCount: number;
  };
}

/**
 * Executes a single API call to Gemini with a timeout.
 * Returns { response, rateLimited: boolean } so the caller knows whether to rotate / retry.
 */
async function callGemini(
  apiKey: string,
  modelName: string,
  requestBody: Record<string, unknown>,
  timeoutMs: number
): Promise<{ response: AIResponse | null; rateLimited: boolean }> {
  const startMs = Date.now();
  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), timeoutMs);
  const url = `${GEMINI_API_BASE}/${modelName}:generateContent`;

  try {
    console.log(`[Gemini] Calling ${modelName} with key ${maskKey(apiKey)}`);

    const res = await fetch(url, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-goog-api-key': apiKey
      },
      body: JSON.stringify(requestBody),
      signal: controller.signal
    });

    clearTimeout(timeoutId);
    console.log(`[Gemini] ${modelName} response status:`, res.status);

    // Rate limited or service unavailable — mark key and signal caller to retry
    if (res.status === 429 || res.status === 503) {
      const rawText = await res.text();
      const elapsed = Date.now() - startMs;
      console.warn(`[Gemini] Key ${maskKey(apiKey)} got ${res.status} on ${modelName}, marking rate-limited`);
      markKeyRateLimited(apiKey);
      logKeyRotation({
        agent: 'messenger',
        model: modelName,
        key: apiKey,
        status: res.status === 429 ? '429' : '503',
        message: `Rate limited → rotating to next key. Raw: ${(rawText || '').substring(0, 150)}`,
        latencyMs: elapsed,
      });
      return { response: null, rateLimited: true };
    }

    if (!res.ok) {
      const errText = await res.text();
      console.error(`[Gemini] API error (${res.status}):`, errText);
      return {
        response: { success: false, text: '' },
        rateLimited: false
      };
    }

    const data = await res.json() as unknown as GeminiResponse;
    const elapsed = Date.now() - startMs;

    // Log success
    logKeyRotation({
      agent: 'messenger',
      model: modelName,
      key: apiKey,
      status: 'ok',
      message: `Success (${data.candidates?.[0]?.content?.parts?.length || 0} parts, ${data.usageMetadata?.totalTokenCount || 0} tokens)`,
      latencyMs: elapsed,
    });

    // Check for empty response (safety blocks, etc.)
    if (!data.candidates || data.candidates.length === 0) {
      console.warn('[Gemini] Model returned no candidates. Possible safety block.');
      return {
        response: { success: false, text: '' },
        rateLimited: false
      };
    }

    const candidate = data.candidates[0];
    // Skip thought-summary parts (thought: true) — internal reasoning must
    // never reach the customer; only real answer text counts.
    const textPart = candidate.content.parts?.find((p: any) => p.text && !p.thought);
    const functionCallParts = candidate.content.parts?.filter((p: any) => p.functionCall);

    let functionCalls: AIResponse['functionCalls'] = undefined;
    if (functionCallParts && functionCallParts.length > 0) {
      functionCalls = functionCallParts.map((p: any) => ({
        name: p.functionCall.name,
        args: p.functionCall.args,
      }));
    }

    return {
      response: {
        success: true,
        text: textPart?.text ?? '',
        functionCalls,
        tokenUsage: data.usageMetadata ? {
          inputTokens: data.usageMetadata.promptTokenCount,
          outputTokens: data.usageMetadata.candidatesTokenCount,
          totalTokens: data.usageMetadata.totalTokenCount,
          model: modelName,
        } : undefined,
      },
      rateLimited: false
    };
  } catch (err) {
    clearTimeout(timeoutId);
    if ((err as Error).name === 'AbortError') {
      console.error(`[Gemini] Request timed out after ${timeoutMs}ms`);
    } else {
      console.error('[Gemini] Fetch failed:', err);
    }
    return {
      response: { success: false, text: '' },
      rateLimited: false // timeouts/network errors don't count towards 429 rate limit fallback
    };
  }
}

/**
 * Text-only last-resort fallback when every Gemini key is exhausted.
 *
 * Routed through the VyxelFlow gateway to NVIDIA NIM. This replaced the Groq
 * path, which had been silently dead — every GROQ_MODELS alias pointed at
 * `qwen/qwen3-32b`, retired by Groq, so exhausted Gemini keys meant the
 * customer got NO reply at all.
 */
async function messengerNvidiaFallback(
  systemInstruction: string,
  history: ChatMessage[],
  temperature: number
): Promise<AIResponse> {
  console.warn('[Gemini] ALL Gemini keys exhausted/failed, triggering NVIDIA NIM text-only fallback');

  const messages: NvidiaMessage[] = [
    { role: 'system', content: systemInstruction }
  ];

  for (const m of history) {
    messages.push({
      role: m.role === 'user' ? 'user' : 'assistant',
      content: m.content
    });
  }

  const result = await generateNvidiaCompletion(messages, {
    temperature,
    maxTokens: 4096,
    // A customer is waiting on this reply — allow more headroom than the
    // short background-task budget.
    timeoutMs: 20_000,
  });

  if (!result.success || !result.text) {
    console.error('[Gemini] NVIDIA NIM fallback also failed:', result.error);
    return { success: false, text: '' };
  }

  console.log(`[Gemini] ✅ NVIDIA NIM fallback responded (${result.text.length} chars)`);

  return {
    success: true,
    text: stripThinkTags(result.text),
  };
}

export async function generateAIResponse(
  userMessage: string,
  history: ChatMessage[],
  pageConfig: FacebookPage,
  media?: MediaAttachment[],
  userContext?: UserContext | null,
  chatbotSettings?: ChatbotSettings | null,
  behaviorContext?: UserBehaviorContext | null,
  profileId?: string | null,
  skillsContext?: string | null,
  /**
   * Owner Hotline: set when the sender is the VERIFIED page owner talking to
   * his own page. Injects the OWNER MODE system block + the owner-only
   * vyxel_submit_gap_answer tool declaration.
   */
  ownerMode?: { contextBlock: string; extraToolDeclarations: Record<string, unknown>[] } | null
): Promise<AIResponse> {
  // ── Make sure we have at least one key ──
  const initialKeyCheck = getGeminiApiKey();

  if (!initialKeyCheck) {
    console.warn('[Gemini] No API keys configured, skipping Gemini call');
    return { success: false, text: '' };
  }

  // Build base system instruction
  let systemInstruction = getSystemPrompt();

  // Replace all {page_name} placeholders with actual page name
  const pageName = pageConfig.page_name || 'البيزنس';
  systemInstruction = systemInstruction.split('{page_name}').join(pageName);

  // Inject language and style instructions from chatbot settings
  const preferredLang = chatbotSettings?.preferred_language || 'ar_DZ';
  const conversationStyle = chatbotSettings?.conversation_style || 'friendly';

  const languageInstructions = getLanguageInstructions(preferredLang);
  const styleInstructions = getStyleInstructions(conversationStyle);

  systemInstruction = systemInstruction
    .replace('{LANGUAGE_INSTRUCTIONS}', languageInstructions)
    .replace('{STYLE_INSTRUCTIONS}', styleInstructions)
    .replace('{SENDER_PSID}', userContext?.psid || 'UNKNOWN_IDENTITY_DO_NOT_PROCESS');

  // Inject user behavior context (sentiment stats and warning level)
  const behaviorContextText = behaviorContext
    ? formatUserBehaviorForPrompt(behaviorContext)
    : '';
  systemInstruction = systemInstruction.replace('{USER_BEHAVIOR_CONTEXT}', behaviorContextText);

  // MCP tools loaded below inside the request body builder

  // Inject Facebook page context
  const pageContext = buildPageContext(pageConfig);
  const pageContextText = formatPageContextForPrompt(pageContext);
  systemInstruction += `\n\n${pageContextText}`;

  // Inject LEARNED ANSWERS (the AI brain — owner-verified Q&A). This is the
  // dedup for ask_owner: once a gap is answered, the AI answers it directly.
  const learnedAnswers = await fetchLearnedAnswers(pageConfig.page_id).catch(() => '');
  if (learnedAnswers) {
    systemInstruction += learnedAnswers;
  }

  // Teach the model WHEN to escalate via ask_owner (enabled by default).
  // Skipped in OWNER MODE — the sender IS the owner, escalating to him is absurd.
  const askOwnerEnabled = (chatbotSettings?.ask_owner_enabled ?? true) && !ownerMode;
  if (askOwnerEnabled) {
    systemInstruction += await buildAskOwnerInstruction(pageConfig.page_id);
  }

  // 👑 OWNER MODE — the verified page owner is the one talking. Injected LAST
  // among behavior blocks so it outranks the customer-facing framing above.
  if (ownerMode?.contextBlock) {
    systemInstruction += `\n${ownerMode.contextBlock}`;
  }

  // Feed context removed — now available on-demand via vyxel_browse_feed and vyxel_get_post_details built-in tools

  // Inject user context (who is talking)
  if (userContext) {
    const userContextText = formatUserContextForPrompt(userContext);
    systemInstruction += `\n\n${userContextText}`;
  }

  // Inject Agent Skills Context
  if (skillsContext && skillsContext.trim()) {
    systemInstruction += `\n\n${skillsContext}`;
  }

  // Append custom prompt if enabled (from chatbot_settings table only)
  const customPromptEnabled = chatbotSettings?.is_custom_prompt_enabled ?? false;
  const customPrompt = chatbotSettings?.system_prompt_custom;

  if (customPromptEnabled && customPrompt?.trim()) {
    systemInstruction += `\n\n--- تعليمات مخصصة من صاحب الصفحة ---\n${customPrompt}`;
  }

  // Build conversation history (text only for history, with reaction annotations)
  const contents: unknown[] = history.map(m => {
    let text = m.content;
    if (m.role === 'assistant' && m.reaction) {
      text += ` [REACTED: ${m.reaction}]`;
    }
    return {
      role: m.role === 'user' ? 'user' : 'model',
      parts: [{ text }]
    };
  });

  // Build current message with media if present
  const hasRelevantMedia = media && media.length > 0;
  const textPrompt = userMessage || (hasRelevantMedia ? getMediaPrompt(media!) : '');
  const currentParts = buildContentParts(textPrompt, media);

  if (currentParts.length > 0) {
    contents.push({ role: 'user', parts: currentParts });
  }

  // Guard: ensure contents array is not empty
  if (contents.length === 0) {
    const fallbackPrompt = 'السلام عليكم، كيفاش نقدر نساعدك؟';
    contents.push({ role: 'user', parts: [{ text: fallbackPrompt }] });
    console.warn('[Gemini] Empty contents array, injected fallback prompt');
  }

  // Load user's MCP tools (dynamic, from Edge MCP Gateway).
  //
  // ── includeAllBuiltins:true ──
  // Built-in `vyxel_*` tools are critical for messenger lead-capture,
  // handover, blacklist, send_message, manage_providers, etc. If we
  // let the AI subagent selector pick them per-message, it routinely
  // picks 0-2 wrong ones (e.g. `vyxel_browse_feed` for a webstore
  // request) and the model then fakes the action in prose because it
  // has no real tool to call. Pinning all built-ins guarantees the
  // model can ALWAYS find the right one. External MCP tools (Gmail,
  // Stripe, Google Sheets, etc.) still go through AI selection so we
  // don't blow the token budget shipping every external schema on
  // every message.
  const toolDeclarations = profileId
    ? await loadUserMcpTools(profileId, 'outside_agent', {
      autoSelect: true,
      includeAllBuiltins: true,
      pageId: pageConfig.page_id, // Gate protocol-bound tools (e.g. vyxel_trigger_handover) by per-page state
      userMessage: userMessage,
      conversationHistory: history,
      // 👑 Owner Hotline: the verified owner gets EVERY tool (dashboard_agent-
      // scoped included) — same reach as the in-dashboard agent, no scope filter.
      unscoped: !!ownerMode,
    }).catch(err => {
      console.warn('[Gemini] MCP tool load failed, proceeding without tools:', err instanceof Error ? err.message : err);
      return [] as Record<string, unknown>[];
    })
    : [];

  // ask_owner tool is now served exclusively by the edge MCP worker —
  // do NOT push it locally to avoid duplicate declaration 400 errors.

  // 👑 OWNER MODE extra tools (e.g. vyxel_submit_gap_answer) — local-only
  // declarations, never exposed to customer conversations. Executed locally
  // by the webhook tool loop, not routed to the edge worker.
  if (ownerMode?.extraToolDeclarations?.length) {
    const existing = new Set(toolDeclarations.map((t: any) => t.name));
    for (const decl of ownerMode.extraToolDeclarations) {
      if (!existing.has((decl as any).name)) toolDeclarations.push(decl);
    }
  }

  const tools = toolDeclarations.length > 0 ? [{ function_declarations: toolDeclarations }] : undefined;

  const temperature = chatbotSettings?.temperature ?? GEMINI_CONFIG.temperature;

  const requestBody: Record<string, unknown> = {
    contents,
    systemInstruction: { parts: [{ text: systemInstruction }] },
    generationConfig: {
      ...GEMINI_CONFIG,
      temperature,
      // Native sequential reasoning: the model plans tool chains internally
      // before each round (thoughts are never sent to the customer — only
      // the final text part reaches Messenger).
      thinkingConfig: { thinkingLevel: 'low' },
    }
  };

  if (tools) {
    requestBody.tools = tools;
    requestBody.toolConfig = { functionCallingConfig: { mode: 'AUTO' } };
    console.log(`[Gemini] Function calling enabled with ${toolDeclarations.length} tools`);
  }

  // ══════════════════════════════════════════════════════════════
  // KEY ROTATION STRATEGY:
  //   Phase 1: Try primary model (Round Robin)
  //   Phase 2: Try fallback model (Round Robin)
  //   Phase 3: Groq fallback (no tools, text-only)
  // ══════════════════════════════════════════════════════════════

  const timeoutMs = 55_000; // Match dashboard agent (Vercel Hobby safe)
  const maxRetries = 3;

  // ── Phase 1: Primary model with key rotation ──
  console.log(`[Gemini] Phase 1: Trying ${GEMINI_MODEL} (max ${maxRetries} tries)...`);
  for (let attempt = 0; attempt < maxRetries; attempt++) {
    const key = getGeminiApiKey();
    if (!key) {
      console.warn('[Gemini] No more keys available for primary model, breaking retry loop.');
      break;
    }
    const { response, rateLimited } = await callGemini(key, GEMINI_MODEL, requestBody, timeoutMs);

    if (rateLimited) {
      continue; // Try next key
    }

    if (response && response.success) {
      return response;
    }

    // Non-rate-limit failure (e.g. bad request, empty response) — don't try more keys on same model
    if (response && !response.success) {
      console.warn(`[Gemini] ${GEMINI_MODEL} returned non-retryable failure, moving to fallback model`);
      break;
    }
  }

  // ── Phase 2: Fallback model with key rotation ──
  console.log(`[Gemini] Phase 2: Primary model exhausted, trying ${GEMINI_FALLBACK_MODEL} (max ${maxRetries} tries)...`);
  for (let attempt = 0; attempt < maxRetries; attempt++) {
    const key = getGeminiApiKey();
    if (!key) {
      console.warn('[Gemini] No more keys available for fallback model, breaking retry loop.');
      break;
    }
    const { response, rateLimited } = await callGemini(key, GEMINI_FALLBACK_MODEL, requestBody, timeoutMs);

    if (rateLimited) {
      continue; // Try next key
    }

    if (response && response.success) {
      return response;
    }

    if (response && !response.success) {
      console.warn(`[Gemini] ${GEMINI_FALLBACK_MODEL} returned non-retryable failure`);
      break;
    }
  }

  // ── Phase 3: NVIDIA NIM fallback (last resort) ──
  try {
    const fallbackHistory = [...history, { role: 'user', content: textPrompt } as ChatMessage];
    return await messengerNvidiaFallback(systemInstruction, fallbackHistory, temperature);
  } catch (fallbackErr) {
    console.error('[Gemini] All fallbacks exhausted:', fallbackErr instanceof Error ? fallbackErr.message : fallbackErr);
    logKeyRotation({
      agent: 'messenger',
      model: 'all',
      key: 'N/A',
      status: 'all_keys_exhausted',
      message: `ALL fallbacks failed. NVIDIA NIM error: ${fallbackErr instanceof Error ? fallbackErr.message : String(fallbackErr)}`,
    });
    return { success: false, text: '' };
  }
}
