/**
 * Consolidated Utility API
 * Combines multiple low-traffic endpoints into one serverless function
 * 
 * Routes:
 * - GET  /api/utils?action=keep-warm
 * - GET  /api/utils?action=mcp-health
 * - GET  /api/utils?action=sentiment&pageId=xxx
 * - GET  /api/utils?action=user-profile&pageId=xxx&psid=xxx
 * - DELETE /api/utils?action=clear-history (body: {pageId, userId})
 * - POST /api/utils?action=knowledge-scan (body: {pageId})
 * - POST /api/utils?action=knowledge-scan-questions (body: {pageId})
 * - POST /api/utils?action=knowledge-scan-generate (body: {pageId, answers})
 */

import type { VercelRequest, VercelResponse } from '@vercel/node';
import { createClient } from '@supabase/supabase-js';
import { deleteUserChatHistory } from './_lib/services/supabase/chat-mutations.js';
import {
  handleStudioListAssets,
  handleStudioCreateUploadUrl,
  handleStudioFinalizeAsset,
  handleStudioCreateTextAsset,
  handleStudioDeleteAsset,
  handleStudioListSlots,
  handleStudioPublish,
  handleStudioPublishNow,
} from './_lib/studio/handlers.js';
import { handleStudioActivity } from './_lib/studio/activity-handler.js';
import { handleStudioScanFbPage } from './_lib/studio/fb-scan/index.js';
import {
  handleStudioCreateSlot,
  handleStudioUpdateSlot,
  handleStudioDeleteSlot,
  handleStudioBulkSaveSlots,
} from './_lib/studio/calendar-handlers.js';
import { handleStudioGenerateMonthlyPlan } from './_lib/studio/planner-handler.js';
import {
  handleStudioGetSettings,
  handleStudioUpdateSettings,
} from './_lib/studio/settings-handlers.js';
import {
  handleMcpHealth,
  handleMcpList,
  handleComposioConnect,
  handleComposioStatus,
  handleComposioDisconnect,
} from './_lib/utils-handlers/mcp-composio.js';
import { handleKnowledgeScan } from './_lib/knowledge/scan-handler.js';
import { handleKnowledgeScanQuestions } from './_lib/knowledge/scan-questions-handler.js';
import { handleKnowledgeScanGenerate } from './_lib/knowledge/scan-generate-handler.js';
import { handleUrgenceReply, handleUrgenceResolve } from './_lib/knowledge/urgence-reply-handler.js';
import { handleGapDelete } from './_lib/knowledge/gap-delete-handler.js';

// ═══════════════════════════════════════════════════════════════
// HELPERS
// ═══════════════════════════════════════════════════════════════

function getSupabaseUrl(): string {
  return process.env.SUPABASE_URL || process.env.VITE_SUPABASE_URL || '';
}

function getSupabaseAnonKey(): string {
  return process.env.SUPABASE_ANON_KEY || process.env.VITE_SUPABASE_ANON_KEY || '';
}

function getSupabaseServiceKey(): string {
  return process.env.SUPABASE_SERVICE_ROLE_KEY || '';
}

function parseStringQueryParam(value: unknown): string | null {
  if (typeof value === 'string' && value.trim()) return value.trim();
  return null;
}

async function verifyAuth(req: VercelRequest): Promise<{ userId: string } | { error: string; status: number }> {
  const authHeader = req.headers.authorization;
  if (!authHeader?.startsWith('Bearer ')) {
    return { error: 'Missing Authorization header', status: 401 };
  }

  const jwt = authHeader.slice('Bearer '.length).trim();
  if (!jwt) {
    return { error: 'Invalid Authorization header', status: 401 };
  }

  const supabaseAnon = createClient(getSupabaseUrl(), getSupabaseAnonKey(), {
    auth: { persistSession: false }
  });

  const { data: userData, error: userError } = await supabaseAnon.auth.getUser(jwt);
  if (userError || !userData.user) {
    return { error: 'Unauthorized', status: 401 };
  }

  return { userId: userData.user.id };
}

async function verifyPageOwnership(userId: string, pageId: string): Promise<boolean> {
  const supabaseService = createClient(getSupabaseUrl(), getSupabaseServiceKey(), {
    auth: { persistSession: false }
  });

  const { data: pageData, error: pageError } = await supabaseService
    .from('facebook_pages')
    .select('user_id')
    .eq('page_id', pageId)
    .single();

  return !pageError && pageData?.user_id === userId;
}

// ═══════════════════════════════════════════════════════════════
// ROUTE HANDLERS
// ═══════════════════════════════════════════════════════════════

async function handleKeepWarm(req: VercelRequest): Promise<{ status: number; data: any }> {
  const results: Record<string, string> = {};
  const startTime = Date.now();

  // Safely resolve host with fallbacks
  const forwardedHost = req.headers['x-forwarded-host'];
  const normalizedForwardedHost = Array.isArray(forwardedHost) ? forwardedHost[0] : forwardedHost;
  const safeHost = req.headers.host || normalizedForwardedHost || 'localhost:3000';

  if (!safeHost || safeHost === 'undefined') {
    console.error('[KeepWarm] Unable to determine host from request headers');
    return {
      status: 400,
      data: {
        status: 'error',
        error: 'Unable to determine host for warming requests',
        timestamp: new Date().toISOString()
      }
    };
  }

  const protocol = safeHost.includes('localhost') ? 'http' : 'https';
  const baseUrl = `${protocol}://${safeHost}`;

  try {
    const warmStart = Date.now();
    const response = await fetch(`${baseUrl}/api/dashboard_agent/generate`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ mode: 'ping' }),
    });
    const warmTime = Date.now() - warmStart;
    results.dashboard_agent_generate = response.ok ? `✅ ${warmTime}ms` : `⚠️ ${response.status}`;
  } catch (err) {
    results.dashboard_agent_generate = `❌ ${err instanceof Error ? err.message : 'Error'}`;
  }

  return {
    status: 200,
    data: {
      status: 'ok',
      timestamp: new Date().toISOString(),
      totalTime: `${Date.now() - startTime}ms`,
      results
    }
  };
}

async function handleSentiment(req: VercelRequest): Promise<{ status: number; data: any }> {
  const pageId = parseStringQueryParam(req.query.pageId);
  if (!pageId) {
    return { status: 400, data: { error: 'Missing pageId' } };
  }

  const authResult = await verifyAuth(req);
  if ('error' in authResult) {
    return { status: authResult.status, data: { error: authResult.error } };
  }

  const hasAccess = await verifyPageOwnership(authResult.userId, pageId);
  if (!hasAccess) {
    return { status: 403, data: { error: 'Forbidden' } };
  }

  const supabaseService = createClient(getSupabaseUrl(), getSupabaseServiceKey(), {
    auth: { persistSession: false }
  });

  const { data: sentimentData, error } = await supabaseService
    .from('chat_logs')
    .select('sentiment')
    .eq('page_id', pageId)
    .eq('role', 'user')
    .not('sentiment', 'is', null);

  if (error) {
    return { status: 500, data: { error: 'Failed to fetch sentiment data' } };
  }

  const stats = { positive: 0, neutral: 0, negative: 0, total: 0 };
  (sentimentData || []).forEach(row => {
    stats.total++;
    if (row.sentiment === 'positive') stats.positive++;
    else if (row.sentiment === 'neutral') stats.neutral++;
    else if (row.sentiment === 'negative') stats.negative++;
  });

  const percentages = {
    positive: stats.total > 0 ? Math.round((stats.positive / stats.total) * 100) : 0,
    neutral: stats.total > 0 ? Math.round((stats.neutral / stats.total) * 100) : 0,
    negative: stats.total > 0 ? Math.round((stats.negative / stats.total) * 100) : 0
  };

  return {
    status: 200,
    data: {
      counts: stats,
      percentages,
      dominantSentiment: stats.total > 0
        ? (stats.positive >= stats.neutral && stats.positive >= stats.negative
          ? 'positive'
          : stats.negative >= stats.neutral
            ? 'negative'
            : 'neutral')
        : null
    }
  };
}

async function handleUserProfile(req: VercelRequest): Promise<{ status: number; data: any }> {
  const pageId = parseStringQueryParam(req.query.pageId);
  const psid = parseStringQueryParam(req.query.psid);

  if (!pageId || !psid) {
    return { status: 400, data: { error: 'Missing pageId or psid' } };
  }

  const authResult = await verifyAuth(req);
  if ('error' in authResult) {
    return { status: authResult.status, data: { error: authResult.error } };
  }

  const supabaseService = createClient(getSupabaseUrl(), getSupabaseServiceKey(), {
    auth: { persistSession: false }
  });

  const { data: pageData, error: pageError } = await supabaseService
    .from('facebook_pages')
    .select('user_id, access_token')
    .eq('page_id', pageId)
    .single();

  if (pageError || !pageData) {
    return { status: 404, data: { error: 'Page not found' } };
  }

  if (pageData.user_id !== authResult.userId) {
    return { status: 403, data: { error: 'Forbidden' } };
  }

  const graphUrl = new URL(`https://graph.facebook.com/v25.0/${encodeURIComponent(psid)}`);
  graphUrl.searchParams.set('fields', 'id,name,profile_pic');
  graphUrl.searchParams.set('access_token', pageData.access_token);

  const fbResponse = await fetch(graphUrl.toString());
  const fbJson = await fbResponse.json() as any;

  if (!fbResponse.ok || fbJson.error) {
    return { status: 502, data: { error: 'Failed to fetch user profile from Facebook' } };
  }

  return {
    status: 200,
    data: {
      id: fbJson.id || psid,
      name: fbJson.name || null,
      profile_pic: fbJson.profile_pic || null
    }
  };
}

async function handleClearHistory(req: VercelRequest): Promise<{ status: number; data: any }> {
  const { pageId, userId } = req.body || {};

  if (!pageId || !userId) {
    return { status: 400, data: { error: 'Missing pageId or userId' } };
  }

  const authResult = await verifyAuth(req);
  if ('error' in authResult) {
    return { status: authResult.status, data: { error: authResult.error } };
  }

  const hasAccess = await verifyPageOwnership(authResult.userId, pageId);
  if (!hasAccess) {
    return { status: 403, data: { error: 'Forbidden' } };
  }

  const deletedCount = await deleteUserChatHistory(pageId, userId);

  return {
    status: 200,
    data: {
      success: true,
      deletedCount,
      message: `Cleared ${deletedCount} messages`
    }
  };
}

/**
 * Send backup codes email via Edge Function (service_role auth)
 */
async function handleSendBackupCodes(req: VercelRequest): Promise<{ status: number; data: any }> {
  const authResult = await verifyAuth(req);
  if ('error' in authResult) {
    return { status: authResult.status, data: { error: authResult.error } };
  }

  const { user_email, backup_codes } = req.body || {};
  if (!user_email || !Array.isArray(backup_codes) || backup_codes.length === 0) {
    return { status: 400, data: { error: 'Missing user_email or backup_codes' } };
  }

  const supabaseUrl = getSupabaseUrl();
  const serviceKey = getSupabaseServiceKey();
  if (!supabaseUrl || !serviceKey) {
    return { status: 503, data: { error: 'Email service not configured' } };
  }

  try {
    const emailRes = await fetch(`${supabaseUrl}/functions/v1/send-backup-codes`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Authorization': `Bearer ${serviceKey}`,
      },
      body: JSON.stringify({ user_email, backup_codes }),
    });

    const data = await emailRes.json();
    return { status: emailRes.ok ? 200 : emailRes.status, data };
  } catch (err) {
    return { status: 500, data: { error: err instanceof Error ? err.message : 'Email dispatch failed' } };
  }
}

// ═══════════════════════════════════════════════════════════════
// MAIN HANDLER
// ═══════════════════════════════════════════════════════════════

export default async function handler(req: VercelRequest, res: VercelResponse) {
  // Resolve allowed origin: env var > request origin > referer header
  // VITE_APP_URL is build-time only in Vite — may not exist in Vercel runtime.
  // Fall back to the request's own origin so the API always works.
  const allowedOrigin =
    process.env.VITE_APP_URL ||
    process.env.APP_URL ||
    req.headers.origin ||
    (req.headers.referer ? new URL(req.headers.referer).origin : null);

  if (!allowedOrigin) {
    console.error('[CORS] FATAL: Cannot determine allowed origin. Set VITE_APP_URL or APP_URL env var.');
    return res.status(403).json({ error: 'CORS origin not configured' });
  }

  res.setHeader('Access-Control-Allow-Origin', allowedOrigin);
  res.setHeader('Access-Control-Allow-Methods', 'GET, POST, DELETE, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization');

  if (req.method === 'OPTIONS') {
    return res.status(200).end();
  }

  const action = parseStringQueryParam(req.query.action);

  try {
    let result: { status: number; data: any };

    switch (action) {
      case 'keep-warm':
        if (req.method !== 'GET') return res.status(405).json({ error: 'Method not allowed' });
        result = await handleKeepWarm(req);
        break;

      case 'mcp-health':
        if (req.method !== 'GET' && req.method !== 'POST') return res.status(405).json({ error: 'Method not allowed' });
        result = await handleMcpHealth(req);
        break;

      case 'mcp-list':
        if (req.method !== 'POST') return res.status(405).json({ error: 'Method not allowed' });
        result = await handleMcpList(req);
        break;

      case 'sentiment':
        if (req.method !== 'GET') return res.status(405).json({ error: 'Method not allowed' });
        result = await handleSentiment(req);
        break;

      case 'user-profile':
        if (req.method !== 'GET') return res.status(405).json({ error: 'Method not allowed' });
        result = await handleUserProfile(req);
        break;

      case 'clear-history':
        if (req.method !== 'DELETE') return res.status(405).json({ error: 'Method not allowed' });
        result = await handleClearHistory(req);
        break;

      case 'composio-connect':
        if (req.method !== 'POST') return res.status(405).json({ error: 'Method not allowed' });
        result = await handleComposioConnect(req);
        break;

      case 'composio-status':
        if (req.method !== 'GET') return res.status(405).json({ error: 'Method not allowed' });
        result = await handleComposioStatus(req);
        break;

      case 'composio-disconnect':
        if (req.method !== 'DELETE') return res.status(405).json({ error: 'Method not allowed' });
        result = await handleComposioDisconnect(req);
        break;

      case 'send-backup-codes':
        if (req.method !== 'POST') return res.status(405).json({ error: 'Method not allowed' });
        result = await handleSendBackupCodes(req);
        break;

      case 'knowledge-scan':
        if (req.method !== 'POST') return res.status(405).json({ error: 'Method not allowed' });
        result = await handleKnowledgeScan(req);
        break;

      case 'knowledge-scan-questions':
        if (req.method !== 'POST') return res.status(405).json({ error: 'Method not allowed' });
        result = await handleKnowledgeScanQuestions(req);
        break;

      case 'knowledge-scan-generate':
        if (req.method !== 'POST') return res.status(405).json({ error: 'Method not allowed' });
        result = await handleKnowledgeScanGenerate(req);
        break;

      // ─── Urgence Inbox ─────────────────────────────────────────────
      // Owner replies to an urgence ticket → AI rephrases & sends to customer.
      case 'urgence-reply':
        if (req.method !== 'POST') return res.status(405).json({ error: 'Method not allowed' });
        result = await handleUrgenceReply(req);
        break;

      case 'urgence-resolve':
        if (req.method !== 'POST') return res.status(405).json({ error: 'Method not allowed' });
        result = await handleUrgenceResolve(req);
        break;

      // Owner deletes an Auto Learn question (customer questions are protected).
      case 'gap-delete':
        if (req.method !== 'POST') return res.status(405).json({ error: 'Method not allowed' });
        result = await handleGapDelete(req);
        break;

      // ─── Studio Mode ──────────────────────────────────────────────
      // All Studio actions live in api/_lib/studio/handlers.ts. They
      // are routed here so we don't blow Vercel Hobby's 12-function cap.
      case 'studio-list-assets':
        if (req.method !== 'GET') return res.status(405).json({ error: 'Method not allowed' });
        result = await handleStudioListAssets(req);
        break;

      case 'studio-create-upload-url':
        if (req.method !== 'POST') return res.status(405).json({ error: 'Method not allowed' });
        result = await handleStudioCreateUploadUrl(req);
        break;

      case 'studio-finalize-asset':
        if (req.method !== 'POST') return res.status(405).json({ error: 'Method not allowed' });
        result = await handleStudioFinalizeAsset(req);
        break;

      case 'studio-create-text-asset':
        if (req.method !== 'POST') return res.status(405).json({ error: 'Method not allowed' });
        result = await handleStudioCreateTextAsset(req);
        break;

      case 'studio-delete-asset':
        if (req.method !== 'DELETE') return res.status(405).json({ error: 'Method not allowed' });
        result = await handleStudioDeleteAsset(req);
        break;

      case 'studio-scan-fb-page':
        if (req.method !== 'POST') return res.status(405).json({ error: 'Method not allowed' });
        result = await handleStudioScanFbPage(req);
        break;

      case 'studio-list-slots':
        if (req.method !== 'GET') return res.status(405).json({ error: 'Method not allowed' });
        result = await handleStudioListSlots(req);
        break;

      case 'studio-publish':
        if (req.method !== 'POST') return res.status(405).json({ error: 'Method not allowed' });
        result = await handleStudioPublish(req);
        break;

      case 'studio-publish-now':
        if (req.method !== 'POST') return res.status(405).json({ error: 'Method not allowed' });
        result = await handleStudioPublishNow(req);
        break;

      case 'studio-activity':
        if (req.method !== 'GET') return res.status(405).json({ error: 'Method not allowed' });
        result = await handleStudioActivity(req);
        break;

      case 'studio-create-slot':
        if (req.method !== 'POST') return res.status(405).json({ error: 'Method not allowed' });
        result = await handleStudioCreateSlot(req);
        break;

      case 'studio-update-slot':
        if (req.method !== 'PATCH' && req.method !== 'POST') return res.status(405).json({ error: 'Method not allowed' });
        result = await handleStudioUpdateSlot(req);
        break;

      case 'studio-delete-slot':
        if (req.method !== 'DELETE' && req.method !== 'POST') return res.status(405).json({ error: 'Method not allowed' });
        result = await handleStudioDeleteSlot(req);
        break;

      case 'studio-bulk-save-slots':
        if (req.method !== 'POST') return res.status(405).json({ error: 'Method not allowed' });
        result = await handleStudioBulkSaveSlots(req);
        break;

      case 'studio-generate-monthly-plan':
        if (req.method !== 'POST') return res.status(405).json({ error: 'Method not allowed' });
        result = await handleStudioGenerateMonthlyPlan(req);
        break;

      case 'studio-get-settings':
        if (req.method !== 'GET') return res.status(405).json({ error: 'Method not allowed' });
        result = await handleStudioGetSettings(req);
        break;

      case 'studio-update-settings':
        if (req.method !== 'PATCH' && req.method !== 'POST') return res.status(405).json({ error: 'Method not allowed' });
        result = await handleStudioUpdateSettings(req);
        break;

      case 'studio-generate-post-preview':
      case 'studio-generate-story-preview':
        return res.status(410).json({ error: 'Preview/Test endpoints retired — Activity replaced this surface.' });

      default:
        return res.status(400).json({ error: 'Invalid action parameter' });
    }

    return res.status(result.status).json(result.data);
  } catch (error: any) {
    console.error('[Utils API] Error:', error);
    return res.status(500).json({ error: error.message || 'Internal server error' });
  }
}
