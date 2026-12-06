/**
 * VyxelFlow Client — Message Builder
 * =====================================
 * Converts internal GeminiMessage/GeminiPart format to OpenAI messages.
 * Also converts MCP tool declarations to OpenAI tool format.
 */

import type { GeminiMessage, GeminiPart, McpToolDeclaration } from '../../types';

// ═══════════════════════════════════════════════════════════════
// FORMAT CONVERTERS: Internal ↔ OpenAI
// ═══════════════════════════════════════════════════════════════

/**
 * Convert a GeminiPart[] to a single OpenAI message content.
 * Handles text, inline data (images), function calls, and function responses.
 * 
 * IMPORTANT: Audio parts (mimeType: audio/*) are EXCLUDED from the output
 * because this builder is only used by VyxelFlow (DeepSeek route), and
 * DeepSeek cannot process audio natively. Audio transcription is handled
 * upstream in useSendMessage before reaching this builder.
 */
function geminiPartsToOpenAIContent(parts: GeminiPart[]): string | Array<{ type: string; text?: string; image_url?: { url: string } }> {
  // Filter out audio inlineData — DeepSeek can't process it.
  // Only image and video inlineData should pass through as image_url.
  const isAudioPart = (p: GeminiPart) =>
    p.inlineData && p.inlineData.mimeType?.startsWith('audio/');

  const hasVisualMedia = parts.some(
    (p) => p.inlineData && !isAudioPart(p)
  );

  if (!hasVisualMedia) {
    // Text-only (audio parts are stripped) — return concatenated string
    return parts
      .filter((p) => typeof p.text === 'string')
      .map((p) => p.text!)
      .join('\n');
  }

  // Multimodal — use content array format (images/video only)
  const content: Array<{ type: string; text?: string; image_url?: { url: string } }> = [];

  for (const part of parts) {
    if (part.inlineData) {
      // Skip audio — it's handled by upstream transcription
      if (isAudioPart(part)) continue;

      content.push({
        type: 'image_url',
        image_url: { url: `data:${part.inlineData.mimeType};base64,${part.inlineData.data}` },
      });
    } else if (typeof part.text === 'string' && part.text.trim()) {
      content.push({ type: 'text', text: part.text });
    }
  }

  return content;
}

/**
 * Convert a single GeminiPart[] that contains functionResponse entries
 * into OpenAI-format tool result messages.
 */
function geminiFunctionResponseToOpenAI(parts: GeminiPart[]): Array<{
  role: 'tool';
  tool_call_id: string;
  content: string;
}> {
  const results: Array<{ role: 'tool'; tool_call_id: string; content: string }> = [];
  let responseIndex = 0;

  for (const part of parts) {
    if (part.functionResponse) {
      const resp = part.functionResponse;
      // Extract the actual content — avoid double-JSON-encoding strings.
      // When result/error is already a string (e.g., subagent report), use it directly.
      const raw = resp.response?.result ?? resp.response?.error ?? resp.response;
      const content = typeof raw === 'string' ? raw : (raw ? JSON.stringify(raw) : '');
      results.push({
        role: 'tool',
        tool_call_id: (resp as any).id || `call_${resp.name}_${responseIndex}`,
        content,
      });
      responseIndex++;
    }
  }

  return results;
}

/**
 * Convert internal GeminiMessage history + current parts to OpenAI messages format.
 */
export function buildOpenAIMessages(
  systemInstruction: string,
  history: GeminiMessage[],
  currentParts: GeminiPart[],
): Array<Record<string, unknown>> {
  const messages: Array<Record<string, unknown>> = [];

  // 1. System message
  if (systemInstruction.trim()) {
    messages.push({ role: 'system', content: systemInstruction });
  }

  // 2. History messages
  for (const msg of history) {
    // Check if this message contains function calls (model response with tool calls)
    const hasFunctionCalls = msg.parts.some((p) => p.functionCall);
    // Check if this message contains function responses (tool results)
    const hasFunctionResponses = msg.parts.some((p) => p.functionResponse);

    if (hasFunctionResponses) {
      // Tool result messages
      const toolMessages = geminiFunctionResponseToOpenAI(msg.parts);
      for (const tm of toolMessages) {
        messages.push(tm);
      }
    } else if (hasFunctionCalls) {
      // Model message with tool calls — translate to assistant + tool_calls
      const textParts = msg.parts.filter((p) => typeof p.text === 'string' && p.text.trim());
      const fcParts = msg.parts.filter((p) => p.functionCall);

      messages.push({
        role: 'assistant',
        content: textParts.map((p) => p.text).join('\n') || null,
        tool_calls: fcParts.map((p, idx) => {
          const fc = p.functionCall as any;
          const callId = fc.id || `call_${fc.name}_${idx}`;
          return {
            id: callId,
            type: 'function',
            function: {
              name: fc.name,
              arguments: JSON.stringify(fc.args ?? {}),
            },
            thought_signature: fc.thought_signature || fc.thoughtSignature || `${callId}_sig`,
          };
        }),
      });
    } else {
      // Regular text message
      const role = msg.role === 'model' ? 'assistant' : 'user';
      const content = geminiPartsToOpenAIContent(msg.parts);
      messages.push({ role, content });
    }
  }

  // 3. Current user turn
  const hasCurrentResponses = currentParts.some((p) => p.functionResponse);

  if (hasCurrentResponses) {
    const toolMessages = geminiFunctionResponseToOpenAI(currentParts);
    for (const tm of toolMessages) {
      messages.push(tm);
    }
  } else {
    const currentContent = geminiPartsToOpenAIContent(currentParts);
    if (currentContent && (typeof currentContent === 'string' ? currentContent.trim() : currentContent.length > 0)) {
      messages.push({ role: 'user', content: currentContent });
    }
  }

  return messages;
}

/**
 * Convert MCP tool declarations to OpenAI tool format.
 */
export function toolsToOpenAI(tools: McpToolDeclaration[]): Array<{
  type: 'function';
  function: { name: string; description: string; parameters: unknown };
}> {
  return tools.map((t) => ({
    type: 'function' as const,
    function: {
      name: t.name,
      description: t.description,
      parameters: t.parameters ?? { type: 'object', properties: {} },
    },
  }));
}
