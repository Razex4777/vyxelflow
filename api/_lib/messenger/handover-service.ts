import { getSupabaseClient } from '../services/supabase/client.js';
import { maskPsid } from '../utils/privacy.js';
import { notify, getPageOwnerId } from '../services/notifications/dispatcher.js';

/**
 * Why the AI is muted:
 *  - 'takeover'  → a human agent replied (slow-human resume rules apply)
 *  - 'ask_owner' → the AI escalated an unknown fact (waits for the owner / SLA,
 *                  NOT for customer follow-ups — those would only re-guess)
 */
export type HandoverKind = 'takeover' | 'ask_owner';

export interface HandoverStatus {
    isActive: boolean;
    reason?: string;
    activeSince?: string;
    kind?: HandoverKind;
}

export interface UrgenceConfig {
    enabled: boolean;
    admin_email: string;
    priority_threshold: 'low' | 'medium' | 'high';
    active_handovers?: Record<string, { reason: string; timestamp: string; last_auto_reply_at?: string; unattended_count?: number; kind?: HandoverKind }>;
    history?: Array<{ psid: string; reason: string; timestamp: string; resolved_at?: string }>;
    timeout_hours: number;
    // NOTE: resume_timeout_minutes & max_unattended_messages moved to chatbot_settings
    // (General → Human Takeover). Read via getResumeConfig(); these may still exist as
    // stale keys in legacy JSONB but are no longer authoritative.
    auto_reply_mode: 'off' | 'fixed' | 'ai';
    auto_reply_message: string | null;
    telegram_enabled: boolean;
    telegram_bot_token: string | null;
    telegram_chat_id: string | null;
    custom_urgent_prompt: string | null;

    // ── Urgence Inbox — mute/blacklist control (mirrored from frontend types) ──
    auto_blacklist_on_urgence?: boolean;
    default_mute_duration_minutes?: number | null;
    auto_mute_duration_minutes?: number | null;
}

/**
 * Get the Supabase URL from any of the possible env var names.
 */
function getSupabaseUrl(): string | undefined {
    return process.env.SUPABASE_URL || process.env.VITE_SUPABASE_URL;
}

/**
 * Human-takeover + smart-resume config — now lives in chatbot_settings (General
 * settings), decoupled from the Urgence protocol. Defaults match the DB column
 * defaults so a missing row behaves as "takeover ON, fast resume".
 */
export interface ResumeConfig {
    human_takeover_enabled: boolean;
    resume_timeout_minutes: number;
    max_unattended_messages: number;
    proactive_resume: boolean;
}

const DEFAULT_RESUME_CONFIG: ResumeConfig = {
    human_takeover_enabled: true,
    resume_timeout_minutes: 5,
    max_unattended_messages: 1,
    proactive_resume: true,
};

/**
 * Read the takeover/resume config for a page from chatbot_settings.
 * Falls back to defaults when no row exists (new pages mute-on-takeover by default).
 */
async function getResumeConfig(pageId: string): Promise<ResumeConfig> {
    try {
        const { data, error } = await getSupabaseClient()
            .from('chatbot_settings')
            .select('human_takeover_enabled, resume_timeout_minutes, max_unattended_messages, proactive_resume')
            .eq('page_id', pageId)
            .single();
        if (error || !data) return { ...DEFAULT_RESUME_CONFIG };
        return {
            human_takeover_enabled: data.human_takeover_enabled ?? DEFAULT_RESUME_CONFIG.human_takeover_enabled,
            resume_timeout_minutes: data.resume_timeout_minutes ?? DEFAULT_RESUME_CONFIG.resume_timeout_minutes,
            max_unattended_messages: data.max_unattended_messages ?? DEFAULT_RESUME_CONFIG.max_unattended_messages,
            proactive_resume: data.proactive_resume ?? DEFAULT_RESUME_CONFIG.proactive_resume,
        };
    } catch {
        return { ...DEFAULT_RESUME_CONFIG };
    }
}

/**
 * Handover Protocol Service
 * Manages the transition between AI and Human Agents
 * Uses protocols table JSONB (no separate handover_sessions table)
 */
export const HandoverService = {
    /**
     * Check if a user is currently in handover mode (AI should be muted)
     */
    async getStatus(pageId: string, psid: string): Promise<HandoverStatus> {
        try {
            const supabase = getSupabaseClient();

            // Active-handover STATE still lives in protocols.urgence (runtime scratchpad).
            const { data, error } = await supabase
                .from('protocols')
                .select('urgence')
                .eq('page_id', pageId)
                .single();

            if (error || !data?.urgence) return { isActive: false };

            const urgence = data.urgence as UrgenceConfig;

            const activeHandover = urgence.active_handovers?.[psid];
            if (!activeHandover) return { isActive: false };

            const kind: HandoverKind = activeHandover.kind ?? 'takeover';

            // ── Gate: human takeover is a baseline feature controlled in General
            //    settings (chatbot_settings), independent of the Urgence protocol.
            //    ask_owner handovers are NOT gated by this toggle — they have their
            //    own enable flag (ask_owner_enabled) checked upstream.
            //    resumeCfg is declared here (not inside the if) because the later
            //    resume-check logic (inactivity timeout, unattended counter) also
            //    needs it for takeover handovers. ──
            const resumeCfg = await getResumeConfig(pageId);
            if (kind === 'takeover' && !resumeCfg.human_takeover_enabled) {
                return { isActive: false };
            }

            // ═══ HYBRID RESUME LOGIC (config now from chatbot_settings) ═══
            // 1. Hard expiry: the Urgence auto-expire (safety net, default 24h).
            //    Applies to BOTH kinds as the ultimate backstop.
            const timeoutHours = urgence.timeout_hours ?? 24;
            if (timeoutHours > 0) {
                const expiresAt = new Date(new Date(activeHandover.timestamp).getTime() + timeoutHours * 60 * 60 * 1000);
                if (new Date() > expiresAt) {
                    console.log(`[Handover] Resolved: hard timeout (${timeoutHours}h expired) for ${maskPsid(psid)}`);
                    await this.resolveHandover(pageId, psid, { resolveTicket: false });
                    return { isActive: false };
                }
            }

            // ── ask_owner handovers DO NOT use the slow-human resume rules. ──
            // The AI is waiting for the OWNER's answer, not because a human agent
            // is slow. Resuming on customer inactivity / follow-ups would just make
            // the AI re-guess the very fact it escalated. Resume is driven instead
            // by: (a) the owner answering (resolveHandover via the answer endpoint),
            // (b) the SLA worker un-muting past ask_owner_sla_minutes, or
            // (c) the hard timeout above. So we stop here and stay muted.
            if (kind === 'ask_owner') {
                return { isActive: true, reason: activeHandover.reason, activeSince: activeHandover.timestamp, kind };
            }

            // 2. Sliding window inactivity timeout (chatbot_settings.resume_timeout_minutes)
            //    Resumes AI if no human reply within this window since the last activity.
            const resumeTimeoutMinutes = resumeCfg.resume_timeout_minutes;
            if (resumeTimeoutMinutes > 0) {
                const lastActivity = new Date(activeHandover.timestamp).getTime();
                const inactivityMs = Date.now() - lastActivity;
                const inactivityMinutes = Math.floor(inactivityMs / 60000);
                if (inactivityMinutes >= resumeTimeoutMinutes) {
                    console.log(`[Handover] Resolved: inactivity timeout (${inactivityMinutes}m >= ${resumeTimeoutMinutes}m) for ${maskPsid(psid)}`);
                    await this.resolveHandover(pageId, psid, { resolveTicket: false });
                    return { isActive: false };
                }
            }

            // 3. Unattended message counter (chatbot_settings.max_unattended_messages)
            //    If the customer sent N messages with no human reply, AI resumes.
            const maxUnattended = resumeCfg.max_unattended_messages;
            const unattendedCount = activeHandover.unattended_count ?? 0;
            if (maxUnattended > 0 && unattendedCount >= maxUnattended) {
                console.log(`[Handover] Resolved: unattended message limit (${unattendedCount} >= ${maxUnattended}) for ${maskPsid(psid)}`);
                await this.resolveHandover(pageId, psid, { resolveTicket: false });
                return { isActive: false };
            }

            return {
                isActive: true,
                reason: activeHandover.reason,
                activeSince: activeHandover.timestamp,
                kind
            };
        } catch (e) {
            console.error('[Handover] Error getting status:', e);
            return { isActive: false };
        }
    },

    /**
     * Increment the unattended message counter for a customer in handover.
     * Called when the customer sends a message while handover is active
     * and no human has replied since. Resets to 0 when the human replies
     * (in refreshHandover).
     */
    async incrementUnattendedCount(pageId: string, psid: string): Promise<void> {
        try {
            const supabase = getSupabaseClient();
            const { data: existing, error } = await supabase
                .from('protocols')
                .select('urgence')
                .eq('page_id', pageId)
                .single();

            if (error || !existing?.urgence) return;

            const urgence = existing.urgence as UrgenceConfig;
            const activeHandovers = { ...urgence.active_handovers };
            if (!activeHandovers[psid]) return;

            const currentCount = activeHandovers[psid].unattended_count ?? 0;
            activeHandovers[psid] = {
                ...activeHandovers[psid],
                unattended_count: currentCount + 1
            };

            await supabase
                .from('protocols')
                .update({
                    urgence: { ...urgence, active_handovers: activeHandovers },
                    updated_at: new Date().toISOString()
                })
                .eq('page_id', pageId);

            console.log(`[Handover] Unattended count for ${maskPsid(psid)}: ${currentCount + 1}`);
        } catch (e) {
            console.error('[Handover] Error incrementing unattended count:', e);
        }
    },

    /**
     * Request handover (AI detected frustration or user asked)
     * Stores in protocols.urgence.active_handovers JSONB
     * Uses upsert to ensure row exists (creates if absent)
     */
    async requestHandover(pageId: string, psid: string, reason: string, kind: HandoverKind = 'takeover'): Promise<boolean> {
        try {
            console.log(`[Handover] 🤝 Requesting handover (${kind}) for ${maskPsid(psid)} on page ${pageId}. Reason: ${reason}`);

            const supabase = getSupabaseClient();

            // Get current protocols (may not exist)
            const { data: existing, error: fetchError } = await supabase
                .from('protocols')
                .select('urgence, user_id')
                .eq('page_id', pageId)
                .single();

            // PGRST116 = no rows found, which is fine - we'll create one
            if (fetchError && fetchError.code !== 'PGRST116') {
                console.error('[Handover] Error fetching protocols:', fetchError);
                throw fetchError;
            }

            const currentUrgence = (existing?.urgence as UrgenceConfig) || { enabled: true, active_handovers: {}, history: [], admin_email: '', priority_threshold: 'high' as const, timeout_hours: 24, auto_reply_mode: 'fixed' as const, auto_reply_message: null, telegram_enabled: false, telegram_bot_token: null, telegram_chat_id: null, custom_urgent_prompt: null };
            const activeHandovers = currentUrgence.active_handovers || {};

            // Track whether handover was already active AND whether the kind
            // changed (e.g. ask_owner upgraded to takeover). A kind upgrade is
            // treated as a NEW takeover so notifications fire correctly.
            const previousEntry = activeHandovers[psid];
            const wasAlreadyActive = !!previousEntry;
            const kindUpgraded = wasAlreadyActive && (previousEntry?.kind ?? 'takeover') !== kind;

            // Rate limit: prevent rapid re-activation
            const recentHistory = (currentUrgence.history || []).filter(h =>
                h.psid === psid && !h.resolved_at &&
                Date.now() - new Date(h.timestamp).getTime() < 5 * 60 * 1000
            );
            if (recentHistory.length > 0 && !currentUrgence.active_handovers?.[psid]) {
                console.log(`[Handover] Rate limited: ${maskPsid(psid)} was recently in handover`);
                return false;
            }

            // Add this user to active handovers
            activeHandovers[psid] = {
                reason,
                timestamp: new Date().toISOString(),
                kind
            };

            const updatedUrgence = {
                ...currentUrgence,
                active_handovers: activeHandovers,
                history: [
                    ...(currentUrgence.history || []),
                    { psid, reason, timestamp: new Date().toISOString() }
                ].slice(-100) // Keep last 100 logs
            };

            // Upsert protocols row (creates if absent, updates if exists)
            const { error: upsertError } = await supabase
                .from('protocols')
                .upsert({
                    page_id: pageId,
                    user_id: existing?.user_id || null, // null instead of '' to avoid UUID error
                    urgence: updatedUrgence,
                    updated_at: new Date().toISOString()
                }, {
                    onConflict: 'page_id'
                });

            if (upsertError) {
                console.error('[Handover] Upsert failed:', upsertError);
                throw upsertError;
            }

            // ── Dual-write: insert a structured urgence_ticket for the dashboard inbox ──
            // Best-effort — if it fails, the protocols.urgence JSONB still has the mute state.
            // Only insert for NEW handovers (not when refreshing an already-active one).
            let urgenceTicketId: string | null = null;
            let urgenceCustomerName: string | null = null;
            // Idempotency guard: concurrent webhook events (or a resume→re-escalate
            // cycle while the owner's ticket is still open) must NOT create a second
            // active ticket or re-notify. If an active ticket already exists for this
            // customer, reuse it and treat this request as a refresh.
            // Only look for an existing active ticket for same-kind refreshes
            // (new handover that happens to already have a ticket). A kind upgrade
            // (e.g. ask_owner → takeover) must NOT reuse — it needs a new ticket
            // and notifications must fire.
            let reusedExistingTicket = false;
            if (!wasAlreadyActive) {
                try {
                    const { data: existingTicket } = await supabase
                        .from('urgence_tickets')
                        .select('id')
                        .eq('page_id', pageId)
                        .eq('customer_psid', psid)
                        .eq('status', 'active')
                        .limit(1)
                        .maybeSingle();
                    if (existingTicket?.id) {
                        urgenceTicketId = existingTicket.id;
                        reusedExistingTicket = true;
                        console.log(`[Handover] ♻️ Reusing existing active urgence_ticket ${existingTicket.id} for ${maskPsid(psid)} — no duplicate insert/notification`);
                    }
                } catch (e) {
                    console.warn('[Handover] Active-ticket lookup failed (continuing with insert):', e);
                }
            }
            if ((!wasAlreadyActive || kindUpgraded) && !reusedExistingTicket) {
                try {
                    // Try to fetch customer name/avatar from facebook_page_insights.messenger_users
                    let customerName: string | null = null;
                    let customerAvatar: string | null = null;
                    try {
                        const { data: insightRow } = await supabase
                            .from('facebook_page_insights')
                            .select('messenger_users')
                            .eq('page_id', pageId)
                            .limit(1)
                            .maybeSingle();
                        const messengerUsers = (insightRow?.messenger_users as Array<Record<string, unknown>>) || [];
                        const customer = messengerUsers.find((u) => String(u?.psid) === psid);
                        customerName = (customer?.name as string) || null;
                        customerAvatar = (customer?.profile_pic as string) || null;
                    } catch (e) {
                        console.warn('[Handover] Failed to fetch customer profile from insights:', e);
                    }
                    urgenceCustomerName = customerName;

                    const ticketTitle = reason.length > 60 ? reason.slice(0, 57) + '...' : reason;
                    const shouldBlacklist = currentUrgence.auto_blacklist_on_urgence === true;
                    const muteDurationMinutes = currentUrgence.auto_mute_duration_minutes ?? currentUrgence.default_mute_duration_minutes ?? null;

                    const { data: insertedTicket, error: ticketError } = await supabase
                        .from('urgence_tickets')
                        .insert({
                            page_id: pageId,
                            user_id: existing?.user_id || null,
                            customer_psid: psid,
                            customer_name: customerName,
                            customer_avatar_url: customerAvatar,
                            customer_phone: null,
                            customer_email: null,
                            title: ticketTitle,
                            summary: reason,
                            reason,
                            priority: currentUrgence.priority_threshold || 'high',
                            requested_when: 'now',
                            scheduled_for: null,
                            is_blacklisted: shouldBlacklist,
                            mute_duration_minutes: muteDurationMinutes,
                            conversation_excerpt: null,
                            post_url: null,
                            source: 'messenger_dm',
                            status: 'active',
                        })
                        .select('id')
                        .single();

                    if (ticketError) {
                        console.warn('[Handover] Failed to insert urgence_ticket (non-blocking):', ticketError.message);
                    } else {
                        urgenceTicketId = insertedTicket?.id || null;
                        console.log('[Handover] ✅ urgence_ticket inserted:', urgenceTicketId);
                    }
                } catch (e) {
                    console.warn('[Handover] urgence_ticket dual-write failed (non-blocking):', e);
                }
            }

            // --- NOTIFICATION DISPATCH ---
            // Skip notifications if handover was already active (race condition guard:
            // a concurrent request may have activated it between our getStatus() and this write).
            // This prevents duplicate email/Telegram notifications from concurrent echo events.
            if (kind === 'takeover' && (!wasAlreadyActive || kindUpgraded) && !reusedExistingTicket && updatedUrgence.enabled && updatedUrgence.admin_email) {
                console.log(`[Handover] 📧 Dispatching Urgence Email to ${updatedUrgence.admin_email}`);

                // Fire and forget (don't block the request)
                fetch(`${getSupabaseUrl()}/functions/v1/send-urgence-email`, {
                    method: 'POST',
                    headers: {
                        'Content-Type': 'application/json',
                        'Authorization': `Bearer ${process.env.SUPABASE_SERVICE_ROLE_KEY}`,
                    },
                    body: JSON.stringify({
                        page_id: pageId,
                        psid: psid,
                        reason: reason,
                        admin_email: updatedUrgence.admin_email,
                        ticket_id: urgenceTicketId || undefined,
                        customer_name: urgenceCustomerName || undefined,
                        title: reason.length > 60 ? reason.slice(0, 57) + '...' : reason,
                        summary: reason,
                    }),
                }).catch(err => {
                    console.error('[Handover] Failed to dispatch urgence email:', err);
                });
            }

            if (!wasAlreadyActive || kindUpgraded) {
                console.log(`[Handover] ✅ Handover activated and email dispatch triggered for ${maskPsid(psid)}`);
            } else {
                console.log(`[Handover] 🔄 Handover already active — refreshed timer only for ${maskPsid(psid)}`);
            }

            // Telegram notification (bot_token and chat_id read from DB by the edge function)
            if (kind === 'takeover' && (!wasAlreadyActive || kindUpgraded) && !reusedExistingTicket && updatedUrgence.telegram_enabled && updatedUrgence.telegram_bot_token && updatedUrgence.telegram_chat_id) {
                console.log(`[Handover] 📱 Dispatching Telegram notification`);
                fetch(`${getSupabaseUrl()}/functions/v1/send-urgence-telegram`, {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json', 'Authorization': `Bearer ${process.env.SUPABASE_SERVICE_ROLE_KEY}` },
                    body: JSON.stringify({
                        reason, psid, page_id: pageId,
                    }),
                }).catch(err => {
                    console.error('[Handover] Failed to dispatch Telegram notification:', err);
                });
            }

            // ─── Notification: Urgence Triggered (takeover only — ask_owner has its own notification) ─
            if (kind === 'takeover' && (!wasAlreadyActive || kindUpgraded) && !reusedExistingTicket) {
                const ownerId = existing?.user_id || await getPageOwnerId(pageId);
                if (ownerId) {
                    notify({
                        type: 'urgence_triggered',
                        userId: ownerId,
                        pageId,
                        severity: 'critical',
                        title: reason.length > 60 ? reason.slice(0, 57) + '...' : reason,
                        body: `Customer ${urgenceCustomerName || maskPsid(psid)} needs human intervention: ${reason}`,
                        senderPsid: psid,
                        senderName: urgenceCustomerName || undefined,
                        actionUrl: urgenceTicketId ? `/dashboard/owner-inbox?tab=urgence&urgence=${urgenceTicketId}` : `/dashboard/owner-inbox?tab=urgence`,
                        sendEmail: true,
                        templateData: { psid, reason, senderName: urgenceCustomerName || maskPsid(psid), ticketId: urgenceTicketId || '', title: reason.slice(0, 60) },
                    }).catch(() => { });
                }
            }

            return true;
        } catch (e) {
            console.error('[Handover] Error requesting handover:', e);
            return false;
        }
    },

    /**
     * Refresh an existing handover (extends the timeout without sending notifications)
     * Called when a human agent sends another message while handover is already active.
     * Returns true if handover was refreshed, false if no active handover exists.
     */
    async refreshHandover(pageId: string, psid: string): Promise<boolean> {
        try {
            const supabase = getSupabaseClient();

            const { data: existing, error } = await supabase
                .from('protocols')
                .select('urgence')
                .eq('page_id', pageId)
                .single();

            if (error || !existing?.urgence) return false;

            const currentUrgence = existing.urgence as UrgenceConfig;
            const activeHandovers = currentUrgence.active_handovers || {};

            // Only refresh if handover is already active for this PSID
            if (!activeHandovers[psid]) return false;

            // Update the timestamp to extend the timeout window AND reset unattended counter
            activeHandovers[psid] = {
                ...activeHandovers[psid],
                timestamp: new Date().toISOString(),
                unattended_count: 0 // Human replied, reset the counter
            };

            const { error: updateError } = await supabase
                .from('protocols')
                .update({
                    urgence: {
                        ...currentUrgence,
                        active_handovers: activeHandovers
                    },
                    updated_at: new Date().toISOString()
                })
                .eq('page_id', pageId);

            if (updateError) {
                console.error('[Handover] Failed to refresh handover:', updateError);
                return false;
            }

            console.log(`[Handover] 🔄 Refreshed handover timer for ${maskPsid(psid)} (no notification sent)`);
            return true;
        } catch (e) {
            console.error('[Handover] Error refreshing handover:', e);
            return false;
        }
    },

    /**
     * Resolve handover (Admin takes over or solves issue)
     * Removes user from protocols.urgence.active_handovers
     *
     * @param options.resolveTicket - Whether to also mark the dashboard
     *   `urgence_tickets` row resolved. Defaults to true (owner-driven paths).
     *   AUTO-RESUME paths (inactivity/unattended/hard timeout, proactive-resume
     *   worker) MUST pass false: un-muting the AI is an operational decision,
     *   but the ticket is the OWNER'S to-do item — auto-resolving it made
     *   escalations vanish from the Owner Inbox seconds after creation.
     */
    async resolveHandover(pageId: string, psid: string, options?: { resolveTicket?: boolean }): Promise<boolean> {
        const resolveTicket = options?.resolveTicket ?? true;
        try {
            const supabase = getSupabaseClient();

            // Get current protocols
            const { data: existing } = await supabase
                .from('protocols')
                .select('urgence')
                .eq('page_id', pageId)
                .single();

            if (!existing?.urgence) {
                console.log(`[Handover] No protocols found for page ${pageId}`);
                return false;
            }

            const currentUrgence = existing.urgence as UrgenceConfig;
            const activeHandovers = { ...currentUrgence.active_handovers };

            // Check if user has active handover
            if (!activeHandovers[psid]) {
                console.log(`[Handover] No active handover for ${maskPsid(psid)}`);
                return false;
            }

            // Remove this user from active handovers
            delete activeHandovers[psid];

            // Update history entry with resolution time
            const history = [...(currentUrgence.history || [])];
            const latestEntryIndex = [...history].reverse().findIndex(h => h.psid === psid && !h.resolved_at);
            if (latestEntryIndex !== -1) {
                const actualIndex = history.length - 1 - latestEntryIndex;
                history[actualIndex] = {
                    ...history[actualIndex],
                    resolved_at: new Date().toISOString()
                };
            }

            // Update protocols table
            const { error } = await supabase
                .from('protocols')
                .update({
                    urgence: {
                        ...currentUrgence,
                        active_handovers: activeHandovers,
                        history: history
                    },
                    updated_at: new Date().toISOString()
                })
                .eq('page_id', pageId);

            if (error) throw error;

            console.log(`[Handover] ✅ Handover resolved for ${maskPsid(psid)}`);

            // ── Dual-write: mark the corresponding urgence_ticket as resolved ──
            // Best-effort — if it fails, the protocols.urgence JSONB is already updated.
            // Skipped on auto-resume: the ticket stays in the Owner Inbox until
            // the owner explicitly resolves it.
            if (!resolveTicket) {
                console.log(`[Handover] ⏭️ Auto-resume — urgence_ticket left ACTIVE in Owner Inbox for ${maskPsid(psid)}`);
                return true;
            }
            try {
                const { error: ticketResolveError } = await supabase
                    .from('urgence_tickets')
                    .update({
                        status: 'resolved',
                        resolved_at: new Date().toISOString(),
                    })
                    .eq('page_id', pageId)
                    .eq('customer_psid', psid)
                    .eq('status', 'active');

                if (ticketResolveError) {
                    console.warn('[Handover] Failed to resolve urgence_ticket (non-blocking):', ticketResolveError.message);
                } else {
                    console.log(`[Handover] ✅ urgence_ticket resolved for ${maskPsid(psid)}`);
                }
            } catch (e) {
                console.warn('[Handover] urgence_ticket resolve failed (non-blocking):', e);
            }

            return true;
        } catch (e) {
            console.error('[Handover] Error resolving handover:', e);
            return false;
        }
    },

    /**
     * Get all active handovers for a page
     */
    async getActiveHandovers(pageId: string): Promise<Array<{ psid: string; reason: string; timestamp: string }>> {
        try {
            const supabase = getSupabaseClient();
            const { data, error } = await supabase
                .from('protocols')
                .select('urgence')
                .eq('page_id', pageId)
                .single();

            if (error || !data?.urgence) return [];

            const urgence = data.urgence as UrgenceConfig;
            const handovers = urgence.active_handovers || {};

            return Object.entries(handovers).map(([psid, info]) => ({
                psid,
                reason: info.reason,
                timestamp: info.timestamp
            }));
        } catch (e) {
            console.error('[Handover] Error getting active handovers:', e);
            return [];
        }
    },

    /**
     * Get urgence config for a page
     */
    async getUrgenceConfig(pageId: string): Promise<UrgenceConfig | null> {
        try {
            const supabase = getSupabaseClient();
            const { data } = await supabase
                .from('protocols')
                .select('urgence')
                .eq('page_id', pageId)
                .single();
            return (data?.urgence as UrgenceConfig) || null;
        } catch {
            return null;
        }
    },

    /**
     * Send auto-reply to customer during handover (throttled: once per 30 min per PSID)
     */
    async sendHandoverAutoReply(
        pageId: string,
        psid: string,
        urgence: UrgenceConfig,
        sendMessage: (psid: string, text: string) => Promise<void>,
        generateAIReply?: (systemPrompt: string) => Promise<string>,
        conversationContext?: string,
    ): Promise<void> {
        try {
            if (!urgence.auto_reply_mode || urgence.auto_reply_mode === 'off') return;

            const activeHandover = urgence.active_handovers?.[psid];
            if (!activeHandover) return;

            // Throttle: only send once per 30 minutes
            const lastReply = activeHandover.last_auto_reply_at;
            if (lastReply && Date.now() - new Date(lastReply).getTime() < 30 * 60 * 1000) {
                const remainingMs = 30 * 60 * 1000 - (Date.now() - new Date(lastReply).getTime());
                console.log(`[Urgence]    ⏸️  Auto-reply THROTTLED — cooldown ${Math.ceil(remainingMs / 60000)} min remaining`);
                return;
            }

            let replyText: string;

            if (urgence.auto_reply_mode === 'ai' && generateAIReply && conversationContext) {
                const timeoutHours = urgence.timeout_hours ?? 24;
                const timeoutNote = timeoutHours > 0
                    ? ` If our team doesn't respond within ${timeoutHours} hour${timeoutHours !== 1 ? 's' : ''}, I'll resume helping you.`
                    : '';
                const prompt = `You are a customer support assistant. A customer is waiting for a human agent. Generate a brief, empathetic reassurance message (1-2 sentences).${timeoutNote} Context: ${conversationContext}`;
                replyText = await generateAIReply(prompt);
            } else {
                replyText = urgence.auto_reply_message || 'A team member will assist you shortly. Please wait.';
            }

            await sendMessage(psid, replyText);

            // Update last_auto_reply_at
            const supabase = getSupabaseClient();
            const updatedHandovers = { ...urgence.active_handovers };
            if (updatedHandovers[psid]) {
                updatedHandovers[psid] = { ...updatedHandovers[psid], last_auto_reply_at: new Date().toISOString() };
                await supabase
                    .from('protocols')
                    .update({ urgence: { ...urgence, active_handovers: updatedHandovers }, updated_at: new Date().toISOString() })
                    .eq('page_id', pageId);
            }
        } catch (e) {
            console.error('[Handover] Error sending auto-reply:', e);
        }
    }
};
