export interface ActiveMcpEntry {
  mcp_id: string;
  enabled: boolean;
  scope?: 'all' | 'dashboard_agent' | 'outside_agent';
  params?: Record<string, string>;
}

export interface McpUserConfigRow {
  id: string;
  profile_id: string;
  active_mcp: ActiveMcpEntry[];
  created_at: string;
  updated_at: string;
}

export interface McpUserConfigInsert {
  profile_id: string;
  active_mcp: ActiveMcpEntry[];
}

export type McpUserConfigUpdate = Partial<Omit<McpUserConfigInsert, 'profile_id'>>;
