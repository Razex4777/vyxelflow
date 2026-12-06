/**
 * Coordinated Spam Cluster Detector
 * ─────────────────────────────────────────────────────────────────────────
 * Bot-net killer. Maintains a sliding window of recent comments per page and
 * flags when N distinct users post near-identical content within the window.
 *
 * Why in-memory:
 *   - Webhook events arrive on a single serverless instance for short bursts;
 *     bot-nets fire dozens of events in <60s. A Map is sufficient and zero-RTT.
 *   - On cold start the window is empty and the first comment of an attack
 *     just falls through to normal moderation. By the 2nd–3rd comment the
 *     cluster is detected. False positives are rare because we require N
 *     DISTINCT user IDs.
 *
 * Razex Xelite — built so it could be swapped to Redis later by replacing
 * the Map with an ioredis client; the public API stays the same.
 */

import { createHash } from 'node:crypto';
import type { ModerationAction } from './types.js';

interface ClusterEntry {
  commentId: string;
  userId: string;
  ts: number;
}

/** page_id → normalizedHash → list of recent matching comments. */
const buckets = new Map<string, Map<string, ClusterEntry[]>>();

/**
 * Normalize a comment for clustering: lowercase, strip emoji + punctuation,
 * collapse whitespace. Then SHA-1 — short and collision-tolerant for our
 * window size.
 */
export function normalizeForCluster(text: string): string {
  const normalized = text
    .toLowerCase()
    .normalize('NFKC')
    .replace(/\p{Extended_Pictographic}/gu, '')
    .replace(/[^\p{L}\p{N}\s]/gu, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  if (!normalized) return '';
  return createHash('sha1').update(normalized).digest('hex');
}

/** Drop entries older than the window from a bucket. */
function evict(bucket: Map<string, ClusterEntry[]>, cutoffMs: number): void {
  for (const [hash, entries] of bucket) {
    const live = entries.filter((e) => e.ts >= cutoffMs);
    if (live.length === 0) bucket.delete(hash);
    else if (live.length !== entries.length) bucket.set(hash, live);
  }
}

export interface ClusterMatch {
  /** Unique users who posted the same content within the window. */
  distinctUsers: number;
  /** Total comments in the cluster (≥ distinctUsers). */
  totalComments: number;
  /** All comment IDs in the cluster (excluding the just-arrived one). */
  priorCommentIds: string[];
  /** Other user IDs in the cluster (not including the new one). */
  priorUserIds: string[];
}

export interface RecordOptions {
  pageId: string;
  commentId: string;
  userId: string;
  text: string;
  windowSeconds: number;
  distinctUserThreshold: number;
}

/**
 * Record this comment into the cluster window. Returns a ClusterMatch when
 * a coordinated attack is detected, otherwise null.
 *
 * Trick: the just-arrived comment IS recorded BEFORE the threshold check,
 * but we report the cluster as "this comment + N priors" so the orchestrator
 * can mass-action all of them in one shot.
 */
export function recordAndCheckCluster(opts: RecordOptions): ClusterMatch | null {
  const { pageId, commentId, userId, text, windowSeconds, distinctUserThreshold } = opts;
  const hash = normalizeForCluster(text);
  if (!hash) return null;

  const now = Date.now();
  const cutoff = now - windowSeconds * 1000;

  let bucket = buckets.get(pageId);
  if (!bucket) {
    bucket = new Map();
    buckets.set(pageId, bucket);
  }
  evict(bucket, cutoff);

  const entries = bucket.get(hash) || [];
  // Record the new entry
  entries.push({ commentId, userId, ts: now });
  bucket.set(hash, entries);

  // Count distinct users
  const distinctUsers = new Set(entries.map((e) => e.userId)).size;
  if (distinctUsers < distinctUserThreshold) return null;

  // Cluster detected — return everything except the just-added one
  const priors = entries.filter((e) => e.commentId !== commentId);
  return {
    distinctUsers,
    totalComments: entries.length,
    priorCommentIds: priors.map((e) => e.commentId),
    priorUserIds: Array.from(new Set(priors.map((e) => e.userId))),
  };
}

/** Pull and clear the cluster bucket so we don't double-act on it. */
export function consumeClusterEvidence(pageId: string, text: string): ClusterEntry[] {
  const bucket = buckets.get(pageId);
  if (!bucket) return [];
  const hash = normalizeForCluster(text);
  if (!hash) return [];
  const entries = bucket.get(hash) || [];
  bucket.delete(hash);
  return entries;
}

/** Action enum for cluster outcome (config option). */
export type CoordinatedAction = Extract<ModerationAction, 'delete'> | 'delete_and_ban';
