/**
 * useDirectorAutoExport — auto-generates a PDF when a Director review completes.
 *
 * Watches the `directorActiveRef` (shared with useDirectorAutoRun). When the
 * agent transitions from busy → idle AND a Director review was running, this
 * hook finds the last assistant message (the Director's report), generates a
 * branded PDF client-side, uploads it to the `director-reports` Supabase
 * Storage bucket, and inserts a row into `director_reports` — so it appears
 * in the Reports & History section via the existing realtime subscription.
 *
 * Only fires for SCHEDULED reviews (not manual "Run Now") to match the
 * original Phase 8 behavior the user approved.
 */

import { useEffect, useRef } from 'react';
import { supabase } from '@/supabase/core/client';
import type { AgentMessage } from '../types';
import { generateDirectorPdf, reportFilename } from './exportReport';

interface UseDirectorAutoExportArgs {
  pageId: string | null;
  pageName: string;
  messages: AgentMessage[];
  isBusy: boolean;
  /** Ref shared with useDirectorAutoRun — true while a Director review is active. */
  directorActiveRef: React.MutableRefObject<boolean>;
}

export function useDirectorAutoExport({
  pageId,
  pageName,
  messages,
  isBusy,
  directorActiveRef,
}: UseDirectorAutoExportArgs) {
  /** Tracks the previous busy state to detect the busy→idle edge. */
  const prevBusyRef = useRef(false);
  /** Prevents double-export for the same review (idempotency guard). */
  const exportedMsgIdsRef = useRef<Set<string>>(new Set());
  /** Latched on the idle→busy edge. useDirectorAutoRun runs BEFORE this hook
   *  in AgentChatContext and clears directorActiveRef on the same busy→idle
   *  transition, so reading the shared ref on the idle edge always sees false
   *  and the export would never fire. */
  const directorWasActiveRef = useRef(false);

  useEffect(() => {
    // Edge detection: was busy, now idle, AND a Director review was running.
    const wasBusy = prevBusyRef.current;
    prevBusyRef.current = isBusy;

    if (!wasBusy && isBusy) {
      // Busy edge — capture whether this turn IS a Director review (the fire
      // effect sets the ref synchronously before sending the prompt).
      directorWasActiveRef.current = directorActiveRef.current;
      return;
    }

    if (wasBusy && !isBusy && directorWasActiveRef.current && pageId) {
      directorWasActiveRef.current = false;
      // Director review just finished — find the last assistant message.
      const lastAssistant = [...messages].reverse().find(
        (m) => m.role === 'assistant' && !m.isStreaming && m.content,
      );

      if (!lastAssistant) return;

      // The internal Director prompt is hidden; its trigger metadata travels
      // on the assistant result. Manual "Run Now" reviews are not auto-exported.
      const triggerType = (lastAssistant.metadata as { triggerType?: string } | undefined)?.triggerType;
      if (triggerType === 'manual') return;

      // Don't export the same message twice.
      if (exportedMsgIdsRef.current.has(lastAssistant.id)) return;
      exportedMsgIdsRef.current.add(lastAssistant.id);

      // Fire-and-forget — don't block the UI.
      (async () => {
        try {
          const reviewDate = new Date(lastAssistant.createdAt).toISOString();

          // Generate the PDF blob client-side.
          const blob = generateDirectorPdf({
            pageName,
            reviewDate,
            content: lastAssistant.content,
            triggerType: (triggerType as 'scheduled' | 'manual' | undefined) ?? 'scheduled',
          });

          const filename = reportFilename(pageName, reviewDate);
          const filePath = `${pageId}/${Date.now()}-${filename}`;

          // Upload to Supabase Storage.
          const { error: uploadError } = await supabase!
            .storage
            .from('director-reports')
            .upload(filePath, blob, { contentType: 'application/pdf', upsert: false });

          if (uploadError) {
            console.warn('[DirectorAutoExport] Upload failed:', uploadError.message);
            return;
          }

          // Get the public URL.
          const { data: urlData } = supabase!
            .storage
            .from('director-reports')
            .getPublicUrl(filePath);

          // Insert the report record.
          // Cast to any — director_reports isn't in the generated Database type yet.
          // RLS still enforces page-ownership server-side.
          const { error: insertError } = await (supabase as any)
            .from('director_reports')
            .insert({
              page_id: pageId,
              title: `Director Shift Review — ${new Date(reviewDate).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' })}`,
              report_type: triggerType === 'manual' ? 'manual' : 'scheduled',
              pdf_url: urlData.publicUrl,
              metadata: {
                message_id: lastAssistant.id,
                trigger_type: triggerType ?? 'scheduled',
                content_length: lastAssistant.content.length,
                page_name: pageName,
              },
              file_size: blob.size,
            });

          if (insertError) {
            console.warn('[DirectorAutoExport] DB insert failed:', insertError.message);
          }
        } catch (err) {
          console.warn('[DirectorAutoExport] Export threw:', err);
        }
      })();
    }
  }, [isBusy, pageId, pageName, messages, directorActiveRef]);

  // Clear exported IDs when page changes to prevent unbounded growth.
  useEffect(() => {
    exportedMsgIdsRef.current.clear();
  }, [pageId]);
}
