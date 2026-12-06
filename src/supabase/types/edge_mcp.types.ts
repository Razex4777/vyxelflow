export interface McpToolDefinition {
  name: string;
  endpoint: string;
  method: 'GET' | 'POST' | 'PUT' | 'DELETE' | 'PATCH';
  description?: string;
  input_schema?: Record<string, unknown>;
  timeout_ms?: number;
}

export interface McpProviderConfig {
  api_base_url?: string;
  auth_header_name?: string;
  tools: McpToolDefinition[];
}

export interface EdgeMcpOverviewFeature {
  title: string;
  description: string;
  icon: string;
}

export interface EdgeMcpOverview {
  tagline: string;
  features: EdgeMcpOverviewFeature[];
  useCases: string[];
}

export type AgentScope = 'all' | 'dashboard_agent' | 'outside_agent';

export interface EdgeMcpRow {
  id: string;
  tool_name: string;
  display_name: string | null;
  description: string | null;
  config: McpProviderConfig | null;
  overview: EdgeMcpOverview | null;
  quick_rules: string[] | null;
  built_in: boolean;
  scope: AgentScope;
  created_at: string;
  updated_at: string;
}

export interface EdgeMcpInsert {
  tool_name: string;
  display_name?: string | null;
  description?: string | null;
  config?: McpProviderConfig | null;
  overview?: EdgeMcpOverview | null;
  quick_rules?: string[] | null;
  built_in?: boolean;
  scope?: AgentScope;
}

export type EdgeMcpUpdate = Partial<EdgeMcpInsert>;
