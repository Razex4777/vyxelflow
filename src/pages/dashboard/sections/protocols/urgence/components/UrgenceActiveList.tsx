import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { AlertCircle, User, Clock, CheckCircle2, MessageSquare, CheckCheck, Loader2 } from 'lucide-react';
import { usePage } from '@/global/contexts/PageContext';
import { protocolsService } from '@/supabase/protocols';
import { useToast } from '@/global/contexts/ToastContext';
import type { UrgenceConfig } from '@/supabase/types/protocols.types';

interface UrgenceActiveListProps {
    activeHandovers: Record<string, { reason: string; timestamp: string }>;
    onResolved: () => void;
}

export const UrgenceActiveList = ({ activeHandovers, onResolved }: UrgenceActiveListProps) => {
    const { selectedPageId } = usePage();
    const navigate = useNavigate();
    const toast = useToast();
    const [isResolving, setIsResolving] = useState(false);
    const handoverCount = Object.keys(activeHandovers).length;

    const handleResolveAll = async () => {
        if (!selectedPageId || handoverCount === 0 || isResolving) return;
        setIsResolving(true);
        try {
            const data = await protocolsService.getProtocolsByPage(selectedPageId);
            if (!data?.urgence) return;

            const currentUrgence = data.urgence as UrgenceConfig;
            const now = new Date().toISOString();

            // Mark all active handovers as resolved in history
            const psids = Object.keys(currentUrgence.active_handovers || {});
            const history = [...(currentUrgence.history || [])];
            for (const psid of psids) {
                const latestEntryIndex = [...history].reverse().findIndex(h => h.psid === psid && !h.resolved_at);
                if (latestEntryIndex !== -1) {
                    const actualIndex = history.length - 1 - latestEntryIndex;
                    history[actualIndex] = { ...history[actualIndex], resolved_at: now };
                }
            }

            await protocolsService.upsertProtocols({
                page_id: selectedPageId,
                user_id: data.user_id,
                urgence: { ...currentUrgence, active_handovers: {}, history },
            });
            toast.success(`Resolved ${psids.length} handover${psids.length > 1 ? 's' : ''}`);
            onResolved();
        } catch (err) {
            console.error('Error resolving all handovers:', err);
            toast.error('Failed to resolve all handovers');
        } finally {
            setIsResolving(false);
        }
    };

    const handleResolve = async (psid: string) => {
        if (!selectedPageId) return;
        try {
            const data = await protocolsService.getProtocolsByPage(selectedPageId);
            if (!data?.urgence) return;

            const currentUrgence = data.urgence as UrgenceConfig;
            const updatedHandovers = { ...currentUrgence.active_handovers };
            delete updatedHandovers[psid];

            // Set resolved_at in history
            const history = [...(currentUrgence.history || [])];
            const latestEntryIndex = [...history].reverse().findIndex(h => h.psid === psid && !h.resolved_at);
            if (latestEntryIndex !== -1) {
                const actualIndex = history.length - 1 - latestEntryIndex;
                history[actualIndex] = { ...history[actualIndex], resolved_at: new Date().toISOString() };
            }

            await protocolsService.upsertProtocols({
                page_id: selectedPageId,
                user_id: data.user_id,
                urgence: {
                    ...currentUrgence,
                    active_handovers: updatedHandovers,
                    history
                }
            });
            onResolved();
        } catch (err) {
            console.error('Error resolving handover:', err);
        }
    };

    if (handoverCount === 0) {
        return (
            <div className="p-8 rounded-xl border bg-white/[0.02] border-white/[0.06] text-center">
                <CheckCircle2 className="w-10 h-10 text-emerald-500/30 mx-auto mb-3" />
                <h4 className="text-sm font-semibold text-neutral-300 tracking-tight">No Active Alerts</h4>
                <p className="text-xs text-neutral-600 mt-1">All customers are currently handled by the AI.</p>
            </div>
        );
    }

    return (
        <div className="space-y-4">
            <div className="flex items-center justify-between mb-2">
                <h3 className="text-sm font-semibold text-neutral-100 tracking-tight flex items-center gap-2 font-orbitron">
                    <AlertCircle className="w-4 h-4 text-neutral-300" />
                    Active Handover Requests ({handoverCount})
                </h3>
                {handoverCount >= 2 && (
                    <button
                        onClick={handleResolveAll}
                        disabled={isResolving}
                        className={`h-8 px-3 rounded-lg border text-[10px] font-semibold uppercase tracking-wider flex items-center gap-1.5 transition-all ${
                            isResolving
                                ? 'bg-white/[0.02] border-white/[0.04] text-neutral-600 cursor-not-allowed'
                                : 'bg-white/[0.04] border-white/[0.06] text-neutral-300 hover:bg-white/[0.08]'
                        }`}
                    >
                        {isResolving ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <CheckCheck className="w-3.5 h-3.5" />}
                        Resolve All
                    </button>
                )}
            </div>

            <div className="grid grid-cols-1 gap-3">
                {Object.entries(activeHandovers).map(([psid, info]) => (
                    <div
                        key={psid}
                        className="group p-4 rounded-xl border bg-white/[0.02] border-white/[0.06] hover:bg-white/[0.04] hover:border-white/[0.10] transition-all duration-200"
                    >
                        <div className="flex items-center justify-between gap-4">
                            <div className="flex items-center gap-4">
                                <div className="w-10 h-10 rounded-lg bg-white/[0.04] border border-white/[0.06] flex items-center justify-center">
                                    <User className="w-5 h-5 text-neutral-400" />
                                </div>
                                <div>
                                    <div className="flex items-center gap-2 mb-1">
                                        <h4 className="text-sm font-semibold text-neutral-100">User_{psid.slice(-6)}</h4>
                                        <span className="px-2 py-0.5 rounded-md bg-emerald-500/10 border border-emerald-500/20 text-[10px] font-semibold text-emerald-400 uppercase tracking-wider">
                                            Active
                                        </span>
                                    </div>
                                    <p className="text-xs text-neutral-500 line-clamp-1">"{info.reason}"</p>
                                    <div className="flex items-center gap-3 mt-2">
                                        <div className="flex items-center gap-1.5 text-[10px] text-neutral-600 font-medium uppercase tracking-wider">
                                            <Clock className="w-3 h-3" />
                                            {new Date(info.timestamp).toLocaleTimeString()}
                                        </div>
                                    </div>
                                </div>
                            </div>

                            <div className="flex items-center gap-2">
                                <button
                                    onClick={() => navigate(`/dashboard/insights/facebook/inbox/${encodeURIComponent(psid)}`)}
                                    className="h-9 px-4 rounded-lg bg-white/[0.04] border border-white/[0.06] text-neutral-300 text-[10px] font-semibold uppercase tracking-wider flex items-center gap-2 hover:bg-white/[0.08] transition-all"
                                    title="Open conversation"
                                >
                                    <MessageSquare className="w-3.5 h-3.5" />
                                    Open
                                </button>
                                <button
                                    onClick={() => handleResolve(psid)}
                                    className="h-9 px-4 rounded-lg bg-emerald-600 text-white text-[10px] font-semibold uppercase tracking-wider hover:bg-emerald-500 transition-all"
                                >
                                    Resolve
                                </button>
                            </div>
                        </div>
                    </div>
                ))}
            </div>
        </div>
    );
};
