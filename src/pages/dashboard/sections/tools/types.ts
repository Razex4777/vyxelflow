/**
 * Tools Section Types
 */

export type StatusFilter = 'all' | 'enabled' | 'disabled';
export type SortBy = 'name' | 'status' | 'tools';

export interface ToolsFiltersState {
    search: string;
    statusFilter: StatusFilter;
    sortBy: SortBy;
}
