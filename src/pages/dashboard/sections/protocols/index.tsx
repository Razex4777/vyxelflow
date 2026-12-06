/**
 * Protocols Hub — Full-Width Routed Layout
 * ─────────────────────────────────────────────────────────────────────────
 * The global sidebar (Protocols mode) drives navigation between protocols,
 * so the hub itself no longer renders an inner protocol sidebar. Each
 * protocol owns the entire content area and reads its tab (overview /
 * settings) from the URL via `useTabFromRoute`.
 *
 *   /dashboard/protocols                      → overview grid (cards)
 *   /dashboard/protocols/<name>               → protocol overview
 *   /dashboard/protocols/<name>/settings      → protocol settings
 *
 * Razex Xelite — keep this file thin. All routing logic is URL-driven, all
 * tab state lives in the URL.
 */

import { useMemo } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { NoPagesState } from '../ai-settings/components/NoPagesState';
import CrystalLoader from '../../../../global/components/ui/CrystalLoader';
import UrgenceProtocol from './urgence';
import AntiSpamProtocol from './anti-spam';
import EngagementProtocol from './engagement';
import VoiceProtocol from './voice';
import AnticipatorySoulProtocol from './anticipatory-soul';
import CommentBridgeProtocol from './comment-bridge';
import CommentModerationProtocol from './comment-moderation';
import { useProtocolsLogic } from './hooks/useProtocolsLogic';
import { ProtocolOverviewPane } from './components/ProtocolOverviewPane';
import { useNavigate } from 'react-router-dom';

const ProtocolsHub = () => {
    const navigate = useNavigate();

    const {
        pages,
        pagesLoading,
        isUrgenceView,
        isAntiSpamView,
        isEngagementView,
        isVoiceView,
        isAnticipatorySoulView,
        isCommentBridgeView,
        isCommentModerationView,
        loading,
        urgenceConfig,
        antiSpamConfig,
        engagementConfig,
        voiceConfig,
        soulConfig,
        commentBridgeConfig,
        commentModerationConfig,
        updateUrgence,
        updateAntiSpam,
        updateEngagement,
        updateVoice,
        updateAnticipatorySoul,
        updateCommentBridge,
        updateCommentModeration,
        enabledCount,
        totalCount,
    } = useProtocolsLogic();

    /* ── Resolve the active protocol from the URL ── */
    const resolvedKey = useMemo(() => {
        if (isUrgenceView) return 'urgence';
        if (isAntiSpamView) return 'anti-spam';
        if (isEngagementView) return 'engagement';
        if (isVoiceView) return 'voice';
        if (isAnticipatorySoulView) return 'anticipatory-soul';
        if (isCommentBridgeView) return 'comment-bridge';
        if (isCommentModerationView) return 'comment-moderation';
        return null;
    }, [isUrgenceView, isAntiSpamView, isEngagementView, isVoiceView, isAnticipatorySoulView, isCommentBridgeView, isCommentModerationView]);

    /* ── Hub overview enabled-map (only used on the index card grid) ── */
    const enabledMap: Record<string, boolean> = useMemo(() => ({
        'urgence': urgenceConfig.enabled,
        'anti-spam': antiSpamConfig.enabled,
        'engagement': engagementConfig.enabled,
        'voice': voiceConfig.enabled,
        'anticipatory-soul': soulConfig.enabled,
        'comment-bridge': commentBridgeConfig.enabled,
        'comment-moderation': commentModerationConfig.enabled,
    }), [urgenceConfig, antiSpamConfig, engagementConfig, voiceConfig, soulConfig, commentBridgeConfig, commentModerationConfig]);

    /* ── Card grid → individual protocol routes ── */
    const handleSelectFromGrid = (key: string) => {
        navigate(`/dashboard/protocols/${key}`);
    };

    /* ── Early returns ── */
    if (pagesLoading && pages.length === 0) {
        return (
            <div className="flex items-center justify-center min-h-[400px]">
                <CrystalLoader size={100} />
            </div>
        );
    }

    if (pages.length === 0) {
        return (
            <div className="flex-1 flex flex-col h-full min-h-[calc(100vh-120px)] w-full max-w-5xl mx-auto pt-6 px-4 pb-8">
                <NoPagesState />
            </div>
        );
    }

    /* ── Render the active protocol or the overview grid ── */
    const renderContent = () => {
        switch (resolvedKey) {
            case 'urgence':
                return <UrgenceProtocol config={urgenceConfig} onUpdate={updateUrgence} />;
            case 'anti-spam':
                return <AntiSpamProtocol config={antiSpamConfig} onUpdate={updateAntiSpam} />;
            case 'engagement':
                return <EngagementProtocol config={engagementConfig} onUpdate={updateEngagement} />;
            case 'voice':
                return <VoiceProtocol config={voiceConfig} onUpdate={updateVoice} />;
            case 'anticipatory-soul':
                return <AnticipatorySoulProtocol config={soulConfig} onUpdate={updateAnticipatorySoul} />;
            case 'comment-bridge':
                return <CommentBridgeProtocol config={commentBridgeConfig} onUpdate={updateCommentBridge} />;
            case 'comment-moderation':
                return <CommentModerationProtocol config={commentModerationConfig} onUpdate={updateCommentModeration} />;
            default:
                return (
                    <ProtocolOverviewPane
                        enabledMap={enabledMap}
                        enabledCount={enabledCount}
                        totalCount={totalCount}
                        onSelectProtocol={handleSelectFromGrid}
                    />
                );
        }
    };

    return (
        <div className="flex flex-col flex-1 w-full" dir="ltr">
            <div className="flex flex-col flex-1 w-full max-w-[1600px] mx-auto">
                {loading ? (
                    <div className="flex flex-col items-center justify-center p-8 sm:p-20 space-y-4 min-h-[50vh]">
                        <CrystalLoader size={100} />
                        <p className="text-sm text-zinc-500 font-medium tracking-wide">Loading Protocols...</p>
                    </div>
                ) : (
                    <div className="flex-1 min-w-0 w-full overflow-y-auto scrollbar-custom">
                        <AnimatePresence mode="wait">
                            <motion.div
                                key={resolvedKey ?? 'overview'}
                                initial={{ opacity: 0, scale: 0.98, y: 5 }}
                                animate={{ opacity: 1, scale: 1, y: 0 }}
                                exit={{ opacity: 0, scale: 0.98, y: -5 }}
                                transition={{ duration: 0.2, ease: 'easeOut' }}
                                className="p-4 sm:p-6 lg:p-8 min-h-full"
                            >
                                {renderContent()}
                            </motion.div>
                        </AnimatePresence>
                    </div>
                )}
            </div>
        </div>
    );
};

export default ProtocolsHub;
