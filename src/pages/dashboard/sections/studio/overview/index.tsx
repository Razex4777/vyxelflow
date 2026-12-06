/**
 * Studio · Overview — creator analytics dashboard.
 * ─────────────────────────────────────────────────────────────────────────
 * Displays content-side metrics that complement the business-side
 * Insights page already in the Core mode sidebar:
 *   - 28-day reach + delta
 *   - followers gained / lost
 *   - top performing post (by engagement)
 *   - best hours to post (heatmap)
 *   - AI-generated narrative ("your educational content gets 3× engagement")
 *
 * Razex Xelite — Phase 5 lights this up. For now, a polished placeholder.
 */

import { BarChart3 } from 'lucide-react';
import StudioPagePlaceholder from '../components/StudioPagePlaceholder';

const StudioOverview = () => {
    return (
        <StudioPagePlaceholder
            icon={BarChart3}
            title="Studio Overview"
            subtitle="Creator-focused analytics for your Facebook page"
            description="Your content's pulse at a glance. Reach, follower velocity, top posts, peak hours — all narrated by AI so you know what's working without staring at charts. This is different from Core › Insights › Facebook (which tracks business signals like leads and conversations); Overview is purely about content performance."
            statusLabel="Phase 5 · Planned"
            statusTone="planned"
            features={[
                {
                    label: 'Reach & follower trend (28d)',
                    detail: 'Pulled from Facebook Page Insights and cached every 6 hours.',
                },
                {
                    label: 'Top-performing posts ranking',
                    detail: 'Sorted by engagement rate, not raw reach — filters out paid lift.',
                },
                {
                    label: 'Best-time-to-post heatmap',
                    detail: 'Day × hour grid showing when your audience is most active.',
                },
                {
                    label: 'AI narrative insight',
                    detail: 'A single sentence per week: "your educational reels are outperforming photos by 2.4×".',
                },
                {
                    label: 'Engagement window indicator',
                    detail: 'Live signal that tells you if right now is a good time to post.',
                },
            ]}
        />
    );
};

export default StudioOverview;
