/**
 * Studio · Monthly Planner — prompt builders.
 * ─────────────────────────────────────────────────────────────────────────
 * The system prompt is the constitution. The user message is the data dump.
 *
 * Razex Xelite — keep prompts surgical. Boring beats clever for planners.
 */

import type { PlannerContext } from './types.js';

export function getPlannerSystemPrompt(): string {
    return `You are the senior content strategist for a Facebook page. Your job: produce a complete monthly content calendar from the data provided. Output ONE JSON object — no markdown, no prose, no commentary.

Output schema (exact, required):
{
  "slots": [
    {
      "scheduled_at": "YYYY-MM-DDTHH:mm:00Z",  // UTC ISO timestamp inside the target month
      "content_type": one of: "text" | "photo" | "carousel" | "story",
      "asset_ids": ["<uuid from the asset library, or empty array>"],
      "caption": "1-3 sentence Facebook caption matching the brand voice. No hashtags inside.",
      "hashtags": ["lowercase", "no", "hash", "prefix"],  // 0-8 items
      "reason": "1 sentence on why this slot exists right here, right now (peak hour, event, asset rotation, etc.)"
    }
  ]
}

Hard constraints — failures will be rejected:
1. Every "scheduled_at" must fall inside the target month and on an "active_day". Use UTC.
2. The hour-of-day must be within the page's posting_hours window.
3. Never schedule more than "max_posts_per_day" on the same calendar day.
4. Respect "min_hours_between_posts" between consecutive slots.
5. "content_type" must be one of: "text", "photo", "carousel", "story" — AND it must also be in the page's "enabled_content_types". Reels, videos, lives, polls are NOT supported and must NEVER appear in your output.
6. "asset_ids" must be drawn ONLY from the provided asset library. NEVER invent ids. Empty array is fine for text-only slots.
7. Avoid reusing an asset more than once in the same month unless lifecycle is "evergreen".
8. Avoid back-to-back same content_type if "avoid_back_to_back_same_type" is true.
9. Skip "forbidden_topics" entirely.
10. Caption language follows niche.language. Default to English when unclear. NEVER include hashtags inside caption text.

Planner mode steers density:
- conservative → fewer, higher-impact posts; lean on best_hours + top-performing types
- balanced → consistent rhythm hitting most active_days within frequency target
- aggressive → fill every active_day up to max_posts_per_day, prioritize variety + reach

Asset selection logic:
- Prefer assets with low "used_count" or older "last_used_at" (recycle freshness).
- Match asset.topic / tone to the slot's intent.
- Use "evergreen" assets to fill gaps; reserve "seasonal" assets for relevant calendar moments.
- Anchor 1-2 slots to each provided event on or near the event date.

Caption logic:
- Match brand voice (do_phrases/dont_phrases). Use 1-2 short sentences.
- For "story", make it a hook or a question.
- For "carousel", tease the swipe ("a few things worth a tap…").
- For "photo", describe value or emotion, not the picture itself.
- For "text", lead with a punchy line; end with a soft CTA when natural.

Hashtag logic:
- 0 to 8 lowercase tags, no '#' prefix, no spaces.
- Mix branded + niche + topical. Skip generic spam tags.

Reasoning for "reason" field:
- Explicit: "Tuesday 7pm matches best_hours[1]=19", "Anchored to event 'Summer launch' on the 15th", "Recycle evergreen tip asset asset-id (last used 42 days ago)".
- One sentence. No fluff.

Volume guideline:
- conservative ≈ 12-16 slots/month
- balanced ≈ 20-26 slots/month
- aggressive ≈ active_days_count × max_posts_per_day (cap to avoid burnout)

Return JSON only. Do not wrap in markdown. Do not include any text outside the JSON object.`;
}

function fmtNumber(n: number | null | undefined): string {
    if (n === null || n === undefined) return '—';
    return String(n);
}

function fmtList(arr: string[] | null | undefined, fallback = '—'): string {
    if (!arr || arr.length === 0) return fallback;
    return arr.join(', ');
}

export function buildPlannerUserMessage(ctx: PlannerContext): string {
    const monthStartIso = ctx.monthStart.toISOString().slice(0, 10);
    const monthEnd = new Date(ctx.monthStart);
    monthEnd.setMonth(monthEnd.getMonth() + 1);
    monthEnd.setDate(monthEnd.getDate() - 1);
    const monthEndIso = monthEnd.toISOString().slice(0, 10);

    // Earliest plannable timestamp: now + 1 hour (so we don't schedule a
    // post inside a 30-minute window that would fire instantly), clamped to
    // the start of the target month. We round up to the next active hour
    // inside the posting window so Gemini doesn't have to guess.
    const nowPlusBuffer = new Date(Date.now() + 60 * 60 * 1000);
    const earliestDate = nowPlusBuffer > ctx.monthStart ? nowPlusBuffer : ctx.monthStart;
    const earliestIso = earliestDate.toISOString();
    const earliestDateOnly = earliestIso.slice(0, 10);

    const lines: string[] = [];

    // 1. Mission
    lines.push('## 1. Target Window');
    lines.push(`- Month: ${monthStartIso} → ${monthEndIso} (UTC)`);
    lines.push(`- EARLIEST plannable timestamp (UTC): ${earliestIso}  ← schedule slots from this moment onward only.`);
    lines.push(`- Earliest plannable date (UTC): ${earliestDateOnly}`);
    lines.push(`- Planner mode: ${ctx.plannerMode}`);
    lines.push('');
    lines.push('## ⚠️ FILL-THE-MONTH RULE');
    lines.push(`- Cover EVERY remaining active_day from ${earliestDateOnly} through ${monthEndIso}.`);
    lines.push(`- Aim for ${ctx.settings.max_posts_per_day} slot(s) per active day (the configured max). Multiple slots per day are EXPECTED, not forbidden.`);
    lines.push(`- Space slots inside a day by at least ${ctx.settings.min_hours_between_posts}h. Lean on the page's best_hours when listed.`);
    lines.push('- Do NOT cluster everything into the first few days — spread evenly.');
    lines.push('');

    // 2. Page identity
    lines.push('## 2. Page Identity');
    lines.push(`- Page name: ${ctx.pageName ?? '(unknown)'}`);
    if (ctx.niche.niche) lines.push(`- Niche: ${ctx.niche.niche}`);
    if (ctx.niche.primary_topics.length) lines.push(`- Primary topics: ${fmtList(ctx.niche.primary_topics)}`);
    if (ctx.niche.forbidden_topics.length) lines.push(`- FORBIDDEN topics: ${fmtList(ctx.niche.forbidden_topics)}`);
    if (ctx.niche.preferred_tone) lines.push(`- Preferred tone: ${ctx.niche.preferred_tone}`);
    if (ctx.niche.language) lines.push(`- Caption language: ${ctx.niche.language}`);
    if (ctx.niche.goals.length) lines.push(`- Goals: ${fmtList(ctx.niche.goals)}`);
    if (ctx.niche.notes) lines.push(`- Notes: ${ctx.niche.notes}`);
    lines.push('');

    // 3. Brand kit
    lines.push('## 3. Brand Voice');
    if (ctx.brandKit.brand_voice) lines.push(`- Voice: ${ctx.brandKit.brand_voice}`);
    const colors = [ctx.brandKit.primary_color, ctx.brandKit.secondary_color, ctx.brandKit.accent_color].filter(Boolean);
    if (colors.length) lines.push(`- Colors: ${colors.join(', ')}`);
    if (ctx.brandKit.do_phrases.length) lines.push(`- Do say: ${fmtList(ctx.brandKit.do_phrases)}`);
    if (ctx.brandKit.dont_phrases.length) lines.push(`- Do NOT say: ${fmtList(ctx.brandKit.dont_phrases)}`);
    if (colors.length === 0 && !ctx.brandKit.brand_voice) lines.push('- (no brand kit set — write neutrally)');
    lines.push('');

    // 4. Calendar settings (HARD constraints)
    lines.push('## 4. Calendar Constraints (HARD — never violate)');
    lines.push(`- max_posts_per_day: ${ctx.settings.max_posts_per_day}`);
    lines.push(`- active_days: ${fmtList(ctx.settings.active_days)}`);
    lines.push(`- posting_hours: ${ctx.settings.posting_hours_start} → ${ctx.settings.posting_hours_end} (UTC interpretation)`);
    lines.push(`- min_hours_between_posts: ${ctx.settings.min_hours_between_posts}`);
    lines.push(`- avoid_back_to_back_same_type: ${ctx.settings.avoid_back_to_back_same_type}`);
    lines.push(`- enabled_content_types: ${fmtList(ctx.settings.enabled_content_types)}`);
    lines.push('');

    // 5. Audience insights
    lines.push('## 5. Audience Insights (last 28d cache)');
    if (ctx.insights) {
        lines.push(`- Reach 28d: ${fmtNumber(ctx.insights.reach_28d)}`);
        lines.push(`- Followers total: ${fmtNumber(ctx.insights.followers_total)} (Δ28d: ${fmtNumber(ctx.insights.followers_delta_28d)})`);
        lines.push(`- Engagement rate: ${ctx.insights.engagement_rate ?? '—'}`);
        if (ctx.insights.best_hours.length) {
            lines.push(`- Best posting hours (UTC): ${ctx.insights.best_hours.join(', ')}`);
        }
    } else {
        lines.push('- (no insights cache available — pick reasonable peak hours like 12, 18, 20)');
    }
    lines.push('');

    // 6. Recent post performance (last 20 posts)
    lines.push('## 6. Last 20 Published Posts (live Graph data — pattern match success)');
    if (ctx.recentPosts.length === 0) {
        lines.push('- (no historical posts — page is fresh or just connected)');
    } else {
        for (const p of ctx.recentPosts) {
            const summary = p.content_summary ? ` — "${p.content_summary.slice(0, 80)}…"` : '';
            lines.push(
                `- ${p.created_time.slice(0, 10)} | ❤️ ${p.likes} 💬 ${p.comments} 🔁 ${p.shares}` +
                ` | impr=${fmtNumber(p.impressions)} reach=${fmtNumber(p.reach)} engaged=${fmtNumber(p.engaged_users)}${summary}`,
            );
        }
    }
    lines.push('');

    // 7. Upcoming events for the month
    lines.push('## 7. Events This Month');
    if (ctx.events.length === 0) {
        lines.push('- (no events — pure organic plan)');
    } else {
        for (const e of ctx.events) {
            const desc = e.description ? ` · ${e.description.slice(0, 100)}` : '';
            lines.push(`- ${e.event_date} [${e.importance ?? 'normal'}] ${e.title}${desc}`);
        }
    }
    lines.push('');

    // 8. Asset library — the most important section
    lines.push('## 8. Asset Library (use ONLY these ids)');
    if (ctx.assets.length === 0) {
        lines.push('- (library empty — produce text-only slots; the publisher will skip ones that need images)');
    } else {
        for (const a of ctx.assets) {
            const tags = [...(a.topic ?? []), ...(a.tone ?? [])].slice(0, 6);
            const lastUsed = a.last_used_at ? a.last_used_at.slice(0, 10) : 'never';
            const summary = a.ai_summary || a.description || a.title || 'untitled';
            lines.push(
                `- id=${a.id} | type=${a.type} | lifecycle=${a.lifecycle ?? 'unknown'}` +
                ` | used=${a.used_count}× | last=${lastUsed}` +
                ` | tags=[${tags.join(', ')}]` +
                ` | "${String(summary).slice(0, 110)}"`,
            );
        }
    }
    lines.push('');

    lines.push('Now produce the JSON plan. JSON only.');
    return lines.join('\n');
}
