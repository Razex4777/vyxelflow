/**
 * Studio · Library Header
 * ─────────────────────────────────────────────────────────────────────────
 * Title strip + two primary actions: "Scan from Facebook" (pulls recent
 * posts into the library) and "Add asset" (opens the picker modal).
 *
 * Razex Xelite — render-only. Action callbacks come from the parent.
 */

import { FolderOpen, Plus, Download, Loader2 } from 'lucide-react';
import { motion } from 'framer-motion';

interface LibraryHeaderProps {
    assetCount: number;
    onAddClick: () => void;
    onScanClick: () => void;
    isScanning: boolean;
    canScan: boolean;
}

export const LibraryHeader = ({
    assetCount,
    onAddClick,
    onScanClick,
    isScanning,
    canScan,
}: LibraryHeaderProps) => {
    return (
        <motion.div
            initial={{ opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.4 }}
            className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 mb-6 pt-6"
        >
            <div className="flex items-center gap-3">
                <div className="w-11 h-11 rounded-2xl border border-white/[0.06] bg-gradient-to-br from-[#1d1e26] to-[#0a0b0f] flex items-center justify-center">
                    <FolderOpen className="w-5 h-5 text-orange-300" strokeWidth={1.6} />
                </div>
                <div>
                    <h1 className="text-[22px] font-semibold tracking-tight text-white font-orbitron">
                        Asset Library
                    </h1>
                    <p className="text-[12.5px] text-white/55 mt-0.5">
                        {assetCount === 0
                            ? 'No assets yet — scan your page or add manually'
                            : `${assetCount} asset${assetCount === 1 ? '' : 's'} ready to use`}
                    </p>
                </div>
            </div>

            <div className="flex items-center gap-2">
                <button
                    onClick={onScanClick}
                    disabled={!canScan || isScanning}
                    className="group inline-flex items-center gap-1.5 px-3.5 py-2.5 rounded-xl border border-white/[0.10] bg-white/[0.04] hover:bg-white/[0.07] hover:border-white/[0.18] transition-all text-[12.5px] font-semibold text-white/80 disabled:opacity-50 disabled:cursor-not-allowed relative"
                >
                    {isScanning ? (
                        <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    ) : (
                        <Download className="w-3.5 h-3.5" strokeWidth={2} />
                    )}
                    {isScanning ? 'Scanning…' : 'Scan from Facebook'}
                    <span className="kb-tooltip kb-tooltip-bottom">{canScan ? 'Pull recent posts (images + captions) from your Facebook page' : 'Connect a page to enable scanning'}</span>
                </button>

                <button
                    onClick={onAddClick}
                    className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-gradient-to-r from-orange-400/[0.18] to-orange-500/[0.10] border border-orange-300/[0.25] hover:from-orange-400/[0.26] hover:to-orange-500/[0.14] hover:border-orange-300/[0.40] transition-all text-[13px] font-semibold text-orange-100 shadow-[0_8px_24px_rgba(251,146,60,0.06)]"
                >
                    <Plus className="w-4 h-4" strokeWidth={2.2} />
                    Add asset
                </button>
            </div>
        </motion.div>
    );
};
