/**
 * api/dashboard_agent/[action].ts — Catch-all route for all dashboard agent endpoints.
 *
 * Consolidates 7 former serverless functions into 1 to stay within Vercel Hobby's
 * 12-function deployment limit. The URL pattern is unchanged:
 *   POST /api/dashboard_agent/generate
 *   POST /api/dashboard_agent/mcp
 *   POST /api/dashboard_agent/tts
 *   POST /api/dashboard_agent/live-token
 *   POST /api/dashboard_agent/smart-chips
 *   POST /api/dashboard_agent/extract-transcription
 *   POST /api/dashboard_agent/summarize-skill
 *
 * Vercel routes all /api/dashboard_agent/* requests here via the [action] path parameter.
 */

import type { VercelRequest, VercelResponse } from '@vercel/node';

// Max duration must cover the longest handler (generate.ts = 300s)
export const maxDuration = 300;

// Lazy-imported handler modules — loaded on first request to each action
import { generateHandler } from '../_lib/dashboard-agent/generate.js';
import { mcpHandler } from '../_lib/dashboard-agent/mcp.js';
import { ttsHandler } from '../_lib/dashboard-agent/tts.js';
import { liveTokenHandler } from '../_lib/dashboard-agent/live-token.js';
import { smartChipsHandler } from '../_lib/dashboard-agent/smart-chips.js';
import { extractTranscriptionHandler } from '../_lib/dashboard-agent/extract-transcription.js';
import { summarizeSkillHandler } from '../_lib/dashboard-agent/summarize-skill.js';

type HandlerFn = (req: VercelRequest, res: VercelResponse) => Promise<unknown>;

const ROUTES: Record<string, HandlerFn> = {
  'generate': generateHandler,
  'mcp': mcpHandler,
  'tts': ttsHandler,
  'live-token': liveTokenHandler,
  'smart-chips': smartChipsHandler,
  'extract-transcription': extractTranscriptionHandler,
  'summarize-skill': summarizeSkillHandler,
};

export default async function handler(req: VercelRequest, res: VercelResponse) {
  // Vercel passes the matched path segment as req.query.action — it can be a
  // string OR an array; normalize before calling string methods.
  const rawAction = req.query.action;
  const actionValue = Array.isArray(rawAction) ? rawAction[0] : rawAction;
  const action = (typeof actionValue === 'string' ? actionValue : '').toLowerCase();

  // Handle CORS preflight for all sub-routes
  if (req.method === 'OPTIONS') {
    res.setHeader('Access-Control-Allow-Origin', '*');
    res.setHeader('Access-Control-Allow-Methods', 'POST, OPTIONS');
    res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization');
    return res.status(204).end();
  }

  const routeHandler = ROUTES[action];
  if (!routeHandler) {
    return res.status(404).json({
      error: `Unknown dashboard_agent action: "${action}"`,
      available: Object.keys(ROUTES),
    });
  }

  return routeHandler(req, res);
}
