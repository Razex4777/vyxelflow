/**
 * General · Human Takeover & Smart Resume
 * ─────────────────────────────────────────────────────────────────────────
 * Baseline behavior (independent of the Urgence protocol): when a human agent
 * replies from Messenger/Inbox the AI steps aside for that customer, then
 * auto-resumes once the human goes quiet. All four levers persist to
 * chatbot_settings via updateSettings.
 *
 *   • human_takeover_enabled  — master switch (mute AI on human reply)
 *   • resume_timeout_minutes  — inactivity window before the AI resumes
 *   • max_unattended_messages — client messages before the AI resumes (1 = next msg)
 *   • proactive_resume        — actively answer a client left waiting (cron-driven)
 *
 * Razex Xelite — self-contained, mirrors the General page aesthetic (#c5f04a).
 */

import { useId } from 'react';
import { motion } from 'framer-motion';
import { UserCog, Info } from 'lucide-react';
import { Card, CardContent } from '@/global/components/ui';
import { cn } from '@/utils/cn';
import type { ChatbotSettings } from '@/supabase/types';

interface TakeoverCardProps {
  settings: ChatbotSettings | null;
  updateSettings: (updates: Partial<ChatbotSettings>) => void;
}

const ACCENT = '#c5f04a';

export const TakeoverCard = ({ settings, updateSettings }: TakeoverCardProps) => {
  const settingsLoaded = settings !== null;
  const enabled = settings?.human_takeover_enabled ?? true;
  const inactivity = settings?.resume_timeout_minutes ?? 5;
  const unattended = settings?.max_unattended_messages ?? 1;
  const proactive = settings?.proactive_resume ?? true;
  const sectionDisabled = !enabled || !settingsLoaded;
  const dim = sectionDisabled ? 'opacity-40 pointer-events-none' : '';

  return (
    <Card className="border bg-[#1a1b23] border-white/[0.06]">
      <CardContent className="p-6 space-y-6">
        {/* Header + master switch */}
        <div className="flex items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <div className="p-2.5 rounded-xl bg-[#c5f04a]/10 text-[#c5f04a]"><UserCog className="w-5 h-5" /></div>
            <div>
              <h3 className="text-sm font-semibold text-neutral-100">Human Takeover & Auto-Resume</h3>
              <p className="text-[11px] text-neutral-500">When you reply yourself, the AI steps aside — then quietly resumes.</p>
            </div>
          </div>
          <Switch checked={enabled} onClick={() => updateSettings({ human_takeover_enabled: !enabled })} ariaLabel="Human takeover enabled" disabled={!settingsLoaded} />
        </div>

        <div className={cn('space-y-6', dim)}>
          {/* Inactivity resume */}
          <Slider
            label="AI resume — inactivity"
            hint="If you don't reply for this long, the AI takes back over. Every reply you send resets the timer."
            value={inactivity}
            min={0}
            max={30}
            display={inactivity === 0 ? 'Off' : `${inactivity} min`}
            onChange={(v) => updateSettings({ resume_timeout_minutes: v })}
            disabled={sectionDisabled}
          />

          {/* Unattended message counter */}
          <Slider
            label="AI resume — waiting messages"
            hint="If the client sends this many messages with no reply from you, the AI resumes. 1 = the very next message wakes it."
            value={unattended}
            min={0}
            max={10}
            display={unattended === 0 ? 'Off' : `${unattended} msg${unattended === 1 ? '' : 's'}`}
            onChange={(v) => updateSettings({ max_unattended_messages: v })}
            disabled={sectionDisabled}
          />

          {/* Proactive resume toggle */}
          <div className="flex items-center justify-between gap-4 p-4 rounded-xl bg-black/30 border border-white/[0.05]">
            <div className="space-y-0.5">
              <div className="flex items-center gap-2">
                <span className="text-xs font-bold text-neutral-200 uppercase tracking-wider">Proactive resume</span>
                <span className="text-[9px] font-black uppercase tracking-wider px-1.5 py-0.5 rounded bg-[#c5f04a]/10 text-[#c5f04a]">Recommended</span>
              </div>
              <p className="text-[11px] text-neutral-500">Don't wait for the client to re-ping — the AI answers a waiting client on its own once you've gone quiet.</p>
            </div>
            <Switch checked={proactive} onClick={() => updateSettings({ proactive_resume: !proactive })} ariaLabel="Proactive resume" disabled={sectionDisabled} />
          </div>
        </div>
      </CardContent>
    </Card>
  );
};

// ─────────────────────────────────────────────────────────────────────────

function Switch({ checked, onClick, ariaLabel, disabled }: { checked: boolean; onClick: () => void; ariaLabel: string; disabled?: boolean }) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={ariaLabel}
      disabled={disabled}
      onClick={onClick}
      className={cn(
        'relative shrink-0 inline-flex items-center w-[44px] h-[24px] rounded-full transition-colors duration-300 outline-none',
        disabled ? 'cursor-not-allowed' : 'cursor-pointer',
        checked ? 'bg-[#c5f04a]' : 'bg-white/[0.08] border border-white/[0.1]',
      )}
    >
      <motion.span
        animate={{ x: checked ? 20 : 2 }}
        transition={{ type: 'spring', stiffness: 600, damping: 32 }}
        className={cn('absolute top-[3px] left-0 w-[18px] h-[18px] rounded-full', checked ? 'bg-[#0a0b0d]' : 'bg-neutral-400')}
      />
    </button>
  );
}

interface SliderProps {
  label: string;
  hint: string;
  value: number;
  min: number;
  max: number;
  display: string;
  onChange: (v: number) => void;
  disabled?: boolean;
}

function Slider({ label, hint, value, min, max, display, onChange, disabled }: SliderProps) {
  const inputId = useId();
  return (
    <div className="space-y-3">
      <div className="flex justify-between items-center">
        <div className="flex items-center gap-2">
          <span className="text-[10px] font-black text-neutral-500 uppercase tracking-widest">{label}</span>
          <span className="group relative">
            <Info className="w-3 h-3 text-neutral-600 cursor-help" />
            <span className="kb-tooltip kb-tooltip-top w-56 !whitespace-normal leading-relaxed !p-2">
              {hint}
            </span>
          </span>
        </div>
        <span className="text-xs font-black" style={{ color: ACCENT }}>{display}</span>
      </div>
      <div className="relative flex items-center w-full h-5">
        <div className="absolute w-full h-1.5 bg-neutral-900/80 rounded-full overflow-hidden border border-white/5">
          <div className="h-full transition-all duration-150 ease-out" style={{ width: `${((value - min) / (max - min)) * 100}%`, backgroundColor: ACCENT }} />
        </div>
        <label htmlFor={inputId} className="sr-only">{label}</label>
        <input
          id={inputId}
          type="range"
          min={min}
          max={max}
          step={1}
          value={value}
          disabled={disabled}
          onChange={(e) => onChange(parseInt(e.target.value, 10))}
          className="absolute w-full h-full appearance-none bg-transparent cursor-pointer z-10 focus:outline-none [&::-webkit-slider-thumb]:appearance-none [&::-webkit-slider-thumb]:w-4 [&::-webkit-slider-thumb]:h-4 [&::-webkit-slider-thumb]:rounded-full [&::-webkit-slider-thumb]:bg-white [&::-webkit-slider-thumb]:border [&::-webkit-slider-thumb]:border-neutral-200 [&::-webkit-slider-thumb]:shadow-md [&::-webkit-slider-thumb]:hover:scale-110 [&::-webkit-slider-thumb]:transition-all [&::-moz-range-thumb]:w-4 [&::-moz-range-thumb]:h-4 [&::-moz-range-thumb]:rounded-full [&::-moz-range-thumb]:bg-white [&::-moz-range-thumb]:border [&::-moz-range-thumb]:border-neutral-200 [&::-moz-range-thumb]:shadow-md [&::-moz-range-thumb]:transition-all"
        />
      </div>
      <div className="flex justify-between text-[10px] font-black text-neutral-600 uppercase tracking-widest">
        <span>{min === 0 ? 'Off' : min}</span>
        <span>{max}</span>
      </div>
    </div>
  );
}
