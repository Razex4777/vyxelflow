# Studio Background Tasks

Background tasks that power Studio Mode's content engine. Each task is a
small Vercel-side function that calls Gemini and writes results back to
Supabase.

> **Phase 0** — only stubs exist. Phase 1+ implements them in order.

## Tasks

| Task | Trigger | Purpose |
|---|---|---|
| `asset-analyzer/` | After R2 upload | Vision-describe the asset, suggest tags + topic + tone |
| `caption-generator/` | When a slot needs a caption | Generate a caption based on asset + niche + tone |
| `asset-suggester/` | When a slot has no asset | Pick the best asset from the Library for a slot |
| `monthly-planner/` | "Generate Plan" button | The big one — fills a whole month from insights + library + niche |
| `hashtag-suggester/` | After caption-generator | Suggest hashtags for the post |
| `document-extractor/` | After PDF upload | Extract text + summary from a document |
| `insights-refresher/` | Cron every 6h | Refresh `studio_insights_cache` from FB Graph |

## Pattern

Each task is a single `index.ts` file that exports an async function:

```ts
export async function runAssetAnalyzer(input: AssetAnalyzerInput): Promise<AssetAnalyzerResult>;
```

The function:
1. Calls Gemini (Flash Lite for fast tasks, Flash for quality)
2. Parses the structured response
3. Updates the relevant Supabase row
4. Returns the result for the caller to log/notify

Tasks **do not** publish to Facebook — that's the job of `/api/studio/publish`.

## Why a separate folder?

The existing `background-tasks/` folder is shared across the whole product
(sentiment, transcription, comment-toxicity, etc.). Studio's bursty,
content-shaped tasks are conceptually different — they're triggered by
user actions in Studio, not by inbound webhooks. Keeping them in
`background-tasks/studio/` makes ownership obvious and lets us evolve
their patterns independently.

## Razex Xelite — pattern is "one file, one task". Don't over-engineer.
