/**
 * Studio · Settings — AI Planner section.
 *
 * Just the planner aggressiveness for now. Phase 5 will land additional
 * "smart features" sliders here (best-time forecast, audience cluster
 * targeting, etc.).
 *
 * Razex Xelite — render-only.
 */

import { Brain, Leaf, Activity, Flame } from 'lucide-react';
import type { StudioSettings } from '../../../../../../supabase/studio';
import { SettingsCard, SettingsRow, Segmented } from './SettingsCard';

interface AISectionProps {
    draft: StudioSettings;
    patch: (p: Partial<StudioSettings>) => void;
}

export const AISection = ({ draft, patch }: AISectionProps) => (
    <SettingsCard
        icon={Brain}
        title="AI Planner"
        description="How busy should the AI fill the calendar when you tap Generate Plan."
    >
        <SettingsRow
            stacked
            label="Planner aggressiveness"
            description="Conservative leans on best hours only, balanced hits a steady rhythm, aggressive fills every active day to your max."
        >
            <Segmented
                value={draft.ai_planner_mode}
                onChange={(v) => patch({ ai_planner_mode: v })}
                options={[
                    { value: 'conservative', label: 'Conservative', icon: Leaf, sub: '12-16 / month' },
                    { value: 'balanced', label: 'Balanced', icon: Activity, sub: '20-26 / month' },
                    { value: 'aggressive', label: 'Aggressive', icon: Flame, sub: 'Full calendar' },
                ]}
            />
        </SettingsRow>
    </SettingsCard>
);
