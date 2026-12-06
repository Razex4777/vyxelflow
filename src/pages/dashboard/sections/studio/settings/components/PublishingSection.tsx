/**
 * Studio · Settings — Publishing section.
 *
 * Defines the *default* behavior when a new slot is created. Each slot can
 * still override these in the slot editor.
 *
 * Razex Xelite — render-only.
 */

import { Send, Type, Image as ImageIcon, Layers, Hand, Bot, Wand2 } from 'lucide-react';
import {
    STUDIO_CONTENT_TYPES,
    type StudioContentType,
    type StudioSettings,
} from '../../../../../../supabase/studio';
import { SettingsCard, SettingsRow, PillToggle, Segmented } from './SettingsCard';

interface PublishingSectionProps {
    draft: StudioSettings;
    patch: (p: Partial<StudioSettings>) => void;
    toggleContentType: (type: StudioContentType) => void;
}

const TYPE_ICONS: Record<StudioContentType, typeof Type> = {
    text: Type,
    photo: ImageIcon,
    carousel: Layers,
    story: Layers,
};

export const PublishingSection = ({
    draft,
    patch,
    toggleContentType,
}: PublishingSectionProps) => {
    const enabled = new Set<string>(draft.enabled_content_types);

    return (
        <SettingsCard
            icon={Send}
            title="Publishing"
            description="Default behavior for new slots and which formats Studio is allowed to ship."
        >
            {/* Default scheduling mode */}
            <SettingsRow
                stacked
                label="Default scheduling mode"
                description="What new slots default to. The slot editor still lets you switch per slot."
            >
                <Segmented
                    value={draft.default_scheduling_mode}
                    onChange={(v) => patch({ default_scheduling_mode: v })}
                    options={[
                        { value: 'manual', label: 'Manual', icon: Hand, sub: 'You tap publish' },
                        { value: 'ai', label: 'Auto', icon: Bot, sub: 'Posts itself' },
                        { value: 'hybrid', label: 'Smart', icon: Wand2, sub: 'AI gates timing' },
                    ]}
                />
            </SettingsRow>

            {/* Approval gate */}
            <SettingsRow
                label="Require approval before publish"
                description="Even auto slots wait for your tap unless you flip this off. Strongly recommended while you're getting started."
            >
                <PillToggle
                    checked={draft.approval_required_before_publish}
                    onChange={(next) => patch({ approval_required_before_publish: next })}
                />
            </SettingsRow>

            {/* Smart skip */}
            <SettingsRow
                comingSoon
                label="Smart skip on weak windows"
                description="Lets AI postpone a slot when right-now looks like a low-engagement window for your audience."
            >
                <PillToggle
                    checked={draft.smart_skip_enabled}
                    disabled
                    onChange={(next) => patch({ smart_skip_enabled: next })}
                />
            </SettingsRow>

            {/* Auto-pause */}
            <SettingsRow
                comingSoon
                label="Auto-pause on bad performance"
                description="Pause the AI planner if 3 posts in a row underperform — gives you time to investigate before more go out."
            >
                <PillToggle
                    checked={draft.auto_pause_on_bad_performance}
                    disabled
                    onChange={(next) => patch({ auto_pause_on_bad_performance: next })}
                />
            </SettingsRow>

            {/* Enabled content types */}
            <SettingsRow
                stacked
                label="Allowed content types"
                description="The AI planner only generates these formats. Disable a type to keep it off the calendar entirely."
            >
                <div className="flex flex-wrap gap-1.5">
                    {STUDIO_CONTENT_TYPES.map((t) => {
                        const Icon = TYPE_ICONS[t] ?? Type;
                        const active = enabled.has(t);
                        const isLastEnabled = enabled.size === 1 && active;
                        return (
                            <button
                                key={t}
                                type="button"
                                disabled={isLastEnabled}
                                onClick={() => toggleContentType(t)}
                                className={[
                                    'group relative inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-[11.5px] font-semibold border transition-colors capitalize',
                                    active
                                        ? 'bg-[#c5f04a] text-black border-[#c5f04a]'
                                        : 'bg-white/[0.03] text-white/60 border-white/[0.08] hover:text-white hover:border-white/[0.16]',
                                    isLastEnabled ? 'cursor-not-allowed opacity-90' : 'cursor-pointer',
                                ].join(' ')}
                            >
                                <Icon className="w-3.5 h-3.5" strokeWidth={1.8} />
                                {t}
                                <span className="kb-tooltip kb-tooltip-bottom">{isLastEnabled ? "At least one content type must stay enabled" : (active ? 'Disable' : 'Enable')}</span>
                            </button>
                        );
                    })}
                </div>
            </SettingsRow>
        </SettingsCard>
    );
};
