// Renamed from mcp_user_config.types.ts → user_agent_config.types.ts

export interface ActiveMcpEntry {
    mcp_id: string;
    /** Human-readable name (e.g. 'googledocs', 'gmail') */
    mcp_name?: string;
    enabled: boolean;
    params?: Record<string, string>;
    scope?: 'all' | 'dashboard_agent' | 'outside_agent';
    /**
     * Blocklist of tool names the user has individually disabled within this provider.
     * Undefined or empty = all tools enabled. New tools added to the provider are on by default.
     */
    disabled_tools?: string[];
}

export interface ActiveSkillEntry {
    slug: string;
    scope: 'all' | 'dashboard_agent' | 'outside_agent';
}

export interface UserAgentConfigRow {
    id: string;
    profile_id: string;
    page_id: string;
    active_mcp: ActiveMcpEntry[];
    active_skills: ActiveSkillEntry[];
    created_at: string;
    updated_at: string;
}

export interface UserAgentConfigInsert {
    profile_id: string;
    page_id: string;
    active_mcp: ActiveMcpEntry[];
    active_skills?: ActiveSkillEntry[];
}

export type UserAgentConfigUpdate = Partial<Omit<UserAgentConfigInsert, 'profile_id'>>;

// Legacy aliases for backward compatibility during migration
/** @deprecated Use UserAgentConfigRow */
export type McpUserConfigRow = UserAgentConfigRow;
/** @deprecated Use UserAgentConfigInsert */
export type McpUserConfigInsert = UserAgentConfigInsert;
/** @deprecated Use UserAgentConfigUpdate */
export type McpUserConfigUpdate = UserAgentConfigUpdate;
