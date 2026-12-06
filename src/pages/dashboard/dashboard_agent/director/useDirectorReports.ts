/**
 * useDirectorReports — fetches and manages PDF reports from the director_reports table.
 * Listens to realtime inserts so new reports appear live in the Director tab.
 */

import { useState, useEffect, useCallback, useRef } from 'react';
import { supabase } from '@/supabase/core/client';

export interface DirectorReport {
  id: string;
  page_id: string;
  title: string;
  report_type: string;
  pdf_url: string;
  metadata: Record<string, unknown>;
  file_size: number | null;
  created_at: string;
  created_by: string;
}

export function useDirectorReports(pageId: string | null) {
  const [reports, setReports] = useState<DirectorReport[]>([]);
  const [loading, setLoading] = useState(true);
  /** Incrementing token — only the most recent fetch's results are applied. */
  const fetchTokenRef = useRef(0);

  const fetchReports = useCallback(async () => {
    if (!pageId) {
      setReports([]);
      setLoading(false);
      return;
    }
    const token = ++fetchTokenRef.current;
    setLoading(true);
    try {
      const { data, error } = await supabase
        .from('director_reports')
        .select('*')
        .eq('page_id', pageId)
        .order('created_at', { ascending: false })
        .limit(20);

      if (error) throw error;
      // Ignore stale results from an earlier pageId fetch.
      if (token !== fetchTokenRef.current) return;
      setReports((data as DirectorReport[]) || []);
    } catch {
      if (token !== fetchTokenRef.current) return;
      setReports([]);
    } finally {
      if (token === fetchTokenRef.current) setLoading(false);
    }
  }, [pageId]);

  useEffect(() => {
    fetchReports();
  }, [fetchReports]);

  // Realtime: auto-refresh when a new report is inserted
  useEffect(() => {
    if (!pageId) return;
    const channel = supabase!
      .channel(`director-reports-${pageId}`)
      .on('postgres_changes',
        { event: 'INSERT', schema: 'public', table: 'director_reports', filter: `page_id=eq.${pageId}` },
        () => fetchReports(),
      )
      .on('postgres_changes',
        { event: 'DELETE', schema: 'public', table: 'director_reports', filter: `page_id=eq.${pageId}` },
        () => fetchReports(),
      )
      .subscribe();

    return () => { supabase!.removeChannel(channel); };
  }, [pageId, fetchReports]);

  const deleteReport = useCallback(async (reportId: string) => {
    try {
      const { error } = await supabase.from('director_reports').delete().eq('id', reportId);
      if (error) {
        console.error('[useDirectorReports] Delete failed:', error.message);
        return;
      }
      setReports(prev => prev.filter(r => r.id !== reportId));
    } catch (err) {
      console.error('[useDirectorReports] Delete threw:', err);
    }
  }, []);

  return { reports, loading, deleteReport, refresh: fetchReports };
}
