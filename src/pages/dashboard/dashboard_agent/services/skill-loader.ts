/**
 * Skill Loader — Dynamic Discovery & Just-In-Time Loading
 *
 * Implements a two-phase architecture inspired by Claude Code / Cursor / Vercel Skills:
 *
 *   Phase 1 (Discovery):
 *     Lightweight metadata only (name + description + category) injected into
 *     the system prompt. This lets the AI agent KNOW what skills exist without
 *     bloating context with full content.
 *
 *   Phase 2 (Dynamic Loading):
 *     When the user sends a message, we use a fast keyword/category matching
 *     heuristic to determine which skills are relevant. Only those skills'
 *     full file_manifest content is loaded and injected into the conversation
 *     context for that specific request.
 *
 * This approach:
 *   ✅ Saves tokens (only relevant skills are loaded)
 *   ✅ Prevents hallucination from conflicting skill instructions
 *   ✅ Scales to 50+ skills without degrading performance
 *   ✅ Matches industry best practices (Claude Code, Cursor, Windsurf)
 */

import { supabase } from '../../../../supabase';
import type { AgentSkill, UserCustomSkill } from '../../../../supabase/agent_skills';

// ═══════════════════════════════════════════════════════════════
// TYPES
// ═══════════════════════════════════════════════════════════════

/** Lightweight skill metadata for discovery (injected into system prompt) */
export interface SkillMetadata {
    slug: string;
    name: string;
    description: string;
    category: string;
    source: 'platform' | 'custom';
    /** Keywords derived from name + description for matching */
    keywords: string[];
    scope?: string;
    is_built_in?: boolean;
    is_enabled?: boolean;
}

/** Full loaded skill with content (only loaded when matched) */
export interface LoadedSkill {
    name: string;
    description: string;
    category: string;
    source: 'platform' | 'custom';
    /** Full skill content (from file_manifest → file_contents) */
    content: string;
    /** Whether the skill has actual content loaded (false if content is missing/empty) */
    hasContent?: boolean;
    scope?: string;
    is_built_in?: boolean;
}

/** Result of the discovery phase */
export interface SkillDiscoveryResult {
    /** Prompt context with skill metadata (name + desc + category only) */
    discoveryContext: string;
    /** All available skill metadata for dynamic matching */
    availableSkills: SkillMetadata[];
}

/** Result of the dynamic loading phase */
export interface SkillLoadResult {
    /** Full context block with loaded skill content */
    context: string;
    /** Names of skills that were loaded */
    skillNames: string[];
    /** Full loaded skill objects */
    skills: LoadedSkill[];
}

// ═══════════════════════════════════════════════════════════════
// SKILL CONTENT EXTRACTOR
// ═══════════════════════════════════════════════════════════════

/**
 * Extract full text content from a skill's file_manifest.
 * Reads main file first, then resource files in order.
 */
function extractSkillContent(manifest: {
    main?: string;
    resources?: string[];
    file_contents?: Record<string, string>;
} | null): string {
    if (!manifest?.file_contents) return '';

    const parts: string[] = [];
    const mainKey = manifest.main ?? 'SKILL.md';

    if (manifest.file_contents[mainKey]) {
        parts.push(`--- FILE: ${mainKey} ---\n${manifest.file_contents[mainKey]}`);
    }

    // Resource files in order
    for (const resource of manifest.resources ?? []) {
        if (resource !== mainKey && manifest.file_contents[resource]) {
            parts.push(`--- FILE: ${resource} ---\n${manifest.file_contents[resource]}`);
        }
    }

    // Any remaining files not in main/resources
    const handled = new Set([mainKey, ...(manifest.resources ?? [])]);
    for (const [key, content] of Object.entries(manifest.file_contents)) {
        if (!handled.has(key) && content) {
            parts.push(`--- FILE: ${key} ---\n${content}`);
        }
    }

    return parts.join('\n\n');
}

/**
 * Extract keywords from skill name + description for matching.
 * Splits on spaces, removes noise words, lowercases everything.
 */
function extractKeywords(name: string, description: string, category: string): string[] {
    const noise = new Set([
        'the', 'a', 'an', 'is', 'are', 'was', 'were', 'be', 'been',
        'to', 'of', 'in', 'for', 'on', 'with', 'at', 'by', 'from',
        'and', 'or', 'but', 'not', 'this', 'that', 'it', 'its',
        'how', 'what', 'when', 'where', 'which', 'who', 'will',
        'can', 'could', 'would', 'should', 'may', 'might',
        'has', 'have', 'had', 'do', 'does', 'did',
        'using', 'used', 'use', 'based', 'about',
    ]);

    const text = `${name} ${description} ${category}`.toLowerCase();
    const words = text
        .replace(/[^a-z0-9\s-]/g, ' ')
        .split(/\s+/)
        .filter(w => w.length > 2 && !noise.has(w));

    return [...new Set(words)];
}

// ═══════════════════════════════════════════════════════════════
// IN-MEMORY CACHE (discovery metadata — changes rarely)
// ═══════════════════════════════════════════════════════════════

const DISCOVERY_CACHE_TTL_MS = 60_000; // 1 minute for metadata

let _discoveryCache = new Map<string, {
    result: SkillDiscoveryResult;
    /** Raw platform skills for content loading later */
    platformSkills: AgentSkill[];
    /** Raw custom skills for content loading later */
    customSkills: UserCustomSkill[];
    timestamp: number;
}>();

/** Force-clear the cache (e.g. after user edits skills) */
export function invalidateSkillCache() {
    _discoveryCache.clear();
}

// ═══════════════════════════════════════════════════════════════
// PHASE 1: DISCOVERY — Fetch metadata only (for system prompt)
// ═══════════════════════════════════════════════════════════════

/**
 * Fetch all available skill metadata (name + description + category).
 * This is called during system prompt building and cached for 1 minute.
 * Does NOT load file_manifest content — only lightweight metadata.
 */
export async function discoverAvailableSkills(
    agentScope: 'dashboard_agent' | 'outside_agent' = 'dashboard_agent'
): Promise<SkillDiscoveryResult> {
    // Return cached result if still fresh
    const cached = _discoveryCache.get(agentScope);
    if (cached && (performance.now() - cached.timestamp) < DISCOVERY_CACHE_TTL_MS) {
        return cached.result;
    }

    const t0 = performance.now();
    const empty: SkillDiscoveryResult = { discoveryContext: '', availableSkills: [] };

    try {
        const { data: { user } } = await supabase.auth.getUser();
        if (!user) return empty;

        // Parallel fetch: active skills config + custom skills + platform skills
        const [activeSkillsResult, customSkillsResult] = await Promise.all([
            (supabase as any)
                .from('user_agent_config')
                .select('active_skills')
                .eq('profile_id', user.id)
                .order('updated_at', { ascending: false })
                .limit(1),
            (supabase as any)
                .from('user_custom_skills')
                .select('id, name, description, category, file_manifest')
                .eq('user_id', user.id)
                .eq('status', 'active')
                .order('created_at', { ascending: false }),
        ]);

        const activeSkillsRow = Array.isArray(activeSkillsResult.data) ? activeSkillsResult.data[0] : activeSkillsResult.data;
        const activeSkillsConfig: { slug: string, scope: string }[] = activeSkillsRow?.active_skills ?? [];

        // Match specific scope or global scope
        const activeSlugs = activeSkillsConfig
            .filter(s => s.scope === 'all' || s.scope === agentScope)
            .map(s => s.slug);

        // Map of active skills for custom skills scope extraction
        const activeSkillsMap = new Map<string, string>();
        activeSkillsConfig.forEach(s => activeSkillsMap.set(s.slug, s.scope));

        const customSkills: UserCustomSkill[] = customSkillsResult.data ?? [];

        // Fetch platform skills (active slugs AND built-in skills)
        let platformSkills: AgentSkill[] = [];
        const platformSkillMap = new Map<string, AgentSkill>();

        // 1. Fetch skills explicitly activated by user
        if (activeSlugs.length > 0) {
            const { data, error } = await (supabase as any)
                .from('agent_skills')
                .select('id, skill_slug, display_name, description, category, file_manifest, is_built_in')
                .eq('is_active', true)
                .in('skill_slug', activeSlugs);

            if (!error && data) {
                data.forEach((s: AgentSkill) => platformSkillMap.set(s.skill_slug, s));
            }
        }

        // 2. Fetch all built-in platform skills automatically
        const { data: builtinData, error: builtinError } = await (supabase as any)
            .from('agent_skills')
            .select('id, skill_slug, display_name, description, category, file_manifest')
            .eq('is_active', true)
            .eq('is_built_in', true);

        if (!builtinError && builtinData) {
            builtinData.forEach((s: AgentSkill) => platformSkillMap.set(s.skill_slug, s));
        }

        platformSkills = Array.from(platformSkillMap.values());

        // Build metadata list (no content!)
        const availableSkills: SkillMetadata[] = [];

        // Separate user-enabled vs built-in for tracking
        const userEnabledSet = new Set(activeSlugs);

        for (const skill of platformSkills) {
            const name = skill.display_name || skill.skill_slug;
            const desc = skill.description || '';
            const cat = skill.category || 'General';
            const isBuiltIn = skill.is_built_in === true;
            const isEnabled = userEnabledSet.has(skill.skill_slug) || isBuiltIn;
            // The scope for built-ins is implicitly 'all', while enabled ones read from the config
            const scope = isBuiltIn ? 'all' : (activeSkillsMap.get(skill.skill_slug) || 'all');

            availableSkills.push({
                slug: skill.skill_slug,
                name,
                description: desc,
                category: cat,
                source: 'platform',
                scope,
                keywords: extractKeywords(name, desc, cat),
                is_built_in: isBuiltIn,
                is_enabled: isEnabled,
            });
        }

        for (const skill of customSkills) {
            // Only add custom skills if they are enabled for the current scope
            if (!userEnabledSet.has(skill.id)) continue;

            const desc = skill.description || '';
            const cat = skill.category || 'General';
            availableSkills.push({
                slug: skill.id,
                name: skill.name,
                description: desc,
                category: cat,
                source: 'custom',
                scope: activeSkillsMap.get(skill.id) || 'all',
                keywords: extractKeywords(skill.name, desc, cat),
                is_built_in: false,
                is_enabled: true,
            });
        }

        const t1 = performance.now();
        console.log(
            `[SKILLS] 🔍 Discovery: Found ${availableSkills.length} available skills ` +
            `(${platformSkills.length} platform + ${customSkills.length} custom) ` +
            `in ${(t1 - t0).toFixed(0)}ms`
        );

        if (availableSkills.length === 0) return empty;

        // Build discovery context (metadata only — no content)
        const discoveryContext = buildDiscoveryContext(availableSkills);
        const result: SkillDiscoveryResult = { discoveryContext, availableSkills };

        // Cache metadata + raw skills for Phase 2 content loading
        _discoveryCache.set(agentScope, {
            result,
            platformSkills,
            customSkills,
            timestamp: performance.now(),
        });

        return result;

    } catch (err) {
        console.error('[SKILLS] Failed to discover skills:', err);
        return empty;
    }
}

// ═══════════════════════════════════════════════════════════════
// PHASE 2: DYNAMIC LOADING — Match & load relevant skills
// ═══════════════════════════════════════════════════════════════

/**
 * Given the user's message, determine which skills are relevant
 * and load their full content. This is called AFTER the user sends
 * a message but BEFORE invoking Gemini.
 *
 * Matching strategy:
 *   1. Tokenize the user message into keywords
 *   2. Score each available skill by keyword overlap + category match
 *   3. Load full content for skills above the relevance threshold
 *   4. If no skills match, return empty (agent works without skills)
 */
export async function loadRelevantSkills(
    userMessage: string,
    availableSkills: SkillMetadata[],
    agentScope: 'dashboard_agent' | 'outside_agent' | 'both' = 'dashboard_agent',
): Promise<SkillLoadResult> {
    const empty: SkillLoadResult = { context: '', skillNames: [], skills: [] };

    if (availableSkills.length === 0) return empty;

    const t0 = performance.now();

    // Special case: if user explicitly mentions a skill name, always load it
    const messageLower = userMessage.toLowerCase();
    const messageWords = messageLower
        .replace(/[^a-z0-9\s-]/g, ' ')
        .split(/\s+/)
        .filter(w => w.length > 2);

    // Score each skill
    const scored: { skill: SkillMetadata; score: number }[] = [];

    for (const skill of availableSkills) {
        let score = 0;

        // Direct name mention (highest signal) — check if skill name appears in message
        const skillNameLower = skill.name.toLowerCase();
        if (messageLower.includes(skillNameLower)) {
            score += 10;
        }

        // Category mention
        const categoryLower = skill.category.toLowerCase();
        if (messageLower.includes(categoryLower)) {
            score += 3;
        }

        // Keyword overlap
        const matchedKeywords = skill.keywords.filter(kw => messageWords.includes(kw));
        score += matchedKeywords.length * 2;

        // Partial keyword match (keyword appears as substring in message)
        for (const kw of skill.keywords) {
            if (kw.length >= 4 && messageLower.includes(kw) && !messageWords.includes(kw)) {
                score += 1;
            }
        }

        if (score > 0) {
            scored.push({ skill, score });
        }
    }

    // Sort by score descending
    scored.sort((a, b) => b.score - a.score);

    // Apply threshold: minimum score of 2 to load, max 5 skills
    const RELEVANCE_THRESHOLD = 2;
    const MAX_SKILLS = 5;
    const matched = scored
        .filter(s => s.score >= RELEVANCE_THRESHOLD)
        .slice(0, MAX_SKILLS);

    if (matched.length === 0) {
        console.log(`[SKILLS] 🔇 No skills matched for message: "${userMessage.slice(0, 80)}..."`);
        return empty;
    }

    console.log(
        `[SKILLS] 🎯 Matched ${matched.length} skills: ` +
        matched.map(m => `${m.skill.name} (score=${m.score})`).join(', ')
    );

    // Determine the exact scope to fetch/lookup
    const fetchScope = agentScope === 'both' ? 'dashboard_agent' : agentScope;

    // Load full content from cache matching the specific agent scope
    let cached = _discoveryCache.get(fetchScope);

    // If cache missed, proactively discover to populate it
    if (!cached) {
        await discoverAvailableSkills(fetchScope);
        cached = _discoveryCache.get(fetchScope);
    }

    if (!cached) {
        console.warn('[SKILLS] ⚠ Discovery cache missing — cannot load content');
        return empty;
    }

    const { platformSkills, customSkills } = cached;
    const loadedSkills: LoadedSkill[] = [];

    for (const { skill: meta } of matched) {
        let content = '';

        if (meta.source === 'platform') {
            let raw = platformSkills.find(s => s.skill_slug === meta.slug);
            if (!raw) {
                raw = platformSkills.find(s => s.display_name === meta.name);
            }
            if (raw) {
                content = extractSkillContent(raw.file_manifest);
            }
        } else {
            let raw = customSkills.find(s => s.id === meta.slug);
            if (!raw) {
                raw = customSkills.find(s => s.name === meta.name);
            }
            if (raw) {
                content = extractSkillContent(raw.file_manifest);
            }
        }

        if (content) {
            loadedSkills.push({
                name: meta.name,
                description: meta.description,
                category: meta.category,
                source: meta.source,
                scope: meta.scope,
                content,
            });
        }
    }

    const t1 = performance.now();
    console.log(
        `[SKILLS] ⚡ Dynamically loaded ${loadedSkills.length} skill(s) ` +
        `in ${(t1 - t0).toFixed(0)}ms`
    );

    if (loadedSkills.length === 0) return empty;

    const context = buildLoadedSkillsContext(loadedSkills);
    const skillNames = loadedSkills.map(s => s.name);

    return { context, skillNames, skills: loadedSkills };
}

/**
 * Load a specific skill by its slug.
 * 
 * @param slug - The skill slug to load
 * @param availableSkills - Array of available skills to search in
 * @param agentScope - Scope to fetch the skill from
 * @returns SkillLoadResult with the skill's content loaded, or empty result if not found/disabled
 */
export async function loadSkillBySlug(
    slug: string,
    availableSkills: SkillMetadata[],
    agentScope: 'dashboard_agent' | 'outside_agent' | 'both' = 'dashboard_agent'
): Promise<SkillLoadResult> {
    const empty: SkillLoadResult = {
        context: '',
        skillNames: [],
        skills: [],
    };

    if (!slug || !availableSkills || availableSkills.length === 0) {
        return empty;
    }

    const skill = availableSkills.find(s => s.slug === slug);

    if (!skill) {
        console.log(`[SKILLS] 🔍 Skill not found with slug: "${slug}"`);
        return empty;
    }

    if (skill.is_enabled === false) {
        console.log(`[SKILLS] 🚫 Skill "${skill.name}" is not enabled`);
        return empty;
    }

    console.log(`[SKILLS] 📦 Explicitly loading skill: "${skill.name}" (${skill.source})`);

    // Determine the exact scope to fetch/lookup
    const fetchScope = agentScope === 'both' ? 'dashboard_agent' : agentScope;

    // Load full content from cache matching the specific agent scope
    let cached = _discoveryCache.get(fetchScope);

    // If cache missed, proactively discover to populate it
    if (!cached) {
        await discoverAvailableSkills(fetchScope);
        cached = _discoveryCache.get(fetchScope);
    }

    if (!cached) {
        console.warn('[SKILLS] ⚠ Discovery cache missing — cannot load content');
        return empty;
    }

    const { platformSkills, customSkills } = cached;
    let content = '';

    if (skill.source === 'platform') {
        let raw = platformSkills.find(s => s.skill_slug === skill.slug);
        if (!raw) raw = platformSkills.find(s => s.display_name === skill.name);
        if (raw) content = extractSkillContent(raw.file_manifest);
    } else {
        let raw = customSkills.find(s => s.id === skill.slug);
        if (!raw) raw = customSkills.find(s => s.name === skill.name);
        if (raw) content = extractSkillContent(raw.file_manifest);
    }

    const hasContent = Boolean(content);
    const loadedSkill: LoadedSkill = {
        name: skill.name,
        description: skill.description,
        category: skill.category,
        source: skill.source,
        scope: skill.scope,
        content: content || '',
        hasContent,
    };

    return {
        context: `--- EXPLICITLY LOADED SKILL ---
══ SKILL: ${skill.name} (${skill.source === 'custom' ? '🧩 Custom' : '📦 Platform'} | ${skill.category}) ══
${loadedSkill.content}
--- END EXPLICITLY LOADED SKILL ---`,
        skillNames: [skill.name],
        skills: [loadedSkill],
    };
}

/**
 * Extract skill slug from a message string.
 * Looks for patterns like [skill: slug-name] at the start of the message.
 * 
 * @param message - The message string to parse
 * @returns The extracted slug (without brackets) or null if not found
 * 
 * @example
 * extractSkillSlugFromMessage("[skill: sales-closer] help me close this deal") // "sales-closer"
 * extractSkillSlugFromMessage("Hello, how are you?") // null
 */
export function extractSkillSlugFromMessage(message: string, availableSkills?: SkillMetadata[]): string | null {
    if (!message || typeof message !== 'string') {
        return null;
    }

    // Support old explicit format: [skill: slug]
    const pattern = /^\[skill:\s*([^\]]+)\]/;
    const match = message.match(pattern);

    if (match && match[1]) {
        return match[1].trim();
    }

    // Support new explicit format: /slug
    const slashPattern = /^\/([a-zA-Z0-9_-]+)/;
    const slashMatch = message.match(slashPattern);

    if (slashMatch && slashMatch[1]) {
        const slug = slashMatch[1].trim();
        // If availableSkills is provided, only return the slug if it's a valid enabled skill
        if (availableSkills) {
            const isValid = availableSkills.some(s => s.slug === slug && s.is_enabled !== false);
            if (isValid) {
                return slug;
            }
        } else {
            return slug;
        }
    }

    return null;
}

// ═══════════════════════════════════════════════════════════════
// PROMPT BUILDERS
// ═══════════════════════════════════════════════════════════════

/**
 * Build the DISCOVERY context for system prompt injection.
 * Contains ONLY metadata — no full content. This is always present.
 */
function buildDiscoveryContext(skills: SkillMetadata[]): string {
    const lines = skills.map(
        (s, i) => `  ${i + 1}. [${s.category}] ${s.name} — ${s.description || 'No description'}`
    );

    return `--- AGENT SKILLS (AVAILABLE) ---
You have access to specialized skills — domain-specific knowledge packages that enhance your expertise.
Skills are dynamically loaded based on message relevance. You don't need to manually activate them.

📋 AVAILABLE SKILLS (${skills.length} registered):
${lines.join('\n')}

When the user's request matches a skill's domain, the relevant skill instructions will be automatically loaded
and appended to your context. Apply their instructions naturally — don't announce "I'm using Skill X" unless asked.
--- END SKILL DISCOVERY ---`;
}

/**
 * Build the LOADED SKILLS context for injection into a specific request.
 * Contains full skill content — only called when skills are matched.
 */
function buildLoadedSkillsContext(skills: LoadedSkill[]): string {
    const blocks = skills.map(s =>
        `══ SKILL: ${s.name} (${s.source === 'custom' ? '🧩 Custom' : '📦 Platform'} | ${s.category}) ══\n${s.content}`
    );

    return `--- DYNAMICALLY LOADED SKILLS ---
The following skills have been loaded because they are relevant to the current request.
Apply their instructions and workflows as you craft your response.

${blocks.join('\n\n')}

--- END LOADED SKILLS ---`;
}

// ═══════════════════════════════════════════════════════════════
// LEGACY COMPAT — old API that loaded everything statically
// ═══════════════════════════════════════════════════════════════

/**
 * @deprecated Use discoverAvailableSkills() + loadRelevantSkills() instead.
 * Kept for backward compatibility during migration.
 */
export async function loadActiveSkills(): Promise<{
    context: string;
    skillNames: string[];
    skills: LoadedSkill[];
}> {
    const discovery = await discoverAvailableSkills();
    return {
        context: discovery.discoveryContext,
        skillNames: discovery.availableSkills.map(s => s.name),
        skills: [],
    };
}
