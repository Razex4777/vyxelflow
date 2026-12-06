/**
 * Studio · Settings — Notifications section.
 *
 * Channels for "ready to publish" + failure alerts. The dashboard
 * Notification Bell already shows in-app rows; the email channel goes
 * through the existing Edge Function pipeline.
 *
 * Razex Xelite — render-only.
 */

import { BellRing } from 'lucide-react';
import type { StudioSettings } from '../../../../../../supabase/studio';
import { SettingsCard, SettingsRow, PillToggle } from './SettingsCard';

interface NotificationsSectionProps {
    draft: StudioSettings;
    patch: (p: Partial<StudioSettings>) => void;
}

export const NotificationsSection = ({ draft, patch }: NotificationsSectionProps) => (
    <SettingsCard
        icon={BellRing}
        title="Notifications"
        description='Where Studio reaches you when a slot needs your tap, when a publish fails, or when the planner finishes a run.'
    >
        <SettingsRow
            label="In-app notifications"
            description="Shows up in the dashboard bell. Disable for a quieter calendar surface."
        >
            <PillToggle
                checked={draft.notify_in_app}
                onChange={(next) => patch({ notify_in_app: next })}
            />
        </SettingsRow>
        <SettingsRow
            label="Email notifications"
            description="Sends a digest-style email to your account address for important Studio events."
        >
            <PillToggle
                checked={draft.notify_email}
                onChange={(next) => patch({ notify_email: next })}
            />
        </SettingsRow>
    </SettingsCard>
);
