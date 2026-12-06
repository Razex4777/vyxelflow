/**
 * useDirector — state for the Director CONFIG tab. Owns the per-page settings
 * (on/off, cadence, the review prompt) and keeps them live via realtime.
 * Optimistic writes are guarded from realtime clobber. The actual review runs
 * in the dashboard agent chat (see useDirectorAutoRun), not here.
 */

import { useCallback, useEffect, useRef, useState } from 'react';
import { supabase } from '@/supabase/core/client';
import { directorService, type DirectorSettings } from '@/supabase/director';

export function useDirector(pageId: string | null, isPro: boolean) {
  const [settings, setSettings] = useState<DirectorSettings | null>(null);
  const [saving, setSaving] = useState(false);
  const [kicking, setKicking] = useState(false);
  const savingRef = useRef(false);

  const refresh = useCallback(async () => {
    if (!pageId || savingRef.current) return;
    try {
      const s = await directorService.getSettings(pageId);
      if (savingRef.current) return;
      setSettings(s);
    } catch { /* keep last known state */ }
  }, [pageId]);

  useEffect(() => { refresh(); }, [refresh]);

  useEffect(() => {
    if (!pageId || !isPro) return;
    const channel = supabase!
      .channel(`director-cfg-${pageId}`)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'director_settings', filter: `page_id=eq.${pageId}` }, refresh)
      .subscribe();
    return () => { supabase!.removeChannel(channel); };
  }, [pageId, isPro, refresh]);

  const configure = useCallback(async (patch: Partial<DirectorSettings>) => {
    if (!pageId || !settings || savingRef.current) return;
    savingRef.current = true;
    setSaving(true);
    const prev = settings;
    setSettings({ ...settings, ...patch });
    try {
      await directorService.configure(pageId, patch);
    } catch {
      setSettings(prev);
    } finally {
      savingRef.current = false;
      setSaving(false);
      refresh();
    }
  }, [pageId, settings, refresh]);

  /** Ask for a review right now — the chat picks it up and streams it. */
  const runNow = useCallback(async (): Promise<boolean> => {
    if (!pageId || kicking) return false;
    setKicking(true);
    try {
      await directorService.requestReviewNow(pageId);
      return true;
    } catch {
      return false;
    } finally {
      setKicking(false);
    }
  }, [pageId, kicking]);

  return { settings, saving, kicking, configure, runNow };
}
