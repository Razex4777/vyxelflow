import { getSupabaseClient } from './supabase/client.js';

export interface SkillMetadata {
    slug: string;
    name: string;
    description: string;
    category: string;
    source: 'platform' | 'custom';
    keywords: string[];
    scope: 'all' | 'dashboard_agent' | 'outside_agent';
}

export interface LoadedSkill {
    name: string;
    description: string;
    category: string;
    source: 'platform' | 'custom';
    content: string;
}

export interface SkillDiscoveryResult {
    discoveryContext: string;
    availableSkills: SkillMetadata[];
}

export interface SkillLoadResult {
    context: string;
    skillNames: string[];
    skills: LoadedSkill[];
}

function extractSkillContent(manifest: any): string {
    if (!manifest?.file_contents) return '';

    const parts: string[] = [];
    const mainKey = manifest.main ?? 'SKILL.md';

    if (manifest.file_contents[mainKey]) {
        parts.push(`--- FILE: ${mainKey} ---\n${manifest.file_contents[mainKey]}`);
    }

    const resources = manifest.resources ?? [];
    for (const resource of resources) {
        if (resource !== mainKey && manifest.file_contents[resource]) {
            parts.push(`--- FILE: ${resource} ---\n${manifest.file_contents[resource]}`);
        }
    }

    const handled = new Set([mainKey, ...resources]);
    for (const [key, content] of Object.entries(manifest.file_contents)) {
        if (!handled.has(key) && content) {
            parts.push(`--- FILE: ${key} ---\n${content}`);
        }
    }

    return parts.join('\n\n');
}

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

const DISCOVERY_CACHE_TTL_MS = 60_000;
const _discoveryCache = new Map<string, {
    result: SkillDiscoveryResult;
    platformSkills: any[];
    customSkills: any[];
    timestamp: number;
}>();

export async function discoverAvailableUserSkills(
    userId: string,
    agentScope: 'dashboard_agent' | 'outside_agent' = 'outside_agent',
    pageId?: string
): Promise<SkillDiscoveryResult> {
    const cacheKey = `${userId}:${agentScope}:${pageId || 'no_page'}`;
    const cached = _discoveryCache.get(cacheKey);
    if (cached && (performance.now() - cached.timestamp) < DISCOVERY_CACHE_TTL_MS) {
        return cached.result;
    }

    const t0 = performance.now();
    const empty: SkillDiscoveryResult = { discoveryContext: '', availableSkills: [] };

    try {
        const client = getSupabaseClient();
        // Build the user_agent_config query with optional page_id filter for per-page isolation
        const skillSlugsQuery = pageId
            ? client.from('user_agent_config').select('active_skills').eq('profile_id', userId).eq('page_id', pageId).maybeSingle()
            : client.from('user_agent_config').select('active_skills').eq('profile_id', userId).maybeSingle();

        const [activeSkillSlugsResult, customSkillsResult] = await Promise.all([
            skillSlugsQuery,
            client
                .from('user_custom_skills')
                .select('id, name, description, category, file_manifest, scope')
                .eq('user_id', userId)
                .eq('status', 'active')
                .or(`scope.in.(all,${agentScope}),scope.is.null`)
                .order('created_at', { ascending: false }),
        ]);

        const activeSlugs: string[] = activeSkillSlugsResult.data?.active_skills ?? [];
        const customSkills: any[] = customSkillsResult.data ?? [];

        let platformSkills: any[] = [];

        // Fetch built-in skills
        const { data: builtInData, error: builtInError } = await client
            .from('agent_skills')
            .select('id, skill_slug, display_name, description, category, file_manifest, is_built_in, scope')
            .eq('is_active', true)
            .eq('is_built_in', true)
            .or(`scope.in.(all,${agentScope}),scope.is.null`);

        if (!builtInError && builtInData) {
            platformSkills = [...builtInData];
        }

        // Fetch user-activated skills safely using .in()
        if (activeSlugs.length > 0) {
            const { data: activeData, error: activeError } = await client
                .from('agent_skills')
                .select('id, skill_slug, display_name, description, category, file_manifest, is_built_in, scope')
                .eq('is_active', true)
                .or(`scope.in.(all,${agentScope}),scope.is.null`)
                .in('skill_slug', activeSlugs);

            if (!activeError && activeData) {
                const existingSlugs = new Set(platformSkills.map(s => s.skill_slug));
                for (const skill of activeData) {
                    if (!existingSlugs.has(skill.skill_slug)) {
                        platformSkills.push(skill);
                    }
                }
            }
        }

        const availableSkills: SkillMetadata[] = [];

        for (const skill of platformSkills) {
            const name = skill.display_name || skill.skill_slug;
            const desc = skill.description || '';
            const cat = skill.category || 'General';
            availableSkills.push({
                slug: skill.skill_slug,
                name,
                description: desc,
                category: cat,
                source: 'platform',
                keywords: extractKeywords(name, desc, cat),
                scope: skill.scope || 'all',
            });
        }

        for (const skill of customSkills) {
            const desc = skill.description || '';
            const cat = skill.category || 'General';
            availableSkills.push({
                slug: skill.id,
                name: skill.name,
                description: desc,
                category: cat,
                source: 'custom',
                keywords: extractKeywords(skill.name, desc, cat),
                scope: skill.scope || 'all',
            });
        }



        if (availableSkills.length === 0) return empty;

        const discoveryContext = buildDiscoveryContext(availableSkills);
        const result: SkillDiscoveryResult = { discoveryContext, availableSkills };

        _discoveryCache.set(cacheKey, {
            result,
            platformSkills,
            customSkills,
            timestamp: performance.now(),
        });

        return result;

    } catch (err) {
        console.error('[Webhook Skills] Failed to discover skills:', err);
        return empty;
    }
}

export async function loadRelevantUserSkills(
    userId: string,
    userMessage: string,
    availableSkills: SkillMetadata[],
    history?: { skills_used?: string | null }[],
    pageId?: string
): Promise<SkillLoadResult> {
    const empty: SkillLoadResult = { context: '', skillNames: [], skills: [] };

    if (availableSkills.length === 0) return empty;

    const t0 = performance.now();

    const messageLower = userMessage.toLowerCase();
    const messageWords = messageLower
        .replace(/[^a-z0-9\s-]/g, ' ')
        .split(/\s+/)
        .filter(w => w.length > 2);

    const scored: { skill: SkillMetadata; score: number }[] = [];

    // Check recent history for previously loaded skills to maintain context
    const recentSkills = new Set<string>();
    if (history && history.length > 0) {
        const recentHistory = history.slice(-3); // Check last 3 messages
        for (const msg of recentHistory) {
            if (msg.skills_used) {
                msg.skills_used.split(',').forEach((s: string) => recentSkills.add(s.trim()));
            }
        }
    }

    for (const skill of availableSkills) {
        let score = 0;

        // Force keep recently used skills loaded to maintain context in conversation follow-ups
        if (recentSkills.has(skill.name)) {
            score += 15;
        }

        const skillNameLower = skill.name.toLowerCase();
        if (messageLower.includes(skillNameLower)) {
            score += 10;
        }

        const categoryLower = skill.category.toLowerCase();
        if (messageLower.includes(categoryLower)) {
            score += 3;
        }

        const matchedKeywords = skill.keywords.filter(kw => messageWords.includes(kw));
        score += matchedKeywords.length * 2;

        for (const kw of skill.keywords) {
            if (kw.length >= 4 && messageLower.includes(kw) && !messageWords.includes(kw)) {
                score += 1;
            }
        }

        if (score > 0) {
            scored.push({ skill, score });
        }
    }

    scored.sort((a, b) => b.score - a.score);

    const RELEVANCE_THRESHOLD = 2;
    const MAX_SKILLS = 5;
    const matched = scored
        .filter(s => s.score >= RELEVANCE_THRESHOLD)
        .slice(0, MAX_SKILLS);

    if (matched.length === 0) {

        return empty;
    }



    const cacheSuffix = pageId || 'no_page';
    const cached = _discoveryCache.get(`${userId}:outside_agent:${cacheSuffix}`) || _discoveryCache.get(`${userId}:dashboard_agent:${cacheSuffix}`) || _discoveryCache.get(`${userId}:outside_agent`) || _discoveryCache.get(`${userId}:dashboard_agent`);
    if (!cached) {
        console.warn('[Webhook Skills] ⚠ Discovery cache missing — cannot load content');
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
                content,
            });
        }
    }



    if (loadedSkills.length === 0) return empty;

    const context = buildLoadedSkillsContext(loadedSkills);
    const skillNames = loadedSkills.map(s => s.name);

    return { context, skillNames, skills: loadedSkills };
}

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
