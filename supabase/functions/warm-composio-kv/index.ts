import "jsr:@supabase/functions-js/edge-runtime.d.ts";

/**
 * warm-composio-kv — Supabase Edge Function
 * 
 * Called by:
 *   1. CF Worker cron (every 12h) via scheduled handler
 *   2. Manual trigger for debugging
 * 
 * Flow:
 *   1. Fetches ALL profiles from Supabase (multi-tenant)
 *   2. Fetches all Composio SSE providers from Supabase
 *   3. Calls Composio MCP once to get ~1535 tools
 *   4. For EACH profile × provider: filters, builds cache entry
 *   5. Writes all entries to CF KV via the worker's /admin/kv-bulk-write
 */

const KV_TTL_SECONDS = 24 * 60 * 60; // 24 hours
const WORKER_BASE_URL = 'https://vyxel-edge-mcp.confirmily-mcp.workers.dev';

// ── Hash (MUST match worker's hashUrl exactly) ────────────────
function hashUrl(url: string): string {
  let hash = 0;
  for (let i = 0; i < url.length; i++) {
    hash = ((hash << 5) - hash) + url.charCodeAt(i);
    hash |= 0;
  }
  return Math.abs(hash).toString(36);
}

function sseCacheKey(profileId: string, providerId: string, sseUrl: string): string {
  return `sse::${profileId}::${providerId}::${hashUrl(sseUrl)}`;
}

// ── Composio MCP Call ─────────────────────────────────────────
async function fetchComposioTools(
  mcpUuid: string,
  apiKey: string,
  scopedUserId: string,
  authConfigId?: string
): Promise<any[]> {
  const qp = `user_id=${encodeURIComponent(scopedUserId)}${authConfigId ? `&auth_config=${encodeURIComponent(authConfigId)}` : ''}`;
  const url = `https://backend.composio.dev/v3/mcp/${mcpUuid}/mcp?${qp}`;
  const body = JSON.stringify({ jsonrpc: '2.0', id: 1, method: 'tools/list', params: {} });

  const res = await fetch(url, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'Accept': 'application/json, text/event-stream',
      'x-api-key': apiKey,
    },
    body,
    signal: AbortSignal.timeout(120_000),
  });

  const text = await res.text();

  // Try SSE format first
  for (const line of text.split('\n').filter(l => l.startsWith('data:'))) {
    try {
      const j = JSON.parse(line.replace(/^data:\s*/, ''));
      if (j?.result?.tools) return j.result.tools;
    } catch { /* skip */ }
  }

  // Try raw JSON
  try {
    const j = JSON.parse(text);
    if (j?.result?.tools) return j.result.tools;
  } catch { /* skip */ }

  throw new Error(`No tools found in Composio response (${res.status}, ${text.length}b)`);
}

// ── Main Handler ──────────────────────────────────────────────
Deno.serve(async (req: Request) => {
  try {
    // Auth: require GATEWAY_SECRET
    const authHeader = req.headers.get('authorization') || '';
    const token = authHeader.replace('Bearer ', '');
    const gatewaySecret = Deno.env.get('GATEWAY_SECRET') || '';
    if (!gatewaySecret || token !== gatewaySecret) {
      return new Response(JSON.stringify({ error: 'Unauthorized' }), {
        status: 401, headers: { 'Content-Type': 'application/json' },
      });
    }

    const COMPOSIO_API_KEY = Deno.env.get('COMPOSIO_API_KEY') || '';
    const COMPOSIO_MCP_UUID = Deno.env.get('COMPOSIO_MCP_UUID') || '';
    const SUPABASE_URL = (Deno.env.get('SUPABASE_URL') || '').replace(/\/+$/, '');
    const SUPABASE_SERVICE_KEY = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') || '';

    if (!COMPOSIO_API_KEY || !COMPOSIO_MCP_UUID || !SUPABASE_URL || !SUPABASE_SERVICE_KEY) {
      return new Response(JSON.stringify({ error: 'Missing env vars' }), {
        status: 500, headers: { 'Content-Type': 'application/json' },
      });
    }

    const sbHeaders = { apikey: SUPABASE_SERVICE_KEY, Authorization: `Bearer ${SUPABASE_SERVICE_KEY}` };

    // 1. Fetch ALL profiles with pagination (Supabase caps at 1,000 per request)
    const profiles: Array<{ id: string }> = [];
    const PAGE_SIZE = 1000;
    let offset = 0;
    while (true) {
      const profilesRes = await fetch(
        `${SUPABASE_URL}/rest/v1/profiles?select=id&order=id&limit=${PAGE_SIZE}&offset=${offset}`,
        { headers: { ...sbHeaders, 'Accept': 'application/json' } }
      );
      const page: Array<{ id: string }> = await profilesRes.json();
      profiles.push(...page);
      if (page.length < PAGE_SIZE) break; // Last page reached
      offset += PAGE_SIZE;
    }

    // 2. Fetch Composio SSE providers from edge_mcp table
    const provRes = await fetch(
      `${SUPABASE_URL}/rest/v1/edge_mcp?select=id,tool_name,display_name,config&config->>transport=eq.sse&config->>auth_from_env=eq.COMPOSIO_API_KEY`,
      { headers: sbHeaders }
    );
    const providers: any[] = await provRes.json();

    // 3. Fetch all tools from Composio ONCE (tools are same for all users)
    const t0 = Date.now();
    const allTools = await fetchComposioTools(
      COMPOSIO_MCP_UUID,
      COMPOSIO_API_KEY,
      `default::facebook`, // generic user_id for discovery
      'ac_y8F-dE_EldBs'
    );
    const fetchMs = Date.now() - t0;

    // 4. Build KV entries for EVERY profile × provider
    const bulkEntries: Array<{ key: string; value: string; expiration_ttl: number }> = [];
    const report: string[] = [];
    let providersCached = 0;

    for (const prov of providers) {
      const prefix = prov.config?.tool_prefix_filter;
      if (!prefix) continue;

      const filtered = allTools.filter((t: any) => t.name?.startsWith(prefix));
      if (filtered.length === 0) continue;

      const toolkitSlug = prefix.replace(/_$/, '').toLowerCase();
      const authConfigId = prov.config?.composio_auth_config_id || '';
      let profilesWarmed = 0;

      for (const profile of profiles) {
        const scopedId = `${profile.id}::${toolkitSlug}`;
        const sseUrl = `${prov.config.api_base_url}?user_id=${encodeURIComponent(scopedId)}${authConfigId ? `&auth_config=${encodeURIComponent(authConfigId)}` : ''}`;

        const flatTools = filtered.map((t: any) => {
          const isWrite = /create|delete|update|move|respond/i.test(t.name);
          return {
            name: t.name,
            fullUrl: '',
            method: 'POST',
            description: t.description || `${prov.display_name}: ${t.name}`,
            inputSchema: t.inputSchema || { type: 'object', properties: {} },
            providerName: prov.tool_name,
            providerId: prov.id,
            apiKey: COMPOSIO_API_KEY,
            timeoutMs: 198000,
            securityLevel: isWrite ? 'requires_approval' : 'public',
            transport: 'sse',
            sseUrl,
            sseAuthToken: COMPOSIO_API_KEY,
            sseStreamableHttp: true,
            sseAuthHeaderName: 'x-api-key',
            builtIn: false,
            scope: 'all',
          };
        });

        const cacheKey = sseCacheKey(profile.id, prov.id, sseUrl);
        bulkEntries.push({
          key: cacheKey,
          value: JSON.stringify({ tools: flatTools, cachedAt: Date.now() }),
          expiration_ttl: KV_TTL_SECONDS,
        });
        profilesWarmed++;
      }

      report.push(`${prov.display_name}: ${filtered.length} tools × ${profilesWarmed} profiles`);
      providersCached++;
    }

    // 5. Write to CF KV via admin endpoint on the worker
    let kvSuccess = false;
    let kvWritten = 0;
    let kvError = '';

    if (bulkEntries.length > 0) {
      try {
        const kvRes = await fetch(`${WORKER_BASE_URL}/admin/kv-bulk-write`, {
          method: 'POST',
          headers: {
            'Authorization': `Bearer ${gatewaySecret}`,
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({ entries: bulkEntries }),
          signal: AbortSignal.timeout(60_000),
        });
        const kvData = await kvRes.json();
        kvSuccess = kvData.success === true;
        kvWritten = kvData.written || 0;
        if (!kvSuccess) kvError = JSON.stringify(kvData);
      } catch (err) {
        kvError = String(err);
      }
    }

    const result = {
      success: kvSuccess,
      profiles_total: profiles.length,
      providers_total: providers.length,
      providers_cached: providersCached,
      kv_entries: bulkEntries.length,
      kv_written: kvWritten,
      total_tools: allTools.length,
      fetch_ms: fetchMs,
      kv_error: kvError || undefined,
      report,
    };

    return new Response(JSON.stringify(result, null, 2), {
      status: kvSuccess ? 200 : 500,
      headers: { 'Content-Type': 'application/json' },
    });
  } catch (err) {
    return new Response(JSON.stringify({ error: String(err) }), {
      status: 500, headers: { 'Content-Type': 'application/json' },
    });
  }
});
