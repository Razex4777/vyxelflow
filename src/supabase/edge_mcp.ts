import { supabase } from './core/client';

// ─── Types ────────────────────────────────────────────────────────────────────

export type ToolSecurityLevel = 'public' | 'requires_approval';

export interface McpTool {
  name: string;
  description?: string;
  input_schema?: Record<string, unknown>;
  security_level?: ToolSecurityLevel;
}

export interface McpConfig {
  api_base_url?: string;
  tools: McpTool[];
  /** Transport type: 'rest' (default) or 'sse' for MCP SSE servers */
  transport?: 'rest' | 'sse';
  /** SSE auth mode: 'url' = baked into URL (Knit), 'bearer' = header-based (Zapier/Composio) */
  sse_auth_mode?: 'url' | 'bearer';
  /** Env variable name for server-managed auth (e.g. 'COMPOSIO_API_KEY') */
  auth_from_env?: string;
  /** Custom auth header name for SSE (e.g. 'x-api-key') */
  sse_auth_header_name?: string;
  /** Custom auth header name for REST */
  auth_header_name?: string;
  /** Filter discovered SSE tools by prefix (e.g. 'GOOGLEDOCS_') */
  tool_prefix_filter?: string;
  /** Composio auth config ID for OAuth connection (e.g. 'ac_OoA1LLNDxbd2') */
  composio_auth_config_id?: string;
  /** Auth schemes supported by this Composio toolkit (e.g. ['OAUTH2', 'API_KEY']) */
  auth_schemes?: string[];
  /** Required field names for API_KEY auth (e.g. ['api_key', 'base_url']) */
  api_key_fields?: string[];
  /** Total available tools from Composio API (meta.tools_count) — used for card display */
  available_tools_count?: number;
  /** Input fields required before OAuth initiation (e.g. subdomain for Shopify) */
  expected_input_fields?: {
    name: string;
    type: string;
    required: boolean;
    description: string;
    displayName?: string;
  }[];
}

export type AgentScope = 'all' | 'dashboard_agent' | 'outside_agent';

export interface EdgeMcpProvider {
  id: string;
  tool_name: string;
  display_name: string | null;
  description: string | null;
  config: McpConfig | null;
  overview?: {
    tagline: string;
    features: { title: string; description: string; icon: string }[];
    useCases: string[];
  } | null;
  setup_steps?: { title: string; text: string }[] | null;
  quick_rules?: string[] | null;
  built_in?: boolean;
  scope?: AgentScope;
  created_at: string;
  updated_at: string;
}

export interface ActiveMcp {
  mcp_id: string;
  /** Human-readable name (e.g. 'googledocs', 'gmail') — stored for DB readability */
  mcp_name?: string;
  enabled: boolean;
  scope?: 'all' | 'dashboard_agent' | 'outside_agent';
  params?: Record<string, string>;
  /**
   * Blocklist of tool names the user has individually disabled within this provider.
   * Undefined or empty = all tools enabled. New tools default to enabled automatically.
   */
  disabled_tools?: string[];
  tool_security_overrides?: Record<string, 'public' | 'requires_approval'>;
}

export interface McpUserConfig {
  id: string;
  profile_id: string;
  page_id: string;
  active_mcp: ActiveMcp[];
  created_at: string;
  updated_at: string;
}

// ─── edge_mcp helpers ─────────────────────────────────────────────────────────

export async function fetchMcpProviders(): Promise<EdgeMcpProvider[]> {
  const { data, error } = await (supabase as any)
    .from('edge_mcp')
    .select('*')
    .eq('built_in', false)
    .order('tool_name', { ascending: true });

  if (error) {
    console.error('[edge_mcp] Failed to fetch providers:', error.message);
    throw error;
  }
  return (data ?? []) as EdgeMcpProvider[];
}

export async function fetchMcpProvider(providerId: string): Promise<EdgeMcpProvider | null> {
  const { data, error } = await (supabase as any)
    .from('edge_mcp')
    .select('*')
    .eq('id', providerId)
    .maybeSingle();

  if (error) {
    console.error('[edge_mcp] Failed to fetch provider:', error.message);
    throw error;
  }
  return data as EdgeMcpProvider | null;
}

export async function fetchMcpProviderByName(toolName: string): Promise<EdgeMcpProvider | null> {
  const { data, error } = await (supabase as any)
    .from('edge_mcp')
    .select('*')
    .eq('tool_name', toolName)
    .maybeSingle();

  if (error) {
    console.error('[edge_mcp] Failed to fetch provider by name:', error.message);
    throw error;
  }
  return data as EdgeMcpProvider | null;
}

export async function updateEdgeMcpProvider(
  id: string,
  updates: Partial<EdgeMcpProvider>
): Promise<EdgeMcpProvider> {
  const { data, error } = await (supabase as any)
    .from('edge_mcp')
    .update({ ...updates, updated_at: new Date().toISOString() })
    .eq('id', id)
    .select()
    .single();

  if (error) {
    console.error('[edge_mcp] Failed to update provider:', error.message);
    throw error;
  }
  return data as EdgeMcpProvider;
}

// ─── user_agent_config helpers ──────────────────────────────────────────────────

export async function fetchUserMcpConfig(pageId: string): Promise<McpUserConfig | null> {
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return null;

  const { data, error } = await (supabase as any)
    .from('user_agent_config')
    .select('*')
    .eq('profile_id', user.id)
    .eq('page_id', pageId)
    .maybeSingle();

  if (error) {
    console.error('[user_agent_config] Failed to fetch config:', error.message);
    throw error;
  }
  return data as McpUserConfig | null;
}

export async function upsertUserMcpConfig(
  activeMcp: ActiveMcp[],
  pageId: string
): Promise<McpUserConfig> {
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) throw new Error('Not authenticated');

  const payload = {
    profile_id: user.id,
    page_id: pageId,
    active_mcp: activeMcp,
    updated_at: new Date().toISOString(),
  };

  const { data, error } = await (supabase as any)
    .from('user_agent_config')
    .upsert(payload, { onConflict: 'profile_id,page_id' })
    .select()
    .single();

  if (error) {
    console.error('[user_agent_config] Failed to upsert config:', error.message);
    throw error;
  }
  return data as McpUserConfig;
}

export async function toggleMcpEnabled(mcpId: string, enabled: boolean, pageId: string, mcpName?: string): Promise<McpUserConfig> {
  const existing = await fetchUserMcpConfig(pageId);
  const currentActive = existing?.active_mcp ?? [];

  const updated = currentActive.map(m =>
    m.mcp_id === mcpId ? { ...m, enabled, ...(mcpName && { mcp_name: mcpName }) } : m
  );

  const hasMcp = currentActive.some(m => m.mcp_id === mcpId);

  const newEntry: ActiveMcp = { mcp_id: mcpId, mcp_name: mcpName, enabled, params: {}, scope: 'all' };

  const finalActive = hasMcp
    ? updated
    : [...currentActive, newEntry];

  return upsertUserMcpConfig(finalActive, pageId);
}

export async function saveMcpParams(
  mcpId: string,
  params: Record<string, string>,
  pageId: string,
  scope?: 'all' | 'dashboard_agent' | 'outside_agent',
  mcpName?: string
): Promise<McpUserConfig> {
  const existing = await fetchUserMcpConfig(pageId);
  const currentActive = existing?.active_mcp ?? [];

  const hasMcp = currentActive.some(m => m.mcp_id === mcpId);

  let finalActive: ActiveMcp[];
  if (hasMcp) {
    finalActive = currentActive.map(m =>
      m.mcp_id === mcpId ? { ...m, params, ...(scope !== undefined && { scope }), ...(mcpName && { mcp_name: mcpName }) } : m
    );
  } else {
    const newEntry: ActiveMcp = { mcp_id: mcpId, mcp_name: mcpName, enabled: false, params, scope: scope ?? 'all' };
    finalActive = [...currentActive, newEntry];
  }

  return upsertUserMcpConfig(finalActive, pageId);
}

export function getMcpScope(
  config: McpUserConfig | null,
  mcpId: string
): 'all' | 'dashboard_agent' | 'outside_agent' | undefined {
  if (!config) return undefined;
  const entry = config.active_mcp.find(m => m.mcp_id === mcpId);
  return entry?.scope;
}

export function getMcpParams(
  config: McpUserConfig | null,
  mcpId: string
): Record<string, string> {
  if (!config) return {};
  const entry = config.active_mcp.find(m => m.mcp_id === mcpId);
  return entry?.params ?? {};
}

export async function isMcpEnabled(mcpId: string, pageId: string): Promise<boolean> {
  const config = await fetchUserMcpConfig(pageId);
  if (!config) return false;

  const mcp = config.active_mcp.find(m => m.mcp_id === mcpId);
  return mcp?.enabled ?? false;
}

/**
 * Toggle a single tool on/off within a provider.
 * Uses a blocklist approach: disabled tools are stored in `disabled_tools[]`.
 * New tools not in the list are enabled by default.
 */
export async function toggleToolInProvider(
  mcpId: string,
  toolName: string,
  enabled: boolean,
  pageId: string
): Promise<McpUserConfig> {
  const existing = await fetchUserMcpConfig(pageId);
  const currentActive = existing?.active_mcp ?? [];

  const finalActive = currentActive.map(entry => {
    if (entry.mcp_id !== mcpId) return entry;
    const disabled = new Set(entry.disabled_tools ?? []);
    if (enabled) {
      disabled.delete(toolName);
    } else {
      disabled.add(toolName);
    }
    return { ...entry, disabled_tools: [...disabled] };
  });

  return upsertUserMcpConfig(finalActive, pageId);
}

/**
 * Check if a specific tool is enabled for a user.
 * Provider must be enabled AND tool must not be in the blocklist.
 */
export function isToolEnabled(
  config: McpUserConfig | null,
  mcpId: string,
  toolName: string
): boolean {
  if (!config) return false;
  const entry = config.active_mcp.find(m => m.mcp_id === mcpId);
  if (!entry?.enabled) return false;
  return !(entry.disabled_tools ?? []).includes(toolName);
}

/**
 * Get the set of disabled tool names for a provider.
 */
export function getDisabledTools(
  config: McpUserConfig | null,
  mcpId: string
): Set<string> {
  if (!config) return new Set();
  const entry = config.active_mcp.find(m => m.mcp_id === mcpId);
  return new Set(entry?.disabled_tools ?? []);
}

/**
 * Save the full disabled_tools set for a provider in one atomic write.
 * Used by deferred-save flows (UnsavedChanges banner).
 */
export async function saveDisabledTools(
  mcpId: string,
  disabledTools: Set<string>,
  pageId: string
): Promise<McpUserConfig> {
  const existing = await fetchUserMcpConfig(pageId);
  const currentActive = existing?.active_mcp ?? [];

  const finalActive = currentActive.map(entry => {
    if (entry.mcp_id !== mcpId) return entry;
    return { ...entry, disabled_tools: [...disabledTools] };
  });

  return upsertUserMcpConfig(finalActive, pageId);
}

/**
 * Get the per-tool security level overrides for a provider.
 * Returns a Record of tool name → security level.
 * Missing entries = use system default from edge_mcp.config.
 */
export function getToolSecurityOverrides(
  config: McpUserConfig | null,
  mcpId: string
): Record<string, 'public' | 'requires_approval'> {
  if (!config) return {};
  const entry = config.active_mcp.find(m => m.mcp_id === mcpId);
  return entry?.tool_security_overrides ?? {};
}

/**
 * Get the provider ID for a built-in tool based on its name prefix.
 * Returns null if the tool is not a built-in tool.
 */
function getBuiltInProviderId(toolName: string): string | null {
  if (toolName.startsWith('vyxel_')) {
    return 'f06b9275-2680-4fb6-a18d-2a7bb05cee49'; // vyxel-builtin
  }
  if (toolName.startsWith('search_')) {
    return '6277f832-ccaf-43ef-86c0-606793ef6e10'; // search-intelligence
  }
  if (toolName.startsWith('scrapling_')) {
    return '1dfab36d-4427-4c33-a1ec-f8a0bfc0a4be'; // scrapling
  }
  return null;
}

/**
 * Get the display name for a built-in provider.
 */
function getBuiltInProviderName(providerId: string): string | null {
  if (providerId === 'f06b9275-2680-4fb6-a18d-2a7bb05cee49') return 'vyxel-builtin';
  if (providerId === '6277f832-ccaf-43ef-86c0-606793ef6e10') return 'search-intelligence';
  if (providerId === '1dfab36d-4427-4c33-a1ec-f8a0bfc0a4be') return 'scrapling';
  return null;
}

/**
 * Save a single tool security override for a provider.
 * Used by "Always Allow" button in ToolCallCard — immediately saves to Supabase.
 * Pass null as level to remove the override (revert to system default).
 *
 * Built-in tools (vyxel_*, search_*, browser_*, scrapling_*) are only applied
 * to their respective built-in provider entry. Other tools are applied to all
 * provider entries (since tool names are unique across non-built-in providers).
 */
export async function saveToolSecurityOverride(
  toolName: string,
  level: 'public' | 'requires_approval' | null,
  pageId: string
): Promise<void> {
  const existing = await fetchUserMcpConfig(pageId);

  const builtInProviderId = getBuiltInProviderId(toolName);
  const builtInProviderName = builtInProviderId ? getBuiltInProviderName(builtInProviderId) : null;

  // No config row yet — build a bootstrap entry
  if (!existing) {
    if (level === null) return; // nothing to remove, nothing to persist

    // For built-in tools, create the built-in provider entry
    if (builtInProviderId && builtInProviderName) {
      const builtInEntry: ActiveMcp = {
        mcp_id: builtInProviderId,
        mcp_name: builtInProviderName,
        enabled: true, // Built-in tools are always available
        params: {},
        scope: 'all',
        tool_security_overrides: { [toolName]: level },
      };
      await upsertUserMcpConfig([builtInEntry], pageId);
    } else {
      // For non-built-in tools, use bootstrap entry
      const bootstrapEntry: ActiveMcp = {
        mcp_id: '__override_bootstrap__',
        enabled: false,
        params: {},
        tool_security_overrides: { [toolName]: level },
      };
      await upsertUserMcpConfig([bootstrapEntry], pageId);
    }
    return;
  }

  // Config exists
  let finalActive = [...existing.active_mcp];

  if (builtInProviderId !== null) {
    // Built-in tool: only apply to the built-in provider entry
    const builtInIndex = finalActive.findIndex(e => e.mcp_id === builtInProviderId);

    if (builtInIndex === -1) {
      // Built-in provider entry doesn't exist — create it
      finalActive.push({
        mcp_id: builtInProviderId,
        mcp_name: builtInProviderName!,
        enabled: true,
        params: {},
        scope: 'all',
        tool_security_overrides: level !== null ? { [toolName]: level } : {},
      });
    } else {
      // Update existing built-in provider entry
      const entry = { ...finalActive[builtInIndex] };
      const overrides = { ...(entry.tool_security_overrides ?? {}) };
      if (level === null) {
        delete overrides[toolName];
      } else {
        overrides[toolName] = level;
      }
      entry.tool_security_overrides = overrides;
      finalActive[builtInIndex] = entry;
    }
  } else {
    // Non-built-in tool: apply to ALL provider entries
    finalActive = finalActive.map(entry => {
      const overrides = { ...(entry.tool_security_overrides ?? {}) };
      if (level === null) {
        delete overrides[toolName];
      } else {
        overrides[toolName] = level;
      }
      return { ...entry, tool_security_overrides: overrides };
    });
  }

  await upsertUserMcpConfig(finalActive, pageId);
}

/**
 * Save the full tool_security_overrides map for a provider atomically.
 * Used by deferred-save flows (UnsavedChanges banner) in ProviderDetail.
 */
export async function saveSecurityOverrides(
  mcpId: string,
  overrides: Record<string, 'public' | 'requires_approval'>,
  pageId: string
): Promise<McpUserConfig> {
  const existing = await fetchUserMcpConfig(pageId);
  const currentActive = existing?.active_mcp ?? [];

  const finalActive = currentActive.map(entry => {
    if (entry.mcp_id !== mcpId) return entry;
    return { ...entry, tool_security_overrides: overrides };
  });

  return upsertUserMcpConfig(finalActive, pageId);
}

/**
 * Cache discovered tool names into edge_mcp.config.tools so the DB trigger
 * can auto-disable individual tools by name instead of disabling entire MCPs.
 * Called after SSE discovery completes successfully.
 */
export async function cacheProviderTools(
  providerName: string,
  tools: McpTool[]
): Promise<void> {
  if (!tools.length) return;
  const toolsJson = tools.map(t => ({ name: t.name, description: t.description ?? t.name }));
  const { error } = await (supabase as any).rpc('update_provider_tools_cache', {
    p_provider_name: providerName,
    p_tools: toolsJson,
  });
  if (error) {
    console.warn('[edge_mcp] Failed to cache tool names:', error.message);
  }
}

// ─── Backward Compatibility Aliases ────────────────────────────────────────────

export const fetchToolsByProvider = fetchMcpProviderByName;
export const toggleToolEnabled = toggleMcpEnabled;
export const fetchUserProviderConfig = fetchUserMcpConfig;
export const upsertUserProviderConfig = upsertUserMcpConfig;
export type EdgeMcpTool = McpTool;
