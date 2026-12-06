import { Search, Plug2 } from 'lucide-react';
import type { SearchItem, SearchCategory } from './types';
import type { NavGroup, NavItem } from '../../sidebar/navigation';
import { NAVIGATION, PROTOCOLS_NAVIGATION, STUDIO_NAVIGATION } from '../../sidebar/navigation';
import {
  PROTOCOLS, SKILLS, OWNER_INBOX, NOTIFICATIONS,
  KNOWLEDGE_BASE, SETTINGS, STUDIO, GATEWAY,
} from './curated-entries';

const CATEGORY_META: Record<SearchCategory, { label: string; priority: number }> = {
  navigation: { label: 'Pages', priority: 0 },
  skills:     { label: 'Skills', priority: 1 },
  protocols:  { label: 'Protocols', priority: 2 },
  studio:     { label: 'Studio', priority: 3 },
  tools:      { label: 'Tools', priority: 4 },
  settings:   { label: 'Settings', priority: 5 },
  insights:   { label: 'Insights', priority: 6 },
  gateway:    { label: 'API Gateway', priority: 7 },
};

function flattenNav(group: NavGroup, parentPath = ''): SearchItem[] {
  const items: SearchItem[] = [];
  for (const item of group.items) {
    const fullPath = item.path;
    items.push({
      id: `nav-${fullPath}`,
      title: item.name,
      description: parentPath ? `In ${parentPath}` : undefined,
      category: categorizeNav(item, group.group),
      icon: item.icon,
      path: fullPath,
      badge: item.badge,
      disabled: item.disabled,
      keywords: extractKeywords(item.name),
    });
    if (item.children) {
      items.push(...flattenNav({ group: group.group, items: item.children }, item.name));
    }
  }
  return items;
}

function categorizeNav(item: NavItem, group: string): SearchCategory {
  // Path-based wins over group-name detection so the new Protocols-mode
  // sidebar groups ("Hub", "Messenger", "Comment Wall") are categorized
  // correctly without us having to enumerate every group label.
  if (item.path.startsWith('/dashboard/protocols')) return 'protocols';
  if (item.path.startsWith('/dashboard/studio')) return 'studio';
  if (item.path.startsWith('/dashboard/skills')) return 'skills';
  if (item.path.startsWith('/dashboard/tools')) return 'tools';
  if (item.path.startsWith('/dashboard/general')) return 'settings';
  if (item.path.startsWith('/dashboard/insights')) return 'insights';
  if (group === 'Insights') return 'insights';
  return 'navigation';
}

function extractKeywords(name: string): string[] {
  const lower = name.toLowerCase();
  const tokens = new Set(lower.split(/\W+/));
  const extras: string[] = [];
  if (lower.includes('facebook') || tokens.has('fb')) extras.push('social', 'meta');
  if (lower.includes('instagram') || tokens.has('ig')) extras.push('social', 'meta', 'photo');
  if (lower.includes('whatsapp') || tokens.has('wa')) extras.push('messaging', 'chat');
  if (lower.includes('inbox')) extras.push('messages', 'chat', 'dm');
  if (lower.includes('analytics')) extras.push('stats', 'data', 'metrics');
  if (lower.includes('safety')) extras.push('security', 'protection', 'guard');
  if (lower.includes('personality')) extras.push('tone', 'voice', 'style');
  if (lower.includes('agent')) extras.push('ai', 'bot', 'assistant');
  if (lower.includes('protocol')) extras.push('automation', 'rule', 'flow');
  if (lower.includes('skill')) extras.push('ability', 'capability');
  if (lower.includes('tool')) extras.push('integration', 'mcp', 'utility');
  if (lower.includes('search')) extras.push('web', 'find', 'lookup', 'discover');
  return extras;
}

/**
 * Convert MCP provider list into SearchItem entries.
 * Shows provider display names (e.g. "Gmail", "Stripe") — NOT individual tools.
 * All providers (built-in + external) are included.
 */
export function mcpProvidersToSearchItems(
  providers: { id: string; tool_name: string; display_name: string | null; description: string | null; built_in?: boolean }[]
): SearchItem[] {
  return providers.map(p => {
    const name = p.display_name || p.tool_name;
    const keywords = [p.tool_name.toLowerCase()];
    if (p.display_name) keywords.push(p.display_name.toLowerCase());
    if (p.description) {
      const descWords = p.description.toLowerCase().split(/\W+/).filter(w => w.length > 3);
      keywords.push(...descWords.slice(0, 6));
    }
    if (p.built_in) keywords.push('built-in', 'internal');

    return {
      id: `provider-${p.id}`,
      title: name,
      description: p.description ?? undefined,
      category: 'tools' as SearchCategory,
      icon: p.built_in ? Search : Plug2,
      path: `/dashboard/tools/${p.id}`,
      keywords,
    };
  });
}

export function buildSearchIndex(): SearchItem[] {
  const navItems = [
    ...NAVIGATION.flatMap(g => flattenNav(g)),
    ...PROTOCOLS_NAVIGATION.flatMap(g => flattenNav(g)),
    ...STUDIO_NAVIGATION.flatMap(g => flattenNav(g)),
  ];
  // Dedupe by path — the curated entries have richer copy than their
  // auto-generated sidebar twins, so they win on collisions.
  const merged = [
    ...OWNER_INBOX,
    ...NOTIFICATIONS,
    ...KNOWLEDGE_BASE,
    ...PROTOCOLS,
    ...STUDIO,
    ...GATEWAY,
    ...SKILLS,
    ...SETTINGS,
    ...navItems,
  ];
  const seen = new Set<string>();
  const out: SearchItem[] = [];
  for (const item of merged) {
    if (seen.has(item.path)) continue;
    seen.add(item.path);
    out.push(item);
  }
  return out;
}

export function fuzzyMatch(query: string, item: SearchItem): number {
  const q = query.toLowerCase().trim();
  if (!q) return 0;

  const title = item.title.toLowerCase();
  const desc = (item.description ?? '').toLowerCase();
  const keywords = (item.keywords ?? []).join(' ').toLowerCase();
  const haystack = `${title} ${desc} ${keywords}`;

  if (title === q) return 100;
  if (title.startsWith(q)) return 90;
  if (title.includes(q)) return 80;
  if (keywords.includes(q)) return 70;
  if (desc.includes(q)) return 60;

  let qi = 0;
  let score = 0;
  let lastMatchIdx = -1;
  for (let i = 0; i < haystack.length && qi < q.length; i++) {
    if (haystack[i] === q[qi]) {
      score += qi === 0 ? 30 : 10;
      if (lastMatchIdx !== -1 && i === lastMatchIdx + 1) score += 5;
      lastMatchIdx = i;
      qi++;
    }
  }
  return qi === q.length ? Math.min(score, 55) : 0;
}

export function searchItems(query: string, items: SearchItem[]): SearchItem[] {
  if (!query.trim()) return items;

  const scored = items
    .map(item => ({ item, score: fuzzyMatch(query, item) }))
    .filter(({ score }) => score > 0)
    .sort((a, b) => b.score - a.score);

  return scored.map(({ item }) => item);
}

export function groupResults(items: SearchItem[]): { category: SearchCategory; label: string; items: SearchItem[] }[] {
  const groups = new Map<SearchCategory, SearchItem[]>();
  for (const item of items) {
    const existing = groups.get(item.category) ?? [];
    existing.push(item);
    groups.set(item.category, existing);
  }

  return Object.entries(CATEGORY_META)
    .filter(([cat]) => groups.has(cat as SearchCategory))
    .sort(([, a], [, b]) => a.priority - b.priority)
    .map(([cat, meta]) => ({
      category: cat as SearchCategory,
      label: meta.label,
      items: groups.get(cat as SearchCategory)!,
    }));
}

export { CATEGORY_META };
