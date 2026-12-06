/**
 * Studio · Settings — Calendar section.
 *
 * Per-day cap, active days, posting hours window, gap between posts,
 * back-to-back-same-type guard. These directly steer the AI planner +
 * the manual calendar's hour suggestions.
 *
 * Razex Xelite — render-only.
 */

import { CalendarRange, AlertTriangle } from 'lucide-react';
import type { StudioSettings } from '../../../../../../supabase/studio';
import { SettingsCard, SettingsRow, PillToggle } from './SettingsCard';
import { timeForInput } from '../hooks/useSettingsLogic';

interface CalendarSectionProps {
    draft: StudioSettings;
    patch: (p: Partial<StudioSettings>) => void;
    toggleActiveDay: (day: string) => void;
}

const DAYS: Array<{ key: string; label: string }> = [
    { key: 'mon', label: 'Mon' },
    { key: 'tue', label: 'Tue' },
    { key: 'wed', label: 'Wed' },
    { key: 'thu', label: 'Thu' },
    { key: 'fri', label: 'Fri' },
    { key: 'sat', label: 'Sat' },
    { key: 'sun', label: 'Sun' },
];

/** Convert 'HH:MM' or 'HH:MM:SS' to minutes-from-midnight, or null on parse fail. */
function timeToMinutes(raw: string | null | undefined): number | null {
    if (typeof raw !== 'string') return null;
    const m = raw.match(/^(\d{1,2}):(\d{2})/);
    if (!m) return null;
    const h = Math.max(0, Math.min(23, Number(m[1])));
    const mm = Math.max(0, Math.min(59, Number(m[2])));
    if (!Number.isFinite(h) || !Number.isFinite(mm)) return null;
    return h * 60 + mm;
}

export const CalendarSection = ({
    draft,
    patch,
    toggleActiveDay,
}: CalendarSectionProps) => {
    const activeDays = new Set<string>(draft.active_days);

    // Razex Xelite — client-side guard so the user sees the problem the
    // moment they pick a bad pair. Server still re-validates the same
    // condition; this is purely UX.
    const startMin = timeToMinutes(draft.posting_hours_start);
    const endMin = timeToMinutes(draft.posting_hours_end);
    const postingHoursInvalid =
        startMin !== null && endMin !== null && endMin <= startMin;

    return (
        <SettingsCard
            icon={CalendarRange}
            title="Calendar Window"
            description="Boundaries the planner respects so your feed never feels spammy or off-hours."
        >
            {/* Max posts per day */}
            <SettingsRow
                label="Max posts per day"
                description="Hard ceiling — the planner stops at this number even if you have more assets."
            >
                <div className="flex items-center gap-1.5">
                    {[1, 2, 3, 4, 5].map((n) => {
                        const active = draft.max_posts_per_day === n;
                        return (
                            <button
                                key={n}
                                type="button"
                                onClick={() => patch({ max_posts_per_day: n })}
                                className={[
                                    'w-9 h-9 rounded-lg text-[13px] font-bold tabular-nums transition-colors border',
                                    active
                                        ? 'bg-[#c5f04a] text-black border-[#c5f04a]'
                                        : 'bg-white/[0.03] text-white/65 border-white/[0.08] hover:text-white',
                                ].join(' ')}
                            >
                                {n}
                            </button>
                        );
                    })}
                </div>
            </SettingsRow>

            {/* Min hours between posts */}
            <SettingsRow
                label="Minimum gap between posts"
                description="Spacing the planner enforces between two slots on the same day."
            >
                <div className="flex items-center gap-2">
                    <input
                        type="number"
                        min={0}
                        max={12}
                        step={1}
                        value={draft.min_hours_between_posts}
                        onChange={(e) => {
                            const n = parseInt(e.target.value, 10);
                            if (Number.isFinite(n)) {
                                patch({ min_hours_between_posts: Math.max(0, Math.min(12, n)) });
                            }
                        }}
                        className="w-16 rounded-lg bg-black/30 border border-white/[0.06] px-2 py-1.5 text-[13px] text-white/85 text-center tabular-nums focus:outline-none focus:border-[#c5f04a]/[0.40]"
                    />
                    <span className="text-[12px] text-white/50">hours</span>
                </div>
            </SettingsRow>

            {/* Avoid back-to-back same type */}
            <SettingsRow
                label="Avoid back-to-back same type"
                description="The planner alternates content types so two photos or two stories never sit next to each other on the same day."
            >
                <PillToggle
                    checked={draft.avoid_back_to_back_same_type}
                    onChange={(next) => patch({ avoid_back_to_back_same_type: next })}
                />
            </SettingsRow>

            {/* Active days */}
            <SettingsRow
                stacked
                label="Active days"
                description="Days the planner is allowed to schedule on. Tap a day to toggle."
            >
                <div className="flex flex-wrap gap-1.5">
                    {DAYS.map(({ key, label }) => {
                        const active = activeDays.has(key);
                        const isLast = activeDays.size === 1 && active;
                        return (
                            <button
                                key={key}
                                type="button"
                                disabled={isLast}
                                onClick={() => toggleActiveDay(key)}
                                className={[
                                    'group relative w-12 h-9 rounded-lg text-[12px] font-bold tabular-nums transition-colors border uppercase',
                                    active
                                        ? 'bg-[#c5f04a] text-black border-[#c5f04a]'
                                        : 'bg-white/[0.03] text-white/55 border-white/[0.08] hover:text-white',
                                    isLast ? 'cursor-not-allowed opacity-90' : 'cursor-pointer',
                                ].join(' ')}
                            >
                                {isLast && <span className="kb-tooltip kb-tooltip-bottom">At least one day must stay active</span>}
                                {label}
                            </button>
                        );
                    })}
                </div>
            </SettingsRow>

            {/* Posting hours */}
            <SettingsRow
                stacked
                label="Posting hours window"
                description="Earliest and latest hour the planner can schedule slots at. Outside this window, the calendar stays empty."
            >
                <div className="flex items-center gap-2.5">
                    <input
                        type="time"
                        value={timeForInput(draft.posting_hours_start)}
                        onChange={(e) => patch({ posting_hours_start: `${e.target.value}:00` })}
                        aria-invalid={postingHoursInvalid || undefined}
                        className={[
                            'rounded-lg border px-3 py-1.5 text-[13px] text-white/85 focus:outline-none',
                            postingHoursInvalid
                                ? 'bg-red-500/[0.06] border-red-400/[0.30] focus:border-red-400/[0.60]'
                                : 'bg-black/30 border-white/[0.06] focus:border-[#c5f04a]/[0.40]',
                        ].join(' ')}
                    />
                    <span className="text-[12px] text-white/45">→</span>
                    <input
                        type="time"
                        value={timeForInput(draft.posting_hours_end)}
                        onChange={(e) => patch({ posting_hours_end: `${e.target.value}:00` })}
                        aria-invalid={postingHoursInvalid || undefined}
                        className={[
                            'rounded-lg border px-3 py-1.5 text-[13px] text-white/85 focus:outline-none',
                            postingHoursInvalid
                                ? 'bg-red-500/[0.06] border-red-400/[0.30] focus:border-red-400/[0.60]'
                                : 'bg-black/30 border-white/[0.06] focus:border-[#c5f04a]/[0.40]',
                        ].join(' ')}
                    />
                </div>
                {postingHoursInvalid && (
                    <p className="mt-1.5 inline-flex items-center gap-1.5 text-[11.5px] text-red-300">
                        <AlertTriangle className="w-3 h-3" />
                        End time must be after start time. Fix this before saving.
                    </p>
                )}
            </SettingsRow>
        </SettingsCard>
    );
};
