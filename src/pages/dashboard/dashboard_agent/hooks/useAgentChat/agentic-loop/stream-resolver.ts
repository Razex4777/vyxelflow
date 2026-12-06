/**
 * Stream client resolver
 *
 * Picks the right `generateStream` implementation based on the model
 * id passed by the caller. Falls back to the env-default when no model
 * is supplied (older code paths).
 */

import { generateStream as vyxelflowGenerateStream } from '../../../services/vyxelflow-client';
import { generateStream as geminiGenerateStream } from '../../../services/gemini-client';
import { AGENT_MODELS } from '../../../types';

/**
 * Resolve which `generateStream` function to call based on model ID.
 *
 * Looks up the model in `AGENT_MODELS`; falls back to vyxelflow for
 * unknown models. When no `modelId` is provided we honour the
 * `VITE_AI_PROVIDER` env var so dev builds can pin to gemini.
 */
export function resolveStreamClient(modelId?: string) {
  if (!modelId) {
    const provider = import.meta.env.VITE_AI_PROVIDER;
    return provider === 'gemini'
      ? geminiGenerateStream
      : vyxelflowGenerateStream;
  }
  const modelDef = AGENT_MODELS.find((m) => m.id === modelId);
  return modelDef?.client === 'gemini' ? geminiGenerateStream : vyxelflowGenerateStream;
}
