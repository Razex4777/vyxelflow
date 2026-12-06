/**
 * Classify streaming errors from the Gemini proxy
 */

export interface ParsedStreamError {
  errorType: 'token_limit_exceeded' | 'rate_limited' | 'generic';
  errorMeta: Record<string, unknown>;
  userFacingMessage: string;
}

export function parseStreamError(err: unknown): ParsedStreamError {
  let errorType: 'token_limit_exceeded' | 'rate_limited' | 'generic' = 'generic';
  let errorMeta: Record<string, unknown> = {};
  let userFacingMessage = 'Something went wrong. Please try again.';

  if (err instanceof Error) {
    const msg = err.message;

    // Strategy 0: Check typed flag from VyxelFlow client
    if ((err as Error & { rateLimited?: boolean }).rateLimited) {
      errorType = 'rate_limited';
      userFacingMessage = 'All API keys are temporarily rate-limited. Please wait a moment and try again.';
    }

    // Strategy 0.5: API key / auth missing (defensive — should not happen after auto-create fix)
    if (errorType === 'generic' && (msg.includes('No API key found') || msg.includes('No authenticated user'))) {
      userFacingMessage = 'Please set up your account to start using the AI assistant.';
    }

    // Strategy 1: Try full JSON parse
    if (errorType === 'generic') {
      const jsonMatch = msg.match(/\{[\s\S]*\}/);
      if (jsonMatch) {
        try {
          const parsed = JSON.parse(jsonMatch[0]);
          if (parsed.error === 'token_limit_exceeded') {
            errorType = 'token_limit_exceeded';
            errorMeta = {
              used: parsed.used,
              limit: parsed.limit,
              resetsAt: parsed.resets_at,
            };
            userFacingMessage = `You've reached your monthly token limit. Upgrade your plan to continue using the AI assistant.`;
          } else if (parsed.error === 'rate_limited') {
            errorType = 'rate_limited';
            userFacingMessage = 'Too many requests. Please wait a moment and try again.';
          }
        } catch {
          // JSON parse failed (likely truncated body) — fall through to Strategy 2
        }
      }
    }

    // Strategy 2: String-level detection (handles truncated JSON from .slice())
    if (errorType === 'generic' && msg.includes('token_limit_exceeded')) {
      errorType = 'token_limit_exceeded';
      const usedMatch = msg.match(/"used"\s*:\s*(\d+)/);
      const limitMatch = msg.match(/"limit"\s*:\s*(\d+)/);
      const resetsMatch = msg.match(/"resets_at"\s*:\s*"([^"]+)"/);
      errorMeta = {
        used: usedMatch ? parseInt(usedMatch[1]) : undefined,
        limit: limitMatch ? parseInt(limitMatch[1]) : undefined,
        resetsAt: resetsMatch ? resetsMatch[1] : undefined,
      };
      userFacingMessage = `You've reached your monthly token limit. Upgrade your plan to continue using the AI assistant.`;
    } else if (errorType === 'generic' && (msg.includes('rate_limited') || msg.includes('keys exhausted') || msg.includes('429'))) {
      errorType = 'rate_limited';
      userFacingMessage = 'All API keys are temporarily rate-limited. Please wait a moment and try again.';
    } else if (errorType === 'generic') {
      // Strategy 3: Try to extract actual API error messages natively
      const jsonMatch = msg.match(/\{[\s\S]*\}/);
      if (jsonMatch) {
        try {
          const parsed = JSON.parse(jsonMatch[0]);
          if (parsed.error && typeof parsed.error.message === 'string') {
            userFacingMessage = parsed.error.message;
          }
        } catch {
          // If JSON parse fails, attempt to strip out the VyxelFlow wrapper to show the underlying error
          const cleanMatch = msg.match(/Gemini API error \(\d+\):\s*(.*)/);
          if (cleanMatch) {
             userFacingMessage = cleanMatch[1];
          }
        }
      } else {
         const cleanMatch = msg.match(/Gemini API error \(\d+\):\s*(.*)/);
         if (cleanMatch) {
             userFacingMessage = cleanMatch[1];
         }
      }
    }
  }

  return { errorType, errorMeta, userFacingMessage };
}
