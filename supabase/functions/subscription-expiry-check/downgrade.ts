/**
 * subscription-expiry-check/downgrade.ts
 * Graceful downgrade enforcement — prunes excess items when a user
 * transitions from a paid plan to Starter.
 *
 * Handles ALL 5 enforceable limit dimensions:
 *  1. Protocols (per-page, across ALL user pages)
 *  2. Tools / MCPs (user_agent_config.active_mcp)
 *  3. Platform Skills (user_agent_config.active_skills)
 *  4. Custom Skills (user_custom_skills table)
 *  5. (Token usage & skill size — enforced naturally, no pruning needed)
 */

import { type SupabaseClient } from "jsr:@supabase/supabase-js@2";

// ─── Types ──────────────────────────────────────────────────

interface PlanLimits {
    max_active_protocols: number | null;
    max_active_tools: number | null;
    max_integrations: number | null;
    agent_skills_limits: {
        max_custom_skills: number;
        max_active_platform_skills: number;
    } | null;
}

interface ActiveMcpEntry {
    mcp_id: string;
    mcp_name?: string;
    enabled: boolean;
    params?: Record<string, string>;
    scope?: string;
    disabled_tools?: string[];
}

interface ActiveSkillEntry {
    slug: string;
    scope: string;
}

interface ProtocolRow {
    id: string;
    page_id: string;
    urgence: { enabled: boolean; [k: string]: unknown };
    anti_spam: { enabled: boolean; [k: string]: unknown };
    engagement: { enabled: boolean; [k: string]: unknown };
    anticipatory_soul: { enabled: boolean; [k: string]: unknown };
    comment_bridge: { enabled: boolean; [k: string]: unknown };
    comment_moderation: { enabled: boolean; [k: string]: unknown };
}

/** Summary of everything that was pruned — used for the notification body. */
export interface DowngradeSummary {
    protocolsDisabled: number;
    toolsDisabled: number;
    skillsRemoved: number;
    customSkillsArchived: number;
}

/**
 * Protocol priority order — highest value = most important = kept first.
 * When we need to disable excess protocols, we disable from the bottom up.
 */
const PROTOCOL_PRIORITY: Array<keyof Pick<
    ProtocolRow,
    "urgence" | "anti_spam" | "engagement" | "anticipatory_soul" | "comment_bridge" | "comment_moderation"
>> = [
    "urgence",            // 1st priority — most critical (human handover)
    "anti_spam",          // 2nd — DM-level spam defense
    "comment_moderation", // 3rd — public-facing safety net (legal / brand)
    "comment_bridge",     // 4th — lead capture
    "engagement",         // 5th — reactions & TTS
    "anticipatory_soul",  // 6th — re-engagement (least critical)
];

// ─── Main Enforcement Function ──────────────────────────────

/**
 * Enforce all plan limits after a downgrade.
 * Prunes excess protocols, tools, skills, and custom skills
 * to fit within the target plan's limits.
 *
 * @returns DowngradeSummary with counts of everything pruned
 */
export async function enforceDowngradeLimits(
    supabase: SupabaseClient,
    userId: string,
    targetPlanId: string
): Promise<DowngradeSummary> {
    const summary: DowngradeSummary = {
        protocolsDisabled: 0,
        toolsDisabled: 0,
        skillsRemoved: 0,
        customSkillsArchived: 0,
    };

    // 1. Fetch target plan limits
    const limits = await fetchPlanLimits(supabase, targetPlanId);
    if (!limits) {
        console.error(`[downgrade] Could not fetch limits for plan ${targetPlanId}`);
        return summary;
    }

    // 2. Enforce each dimension (errors are logged but don't abort the whole flow)
    try {
        summary.protocolsDisabled = await enforceProtocolLimits(
            supabase, userId, limits.max_active_protocols
        );
    } catch (err) {
        console.error("[downgrade] Protocol enforcement failed:", err);
    }

    try {
        summary.toolsDisabled = await enforceToolLimits(
            supabase, userId, limits.max_active_tools
        );
    } catch (err) {
        console.error("[downgrade] Tool enforcement failed:", err);
    }

    try {
        // Normalize -1 (from JSONB) to null (standard unlimited sentinel)
        const rawPlatformSkills = limits.agent_skills_limits?.max_active_platform_skills ?? 2;
        const maxPlatformSkills = rawPlatformSkills === -1 ? null : rawPlatformSkills;
        summary.skillsRemoved = await enforcePlatformSkillLimits(
            supabase, userId, maxPlatformSkills
        );
    } catch (err) {
        console.error("[downgrade] Skill enforcement failed:", err);
    }

    try {
        // Normalize -1 (from JSONB) to null (standard unlimited sentinel)
        const rawCustomSkills = limits.agent_skills_limits?.max_custom_skills ?? 0;
        const maxCustomSkills = rawCustomSkills === -1 ? null : rawCustomSkills;
        summary.customSkillsArchived = await enforceCustomSkillLimits(
            supabase, userId, maxCustomSkills
        );
    } catch (err) {
        console.error("[downgrade] Custom skill enforcement failed:", err);
    }

    const total = summary.protocolsDisabled + summary.toolsDisabled
        + summary.skillsRemoved + summary.customSkillsArchived;

    if (total > 0) {
        console.log(
            `[downgrade] User ${userId} pruned: ` +
            `${summary.protocolsDisabled} protocols, ` +
            `${summary.toolsDisabled} tools, ` +
            `${summary.skillsRemoved} skills, ` +
            `${summary.customSkillsArchived} custom skills archived`
        );
    } else {
        console.log(`[downgrade] User ${userId}: already within Starter limits, nothing pruned`);
    }

    return summary;
}

// ─── Helpers ────────────────────────────────────────────────

async function fetchPlanLimits(
    supabase: SupabaseClient,
    planId: string
): Promise<PlanLimits | null> {
    const { data, error } = await supabase
        .from("plans")
        .select("max_active_protocols, max_active_tools, max_integrations, agent_skills_limits")
        .eq("id", planId)
        .single();

    if (error) {
        console.error("[downgrade] Failed to fetch plan limits:", error);
        return null;
    }
    return data as PlanLimits;
}

// ─── 1. Protocol Enforcement ────────────────────────────────

/**
 * Disable excess protocols across ALL of the user's pages.
 * Keeps protocols by priority order (urgence > anti_spam > comment_bridge > engagement > anticipatory_soul).
 */
async function enforceProtocolLimits(
    supabase: SupabaseClient,
    userId: string,
    maxProtocols: number | null
): Promise<number> {
    // null = unlimited
    if (maxProtocols === null) return 0;

    const { data: rows, error } = await supabase
        .from("protocols")
        .select("id, page_id, urgence, anti_spam, engagement, anticipatory_soul, comment_bridge, comment_moderation")
        .eq("user_id", userId);

    if (error || !rows) {
        console.error("[downgrade] Failed to fetch protocols:", error);
        return 0;
    }

    let totalDisabled = 0;

    for (const row of rows as ProtocolRow[]) {
        // Collect which protocols are currently enabled, sorted by priority
        const enabledKeys = PROTOCOL_PRIORITY.filter(
            (key) => row[key]?.enabled === true
        );

        if (enabledKeys.length <= maxProtocols) continue; // within limit

        // Determine which to disable — keep the first N (highest priority), disable rest
        const toDisable = enabledKeys.slice(maxProtocols);

        const updates: Record<string, unknown> = {};
        for (const key of toDisable) {
            updates[key] = { ...row[key], enabled: false };
        }

        const { error: updateErr } = await supabase
            .from("protocols")
            .update(updates)
            .eq("id", row.id);

        if (updateErr) {
            console.error(`[downgrade] Failed to update protocols for page ${row.page_id}:`, updateErr);
            continue;
        }

        totalDisabled += toDisable.length;
        console.log(
            `[downgrade] Page ${row.page_id}: disabled ${toDisable.join(", ")} ` +
            `(kept: ${enabledKeys.slice(0, maxProtocols).join(", ")})`
        );
    }

    return totalDisabled;
}

// ─── 2. Tool (MCP) Enforcement ──────────────────────────────

/**
 * Disable excess MCP tools. Keeps the oldest enabled entries (first in array).
 */
async function enforceToolLimits(
    supabase: SupabaseClient,
    userId: string,
    maxTools: number | null
): Promise<number> {
    if (maxTools === null) return 0;

    const { data, error } = await supabase
        .from("user_agent_config")
        .select("active_mcp")
        .eq("profile_id", userId)
        .maybeSingle();

    if (error || !data) return 0;

    const activeMcp = (data.active_mcp ?? []) as ActiveMcpEntry[];
    const enabledEntries = activeMcp.filter((m) => m.enabled);

    if (enabledEntries.length <= maxTools) return 0;

    // Keep the first N enabled entries (oldest = first in array)
    const enabledSet = new Set(
        enabledEntries.slice(0, maxTools).map((m) => m.mcp_id)
    );

    let disabledCount = 0;
    const updatedMcp = activeMcp.map((entry) => {
        if (entry.enabled && !enabledSet.has(entry.mcp_id)) {
            disabledCount++;
            return { ...entry, enabled: false };
        }
        return entry;
    });

    if (disabledCount === 0) return 0;

    const { error: updateErr } = await supabase
        .from("user_agent_config")
        .update({ active_mcp: updatedMcp, updated_at: new Date().toISOString() })
        .eq("profile_id", userId);

    if (updateErr) {
        console.error("[downgrade] Failed to update active_mcp:", updateErr);
        return 0;
    }

    return disabledCount;
}

// ─── 3. Platform Skill Enforcement ──────────────────────────

/**
 * Trim excess platform skills. Keeps the first N entries (oldest activated).
 */
async function enforcePlatformSkillLimits(
    supabase: SupabaseClient,
    userId: string,
    maxSkills: number | null
): Promise<number> {
    // null = unlimited
    if (maxSkills === null) return 0;

    const { data, error } = await supabase
        .from("user_agent_config")
        .select("active_skills")
        .eq("profile_id", userId)
        .maybeSingle();

    if (error || !data) return 0;

    const activeSkills = (data.active_skills ?? []) as ActiveSkillEntry[];

    if (activeSkills.length <= maxSkills) return 0;

    const removed = activeSkills.length - maxSkills;
    const trimmed = activeSkills.slice(0, maxSkills);

    const { error: updateErr } = await supabase
        .from("user_agent_config")
        .update({ active_skills: trimmed, updated_at: new Date().toISOString() })
        .eq("profile_id", userId);

    if (updateErr) {
        console.error("[downgrade] Failed to trim active_skills:", updateErr);
        return 0;
    }

    return removed;
}

// ─── 4. Custom Skill Enforcement ────────────────────────────

/**
 * Archive excess custom skills by marking them as status='error'.
 * NEVER deletes — user paid to create them.
 * Keeps the newest N (most recently created).
 */
async function enforceCustomSkillLimits(
    supabase: SupabaseClient,
    userId: string,
    maxCustomSkills: number | null
): Promise<number> {
    // null = unlimited
    if (maxCustomSkills === null) return 0;

    const { data: skills, error } = await supabase
        .from("user_custom_skills")
        .select("id, status, created_at")
        .eq("user_id", userId)
        .eq("status", "active")
        .order("created_at", { ascending: false });

    if (error || !skills) return 0;

    if (skills.length <= maxCustomSkills) return 0;

    // Keep the newest N, archive the rest
    const toArchive = skills.slice(maxCustomSkills);
    const archiveIds = toArchive.map((s: { id: string }) => s.id);

    const { error: updateErr } = await supabase
        .from("user_custom_skills")
        .update({ status: "error", updated_at: new Date().toISOString() })
        .in("id", archiveIds);

    if (updateErr) {
        console.error("[downgrade] Failed to archive custom skills:", updateErr);
        return 0;
    }

    return archiveIds.length;
}

// ─── Notification Body Builder ──────────────────────────────

/**
 * Build a human-readable summary of what was pruned during downgrade.
 * Returns empty string if nothing was pruned.
 */
export function buildDowngradeSummaryText(summary: DowngradeSummary): string {
    const parts: string[] = [];

    if (summary.protocolsDisabled > 0) {
        parts.push(`${summary.protocolsDisabled} protocol${summary.protocolsDisabled > 1 ? "s" : ""} disabled`);
    }
    if (summary.toolsDisabled > 0) {
        parts.push(`${summary.toolsDisabled} tool${summary.toolsDisabled > 1 ? "s" : ""} disabled`);
    }
    if (summary.skillsRemoved > 0) {
        parts.push(`${summary.skillsRemoved} skill${summary.skillsRemoved > 1 ? "s" : ""} deactivated`);
    }
    if (summary.customSkillsArchived > 0) {
        parts.push(`${summary.customSkillsArchived} custom skill${summary.customSkillsArchived > 1 ? "s" : ""} archived`);
    }

    if (parts.length === 0) return "";
    return ` To fit free plan limits: ${parts.join(", ")}.`;
}
