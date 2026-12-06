/**
 * Tools Section — Minimal Shadcn-inspired Design
 * Clean, responsive, paginated MCP provider management.
 *
 * Razex Xelite — the previous Approvals tab was removed in favor of
 * inline actions (Approve / Reject) directly inside the notification
 * bell. The tools page is now exclusively about provider configuration.
 */

import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { AlertCircle } from 'lucide-react';
import { NoPagesState } from '../ai-settings/components/NoPagesState';
import { usePage } from '../../../../global/contexts/PageContext';
import CrystalLoader from '../../../../global/components/ui/CrystalLoader';
import { ToolsGrid } from './components/ToolsGrid';
import { ToolsHeader } from './components/ToolsHeader';
import { ToolsFilters } from './components/ToolsFilters';
import { ToolsPagination } from './components/ToolsPagination';
import { useToolsData } from './hooks/useToolsData';
import { getProviderToolCount } from './hooks/useEdgeMcpTools';
import type { StatusFilter, SortBy } from './types';

const ITEMS_PER_PAGE = 12;

const ToolsLayout = () => {
    const { pages, selectedPageId, isLoading: pagesLoading } = usePage();
    const navigate = useNavigate();

    const [search, setSearch] = useState('');
    const [statusFilter, setStatusFilter] = useState<StatusFilter>('all');
    const [sortBy, setSortBy] = useState<SortBy>('name');
    const [currentPage, setCurrentPage] = useState(1);
    const [direction, setDirection] = useState(1);

    const {
        providers,
        userConfig,
        isLoading,
        error,
    } = useToolsData(selectedPageId);

    // Gate: require at least one connected Facebook Page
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

    // Filter and sort providers
    const filteredProviders = providers
        .filter(p => {
            if (search && !p.display_name.toLowerCase().includes(search.toLowerCase())) {
                return false;
            }

            const isEnabled = userConfig?.active_mcp?.some(m => m.mcp_id === p.id && m.enabled) ?? false;
            if (statusFilter === 'enabled' && !isEnabled) return false;
            if (statusFilter === 'disabled' && isEnabled) return false;

            return true;
        })
        .sort((a, b) => {
            if (sortBy === 'name') return a.display_name.localeCompare(b.display_name);
            if (sortBy === 'status') {
                const aEnabled = userConfig?.active_mcp?.some(m => m.mcp_id === a.id && m.enabled) ?? false;
                const bEnabled = userConfig?.active_mcp?.some(m => m.mcp_id === b.id && m.enabled) ?? false;
                return bEnabled === aEnabled ? 0 : bEnabled ? -1 : 1;
            }
            if (sortBy === 'tools') {
                const aTools = getProviderToolCount(a);
                const bTools = getProviderToolCount(b);
                return bTools - aTools;
            }
            return 0;
        });

    // Pagination
    const totalPages = Math.ceil(filteredProviders.length / ITEMS_PER_PAGE);
    const startIndex = (currentPage - 1) * ITEMS_PER_PAGE;
    const paginatedProviders = filteredProviders.slice(startIndex, startIndex + ITEMS_PER_PAGE);

    // Reset to page 1 when filters change
    const handleSearchChange = (value: string) => {
        setSearch(value);
        setCurrentPage(1);
        setDirection(1);
    };

    const handleStatusChange = (value: StatusFilter) => {
        setStatusFilter(value);
        setCurrentPage(1);
        setDirection(1);
    };

    const handleSortChange = (value: SortBy) => {
        setSortBy(value);
        setCurrentPage(1);
        setDirection(1);
    };

    const handlePageChange = (page: number, dir: number) => {
        setCurrentPage(page);
        setDirection(dir);
    };

    const enabledCount = providers.filter(p =>
        userConfig?.active_mcp?.some(m => m.mcp_id === p.id && m.enabled)
    ).length;

    return (
        <div className="w-full pb-32 px-4 sm:px-6 lg:px-8" dir="ltr">
            <div className="max-w-[1400px] mx-auto">

                <ToolsHeader
                    totalProviders={providers.length}
                    enabledProviders={enabledCount}
                />

                {error && (
                    <div className="flex items-center gap-2 text-xs text-red-400 mb-6 px-3 py-2.5 rounded-xl border border-red-400/20 bg-red-400/5">
                        <AlertCircle className="w-4 h-4 flex-shrink-0" />
                        {error}
                    </div>
                )}

                {isLoading ? (
                    <div className="flex items-center justify-center py-24">
                        <CrystalLoader size={80} />
                    </div>
                ) : (
                    <>
                        <ToolsFilters
                            searchQuery={search}
                            onSearchChange={handleSearchChange}
                            statusFilter={statusFilter}
                            onStatusFilterChange={handleStatusChange}
                            sortBy={sortBy}
                            onSortByChange={handleSortChange}
                        />

                        <ToolsGrid
                            providers={paginatedProviders}
                            userConfig={userConfig}
                            onClickProvider={(p) => navigate(`/dashboard/tools/${p.tool_name}`)}
                            pageKey={`tools-page-${currentPage}-${statusFilter}-${search}`}
                            direction={direction}
                        />

                        {totalPages > 1 && (
                            <ToolsPagination
                                currentPage={currentPage}
                                totalPages={totalPages}
                                onPageChange={handlePageChange}
                            />
                        )}
                    </>
                )}
            </div>
        </div>
    );
};

export default ToolsLayout;
