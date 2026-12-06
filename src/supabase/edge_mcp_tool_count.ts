import type { EdgeMcpProvider, McpUserConfig } from './edge_mcp';

/**
 * Count individual tools for a single provider, accounting for user's disabled_tools.
 * Uses available_tools_count for SSE/Composio providers, falls back to config.tools.length.
 */
export function countProviderTools(
  provider: EdgeMcpProvider,
  userEntry: { disabled_tools?: string[] } | undefined,
): number {
  const base =
    provider.config?.available_tools_count ??
    provider.config?.tools?.length ??
    0;
  const disabled = (userEntry?.disabled_tools ?? []).length;
  return Math.max(0, base - disabled);
}

/**
 * Count total individual tools across all enabled, non-built-in providers,
 * accounting for per-provider disabled_tools.
 */
export function countEnabledTools(
  userConfig: McpUserConfig | null,
  providers: EdgeMcpProvider[],
  builtInIds: Set<string>,
): number {
  if (!userConfig?.active_mcp) return 0;

  const providerMap = new Map(providers.map(p => [p.id, p]));
  let total = 0;

  for (const entry of userConfig.active_mcp) {
    if (!entry.enabled) continue;
    if (builtInIds.has(entry.mcp_id)) continue;

    const provider = providerMap.get(entry.mcp_id);
    if (!provider) continue;

    total += countProviderTools(provider, entry);
  }

  return total;
}

/**
 * Project the total tool count if a specific provider were enabled.
 * If already enabled, returns current count unchanged.
 */
export function countToolsIfProviderEnabled(
  userConfig: McpUserConfig | null,
  providers: EdgeMcpProvider[],
  builtInIds: Set<string>,
  targetProviderId: string,
): number {
  const current = countEnabledTools(userConfig, providers, builtInIds);

  const isAlreadyEnabled = userConfig?.active_mcp?.some(
    m => m.mcp_id === targetProviderId && m.enabled,
  );
  if (isAlreadyEnabled) return current;

  const provider = providers.find(p => p.id === targetProviderId);
  if (!provider) return current;

  const userEntry = userConfig?.active_mcp?.find(m => m.mcp_id === targetProviderId);
  return current + countProviderTools(provider, userEntry);
}

/**
 * Get the ordered list of tool names from a provider's config.
 * Used to determine which tools to keep vs auto-disable.
 */
export function getToolNamesForProvider(provider: EdgeMcpProvider): string[] {
  return (provider.config?.tools ?? []).map((t: { name: string }) => t.name);
}

/**
 * Given a list of tool names and remaining plan slots, return the set of
 * tool names that should be auto-disabled to fit within the limit.
 * Keeps the first `remainingSlots` tools (alphabetically sorted for determinism).
 */
export function getAutoDisabledTools(
  toolNames: string[],
  remainingSlots: number,
): Set<string> {
  if (remainingSlots <= 0) return new Set(toolNames);
  if (remainingSlots >= toolNames.length) return new Set();

  const sorted = [...toolNames].sort();
  return new Set(sorted.slice(remainingSlots));
}
