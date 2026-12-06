/**
 * api/dashboard_agent/mcp.ts — Dashboard Agent MCP Endpoint
 *
 * Thin serverless wrapper that reuses the shared _lib/mcp modules
 * (tool-loader + tool-router) so tool loading, caching, schema cleaning,
 * retry logic, and auth are all handled server-side.
 *
 * POST /api/dashboard_agent/mcp
 * Body: { action: 'list' } | { action: 'call', toolName, toolArgs }
 * Headers: Authorization: Bearer <supabase-jwt>
 */

import type { VercelRequest, VercelResponse } from '@vercel/node';
import { createClient } from '@supabase/supabase-js';
import { loadUserMcpTools } from '../mcp/tool-loader.js';
import { routeToolCall } from '../mcp/tool-router.js';

// ── Supabase auth config ──
// NOTE: VITE_* env vars are compile-time only (Vite replaces them at build).
// In Node.js serverless runtime, only SUPABASE_URL / NEXT_PUBLIC_* are available.
const supabaseUrl = [
  process.env.SUPABASE_URL,
  process.env.NEXT_PUBLIC_SUPABASE_URL,
  process.env.VITE_SUPABASE_URL,
].find(v => v && v.startsWith('https://'));

const supabaseKey = [
  process.env.SUPABASE_SERVICE_ROLE_KEY,
  process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY,
  process.env.VITE_SUPABASE_ANON_KEY,
].find(v => v && v.length > 20);

// ── Types ──
interface ListAction {
  action: 'list';
}

interface CallAction {
  action: 'call';
  toolName: string;
  toolArgs: Record<string, unknown>;
  pageId?: string;
}

type McpRequestBody = ListAction | CallAction;

export async function mcpHandler(req: VercelRequest, res: VercelResponse) {
  // CORS preflight
  if (req.method === 'OPTIONS') {
    res.setHeader('Access-Control-Allow-Origin', '*');
    res.setHeader('Access-Control-Allow-Methods', 'POST, OPTIONS');
    res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization');
    return res.status(204).end();
  }

  if (req.method !== 'POST') {
    return res.status(405).json({ error: 'Method not allowed' });
  }

  // ── Validate Supabase JWT and extract user ID ──
  const authHeader = req.headers.authorization;
  if (!authHeader?.startsWith('Bearer ')) {
    return res.status(401).json({ error: 'Missing authorization header' });
  }

  if (!supabaseUrl || !supabaseKey) {
    console.error('[dashboard_agent/mcp] Missing Supabase config');
    return res.status(500).json({ error: 'Server authentication configuration is missing' });
  }

  const token = authHeader.slice(7);
  let userId: string;

  try {
    const supabase = createClient(supabaseUrl, supabaseKey, {
      auth: { persistSession: false },
    });
    const { data: { user }, error: authError } = await supabase.auth.getUser(token);
    if (authError || !user) {
      const reason = authError?.message || 'No user returned';
      // Log the failure reason only — never token material
      console.warn(`[dashboard_agent/mcp] Auth failed: ${reason}`);
      return res.status(401).json({ error: 'Invalid or expired token', reason });
    }
    userId = user.id;
  } catch (authCatchErr) {
    const msg = authCatchErr instanceof Error ? authCatchErr.message : String(authCatchErr);
    console.error(`[dashboard_agent/mcp] Auth exception: ${msg}`);
    return res.status(401).json({ error: 'Invalid or expired token', reason: msg });
  }

  // ── Route by action ──
  const body = req.body as McpRequestBody | { action: 'ping' };

  if (!body || typeof body !== 'object' || !body.action) {
    return res.status(400).json({ error: 'Missing action field (list | call | ping)' });
  }

  res.setHeader('Access-Control-Allow-Origin', '*');

  try {
    // Handle ping mode (for function warming)
    if (body.action === 'ping') {
      return res.status(200).json({
        status: 'warm',
        timestamp: new Date().toISOString(),
        message: 'MCP endpoint is warm and ready'
      });
    }

    if (body.action === 'list') {
      const rawAgentType = req.headers['x-agent-type'] as string | undefined;
      const validAgentTypes = ['dashboard', 'channels', 'outside_agent', 'all'] as const;
      const agentType = validAgentTypes.includes(rawAgentType as any)
        ? (rawAgentType as 'dashboard' | 'channels' | 'outside_agent' | 'all')
        : 'dashboard';

      // Extract lazy loading options from request body
      const { toolNames, autoSelect, userMessage, includeAllBuiltins, pageId } = body as {
        toolNames?: string[];
        autoSelect?: boolean;
        userMessage?: string;
        includeAllBuiltins?: boolean;
        pageId?: string;
      };

      // Pass options to tool loader for lazy loading
      const tools = await loadUserMcpTools(userId, agentType, {
        toolNames,
        autoSelect,
        userMessage,
        includeAllBuiltins,
        pageId,
      });
      
      return res.status(200).json({ tools });
    }

    if (body.action === 'call') {
      const { toolName, toolArgs, pageId } = body as CallAction;

      const bypassHeader = req.headers['x-approval-bypass'];
      const isBypass = bypassHeader === 'true';

      if (!toolName || typeof toolName !== 'string') {
        return res.status(400).json({ error: 'toolName is required' });
      }

      const result = await routeToolCall(
        { name: toolName, args: toolArgs || {} },
        userId,
        { bypassApproval: isBypass, pageId }
      );

      return res.status(200).json(result);
    }

    return res.status(400).json({ error: `Unknown action: ${(body as Record<string, unknown>).action}` });
  } catch (err) {
    console.error('[dashboard_agent/mcp] Error:', err instanceof Error ? err.message : err);
    return res.status(500).json({
      error: err instanceof Error ? err.message : 'Internal server error',
    });
  }
}
