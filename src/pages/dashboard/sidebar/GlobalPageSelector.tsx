import { ChevronDown, RefreshCw, Zap } from 'lucide-react';
import { usePage } from '../../../global/contexts/PageContext';
import { cn } from '../../../utils/cn';
import CrystalLoader from '../../../global/components/ui/CrystalLoader';

export const GlobalPageSelector = () => {
    const { pages, selectedPageId, setSelectedPageId, refreshPages, isLoading } = usePage();
    if (pages.length === 0 && !isLoading) return null;

    const selectedPage = pages.find(p => p.page_id === selectedPageId);

    return (
        <div className="flex items-center gap-2">
            <div className="relative group">
                <div className={cn(
                    "flex items-center gap-2 sm:gap-3 px-3 sm:px-4 py-2 rounded-xl border transition-all duration-300",
                    "cursor-pointer hover:scale-[1.02] active:scale-[0.98]",
                    "bg-zinc-900/50 border-white/10 text-white hover:bg-zinc-800/80 hover:border-white/20"
                )}>
                    <div className={cn(
                        "p-1 rounded-lg",
                        "bg-purple-500/20"
                    )}>
                        <Zap className={cn("w-3.5 h-3.5", "text-purple-400")} />
                    </div>

                    <div className="flex flex-col min-w-[100px] sm:min-w-[120px]">
                        <span className="text-[12px] sm:text-[13px] font-bold truncate leading-tight">
                            {selectedPage?.page_name || 'Select Page'}
                        </span>
                        {selectedPage?.page_id && (
                            <span className={cn("text-[9px] sm:text-[10px] font-medium tracking-wider", "text-zinc-500")}>
                                {selectedPage.page_id}
                            </span>
                        )}
                    </div>

                    <ChevronDown className={cn(
                        "w-3.5 sm:w-4 transition-transform duration-300 group-hover:translate-y-0.5",
                        "text-zinc-500"
                    )} />
                </div>

                <select
                    value={selectedPageId || ''}
                    onChange={(e) => setSelectedPageId(e.target.value)}
                    className="absolute inset-0 w-full h-full opacity-0 cursor-pointer z-10"
                >
                    {pages.map(page => (
                        <option key={page.page_id} value={page.page_id}>
                            {page.page_name}
                        </option>
                    ))}
                </select>
            </div>

            <button
                onClick={() => refreshPages()}
                disabled={isLoading}
                className={cn(
                    "p-2 sm:p-2.5 rounded-xl border transition-all duration-300",
                    "hover:scale-105 active:scale-95 group",
                    "bg-zinc-900/50 border-white/10 text-zinc-400 hover:text-white hover:border-white/20 hover:bg-zinc-800/80"
                )}
                title="Refresh pages"
            >
                {isLoading ? (
                    <CrystalLoader size={22} />
                ) : (
                    <RefreshCw className="w-4 h-4 transition-transform duration-500 group-hover:rotate-180" />
                )}
            </button>
        </div>
    );
};
