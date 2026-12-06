/**
 * Comment Media Moderation — Multimodal Classifier
 * ─────────────────────────────────────────────────────────────────────────
 * Powers the visual layer of the Comment Moderation Protocol. Fetches the
 * media URL Graph gave us, base64-encodes it, and passes it as `inline_data`
 * to gemini-3.5-flash-lite alongside a vision-tuned system instruction.
 *
 * Why a Flash-Lite tier model:
 *   - The Comment Moderation use case routinely needs reasoning over framed
 *     screenshots (fake bank transfers, QR codes, competitor labels), not just
 *     OCR and obvious labels. The 3.5 Flash-Lite generation handles that
 *     accurately without the Pro-tier price.
 *
 * Per Gemini docs (https://ai.google.dev/gemini-api/docs/image-understanding):
 *   - Inline data is fine when total request size < 20MB.
 *   - Supported MIMEs: image/png, image/jpeg, image/webp, image/heic, image/heif.
 *   - For videos we use video_understanding-style inline data with a small frame.
 *
 * Razex Xelite — keeps the failure shape JSON-strict so the orchestrator can
 * act without try/catch on parsing.
 */

import { COMMENT_MEDIA_INSTRUCTION, formatVisualCustomRulesBlock } from './prompt.js';
import { getGeminiApiKey } from '../../gemini/key-rotator.js';

const MODEL = 'gemini-3.5-flash-lite';
const API_URL = `https://generativelanguage.googleapis.com/v1beta/models/${MODEL}:generateContent`;

/** Hard cap for inline media. Above this we skip rather than blow the request. */
const MAX_INLINE_BYTES = 18 * 1024 * 1024; // 18 MB safety margin under Gemini's 20 MB limit
const FETCH_TIMEOUT_MS = 8_000;

export type MediaViolationCategory =
  | 'nsfw'
  | 'weapons'
  | 'branded_competitor'
  | 'scam_screenshot'
  | 'hate_imagery'
  | 'qr_codes'
  | 'custom'
  | 'clean';

export interface MediaModerationFlags {
  check_nsfw: boolean;
  check_weapons: boolean;
  check_branded_competitor: boolean;
  check_scam_screenshot: boolean;
  check_hate_imagery: boolean;
  check_qr_codes: boolean;
  /** Operator-written natural-language visual policy. Empty = disabled. */
  custom_visual_rules?: string;
}

export interface MediaModerationResult {
  is_violation: boolean;
  confidence: number;
  category: MediaViolationCategory;
  reason: string;
}

export interface MediaInput {
  /** Public URL Graph returned (FB CDN). */
  mediaUrl: string;
  /** Best-guess MIME — may be inferred from the file extension. */
  mimeType: string;
  /** Comment text (helps the model interpret the image, e.g. "look at this") */
  commentText?: string;
}

/** Fetch the media bytes with a hard timeout. */
async function fetchMediaBytes(url: string): Promise<Buffer | null> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), FETCH_TIMEOUT_MS);
  try {
    const res = await fetch(url, { signal: controller.signal });
    if (!res.ok) {
      console.warn(`[CommentMedia] fetch ${res.status} for ${url.slice(0, 80)}`);
      return null;
    }
    const arr = await res.arrayBuffer();
    if (arr.byteLength > MAX_INLINE_BYTES) {
      console.warn(`[CommentMedia] media too large: ${(arr.byteLength / 1024 / 1024).toFixed(1)}MB`);
      return null;
    }
    return Buffer.from(arr);
  } catch (err) {
    if (err instanceof Error && err.name === 'AbortError') {
      console.warn('[CommentMedia] fetch timeout');
    } else {
      console.warn('[CommentMedia] fetch error:', err instanceof Error ? err.message : err);
    }
    return null;
  } finally {
    clearTimeout(timer);
  }
}

/**
 * Classify a media attachment for visual policy violations.
 * Returns null on hard failure so the caller falls back to non-visual moderation.
 */
export async function classifyCommentMedia(
  media: MediaInput,
  checks: MediaModerationFlags,
): Promise<MediaModerationResult | null> {
  const customRules = (checks.custom_visual_rules ?? '').trim();
  const fixedFlags = {
    check_nsfw: !!checks.check_nsfw,
    check_weapons: !!checks.check_weapons,
    check_branded_competitor: !!checks.check_branded_competitor,
    check_scam_screenshot: !!checks.check_scam_screenshot,
    check_hate_imagery: !!checks.check_hate_imagery,
    check_qr_codes: !!checks.check_qr_codes,
  };

  // Short-circuit: nothing enabled
  const anyFixed = Object.values(fixedFlags).some(Boolean);
  if (!anyFixed && customRules.length === 0) return null;

  const apiKey = getGeminiApiKey();
  if (!apiKey) return null;

  const bytes = await fetchMediaBytes(media.mediaUrl);
  if (!bytes) return null;

  const filledInstruction = COMMENT_MEDIA_INSTRUCTION
    .replace('{check_nsfw}', String(fixedFlags.check_nsfw))
    .replace('{check_weapons}', String(fixedFlags.check_weapons))
    .replace('{check_branded_competitor}', String(fixedFlags.check_branded_competitor))
    .replace('{check_scam_screenshot}', String(fixedFlags.check_scam_screenshot))
    .replace('{check_hate_imagery}', String(fixedFlags.check_hate_imagery))
    .replace('{check_qr_codes}', String(fixedFlags.check_qr_codes))
    .replace('{custom_rules_block}', formatVisualCustomRulesBlock(customRules));

  const userParts: Array<Record<string, unknown>> = [
    {
      inline_data: {
        mime_type: media.mimeType,
        data: bytes.toString('base64'),
      },
    },
  ];
  if (media.commentText?.trim()) {
    userParts.push({ text: `Comment caption: "${media.commentText.trim()}"` });
  } else {
    userParts.push({ text: 'Classify this attached media per the rules above.' });
  }

  try {
    const response = await fetch(API_URL, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-goog-api-key': apiKey,
      },
      body: JSON.stringify({
        system_instruction: { parts: [{ text: filledInstruction }] },
        contents: [{ parts: userParts }],
        generationConfig: {
          temperature: 0.1,
          maxOutputTokens: 256,
          responseMimeType: 'application/json',
        },
      }),
    });

    if (!response.ok) {
      const err = await response.text();
      console.error('[CommentMedia] API error:', err.slice(0, 200));
      return null;
    }

    const data = await response.json();
    const text = data.candidates?.[0]?.content?.parts?.[0]?.text?.trim();
    if (!text) return null;

    const parsed = JSON.parse(text) as MediaModerationResult;
    return {
      is_violation: !!parsed.is_violation,
      confidence: typeof parsed.confidence === 'number' ? parsed.confidence : 0,
      category: (parsed.category ?? 'clean') as MediaViolationCategory,
      reason: parsed.reason ?? '',
    };
  } catch (err) {
    console.error('[CommentMedia] execution error:', err instanceof Error ? err.message : err);
    return null;
  }
}
