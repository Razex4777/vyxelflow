/**
 * NotificationActions
 * ─────────────────────────────────────────────────────────────────────────
 * Inline approve / reject / publish buttons that render INSIDE a
 * notification row in the bell dropdown. The user never has to navigate
 * to a dedicated page to act on a queued approval.
 *
 * Currently handles:
 *   • tool_approval_needed       → approve / reject MCP tool call
 *   • studio_post_awaiting_user  → publish now / skip the scheduled post
 *
 * Razex Xelite — kept dumb. Each action calls its existing service helper
 * (`resolveApproval`, `studioService.publishNow`, `studioService.deleteSlot`)
 * and reports back through `onResolved` so the parent can dismiss the row
 * and the rest of the UI (calendar realtime, tool queue) updates itself.
 */

import { useState } from 'react';
import { Check, X, Send, SkipForward, Loader2 } from 'lucide-react';
import type { Notification } from '../../../supabase/types/notifications.types';
import { resolveApproval } from '../../../supabase/tool_approvals';
import { studioService } from '../../../supabase/studio';

interface NotificationActionsProps {
  notification: Notification;
  /**
   * Called once an action succeeds. The parent should mark the row as read
   * + dismiss it so the bell no longer flags it as pending.
   */
  onResolved: (notification: Notification) => void;
}

interface ActionResult {
  success: boolean;
  error?: string;
}

// ─── Action button primitive ──────────────────────────────────────────
interface ActionButtonProps {
  variant: 'primary' | 'danger';
  icon: typeof Check;
  label: string;
  busy: boolean;
  disabled?: boolean;
  onClick: () => void;
}

function ActionButton({ variant, icon: Icon, label, busy, disabled, onClick }: ActionButtonProps) {
  const palette =
    variant === 'primary'
      ? 'bg-emerald-500/[0.10] text-emerald-300 border-emerald-500/[0.22] hover:bg-emerald-500/[0.16] hover:border-emerald-400/[0.40]'
      : 'bg-rose-500/[0.06] text-rose-300 border-rose-500/[0.18] hover:bg-rose-500/[0.12] hover:border-rose-400/[0.32]';
  return (
    <button
      type="button"
      onClick={(e) => {
        e.stopPropagation();
        if (busy || disabled) return;
        onClick();
      }}
      disabled={busy || disabled}
      className={[
        'flex-1 inline-flex items-center justify-center gap-1.5 px-2.5 py-1.5',
        'rounded-md text-[11px] font-bold tracking-tight border transition-colors',
        'disabled:opacity-50 disabled:cursor-not-allowed',
        palette,
      ].join(' ')}
    >
      {busy ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Icon className="w-3.5 h-3.5" />}
      {label}
    </button>
  );
}

// ─── Tool approval ────────────────────────────────────────────────────
async function handleToolDecision(
  notification: Notification,
  action: 'approve' | 'reject',
): Promise<ActionResult> {
  const approvalId =
    typeof notification.action_data?.approval_id === 'string'
      ? (notification.action_data.approval_id as string)
      : null;
  if (!approvalId) {
    return { success: false, error: 'Approval id missing on notification' };
  }
  const result = await resolveApproval(approvalId, action);
  return result;
}

// ─── Studio publish ───────────────────────────────────────────────────
async function handleStudioPublishNow(notification: Notification): Promise<ActionResult> {
  const slotId =
    typeof notification.action_data?.slotId === 'string'
      ? (notification.action_data.slotId as string)
      : null;
  if (!slotId) return { success: false, error: 'Slot id missing on notification' };
  try {
    const result = await studioService.publishNow(slotId);
    if (result.ok && (result.status === 'published' || result.status === 'awaiting_user')) {
      return { success: true };
    }
    const err = result.ok ? `Publish ${result.status}` : result.error;
    return { success: false, error: err || 'Publish failed' };
  } catch (err) {
    return { success: false, error: err instanceof Error ? err.message : 'Publish failed' };
  }
}

async function handleStudioSkip(notification: Notification): Promise<ActionResult> {
  const slotId =
    typeof notification.action_data?.slotId === 'string'
      ? (notification.action_data.slotId as string)
      : null;
  if (!slotId) return { success: false, error: 'Slot id missing on notification' };
  try {
    await studioService.deleteSlot(slotId);
    return { success: true };
  } catch (err) {
    return { success: false, error: err instanceof Error ? err.message : 'Skip failed' };
  }
}

// ─── Renderer ─────────────────────────────────────────────────────────
export function NotificationActions({ notification, onResolved }: NotificationActionsProps) {
  const [busy, setBusy] = useState<'primary' | 'danger' | null>(null);
  const [error, setError] = useState<string | null>(null);

  const isToolApproval = notification.type === 'tool_approval_needed';
  const isStudioAwaiting = notification.type === 'studio_post_awaiting_user';

  if (!isToolApproval && !isStudioAwaiting) return null;

  const fire = async (
    side: 'primary' | 'danger',
    runner: () => Promise<ActionResult>,
  ) => {
    setBusy(side);
    setError(null);
    const result = await runner();
    setBusy(null);
    if (result.success) {
      onResolved(notification);
    } else {
      setError(result.error ?? 'Action failed');
    }
  };

  return (
    <div className="mt-2 flex flex-col gap-1.5">
      <div className="flex items-center gap-1.5">
        {isToolApproval && (
          <>
            <ActionButton
              variant="primary"
              icon={Check}
              label="Approve"
              busy={busy === 'primary'}
              disabled={busy !== null}
              onClick={() => fire('primary', () => handleToolDecision(notification, 'approve'))}
            />
            <ActionButton
              variant="danger"
              icon={X}
              label="Reject"
              busy={busy === 'danger'}
              disabled={busy !== null}
              onClick={() => fire('danger', () => handleToolDecision(notification, 'reject'))}
            />
          </>
        )}
        {isStudioAwaiting && (
          <>
            <ActionButton
              variant="primary"
              icon={Send}
              label="Publish"
              busy={busy === 'primary'}
              disabled={busy !== null}
              onClick={() => fire('primary', () => handleStudioPublishNow(notification))}
            />
            <ActionButton
              variant="danger"
              icon={SkipForward}
              label="Skip"
              busy={busy === 'danger'}
              disabled={busy !== null}
              onClick={() => fire('danger', () => handleStudioSkip(notification))}
            />
          </>
        )}
      </div>
      {error && (
        <p className="text-[10.5px] text-rose-300/85 leading-snug">
          {error}
        </p>
      )}
    </div>
  );
}
