/**
 * Director — barrel. The dashboard agent's supervising-manager surface: a
 * config tab (DirectorMode) plus the in-chat auto-run bridge (useDirectorAutoRun).
 */
export { DirectorMode } from './DirectorMode';
export { useDirector } from './useDirector';
export { useDirectorAutoRun } from './useDirectorAutoRun';
export { useDirectorAutoExport } from './useDirectorAutoExport';
export { useDirectorStatus } from './useDirectorStatus';
export type { DirectorStatus, DirectorTone } from './useDirectorStatus';
export { useDirectorReports } from './useDirectorReports';
export type { DirectorReport } from './useDirectorReports';
