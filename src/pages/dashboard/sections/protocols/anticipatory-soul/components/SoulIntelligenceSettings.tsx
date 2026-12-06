import { BrainCircuit, FlaskConical, Scale, ShieldCheck } from 'lucide-react';
import type { AnticipatorySoulConfig } from '@/supabase/types/protocols.types';
import { DEFAULT_ANTICIPATORY_SOUL_CONFIG } from '@/supabase/types/protocols.types';
import { Slider } from '@/global/components/ui';

interface Props { config: AnticipatorySoulConfig; onUpdate: (updates: Partial<AnticipatorySoulConfig>) => void }
const inputClass = 'w-full rounded-xl border border-white/[0.08] bg-black/20 px-3 py-2.5 text-sm text-neutral-200 outline-none focus:border-emerald-400/40 disabled:opacity-50 disabled:cursor-not-allowed';

function Panel({ icon: Icon, title, subtitle, enabled, children }: { icon: typeof BrainCircuit; title: string; subtitle: string; enabled: boolean; children: React.ReactNode }) {
  return <section className={`rounded-2xl border border-white/[0.07] bg-[#1a1b23] p-5 sm:p-6 transition-all duration-300 ${enabled ? '' : 'opacity-60 grayscale-[0.4]'}`}>
    <div className="flex items-start gap-3 mb-5"><div className="p-2.5 rounded-xl bg-emerald-400/10 text-emerald-400"><Icon className="w-5 h-5" /></div><div><h3 className="text-sm font-bold text-white">{title}</h3><p className="text-xs text-neutral-500 mt-1">{subtitle}</p></div></div>
    {children}
  </section>;
}

function SwitchRow({ label, checked, disabled, onChange }: { label: string; checked: boolean; disabled?: boolean; onChange: (next: boolean) => void }) {
  return <button type="button" disabled={disabled} onClick={() => onChange(!checked)} className="w-full flex items-center justify-between gap-3 rounded-xl bg-white/[0.025] border border-white/[0.06] px-3 py-2.5 text-left disabled:opacity-50 disabled:cursor-not-allowed">
    <span className="text-xs font-semibold text-neutral-300">{label}</span><span className={`relative w-9 h-5 rounded-full ${checked ? 'bg-emerald-400' : 'bg-neutral-700'}`}><span className={`absolute top-0.5 w-4 h-4 rounded-full bg-black transition-transform ${checked ? 'translate-x-[18px]' : 'translate-x-0.5'}`} /></span>
  </button>;
}

export function SoulIntelligenceSettings({ config, onUpdate }: Props) {
  const enabled = config.enabled;
  const disabled = !enabled;

  // Legacy / partially-normalized configs may lack whole sections (e.g. a page
  // saved before V3). Merge the canonical defaults so field access never throws
  // and updates always patch a complete section back.
  const mission = { ...DEFAULT_ANTICIPATORY_SOUL_CONFIG.mission, ...(config.mission ?? {}) };
  const storedConstitution: Partial<AnticipatorySoulConfig['constitution']> = config.constitution ?? {};
  const constitution = {
    ...DEFAULT_ANTICIPATORY_SOUL_CONFIG.constitution,
    ...storedConstitution,
    // A partially-normalized row can carry a constitution object that simply has
    // no sensitive_topics key, which the spread above cannot backfill. Guard the
    // array so the `.join()` below never reads undefined.
    sensitive_topics: Array.isArray(storedConstitution.sensitive_topics) ? storedConstitution.sensitive_topics : [],
  };
  const nudgeLab = { ...DEFAULT_ANTICIPATORY_SOUL_CONFIG.nudge_lab, ...(config.nudge_lab ?? {}) };
  const governance = { ...DEFAULT_ANTICIPATORY_SOUL_CONFIG.director_governance, ...(config.director_governance ?? {}) };

  const updateMission = (patch: Partial<AnticipatorySoulConfig['mission']>) => onUpdate({ mission: { ...mission, ...patch } });
  const updatePolicy = (patch: Partial<AnticipatorySoulConfig['constitution']>) => onUpdate({ constitution: { ...constitution, ...patch } });
  const updateLab = (patch: Partial<AnticipatorySoulConfig['nudge_lab']>) => onUpdate({ nudge_lab: { ...nudgeLab, ...patch } });
  const updateGovernance = (patch: Partial<AnticipatorySoulConfig['director_governance']>) => onUpdate({ director_governance: { ...governance, ...patch } });
  return <div className="space-y-5">
    <Panel icon={BrainCircuit} title="Soul Score Mission" subtitle="Tell Soul what success means for this page. It never assumes e-commerce." enabled={enabled}>
      <div className="space-y-3">
        <label className="block text-[10px] uppercase tracking-wider text-neutral-500">Page mission<textarea disabled={disabled} className={`${inputClass} mt-1 min-h-24 resize-y`} value={mission.purpose} onChange={e => updateMission({ purpose: e.target.value })} placeholder="Example: Guide Vyxel Flow users through setup and unblock them." /></label>
        <label className="block text-[10px] uppercase tracking-wider text-neutral-500">Success definition<textarea disabled={disabled} className={`${inputClass} mt-1 min-h-20 resize-y`} value={mission.success_definition} onChange={e => updateMission({ success_definition: e.target.value })} placeholder="Example: User connects their Meta page and completes the first test message." /></label>
        <Slider disabled={disabled} value={Math.round(constitution.auto_send_min_confidence * 100)} min={50} max={95} step={5} label="Automatic-send confidence" formatValue={v => `${v}%`} onChange={e => updatePolicy({ auto_send_min_confidence: e.target.value / 100 })} />
      </div>
    </Panel>
    <Panel icon={Scale} title="Contact Constitution" subtitle="One enforceable policy for timing, frequency, safety, and protocol collisions." enabled={enabled}>
      <div className="grid sm:grid-cols-2 gap-3">
        <label className="text-[10px] uppercase text-neutral-500">Timezone<input disabled={disabled} className={`${inputClass} mt-1`} value={constitution.timezone} onChange={e => updatePolicy({ timezone: e.target.value })} /></label>
        <label className="text-[10px] uppercase text-neutral-500">Sensitive topics<input disabled={disabled} className={`${inputClass} mt-1`} value={constitution.sensitive_topics.join(', ')} onChange={e => updatePolicy({ sensitive_topics: e.target.value.split(',').map(v => v.trim()).filter(Boolean) })} placeholder="medical, legal, refunds" /></label>
        <Slider disabled={disabled} value={constitution.max_proactive_per_7d} min={1} max={5} step={1} label="7-day contact budget" formatValue={v => `${v} messages`} onChange={e => updatePolicy({ max_proactive_per_7d: Number(e.target.value) })} />
        <Slider disabled={disabled} value={constitution.min_gap_hours} min={1} max={48} step={1} label="Minimum contact gap" formatValue={v => `${v}h`} onChange={e => updatePolicy({ min_gap_hours: Number(e.target.value) })} />
        <Slider disabled={disabled} value={constitution.quiet_hours_start} min={0} max={23} step={1} label="Quiet starts" formatValue={v => `${v}:00`} onChange={e => updatePolicy({ quiet_hours_start: Number(e.target.value) })} />
        <Slider disabled={disabled} value={constitution.quiet_hours_end} min={0} max={23} step={1} label="Quiet ends" formatValue={v => `${v}:00`} onChange={e => updatePolicy({ quiet_hours_end: Number(e.target.value) })} />
      </div>
    </Panel>
    <Panel icon={FlaskConical} title="Causal Nudge Lab" subtitle="Safely learns which approved continuation strategy works for this mission." enabled={enabled}>
      <div className="space-y-3"><SwitchRow label="Enable controlled strategy learning" checked={nudgeLab.enabled} disabled={disabled} onChange={next => updateLab({ enabled: next })} /><Slider disabled={disabled} value={Math.round(nudgeLab.exploration_rate * 100)} min={0} max={40} step={5} label="Exploration" formatValue={v => `${v}%`} onChange={e => updateLab({ exploration_rate: e.target.value / 100 })} /><Slider disabled={disabled} value={nudgeLab.min_samples} min={5} max={100} step={5} label="Minimum samples" onChange={e => updateLab({ min_samples: Number(e.target.value) })} /></div>
    </Panel>
    <Panel icon={ShieldCheck} title="Director × Soul" subtitle="Director automatically removes strategy arms that cross the negative-outcome threshold." enabled={enabled}>
      <div className="space-y-3"><SwitchRow label="Enable autonomous strategy governance" checked={governance.enabled} disabled={disabled} onChange={next => updateGovernance({ enabled: next })} /><Slider disabled={disabled} value={Math.round(governance.negative_rate_threshold * 100)} min={5} max={50} step={5} label="Pause at negative rate" formatValue={v => `${v}%`} onChange={e => updateGovernance({ negative_rate_threshold: e.target.value / 100 })} /></div>
    </Panel>
  </div>;
}
