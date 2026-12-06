/**
 * Text-stream sanitizers
 *
 * Kimi/DeepSeek occasionally leak tool-call syntax (XML tags, naked
 * `tool_result` open tags, raw JSON arg blobs) into the regular content
 * channel. These helpers strip those artifacts so the UI never displays
 * them.
 *
 * The functions operate on ACCUMULATED stream text (or a sliced
 * post-tool segment) rather than per-chunk, so patterns that span chunk
 * boundaries collapse correctly once the closing token arrives.
 */

import { TOOL_CALL_FINGERPRINT_KEYS } from './constants';

/**
 * Strip leaked tool-call JSON objects from plain text. Handles nested
 * braces and escaped quotes inside string values via depth matching. We
 * deliberately avoid a regex — Kimi's system-prompt strings contain
 * newlines, backticks, and escaped quotes that break naive patterns.
 *
 * If a partial object (opening `{` but no matching `}`) is at the END
 * of the text, it is stripped too — almost certainly a streaming-in-
 * progress tool call.
 */
export function stripLeakedToolCallJson(text: string): string {
  if (!text || !text.includes('{')) return text;

  const segments: string[] = [];
  let i = 0;
  const len = text.length;

  while (i < len) {
    const openIdx = text.indexOf('{', i);
    if (openIdx === -1) {
      segments.push(text.slice(i));
      break;
    }

    // Quickly peek ahead: does this object look like a tool-call
    // fingerprint? Scan up to ~200 chars of the object's first key to
    // match one of our fingerprint keys. This avoids false positives on
    // unrelated JSON (code fences, markdown-embedded data).
    const peek = text.slice(openIdx, openIdx + 200);
    const keyMatch = peek.match(/^\s*\{\s*"([^"]+)"\s*:/);
    const firstKey = keyMatch?.[1];
    const looksLikeToolCall = firstKey ? TOOL_CALL_FINGERPRINT_KEYS.has(firstKey) : false;

    if (!looksLikeToolCall) {
      // Keep everything up to and including this `{`, then continue
      // scanning from the next position. Don't skip — real prose can
      // have braces.
      segments.push(text.slice(i, openIdx + 1));
      i = openIdx + 1;
      continue;
    }

    // Matches a suspicious object. Walk forward with brace depth
    // tracking, honouring escape sequences + string boundaries so
    // nested braces or quoted `{` don't confuse us.
    let depth = 0;
    let inStr = false;
    let esc = false;
    let closeIdx = -1;
    for (let j = openIdx; j < len; j++) {
      const ch = text[j];
      if (esc) { esc = false; continue; }
      if (ch === '\\' && inStr) { esc = true; continue; }
      if (ch === '"') { inStr = !inStr; continue; }
      if (inStr) continue;
      if (ch === '{') depth++;
      else if (ch === '}') {
        depth--;
        if (depth === 0) { closeIdx = j; break; }
      }
    }

    // Keep everything BEFORE the suspect `{`
    segments.push(text.slice(i, openIdx));

    if (closeIdx === -1) {
      // Unclosed — mid-stream. Drop everything from `{` to end.
      i = len;
      break;
    }

    // Skip past the full JSON blob (and any trailing whitespace/comma)
    i = closeIdx + 1;
    while (i < len && /[\s,]/.test(text[i])) i++;
  }

  return segments.join('');
}

/**
 * Sanitize a reasoning segment for display.
 *
 * Reasoning channel artifacts: `<tool_call>` XML, leaked tool-call
 * argument JSON. We strip both so users don't see tool-call syntax in
 * the thinking box.
 */
export function sanitizeReasoning(reasoningSegment: string): string {
  return stripLeakedToolCallJson(reasoningSegment)
    // Closed tool_call blocks (with attributes or plain)
    .replace(/<tool_call(?:\s+name="[^"]*")?\s*>[\s\S]*?<\/tool_call(?:\s+name="[^"]*")?\s*>/g, '')
    // Orphan opening tag with JSON body but no closer yet (still streaming)
    .replace(/<tool_call(?:\s+name="[^"]*")?\s*>[\s\S]*$/, '')
    // Stray closing tags
    .replace(/<\/tool_call[^>]*>/g, '')
    // Orphan opening tags with no body at all
    .replace(/<tool_call(?:\s+name="[^"]*")?\s*\/?\s*>/g, '')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

/**
 * Sanitize a text segment for display during streaming.
 *
 * Strips leaked tool-call JSON, `<tool_call>` XML, and naked
 * `tool_result` echoes (with or without leading `<` thanks to Kimi
 * tokenizer quirks).
 */
export function sanitizeStreamingText(textSegment: string): string {
  return stripLeakedToolCallJson(textSegment)
    .replace(/<tool_call(?:\s+name="[^"]*")?\s*>[\s\S]*?<\/tool_call(?:\s+name="[^"]*")?\s*>/g, '')
    .replace(/<tool_call(?:\s+name="[^"]*")?\s*>[\s\S]*$/, '')
    .replace(/<\/tool_call[^>]*>/g, '')
    // Tool RESULT echoes — model regurgitates its own prior tool
    // results into content. Both standard `<tool_result>` and Kimi's
    // naked variant `tool_result name="..." > ... </tool_result>`
    // (leading `<` stripped at the tokenizer level).
    .replace(/<tool_result[^>]*>[\s\S]*?<\/tool_result\s*>/g, '')
    .replace(/(^|[\s\n>])tool_result(?:\s+[^>]*)?\s*>[\s\S]*?<\/tool_result\s*>/g, '$1')
    // Open-tag-only variant if the close hasn't streamed in yet
    .replace(/(^|[\s\n>])tool_result(?:\s+[^>]*)?\s*>[\s\S]*$/, '$1')
    .replace(/<\/tool_result\s*>/g, '')
    .replace(/\n{3,}/g, '\n\n');
}

/**
 * Final pass for the committed segment after the stream completes.
 *
 * The worker sanitizer processes tokens incrementally and can miss
 * patterns that span chunk boundaries. This operates on the full
 * post-stream text so anything that slipped through gets caught.
 *
 * Also strips known JSON-shaped tool-result echoes (search results,
 * provider listings) and the legacy "Do NOT repeat" instruction tag
 * that occasionally leaks back from the model.
 */
export function sanitizeFinalText(textSegment: string): string {
  return stripLeakedToolCallJson(textSegment)
    .replace(/\[🔊 VOICE\]/gi, '')
    .replace(/\[VOICE\]/gi, '')
    .replace(/<tool_call(?:\s+name="[^"]*")?\s*>[\s\S]*?<\/tool_call(?:\s+name="[^"]*")?\s*>/g, '')
    .replace(/<tool_call(?:\s+name="[^"]*")?\s*>[\s\S]*$/, '')
    .replace(/<\/tool_call[^>]*>/g, '')
    .replace(/<tool_result[^>]*>[\s\S]*?(<\/tool_result>|$)/g, '')
    // Naked tool_result (Kimi strips leading `<` at the tokenizer)
    .replace(/(^|[\s\n>])tool_result(?:\s+[^>]*)?\s*>[\s\S]*?<\/tool_result\s*>/g, '$1')
    .replace(/(^|[\s\n>])tool_result(?:\s+[^>]*)?\s*>[\s\S]*$/, '$1')
    .replace(/<\/tool_result\s*>/g, '')
    .replace(/\{"query"\s*:\s*"[^"]*"\s*,\s*"results"\s*:\s*\[[\s\S]*?\]\s*\}/g, '')
    .replace(/\{"title"\s*:\s*"[^"]*"\s*,\s*"url"\s*:\s*"[^"]*"\s*,\s*"description"\s*:\s*"[^"]*"[^}]*\}/g, '')
    .replace(/\{"(?:providers|usage)"\s*:\s*[\[{][\s\S]*?[\]}]\s*\}/g, '')
    .replace(/Tool\s+"[^"]+"\s+failed:\s+[^.]*\.?\s*(This may be a temporary[^.]*\.)?/gi, '')
    .replace(/\(Do NOT repeat the above tool result[^)]*\)/gi, '')
    .replace(/⚠️\s*STRICT[^.]*\./g, '')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}
