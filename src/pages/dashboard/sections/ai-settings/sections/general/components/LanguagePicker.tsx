import { motion } from 'framer-motion';
import { Globe, Check } from 'lucide-react';
import { cn } from '../../../../../../../utils/cn';
import type { PreferredLanguage } from '../../../../../../../supabase/types';

interface LanguagePickerProps {
  value: PreferredLanguage | undefined;
  onChange: (lang: PreferredLanguage) => void;
}

interface LangOption {
  value: PreferredLanguage;
  label: string;
  nativeName: string;
  flag: string;
  hint: string;
}

const LANGUAGES: LangOption[] = [
  { value: 'auto',  label: 'Auto-detect', nativeName: 'Auto',      flag: '🤖', hint: 'Match the customer' },
  { value: 'en_US', label: 'English',     nativeName: 'English',   flag: '🇺🇸', hint: 'US English' },
  { value: 'fr_FR', label: 'French',      nativeName: 'Français',  flag: '🇫🇷', hint: 'France French' },
  { value: 'ar_DZ', label: 'Darija',      nativeName: 'الدارجة',   flag: '🇩🇿', hint: 'Algerian Darija' },
  { value: 'ar_SA', label: 'Arabic',      nativeName: 'الفصحى',    flag: '🇸🇦', hint: 'Modern Standard Arabic' },
  { value: 'ar_EG', label: 'Egyptian',    nativeName: 'مصري',      flag: '🇪🇬', hint: 'Egyptian Arabic' },
  { value: 'es_ES', label: 'Spanish',     nativeName: 'Español',   flag: '🇪🇸', hint: 'Castilian Spanish' },
  { value: 'de_DE', label: 'German',      nativeName: 'Deutsch',   flag: '🇩🇪', hint: 'Standard German' },
  { value: 'it_IT', label: 'Italian',     nativeName: 'Italiano',  flag: '🇮🇹', hint: 'Standard Italian' },
  { value: 'pt_BR', label: 'Portuguese',  nativeName: 'Português', flag: '🇧🇷', hint: 'Brazilian Portuguese' },
  { value: 'tr_TR', label: 'Turkish',     nativeName: 'Türkçe',    flag: '🇹🇷', hint: 'Standard Turkish' },
];

/* ─── Language picker — quick-select tile with chartreuse highlight ─ */

export const LanguagePicker = ({ value, onChange }: LanguagePickerProps) => {
  return (
    <motion.div
      whileHover={{ y: -3, transition: { duration: 0.25, ease: 'easeOut' } }}
      className="relative rounded-2xl bg-[#1a1b23] border border-white/[0.06] hover:border-white/[0.12] transition-colors duration-300 overflow-hidden p-5"
    >
      {/* Top edge highlight */}
      <div
        className="absolute top-0 left-0 w-full h-px pointer-events-none"
        style={{
          background:
            'linear-gradient(90deg, transparent 10%, rgba(255,255,255,0.04) 50%, transparent 90%)',
        }}
      />

      <div className="flex items-center justify-between mb-4">
        <div className="flex items-center gap-2.5">
          <div
            className="w-9 h-9 rounded-xl flex items-center justify-center"
            style={{
              backgroundColor: '#60a5fa14',
              boxShadow: '0 0 0 1px #60a5fa20, 0 0 10px -3px #60a5fa15',
            }}
          >
            <Globe className="w-4 h-4 text-[#60a5fa]" />
          </div>
          <div>
            <h3 className="text-white font-semibold text-sm leading-tight">Reply Language</h3>
            <p className="text-[11px] text-neutral-500 mt-0.5">How your bot speaks back</p>
          </div>
        </div>
      </div>

      <div className="grid grid-cols-2 sm:grid-cols-3 xl:grid-cols-4 gap-2">
        {LANGUAGES.map((lang) => {
          const isSelected = value === lang.value;
          return (
            <button
              key={lang.value}
              onClick={() => onChange(lang.value)}
              aria-pressed={isSelected}
              className={cn(
                'group/tile relative flex flex-col items-center justify-center gap-1 px-2 py-2.5 rounded-xl border text-center transition-all duration-200 cursor-pointer',
                isSelected
                  ? 'bg-[#c5f04a]/[0.08] border-[#c5f04a]/30 text-white'
                  : 'bg-white/[0.02] border-white/[0.06] text-neutral-400 hover:bg-white/[0.04] hover:border-white/[0.12] hover:text-white'
              )}
              style={{
                boxShadow: isSelected
                  ? '0 0 16px -6px rgba(197,240,74,0.35)'
                  : undefined,
              }}
            >
              {isSelected && (
                <span className="absolute -top-1.5 -right-1.5 w-4 h-4 rounded-full bg-[#c5f04a] flex items-center justify-center shadow-md">
                  <Check className="w-2.5 h-2.5 text-[#0a0b0d]" strokeWidth={3} />
                </span>
              )}
              <span className="flex items-center gap-1.5 text-xs font-bold leading-none">
                <span className="text-sm leading-none">{lang.flag}</span>
                {lang.label}
              </span>
              <span className="text-[10px] font-medium leading-none opacity-70">
                {lang.nativeName}
              </span>
            </button>
          );
        })}
      </div>

      {/* Active hint row */}
      <div className="mt-4 pt-3 border-t border-white/[0.04] flex items-center justify-between text-[11px]">
        <span className="text-neutral-500 font-medium">Currently set to</span>
        <span className="text-[#c5f04a] font-bold">
          {LANGUAGES.find((l) => l.value === value)?.nativeName || 'Auto'}
          <span className="text-neutral-500 font-normal mx-1.5">·</span>
          <span className="text-neutral-400 font-medium">
            {LANGUAGES.find((l) => l.value === value)?.hint || 'Match the customer'}
          </span>
        </span>
      </div>
    </motion.div>
  );
};
