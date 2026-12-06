import { useEffect, useMemo, useState } from 'react';
import { supabase } from '@/supabase/core/client';
import { usePage } from '@/global/contexts/PageContext';

interface Metrics { evaluated: number; sent: number; replied: number; escalated: number; negative: number }
const EMPTY: Metrics = { evaluated: 0, sent: 0, replied: 0, escalated: 0, negative: 0 };

export function SoulMetrics() {
  const { selectedPageId } = usePage();
  const [metrics, setMetrics] = useState(EMPTY);
  useEffect(() => {
    if (!selectedPageId) { setMetrics(EMPTY); return; }
    let active = true;
    const load = async () => {
      // `soul_strategy_outcomes` is created by migration 20260711143000 but is not
      // yet in the generated Supabase types, so the table name is cast until the
      // types are regenerated. The `status` column is still validated at runtime below.
      const { data, error } = await supabase.from('soul_strategy_outcomes' as any).select('status').eq('page_id', selectedPageId);
      if (!active) return;
      if (error) {
        console.error('[SoulMetrics] Failed to load outcome metrics:', error.message);
        setMetrics(EMPTY);
        return;
      }
      if (!data) return;
      const statuses = data as Array<{ status: string }>;
      setMetrics({ evaluated: statuses.length, sent: statuses.filter(v => ['sent','replied','completed','negative'].includes(v.status)).length, replied: statuses.filter(v => ['replied','completed'].includes(v.status)).length, escalated: statuses.filter(v => v.status === 'escalated').length, negative: statuses.filter(v => v.status === 'negative').length });
    };
    load();
    const channel = supabase.channel(`soul-metrics-${selectedPageId}`).on('postgres_changes', { event: '*', schema: 'public', table: 'soul_strategy_outcomes', filter: `page_id=eq.${selectedPageId}` }, load).subscribe();
    return () => { active = false; supabase.removeChannel(channel); };
  }, [selectedPageId]);
  const replyRate = useMemo(() => metrics.sent ? Math.round(metrics.replied / metrics.sent * 100) : 0, [metrics]);
  const cards = [['Evaluated', metrics.evaluated], ['Continued', metrics.sent], ['Useful replies', metrics.replied], ['Reply rate', `${replyRate}%`], ['Escalated', metrics.escalated], ['Negative', metrics.negative]];
  return <div className="grid grid-cols-2 md:grid-cols-3 xl:grid-cols-6 gap-3">{cards.map(([label, value]) => <div key={label} className="rounded-2xl border border-white/[0.06] bg-gradient-to-br from-[#111] to-[#0a0a0a] p-4 text-center"><p className="text-[9px] font-black uppercase tracking-wider text-neutral-500">{label}</p><p className="mt-2 text-2xl font-black text-white font-orbitron">{value}</p></div>)}</div>;
}
