import { useState, useEffect, useRef } from 'react';
import { useOutletContext } from 'react-router-dom';
import { motion } from 'framer-motion';
import { usePage } from '../../../../../../global/contexts/PageContext';
import { Brain, Save, Check, AlertCircle } from 'lucide-react';
import { Card, CardContent, Button } from '../../../../../../global/components/ui';
import { cn } from '../../../../../../utils/cn';
import type {
  AISettingsContextType,
  PreferredLanguage,
  ConversationStyle,
} from '../../../../../../supabase/types';
import { useSystemMetrics } from './useSystemMetrics';
import {
  PageHeader,
  PowerHero,
  LanguagePicker,
  StyleStrip,
  StatsGrid,
  HealthCard,
  TakeoverCard,
  AskOwnerCard,
  OwnerHotlineCard,
} from './components';
import { PERSONALITY_TEMPLATES } from '../personality/templates/data';

/* ─── General page — merged with Personality ── */

const MAX_PROMPT_LENGTH = 2000;

const GeneralSettings = () => {
  const { settings, updateSettings } = useOutletContext<AISettingsContextType>();
  const { selectedPage } = usePage();
  const { metrics, loading: metricsLoading } = useSystemMetrics();

  const isActive = !!settings?.chatbot_active;

  // Personality state (merged from personality page)
  const [localPrompt, setLocalPrompt] = useState(settings?.system_prompt_custom || '');
  const [localTemperature, setLocalTemperature] = useState(settings?.temperature || 0.7);
  const [selectedTemplate, setSelectedTemplate] = useState<string | null>(null);
  const temperatureTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  // Sync prompt from settings and auto-detect template
  useEffect(() => {
    const prompt = settings?.system_prompt_custom || '';
    setLocalPrompt(prompt);
    const matchingTemplate = PERSONALITY_TEMPLATES.find(t => t.prompt === prompt);
    setSelectedTemplate(matchingTemplate ? matchingTemplate.id : null);
  }, [settings?.system_prompt_custom]);

  useEffect(() => {
    if (settings?.temperature !== undefined) {
      setLocalTemperature(settings.temperature);
    }
  }, [settings?.temperature]);

  useEffect(() => {
    return () => {
      if (temperatureTimeoutRef.current) clearTimeout(temperatureTimeoutRef.current);
    };
  }, []);

  const applyTemplate = (templateId: string) => {
    const template = PERSONALITY_TEMPLATES.find(t => t.id === templateId);
    if (template) {
      setSelectedTemplate(templateId);
      setLocalPrompt(template.prompt);
      updateSettings({
        system_prompt_custom: template.prompt,
        is_custom_prompt_enabled: true,
      });
    }
  };

  const handlePromptChange = (e: React.ChangeEvent<HTMLTextAreaElement>) => {
    const value = e.target.value;
    if (value.length <= MAX_PROMPT_LENGTH) {
      setLocalPrompt(value);
    }
  };

  return (
    <motion.div
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      transition={{ duration: 0.3 }}
      className="space-y-5 w-full pb-12"
    >
      {/* Welcome banner */}
      <PageHeader
        isActive={isActive}
        pageName={selectedPage?.page_name || null}
      />

      {/* Power hero — full width master switch */}
      <PowerHero
        isActive={isActive}
        onToggle={() => updateSettings({ chatbot_active: !isActive })}
      />

      {/* Language + Style — two-column quick config */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <LanguagePicker
          value={settings?.preferred_language}
          onChange={(lang: PreferredLanguage) =>
            updateSettings({ preferred_language: lang })
          }
        />
        <StyleStrip
          value={settings?.conversation_style}
          onChange={(style: ConversationStyle) =>
            updateSettings({ conversation_style: style })
          }
        />
      </div>

      {/* Human Takeover & Auto-Resume — baseline behavior (not gated by any protocol) */}
      <TakeoverCard settings={settings} updateSettings={updateSettings} />

      {/* Ask the Owner — knowledge-gap escalation (baseline; feeds the Owner Inbox) */}
      <AskOwnerCard settings={settings} updateSettings={updateSettings} />

      {/* Owner Hotline — link your personal Messenger; escalations DM you + you answer in-chat */}
      <OwnerHotlineCard />

      {/* ── Persona Gallery (merged from Personality page) ── */}
      <div className="space-y-4">
        <div className="flex items-center gap-2">
          <h3 className="text-sm font-semibold text-neutral-200">Select a Persona</h3>
        </div>
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-6 gap-3">
          {PERSONALITY_TEMPLATES.map((template) => (
            <button
              key={template.id}
              onClick={() => applyTemplate(template.id)}
              className={cn(
                'relative flex flex-col items-center p-3 sm:p-5 rounded-2xl border text-center h-full transition-colors duration-150',
                selectedTemplate === template.id
                  ? 'bg-[#c5f04a]/10 border-[#c5f04a]/30 shadow-lg shadow-[#c5f04a]/5'
                  : 'bg-[#1a1b23] border-white/[0.06] hover:border-white/[0.12] hover:bg-white/[0.02]'
              )}
            >
              <div className="relative mb-3 sm:mb-4 w-10 h-10 sm:w-14 sm:h-14 pointer-events-none">
                <img
                  src={template.avatar}
                  alt={template.name}
                  className="w-full h-full object-contain drop-shadow-sm"
                />
                {selectedTemplate === template.id && (
                  <div className="absolute -top-1 -right-1 sm:-top-1.5 sm:-right-1.5 w-4 h-4 sm:w-5 sm:h-5 rounded-full bg-[#c5f04a] text-black flex items-center justify-center shadow-md ring-2 ring-[#1a1b23]">
                    <Check className="w-2.5 h-2.5 sm:w-3 sm:h-3" />
                  </div>
                )}
              </div>
              <h4 className="font-medium text-xs sm:text-sm mb-0.5 sm:mb-1 text-white">
                {template.name}
              </h4>
              <span className="text-[8px] sm:text-[10px] uppercase font-bold tracking-wider opacity-90 text-[#c5f04a]">
                {template.role}
              </span>
            </button>
          ))}
        </div>
      </div>

      {/* ── Creativity + Custom Instructions (merged from Personality page) ── */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
        {/* Left: Creativity slider */}
        <div className="lg:col-span-4">
          <Card className="h-full border bg-[#1a1b23] border-white/[0.06]">
            <CardContent className="p-6 space-y-6">
              <div className="space-y-4">
                <div className="flex items-center justify-between">
                  <label className="text-sm font-medium text-neutral-200">
                    Creativity Level
                  </label>
                  <span className="text-xs font-mono tabular-nums px-2 py-1 rounded-md bg-white/[0.04] text-white">
                    {localTemperature.toFixed(1)} / 2.0
                  </span>
                </div>
                <div className="relative flex items-center w-full h-5 pt-2 pb-1">
                  <div className="absolute w-full h-1.5 bg-white/[0.06] rounded-full overflow-hidden border border-white/[0.04]">
                    <div
                      className="h-full bg-[#c5f04a] transition-all duration-150 ease-out"
                      style={{ width: `${(localTemperature / 2) * 100}%` }}
                    />
                  </div>
                  <input
                    type="range"
                    min={0}
                    max={200}
                    step={5}
                    value={localTemperature * 100}
                    onChange={(e) => {
                      const newVal = Number(e.target.value) / 100;
                      setLocalTemperature(newVal);
                      if (temperatureTimeoutRef.current) clearTimeout(temperatureTimeoutRef.current);
                      temperatureTimeoutRef.current = setTimeout(() => {
                        updateSettings({ temperature: newVal });
                      }, 500);
                    }}
                    aria-label="Creativity Level"
                    className="absolute w-full h-full appearance-none bg-transparent cursor-pointer z-10 focus:outline-none [&::-webkit-slider-thumb]:appearance-none [&::-webkit-slider-thumb]:w-4 [&::-webkit-slider-thumb]:h-4 [&::-webkit-slider-thumb]:rounded-full [&::-webkit-slider-thumb]:bg-white [&::-webkit-slider-thumb]:border [&::-webkit-slider-thumb]:border-neutral-200 [&::-webkit-slider-thumb]:shadow-md [&::-webkit-slider-thumb]:hover:scale-110 [&::-webkit-slider-thumb]:transition-all [&::-moz-range-thumb]:w-4 [&::-moz-range-thumb]:h-4 [&::-moz-range-thumb]:rounded-full [&::-moz-range-thumb]:bg-white [&::-moz-range-thumb]:border [&::-moz-range-thumb]:border-neutral-200 [&::-moz-range-thumb]:shadow-md [&::-moz-range-thumb]:transition-all"
                  />
                </div>
                <div className="flex justify-between text-[10px] uppercase tracking-wider font-semibold text-neutral-500">
                  <span>Focused (0.0)</span>
                  <span>Creative (2.0)</span>
                </div>
              </div>
            </CardContent>
          </Card>
        </div>

        {/* Right: Custom Instruction Editor */}
        <div className="lg:col-span-8">
          <Card className="h-full flex flex-col border overflow-hidden bg-[#1a1b23] border-white/[0.06]">
            <div className="px-4 py-4 sm:px-6 border-b border-white/[0.06] flex flex-col sm:flex-row items-center justify-between gap-4">
              <div className="flex items-center gap-2 self-start sm:self-auto">
                <Brain className="w-4 h-4 text-[#c5f04a]" />
                <h3 className="text-sm font-semibold text-neutral-200">
                  System Instructions
                </h3>
              </div>
              <div className="flex items-center gap-2 sm:gap-3 w-full sm:w-auto overflow-x-auto pb-1 sm:pb-0">
                <div className="flex items-center gap-2 mr-1 sm:mr-2 border-r border-white/10 pr-3 sm:pr-4 shrink-0">
                  <span className="text-[10px] font-bold uppercase tracking-widest text-neutral-500">
                    {settings?.is_custom_prompt_enabled ? 'Enabled' : 'Disabled'}
                  </span>
                  <button
                    type="button"
                    role="switch"
                    aria-checked={!!settings?.is_custom_prompt_enabled}
                    onClick={() => updateSettings({ is_custom_prompt_enabled: !settings?.is_custom_prompt_enabled })}
                    className={cn(
                      'relative shrink-0 inline-flex items-center w-[44px] h-[24px] rounded-full transition-colors duration-300 outline-none cursor-pointer',
                      settings?.is_custom_prompt_enabled
                        ? 'bg-[#c5f04a]'
                        : 'bg-white/[0.08] border border-white/[0.1]'
                    )}
                  >
                    <motion.span
                      animate={{ x: settings?.is_custom_prompt_enabled ? 20 : 2 }}
                      transition={{ type: 'spring', stiffness: 600, damping: 32 }}
                      className={cn(
                        'absolute top-[3px] left-0 w-[18px] h-[18px] rounded-full transition-colors duration-200',
                        settings?.is_custom_prompt_enabled ? 'bg-[#0a0b0d]' : 'bg-neutral-400'
                      )}
                    />
                  </button>
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={() => setLocalPrompt('')}
                    className="h-8 text-[10px] sm:text-xs font-medium px-2 sm:px-3"
                    disabled={!settings?.is_custom_prompt_enabled}
                  >
                    Clear
                  </Button>
                  <Button
                    size="sm"
                    onClick={() => updateSettings({ system_prompt_custom: localPrompt })}
                    disabled={!settings?.is_custom_prompt_enabled || localPrompt === settings?.system_prompt_custom}
                    variant={localPrompt !== settings?.system_prompt_custom ? 'primary' : 'secondary'}
                    className="h-8 text-[10px] sm:text-xs gap-1.5 sm:gap-2 min-w-[90px] sm:min-w-[110px]"
                  >
                    <Save className="w-3 sm:w-3.5 h-3 sm:h-3.5" />
                    {localPrompt !== settings?.system_prompt_custom ? 'Save Changes' : 'Saved'}
                  </Button>
                </div>
              </div>
            </div>

            <div className="flex-1 relative">
              <textarea
                value={localPrompt}
                onChange={handlePromptChange}
                disabled={!settings?.is_custom_prompt_enabled}
                placeholder={settings?.is_custom_prompt_enabled
                  ? 'Describe exactly how your AI should behave, what it should know, and how it should interact with users...'
                  : 'Enable custom mode to edit the system instructions manually.'}
                className={cn(
                  'w-full h-full min-h-[300px] sm:min-h-[400px] p-4 sm:p-8 bg-transparent border-0 resize-none text-[13px] sm:text-sm leading-relaxed outline-none transition-colors font-sans',
                  'text-neutral-200 placeholder:text-neutral-600',
                  !settings?.is_custom_prompt_enabled && 'opacity-50 cursor-not-allowed select-none grayscale'
                )}
              />
              <div className="absolute bottom-4 right-6 flex items-center gap-2">
                {localPrompt.length >= MAX_PROMPT_LENGTH && (
                  <div className="flex items-center gap-1.5 text-xs text-amber-500 bg-amber-500/10 px-2 py-1 rounded-md">
                    <AlertCircle className="w-3 h-3" />
                    <span>Limit reached</span>
                  </div>
                )}
                <div className="text-xs font-medium py-1 px-2.5 rounded-md bg-white/[0.03] text-neutral-500">
                  {localPrompt.length} / {MAX_PROMPT_LENGTH} characters
                </div>
              </div>
            </div>
          </Card>
        </div>
      </div>

      {/* Live metrics — 4 stat cards with sparklines */}
      <StatsGrid metrics={metrics} loading={metricsLoading} />

      {/* System health signals */}
      <HealthCard />
    </motion.div>
  );
};

export default GeneralSettings;
