/**
 * Studio · Settings — Asset Library section.
 *
 * Auto-analyze, PDF text extraction, auto-scan FB page (toggle only —
 * the manual "Scan now" button lives on the Asset Library page itself
 * because it's a one-off action, not a setting).
 *
 * Razex Xelite — render-only.
 */

import { FolderArchive } from 'lucide-react';
import type { StudioSettings } from '../../../../../../supabase/studio';
import { SettingsCard, SettingsRow, PillToggle } from './SettingsCard';

interface LibrarySectionProps {
    draft: StudioSettings;
    patch: (p: Partial<StudioSettings>) => void;
}

export const LibrarySection = ({ draft, patch }: LibrarySectionProps) => (
    <SettingsCard
        icon={FolderArchive}
        title="Asset Library"
        description="How Studio behaves when you upload new assets and how it warns you about storage usage."
    >
        <SettingsRow
            label="Auto-analyze on upload"
            description="When a new image or video is added, Vision suggests tags, topic, tone — all editable."
        >
            <PillToggle
                checked={draft.auto_analyze_on_upload}
                onChange={(next) => patch({ auto_analyze_on_upload: next })}
            />
        </SettingsRow>
        <SettingsRow
            label="Extract text from PDFs"
            description="Pulls the text of uploaded PDFs so the planner can quote your brochures, price lists, FAQs in captions."
        >
            <PillToggle
                checked={draft.auto_extract_text_from_pdfs}
                onChange={(next) => patch({ auto_extract_text_from_pdfs: next })}
            />
        </SettingsRow>
        <SettingsRow
            label="Auto-scan your Facebook page"
            description="When on, Studio periodically pulls new posts from your page into the library so the AI planner always has fresh material. Run a manual scan anytime from the Asset Library page (Scan from Facebook button)."
        >
            <PillToggle
                checked={draft.auto_scan_fb_posts}
                onChange={(next) => patch({ auto_scan_fb_posts: next })}
            />
        </SettingsRow>
        <SettingsRow
            label="Storage warning threshold"
            description="We notify you when your storage usage crosses this percentage of the plan limit."
        >
            <div className="flex items-center gap-2">
                <input
                    type="number"
                    min={50}
                    max={99}
                    step={1}
                    value={draft.storage_warning_threshold_pct}
                    onChange={(e) => {
                        const n = parseInt(e.target.value, 10);
                        if (Number.isFinite(n)) {
                            patch({
                                storage_warning_threshold_pct: Math.max(50, Math.min(99, n)),
                            });
                        }
                    }}
                    className="w-16 rounded-lg bg-black/30 border border-white/[0.06] px-2 py-1.5 text-[13px] text-white/85 text-center tabular-nums focus:outline-none focus:border-[#c5f04a]/[0.40]"
                />
                <span className="text-[12px] text-white/50">%</span>
            </div>
        </SettingsRow>
    </SettingsCard>
);
