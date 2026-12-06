/**
 * agent_skills.ts
 * Supabase helpers for the Agent Skills feature.
 * Handles platform skills (agent_skills table) and
 * user's active skill configuration (user_agent_config.active_skills).
 */

import { supabase } from './index';
import type { ActiveSkillEntry } from './types/user_agent_config.types';

// ─── Types ────────────────────────────────────────────────────────────────────

export type SkillCategory = 'Sales' | 'Support' | 'Personality' | 'E-Commerce' | 'Booking' | 'General';

/**
 * JSONB file manifest for skills — mirrors user_custom_skills.file_manifest.
 * Stores the main file name, resource list, and all file contents inline.
 */
export interface SkillFileManifest {
    main?: string;
    resources?: string[];
    file_contents?: Record<string, string>;
    storage_paths?: Record<string, string>;
}

export interface AgentSkill {
    id: string;
    skill_slug: string;
    display_name: string;
    description: string;
    file_manifest: SkillFileManifest;
    category: SkillCategory;
    ui_metadata: {
        icon: string;
        color: string;
    };
    requires_plan: 'Starter' | 'Lite' | 'Pro' | 'Business';
    is_active: boolean;
    is_built_in: boolean;
    created_at: string;
}

export interface UserCustomSkill {
    id: string;
    user_id: string;
    name: string;
    description: string | null;
    category: string;
    file_manifest: {
        main?: string;
        resources?: string[];
        file_contents?: Record<string, string>;
        storage_paths?: Record<string, string>;
    };
    status: 'processing' | 'active' | 'error';
    total_size_bytes: number;
    created_at: string;
    updated_at: string;
}

// ─── Platform Skills ──────────────────────────────────────────────────────────

/**
 * Fetch all active platform skills from the agent_skills table.
 * Excludes built-in limits by default to hide them from the public skills market.
 */
export async function fetchAllAgentSkills(includeBuiltIn: boolean = false): Promise<AgentSkill[]> {
    let query = (supabase as any)
        .from('agent_skills')
        .select('*')
        .eq('is_active', true)
        .order('category', { ascending: true })
        .order('display_name', { ascending: true });

    if (!includeBuiltIn) {
        query = query.eq('is_built_in', false);
    }

    const { data, error } = await query;

    if (error) {
        console.error('[agent_skills] Failed to fetch platform skills:', error.message);
        return []; // Return empty array on error instead of mock data
    }

    const skills = (data ?? []) as AgentSkill[];

    // Parse missing metadata from SKILL.md or older JSON description format
    for (const skill of skills) {
        if (skill.description && skill.description.startsWith('{')) {
            try {
                const pd = JSON.parse(skill.description);
                skill.description = pd.description || skill.description;
            } catch { /* ignore */ }
        }

        if (skill.file_manifest?.file_contents?.['SKILL.md']) {
            const content = skill.file_manifest.file_contents['SKILL.md'];
            if (!skill.display_name || skill.display_name.trim() === '') {
                const nameMatch = content.match(/^name:\s*(.+)$/im);
                if (nameMatch?.[1]) skill.display_name = nameMatch[1].trim();
                else skill.display_name = skill.skill_slug; // fallback
            }
            if (!skill.description || skill.description.trim() === '') {
                const descMatch = content.match(/^description:\s*(.+)$/im);
                if (descMatch?.[1]) skill.description = descMatch[1].trim();
            }
            if (!skill.category || skill.category.trim() === '') {
                const catMatch = content.match(/^category:\s*(.+)$/im);
                if (catMatch?.[1]) skill.category = catMatch[1].trim() as SkillCategory;
            }
        } else if (!skill.display_name || skill.display_name.trim() === '') {
            skill.display_name = skill.skill_slug;
        }
    }

    return skills;
}

// NOTE: updateAgentSkill was removed — agent_skills is read-only for users.
// RLS policies block UPDATE/INSERT/DELETE. Only service_role can modify platform skills.
// User scope for skills is stored in user_agent_config.active_skills JSONB.

/**
 * Fetch all built-in skills and concatenate their file_contents
 * into a single system prompt string for the dashboard agent.
 */
export async function fetchBuiltInSkillsPrompt(): Promise<string> {
    const { data, error } = await (supabase as any)
        .from('agent_skills')
        .select('skill_slug, display_name, file_manifest')
        .eq('is_active', true)
        .eq('is_built_in', true)
        .order('display_name', { ascending: true });

    if (error) {
        console.error('[agent_skills] Failed to fetch built-in skills:', error.message);
        return '';
    }

    const skills = (data ?? []) as Pick<AgentSkill, 'skill_slug' | 'display_name' | 'file_manifest'>[];
    const parts: string[] = [];

    for (const skill of skills) {
        const manifest = skill.file_manifest;
        if (!manifest?.file_contents) continue;

        // Start with the main SKILL.md content
        const mainKey = manifest.main ?? 'SKILL.md';
        if (manifest.file_contents[mainKey]) {
            parts.push(manifest.file_contents[mainKey]);
        }

        // Append all resource files in order
        for (const resource of manifest.resources ?? []) {
            if (manifest.file_contents[resource]) {
                parts.push(manifest.file_contents[resource]);
            }
        }
    }

    return parts.join('\n\n');
}

// ─── User Custom Skills ───────────────────────────────────────────────────────

/**
 * Fetch all custom skills uploaded by the current user.
 */
export async function fetchUserCustomSkills(): Promise<UserCustomSkill[]> {
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) return [];

    const { data, error } = await (supabase as any)
        .from('user_custom_skills')
        .select('*')
        .eq('user_id', user.id)
        .order('created_at', { ascending: false });

    if (error) {
        console.error('[agent_skills] Failed to fetch custom skills:', error.message);
        throw error;
    }
    return (data ?? []) as UserCustomSkill[];
}

/**
 * Create a new custom skill entry (before file upload completes).
 */
export async function createUserCustomSkill(
    name: string,
    description?: string,
    file_manifest?: any,
    total_size_bytes?: number,
    category?: string
): Promise<UserCustomSkill> {
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) throw new Error('Not authenticated');

    const { data, error } = await (supabase as any)
        .from('user_custom_skills')
        .insert({
            user_id: user.id,
            name,
            description: description ?? null,
            category: category ?? 'General',
            file_manifest: file_manifest ?? {},
            total_size_bytes: total_size_bytes ?? 0,
            status: 'active'
        })
        .select()
        .single();

    if (error) {
        console.error('[agent_skills] Failed to create custom skill:', error.message);
        throw error;
    }
    return data as UserCustomSkill;
}

/**
 * Delete a user's custom skill.
 */
export async function deleteUserCustomSkill(skillId: string): Promise<void> {
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) throw new Error('Not authenticated');

    const { error } = await (supabase as any)
        .from('user_custom_skills')
        .delete()
        .eq('id', skillId)
        .eq('user_id', user.id);

    if (error) {
        console.error('[agent_skills] Failed to delete custom skill:', error.message);
        throw error;
    }
}

/**
 * Update a custom skill's editable fields.
 * Accepts partial updates so callers only send what changed.
 */
export async function updateUserCustomSkill(
    skillId: string,
    updates: Partial<Pick<UserCustomSkill, 'name' | 'description' | 'category' | 'file_manifest' | 'total_size_bytes' | 'status'>>
): Promise<UserCustomSkill> {
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) throw new Error('Not authenticated');

    const { data, error } = await (supabase as any)
        .from('user_custom_skills')
        .update({ ...updates, updated_at: new Date().toISOString() })
        .eq('id', skillId)
        .eq('user_id', user.id)
        .select()
        .single();

    if (error) {
        console.error('[agent_skills] Failed to update custom skill:', error.message);
        throw error;
    }
    return data as UserCustomSkill;
}

// ─── User Active Skills (stored in user_agent_config) ────────────────────────

/**
 * Fetch the list of active skills for the current user.
 */
export async function fetchUserActiveSkills(): Promise<ActiveSkillEntry[]> {
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) return [];

    const { data, error } = await (supabase as any)
        .from('user_agent_config')
        .select('active_skills')
        .eq('profile_id', user.id)
        .order('updated_at', { ascending: false })
        .limit(1);

    if (error) {
        console.error('[agent_skills] Failed to fetch active skills:', error.message);
        throw error;
    }
    // Handle multiple rows (user may have per-page configs) — take the most recent
    const row = Array.isArray(data) ? data[0] : data;
    return (row?.active_skills ?? []) as ActiveSkillEntry[];
}

/**
 * Save the user's active skills to user_agent_config.
 * Updates ALL rows for this user (user_agent_config uses composite key profile_id+page_id).
 * If no rows exist yet, inserts a new one with page_id = null.
 */
export async function upsertUserActiveSkills(skills: ActiveSkillEntry[]): Promise<void> {
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) throw new Error('Not authenticated');

    // First, try updating all existing rows for this user.
    // user_agent_config uses a composite key (profile_id, page_id), so this
    // updates ALL per-page rows — which is the intended behavior (skills are
    // global to the user, not per-page).
    const { data: updated, error: updateError } = await (supabase as any)
        .from('user_agent_config')
        .update({ active_skills: skills, updated_at: new Date().toISOString() })
        .eq('profile_id', user.id)
        .select('id');

    if (updateError) {
        console.error('[agent_skills] Failed to save active skills (update):', updateError.message);
        throw updateError;
    }

    // If no rows were updated, insert a new one. Under concurrent calls, two
    // requests could both see zero rows and both INSERT — the unique index
    // uq_user_agent_config_profile_page would reject the second. We catch
    // the unique-violation (23505) and retry the update so the caller's
    // skills are still saved.
    if (!updated || updated.length === 0) {
        const { error: insertError } = await (supabase as any)
            .from('user_agent_config')
            .insert({
                profile_id: user.id,
                active_skills: skills,
                updated_at: new Date().toISOString(),
            });

        if (insertError) {
            // 23505 = unique_violation — a concurrent call inserted first.
            if (insertError.code === '23505') {
                const { error: retryError } = await (supabase as any)
                    .from('user_agent_config')
                    .update({ active_skills: skills, updated_at: new Date().toISOString() })
                    .eq('profile_id', user.id);
                if (retryError) {
                    console.error('[agent_skills] Failed to save active skills (retry update):', retryError.message);
                    throw retryError;
                }
            } else {
                console.error('[agent_skills] Failed to save active skills (insert):', insertError.message);
                throw insertError;
            }
        }
    }
}
