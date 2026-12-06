/**
 * Studio · Background Tasks barrel
 * ─────────────────────────────────────────────────────────────────────────
 * Single import point for every Studio background task. Endpoints in
 * `api/studio/*` import from here so we can rearrange internals without
 * breaking call sites.
 *
 * Razex Xelite — keep this thin. New tasks add a single export line.
 */

export { runAssetAnalyzer }      from './asset-analyzer/index.js';
export { runCaptionGenerator }   from './caption-generator/index.js';
export { runAssetSuggester }     from './asset-suggester/index.js';
export { runMonthlyPlanner }     from './monthly-planner/index.js';
export { runHashtagSuggester }   from './hashtag-suggester/index.js';
export { runDocumentExtractor }  from './document-extractor/index.js';
export { runInsightsRefresher }  from './insights-refresher/index.js';
export { runLinkAnalyzer }       from './link-analyzer/index.js';
export { runPostComposer }       from './post-composer/index.js';
