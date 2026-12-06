/**
 * Knowledge Base · scan API client
 * ─────────────────────────────────────────────────────────────────────────
 * Thin wrappers over the two scan endpoints (routed through /api/utils). Keeps
 * the auth + fetch plumbing out of the section component so the handlers there
 * stay focused on state.
 */
import { supabase } from '@/supabase/core/client';
import type { ScanQuestion } from '@/supabase/knowledge_base';
import type { KbSuggestion, ScanStats } from './shared';

/** Result wrapper so callers can branch on success / rate-limit / generic error. */
export interface ScanResult<T> {
    ok: boolean;
    data?: T;
    /** Seconds remaining when the scan is rate-limited (only on ok === false). */
    rateLimited?: number;
    /** Error message when ok === false. */
    error?: string;
}

async function authHeader(): Promise<Record<string, string> | null> {
    const { data: { session } } = await supabase.auth.getSession();
    if (!session?.access_token) return null;
    return {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${session.access_token}`,
    };
}

/** Step 1 — generate interview questions for the page. */
export async function requestScanQuestions(
    pageId: string,
): Promise<ScanResult<{ questions: ScanQuestion[]; stats: ScanStats | null }>> {
    const headers = await authHeader();
    if (!headers) return { ok: false, error: 'Not authenticated' };
    try {
        const res = await fetch('/api/utils?action=knowledge-scan-questions', {
            method: 'POST', headers, body: JSON.stringify({ pageId }),
        });
        const body = await res.json().catch(() => ({}));
        if (!res.ok) {
            if (res.status === 429 && body.cooldownRemaining) {
                return { ok: false, rateLimited: body.cooldownRemaining, error: body.error || 'Rate limited. Please wait before scanning again.' };
            }
            return { ok: false, error: body.error || `Scan failed (HTTP ${res.status})` };
        }
        return { ok: true, data: { questions: body.questions || [], stats: body.stats || null } };
    } catch {
        return { ok: false, error: 'Scan failed — network error' };
    }
}

/** Step 2 — turn the owner's answers into Q&A suggestions. */
export async function requestScanGenerate(
    pageId: string,
    answers: Record<string, string>,
): Promise<ScanResult<{ suggestions: KbSuggestion[] }>> {
    const headers = await authHeader();
    if (!headers) return { ok: false, error: 'Not authenticated' };
    try {
        const res = await fetch('/api/utils?action=knowledge-scan-generate', {
            method: 'POST', headers, body: JSON.stringify({ pageId, answers }),
        });
        const body = await res.json().catch(() => ({}));
        if (!res.ok) return { ok: false, error: body.error || `Generation failed (HTTP ${res.status})` };
        return { ok: true, data: { suggestions: body.suggestions || [] } };
    } catch {
        return { ok: false, error: 'Generation failed — network error' };
    }
}
