import { motion } from 'framer-motion';
import {
  Sparkles, User, MessageSquare, Brain, Zap,
  PartyPopper, HeartHandshake, TrendingUp, Crown, ArrowUpRight,
} from 'lucide-react';
import { Link } from 'react-router-dom';
import { cn } from '../../../../../../../utils/cn';
import type { ConversationStyle } from '../../../../../../../supabase/types';

interface StyleStripProps {
  value: ConversationStyle | undefined;
  onChange: (style: ConversationStyle) => void;
}

const STYLES: { value: ConversationStyle; label: string; icon: typeof Sparkles; hint: string }[] = [
  { value: 'friendly',     label: 'Friendly',     icon: Sparkles,       hint: 'Warm & welcoming' },
  { value: 'professional', label: 'Professional', icon: User,           hint: 'Polished & trusted' },
  { value: 'casual',       label: 'Casual',       icon: MessageSquare,  hint: 'Easy-going chat' },
  { value: 'formal',       label: 'Formal',       icon: Brain,          hint: 'By the book' },
  { value: 'concise',      label: 'Concise',      icon: Zap,            hint: 'Get to the point' },
  { value: 'playful',      label: 'Playful',      icon: PartyPopper,    hint: 'Fun & full of energy' },
  { value: 'empathetic',   label: 'Empathetic',   icon: HeartHandshake, hint: 'Caring & understanding' },
  { value: 'persuasive',   label: 'Persuasive',   icon: TrendingUp,     hint: 'Guides to the sale' },
  { value: 'luxury',       label: 'Luxury',       icon: Crown,          hint: 'VIP concierge treatment' },
];

/* ─── Conversation style — one-row segmented selector ──── */

export const StyleStrip = ({ value, onChange }: StyleStripProps) => {
  const active = STYLES.find((s) => s.value === value) || STYLES[0];

  return (
    <motion.div
      whileHover={{ y: -3, transition: { duration: 0.25, ease: 'easeOut' } }}
      className="relative rounded-2xl bg-[#1a1b23] border border-white/[0.06] hover:border-white/[0.12] transition-colors duration-300 overflow-hidden p-5"
    >
      <div
        className="absolute top-0 left-0 w-full h-px pointer-events-none"
        style={{
          background:
            'linear-gradient(90deg, transparent 10%, rgba(255,255,255,0.04) 50%, transparent 90%)',
        }}
      />

      {/* Header */}
      <div className="flex items-center justify-between mb-4">
        <div className="flex items-center gap-2.5">
          <div
            className="w-9 h-9 rounded-xl flex items-center justify-center"
            style={{
              backgroundColor: '#c5f04a14',
              boxShadow: '0 0 0 1px #c5f04a20, 0 0 10px -3px #c5f04a15',
            }}
          >
            <active.icon className="w-4 h-4 text-[#c5f04a]" />
          </div>
          <div>
            <h3 className="text-white font-semibold text-sm leading-tight">Conversation Style</h3>
            <p className="text-[11px] text-neutral-500 mt-0.5">{active.hint}</p>
          </div>
        </div>
        <Link
          to="/dashboard/general"
          className="flex items-center gap-1 text-[11px] font-semibold text-[#c5f04a] hover:text-[#d4ff5a] transition-colors"
        >
          Personality
          <ArrowUpRight className="w-3.5 h-3.5" />
        </Link>
      </div>

      {/* Segmented row */}
      <div className="grid grid-cols-3 sm:grid-cols-4 xl:grid-cols-5 gap-1.5 p-1 rounded-xl bg-white/[0.03] border border-white/[0.04]">
        {STYLES.map((s) => {
          const isSelected = value === s.value;
          const Icon = s.icon;
          return (
            <button
              key={s.value}
              onClick={() => onChange(s.value)}
              aria-pressed={isSelected}
              className={cn(
                'relative flex flex-col items-center justify-center gap-1 px-2 py-2.5 rounded-lg transition-all duration-200 cursor-pointer',
                isSelected
                  ? 'bg-[#c5f04a] text-[#0a0b0d]'
                  : 'text-neutral-400 hover:text-white hover:bg-white/[0.04]'
              )}
              style={{
                boxShadow: isSelected
                  ? '0 0 14px -4px rgba(197,240,74,0.5), inset 0 1px 1px rgba(255,255,255,0.2)'
                  : undefined,
              }}
            >
              <Icon className="w-3.5 h-3.5" strokeWidth={isSelected ? 2.5 : 2} />
              <span className="text-[10px] font-bold uppercase tracking-wider leading-none">
                {s.label}
              </span>
            </button>
          );
        })}
      </div>
    </motion.div>
  );
};
