/**
 * Studio · Publish · Orchestrator
 * ─────────────────────────────────────────────────────────────────────────
 * Phase 3 v1: take a calendar slot id, resolve everything we need, hand it
 * to the right Graph publisher, and update the slot + write a publish log
 * + fire a notification.
 *
 * Two entry points:
 *   - runPublishForSlot({ slotId, mode })         → does the actual work
 *   - publishWithIdempotency({ slotId, mode })    → claim + lock guard so
 *                                                    Graph can't post twice
 *
 * `mode = 'auto'`     → publishes when the slot's `auto_publish=true`,
 *                        otherwise flips to `awaiting_user` and notifies.
 *        = 'manual'    → user clicked "Publish now"; ignore auto_publish.
 *
 * Razex Xelite — orchestration only. Each helper file does one thing.
 */

import type { SupabaseClient } from '@supabase/supabase-js';
import { createClient } from '@supabase/supabase-js';
import { resolveSlotAssets, markAssetsUsed, type ResolvedAsset } from './asset-resolver.js';
import {
    publishText,
    publishPhoto,
    publishCarousel,
    publishPhotoStory,
    type PublishResult,
} from './fb-graph.js';
import { loadStudioSettings } from '../settings-loader.js';
import { maybeMintWithComposer, shouldInvokeComposer } from './composer-bridge.js';

export type PublishMode = 'auto' | 'manual';
export type ContentType = 'text' | 'photo' | 'carousel' | 'story';

export interface RunPublishInput {
    slotId: string;
    mode: PublishMode;
}

export interface RunPublishOutput {
    ok: boolean;
    status: 'published' | 'awaiting_user' | 'failed' | 'skipped';
    slotId: string;
    fbPostId?: string;
    error?: string;
}

// ─── Supabase service client ──────────────────────────────────────────
function service(): SupabaseClient {
    const url = process.env.SUPABASE_URL || process.env.VITE_SUPABASE_URL || '';
    const key = process.env.SUPABASE_SERVICE_ROLE_KEY || '';
    return createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } });
}

// ─── Slot row shape we work with ──────────────────────────────────────
interface SlotRow {
    id: string;
    page_id: string;
    user_id: string;
    content_type: ContentType;
    status: string;
    caption: string | null;
    hashtags: string[] | null;
    asset_ids: string[] | null;
    auto_publish: boolean | null;
    publish_mode: 'auto' | 'manual' | 'smart' | null;
    scheduled_at: string;
}

interface PageRow {
    page_id: string;
    page_name: string | null;
    access_token: string;
}

// ─── Status transitions ───────────────────────────────────────────────
async function setStatus(
    supabase: SupabaseClient,
    slotId: string,
    patch: Record<string, unknown>,
): Promise<void> {
    // Razex Xelite — used to fire-and-forget, so a silent failure on the
    // status flip would leave the slot stuck in 'publishing' forever and
    // a future cron tick couldn't pick it up. Surface the error so the
    // caller can react (publish path catches & writes a publish_log).
    const { error } = await supabase
        .from('studio_calendar_slots')
        .update({ ...patch, updated_at: new Date().toISOString() })
        .eq('id', slotId);
    if (error) {
        console.error('[publish/setStatus] update failed', { slotId, patch, message: error.message });
        throw new Error(`failed to update slot ${slotId}: ${error.message}`);
    }
}

async function writePublishLog(
    supabase: SupabaseClient,
    args: {
        pageId: string;
        slotId: string;
        outcome: 'success' | 'failure' | 'skipped';
        fbPostId?: string;
        errorCode?: string;
        errorMessage?: string;
        graphResponse?: unknown;
        durationMs: number;
    },
): Promise<void> {
    await supabase.from('studio_publish_logs').insert({
        page_id: args.pageId,
        slot_id: args.slotId,
        outcome: args.outcome,
        fb_post_id: args.fbPostId ?? null,
        error_code: args.errorCode ?? null,
        error_message: args.errorMessage ?? null,
        graph_response: args.graphResponse ?? null,
        duration_ms: args.durationMs,
    });
}

// ─── Notifications (lightweight inline insert) ────────────────────────
//
// We don't go through the registry-backed dispatcher here because that
// would force us to register 3 new types just for the publish surface.
// Direct insert keeps the publish path independent of the messenger
// notification pipeline. The frontend NotificationBell already lists ANY
// row in the table.
//
// Razex Xelite — gated by the page's `notify_in_app` / `notify_email`
// flags. Email path is currently a no-op (email pipeline lives in the
// messenger dispatcher and isn't wired to studio events yet). When false
// for both, we still log the studio_publish_log — only the user-facing
// notification is suppressed.
async function notifyUser(
    supabase: SupabaseClient,
    args: {
        userId: string;
        pageId: string;
        type: 'studio_post_published' | 'studio_post_awaiting_user' | 'studio_post_failed';
        title: string;
        body: string;
        severity: 'info' | 'medium' | 'high';
        actionData: Record<string, unknown>;
        notifyInApp: boolean;
        notifyEmail: boolean;
    },
): Promise<void> {
    if (!args.notifyInApp && !args.notifyEmail) return;
    if (!args.notifyInApp) {
        // In-app off, email-only path is not yet wired — log and return.
        console.log('[publish/notify] notify_in_app=off; email-only is not wired yet');
        return;
    }
    try {
        await supabase.from('notifications').insert({
            user_id: args.userId,
            page_id: args.pageId,
            type: args.type,
            category: 'system',
            severity: args.severity,
            title: args.title,
            body: args.body,
            action_url: '/dashboard/studio/calendar',
            action_data: args.actionData,
        });
    } catch (err) {
        // Notifications are best-effort — never let them fail the publish.
        console.warn('[publish/orchestrator] notify failed', err instanceof Error ? err.message : err);
    }
}

// ─── Asset gating ─────────────────────────────────────────────────────
function imageUrlsFromAssets(assets: ResolvedAsset[]): string[] {
    return assets.filter((a) => a.type === 'image' && a.publicUrl).map((a) => a.publicUrl as string);
}

// ─── Core publisher per content_type ──────────────────────────────────
async function dispatchByType(
    slot: SlotRow,
    page: PageRow,
    assets: ResolvedAsset[],
): Promise<PublishResult> {
    const ct = slot.content_type;
    const baseArgs = {
        pageId: page.page_id,
        pageAccessToken: page.access_token,
    };

    if (ct === 'text') {
        return publishText({ ...baseArgs, caption: slot.caption, hashtags: slot.hashtags });
    }

    if (ct === 'photo') {
        const imgs = imageUrlsFromAssets(assets);
        if (imgs.length === 0) {
            // Fall back to text rather than failing — user gets a post.
            console.warn(`[publish] photo slot ${slot.id} has no image; falling back to text`);
            return publishText({ ...baseArgs, caption: slot.caption, hashtags: slot.hashtags });
        }
        return publishPhoto({
            ...baseArgs,
            imageUrl: imgs[0],
            caption: slot.caption,
            hashtags: slot.hashtags,
        });
    }

    if (ct === 'carousel') {
        const imgs = imageUrlsFromAssets(assets);
        if (imgs.length < 2) {
            // Carousel needs ≥2 images. Single image → photo. Zero → text.
            if (imgs.length === 1) {
                return publishPhoto({
                    ...baseArgs,
                    imageUrl: imgs[0],
                    caption: slot.caption,
                    hashtags: slot.hashtags,
                });
            }
            return publishText({ ...baseArgs, caption: slot.caption, hashtags: slot.hashtags });
        }
        return publishCarousel({
            ...baseArgs,
            imageUrls: imgs,
            caption: slot.caption,
            hashtags: slot.hashtags,
        });
    }

    if (ct === 'story') {
        const imgs = imageUrlsFromAssets(assets);
        if (imgs.length === 0) {
            // No image → can't make a story. Fall back to text feed.
            return publishText({ ...baseArgs, caption: slot.caption, hashtags: slot.hashtags });
        }
        return publishPhotoStory({ ...baseArgs, imageUrl: imgs[0] });
    }

    return { ok: false, error: `unsupported content_type: ${String(ct)}`, response: null };
}

// ─── Main entry point ────────────────────────────────────────────────
//
// Assumes the caller has already claimed the slot (status='publishing').
// For the manual path we claim inline.
export async function runPublishForSlot(input: RunPublishInput): Promise<RunPublishOutput> {
    const supabase = service();
    const startedAt = Date.now();

    // 1. Load slot
    const { data: slotRow, error: slotErr } = await supabase
        .from('studio_calendar_slots')
        .select('id, page_id, user_id, content_type, status, caption, hashtags, asset_ids, auto_publish, publish_mode, scheduled_at')
        .eq('id', input.slotId)
        .maybeSingle();

    if (slotErr || !slotRow) {
        return { ok: false, status: 'failed', slotId: input.slotId, error: 'slot not found' };
    }
    const slot = slotRow as SlotRow;

    // Razex Xelite — load page-level studio_settings once and gate every
    // notification + the global "approval required" override against it.
    const settings = await loadStudioSettings(slot.page_id);
    const notifyInApp = settings.notify_in_app;
    const notifyEmail = settings.notify_email;

    // 2. Honor publish_mode gate (only on the scheduler path).
    //    publish_mode='manual' → flip to awaiting_user + notify owner. They
    //    tap Publish now from the UI.
    //    publish_mode='auto' or 'smart' → publish straight through.
    //    Legacy rows missing publish_mode fall back to auto_publish.
    let mode = slot.publish_mode ?? (slot.auto_publish ? 'auto' : 'manual');

    // Razex Xelite — page-wide override: when settings demand approval,
    // any "auto" slot triggered from the scheduler path is forced to
    // wait for the user. Manual user clicks (input.mode='manual') still
    // bypass — they are the approval.
    if (input.mode === 'auto' && settings.approval_required_before_publish && mode !== 'manual') {
        mode = 'manual';
    }

    if (input.mode === 'auto' && mode === 'manual') {
        await setStatus(supabase, slot.id, {
            status: 'awaiting_user',
            failure_reason: null,
        });
        await writePublishLog(supabase, {
            pageId: slot.page_id,
            slotId: slot.id,
            outcome: 'skipped',
            errorMessage: 'awaiting user approval',
            durationMs: Date.now() - startedAt,
        });
        await notifyUser(supabase, {
            userId: slot.user_id,
            pageId: slot.page_id,
            type: 'studio_post_awaiting_user',
            severity: 'medium',
            title: 'A scheduled post needs your tap',
            // Razex Xelite — was `toLocaleString()` which formats in the
            // *server* locale/timezone. The frontend already knows the
            // user's locale, so emit the raw ISO string and let the UI
            // render it however it likes.
            body: `Your ${slot.content_type} for ${slot.scheduled_at} is ready — open the calendar to publish.`,
            actionData: { slotId: slot.id, contentType: slot.content_type, scheduledAt: slot.scheduled_at },
            notifyInApp,
            notifyEmail,
        });
        return { ok: true, status: 'awaiting_user', slotId: slot.id };
    }

    // 3. Load page + access token
    const { data: pageRow, error: pageErr } = await supabase
        .from('facebook_pages')
        .select('page_id, page_name, access_token')
        .eq('page_id', slot.page_id)
        .maybeSingle();
    if (pageErr || !pageRow?.access_token) {
        const msg = 'page access token not available';
        await setStatus(supabase, slot.id, { status: 'failed', failure_reason: msg });
        await writePublishLog(supabase, {
            pageId: slot.page_id,
            slotId: slot.id,
            outcome: 'failure',
            errorMessage: msg,
            durationMs: Date.now() - startedAt,
        });
        return { ok: false, status: 'failed', slotId: slot.id, error: msg };
    }
    const page = pageRow as PageRow;

    // 3b. Razex Xelite — when the slot is a photo/carousel/story but has
    //     NO assets attached, ask the post-composer to mint one. The
    //     composer's Gemini director picks references deliberately based
    //     on the user's caption + brand context (NOT random). It may
    //     also decide a text-only post is the right call and downgrade
    //     the slot.
    if (shouldInvokeComposer(slot)) {
        const composerOutcome = await maybeMintWithComposer(supabase, slot);
        if (composerOutcome.kind === 'image_minted') {
            slot.asset_ids = composerOutcome.assetIds;
            if (composerOutcome.captionMerged) slot.caption = composerOutcome.captionMerged;
            if (composerOutcome.hashtagsMerged) slot.hashtags = composerOutcome.hashtagsMerged;
            console.log(`[publish] composer minted ${composerOutcome.assetIds[0]} for slot ${slot.id}`);
        } else if (composerOutcome.kind === 'text_fallback') {
            slot.content_type = 'text';
            if (composerOutcome.captionMerged) slot.caption = composerOutcome.captionMerged;
            if (composerOutcome.hashtagsMerged) slot.hashtags = composerOutcome.hashtagsMerged;
            console.log(`[publish] composer chose text_only for slot ${slot.id}`);
        } else if (composerOutcome.kind === 'failed') {
            console.warn(`[publish] composer failed for slot ${slot.id}: ${composerOutcome.reason}`);
            // dispatchByType already falls back to text when no images
            // resolve, so we let it carry on.
        }
    }

    // 4. Resolve assets
    const assets = await resolveSlotAssets(supabase, slot.page_id, slot.asset_ids ?? []);

    // 5. Publish
    const result = await dispatchByType(slot, page, assets);

    const durationMs = Date.now() - startedAt;

    if (!result.ok) {
        // Narrow explicitly for the TS build — `result` is now PublishFail
        // and carries `error`, `errorCode`, `response`.
        const failure = result as Extract<typeof result, { ok: false }>;
        await setStatus(supabase, slot.id, {
            status: 'failed',
            failure_reason: failure.error.slice(0, 500),
        });
        await writePublishLog(supabase, {
            pageId: slot.page_id,
            slotId: slot.id,
            outcome: 'failure',
            errorCode: failure.errorCode,
            errorMessage: failure.error,
            graphResponse: failure.response,
            durationMs,
        });
        await notifyUser(supabase, {
            userId: slot.user_id,
            pageId: slot.page_id,
            type: 'studio_post_failed',
            severity: 'high',
            title: 'A scheduled post failed to publish',
            body: `Your ${slot.content_type} hit an error: ${failure.error.slice(0, 160)}`,
            actionData: { slotId: slot.id, contentType: slot.content_type, error: failure.error },
            notifyInApp,
            notifyEmail,
        });
        return { ok: false, status: 'failed', slotId: slot.id, error: failure.error };
    }

    // 6. Success path — record fbPostId, bump asset usage, notify
    await setStatus(supabase, slot.id, {
        status: 'published',
        fb_post_id: result.fbPostId,
        published_at: new Date().toISOString(),
        failure_reason: null,
    });
    await writePublishLog(supabase, {
        pageId: slot.page_id,
        slotId: slot.id,
        outcome: 'success',
        fbPostId: result.fbPostId,
        graphResponse: result.response,
        durationMs,
    });
    await markAssetsUsed(supabase, assets.map((a) => a.id));
    await notifyUser(supabase, {
        userId: slot.user_id,
        pageId: slot.page_id,
        type: 'studio_post_published',
        severity: 'info',
        title: `${slot.content_type[0].toUpperCase()}${slot.content_type.slice(1)} published`,
        body: page.page_name
            ? `We posted your ${slot.content_type} to ${page.page_name}.`
            : `We posted your ${slot.content_type} to your Facebook page.`,
        actionData: { slotId: slot.id, fbPostId: result.fbPostId, contentType: slot.content_type },
        notifyInApp,
        notifyEmail,
    });
    return { ok: true, status: 'published', slotId: slot.id, fbPostId: result.fbPostId };
}

/**
 * Manual entry point — used by the "Publish now" button. Claims the slot
 * before publishing so a concurrent scheduler tick can't double-post.
 */
export async function publishWithIdempotency(slotId: string): Promise<RunPublishOutput> {
    const supabase = service();

    // Atomic claim: only succeed when the row is in a state we expect.
    // 'scheduled' (not yet picked up) or 'awaiting_user' (auto disabled).
    // We also accept 'failed' so the user can retry from the UI.
    const { data, error } = await supabase
        .from('studio_calendar_slots')
        .update({ status: 'publishing', failure_reason: null, updated_at: new Date().toISOString() })
        .eq('id', slotId)
        .in('status', ['scheduled', 'awaiting_user', 'failed'])
        .select('id')
        .maybeSingle();

    if (error || !data) {
        return {
            ok: false,
            status: 'skipped',
            slotId,
            error: 'slot is not in a publishable state',
        };
    }

    return runPublishForSlot({ slotId, mode: 'manual' });
}
