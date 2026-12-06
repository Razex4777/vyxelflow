import { useState, useEffect, useRef } from 'react';
import { useOutletContext } from 'react-router-dom';
import {
    Brain, MessageSquare, Sparkles,
    User, Save, Check, AlertCircle, Zap,
    PartyPopper, HeartHandshake, TrendingUp, Crown
} from 'lucide-react';
import { motion } from 'framer-motion';
import { Card, CardContent, Button, Slider, Toggle } from '../../../../../../global/components/ui';
import { cn } from '../../../../../../utils/cn';
import type { AISettingsContextType, PreferredLanguage, ConversationStyle } from '../../../../../../supabase/types';
import { PERSONALITY_TEMPLATES } from './templates/data';



const LANGUAGE_MAP: { label: string; value: PreferredLanguage; flag: string }[] = [
    { label: 'Auto-detect', value: 'auto', flag: '🤖' },
    { label: 'English', value: 'en_US', flag: '🇺🇸' },
    { label: 'Français', value: 'fr_FR', flag: '🇫🇷' },
    { label: 'الدارجة (DZ)', value: 'ar_DZ', flag: '🇩🇿' },
    { label: 'الفصحى (SA)', value: 'ar_SA', flag: '🇸🇦' },
    { label: 'مصري (EG)', value: 'ar_EG', flag: '🇪🇬' },
    { label: 'Español', value: 'es_ES', flag: '🇪🇸' },
    { label: 'Deutsch', value: 'de_DE', flag: '🇩🇪' },
    { label: 'Italiano', value: 'it_IT', flag: '🇮🇹' },
    { label: 'Português', value: 'pt_BR', flag: '🇧🇷' },
    { label: 'Türkçe', value: 'tr_TR', flag: '🇹🇷' }
];

const STYLE_MAP: { label: string; value: ConversationStyle; icon: any }[] = [
    { label: 'Friendly', value: 'friendly', icon: Sparkles },
    { label: 'Professional', value: 'professional', icon: User },
    { label: 'Casual', value: 'casual', icon: MessageSquare },
    { label: 'Formal', value: 'formal', icon: Brain },
    { label: 'Concise', value: 'concise', icon: Zap },
    { label: 'Playful', value: 'playful', icon: PartyPopper },
    { label: 'Empathetic', value: 'empathetic', icon: HeartHandshake },
    { label: 'Persuasive', value: 'persuasive', icon: TrendingUp },
    { label: 'Luxury', value: 'luxury', icon: Crown }
];

const MAX_PROMPT_LENGTH = 2000;

const PersonalitySettings = () => {
    const { settings, updateSettings } = useOutletContext<AISettingsContextType>();

    // Local state for immediate UI feedback
    const [localPrompt, setLocalPrompt] = useState(settings?.system_prompt_custom || '');
    const [localTemperature, setLocalTemperature] = useState(settings?.temperature || 0.7);
    const [selectedTemplate, setSelectedTemplate] = useState<string | null>(null);

    // Ref for debouncing temperature updates
    const temperatureTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);

    // Sync prompt from settings and auto-detect template
    useEffect(() => {
        const prompt = settings?.system_prompt_custom || '';
        setLocalPrompt(prompt);

        // Auto-select template if prompt matches perfectly
        const matchingTemplate = PERSONALITY_TEMPLATES.find(t => t.prompt === prompt);
        if (matchingTemplate) {
            setSelectedTemplate(matchingTemplate.id);
        } else {
            setSelectedTemplate(null);
        }
    }, [settings?.system_prompt_custom]);

    // Sync temperature from settings (separate effect for proper dependency tracking)
    useEffect(() => {
        if (settings?.temperature !== undefined) {
            setLocalTemperature(settings.temperature);
        }
    }, [settings?.temperature]);

    // Cleanup timeout on unmount
    useEffect(() => {
        return () => {
            if (temperatureTimeoutRef.current) {
                clearTimeout(temperatureTimeoutRef.current);
            }
        };
    }, []);

    // Handle template selection
    const applyTemplate = (templateId: string) => {
        const template = PERSONALITY_TEMPLATES.find(t => t.id === templateId);
        if (template) {
            setSelectedTemplate(templateId);
            setLocalPrompt(template.prompt);
            updateSettings({
                system_prompt_custom: template.prompt,
                is_custom_prompt_enabled: true
            });
        }
    };

    const handlePromptChange = (e: React.ChangeEvent<HTMLTextAreaElement>) => {
        const value = e.target.value;
        if (value.length <= MAX_PROMPT_LENGTH) {
            setLocalPrompt(value);
        }
    };

    const containerVariants = {
        hidden: { opacity: 0, y: 10 },
        visible: { opacity: 1, y: 0, transition: { duration: 0.4 } }
    };

    return (
        <motion.div
            variants={containerVariants}
            initial="hidden"
            animate="visible"
            className="space-y-6 max-w-7xl mx-auto pb-12"
        >
            {/* Header */}
            <div className="flex flex-col gap-1.5">
                <h2 className={cn("text-2xl font-bold tracking-tight", "text-white")}>
                    Personality Settings
                </h2>
                <p className={cn("text-sm", "text-neutral-400")}>
                    Customize the persona, tone, and behavior of your AI assistant.
                </p>
            </div>

            {/* Template Gallery */}
            <div className="space-y-4">
                <div className="flex items-center justify-between">
                    <h3 className={cn("text-sm font-medium", "text-neutral-200")}>
                        Select a Persona
                    </h3>
                </div>

                <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-6 gap-3">
                    {PERSONALITY_TEMPLATES.map((template) => (
                        <button
                            key={template.id}
                            onClick={() => applyTemplate(template.id)}
                            className={cn(
                                "relative flex flex-col items-center p-3 sm:p-5 rounded-2xl border text-center h-full",
                                "transition-colors duration-150",
                                selectedTemplate === template.id
                                    ? "bg-indigo-500/10 border-indigo-500/50 shadow-lg shadow-indigo-500/10"
                                    : "bg-[#1A1A1A] border-neutral-800 hover:border-neutral-700 hover:bg-[#202020]"
                            )}
                        >
                            <div className="relative mb-3 sm:mb-4 w-10 h-10 sm:w-14 sm:h-14 pointer-events-none">
                                <img
                                    src={template.avatar}
                                    alt={template.name}
                                    className="w-full h-full object-contain drop-shadow-sm"
                                />
                                {selectedTemplate === template.id && (
                                    <div className="absolute -top-1 -right-1 sm:-top-1.5 sm:-right-1.5 w-4 h-4 sm:w-5 sm:h-5 rounded-full bg-indigo-500 text-white flex items-center justify-center shadow-md ring-2 ring-white dark:ring-[#1A1A1A]">
                                        <Check className="w-2.5 h-2.5 sm:w-3 sm:h-3" />
                                    </div>
                                )}
                            </div>

                            <h4 className={cn("font-medium text-xs sm:text-sm mb-0.5 sm:mb-1", "text-white")}>
                                {template.name}
                            </h4>
                            <span className={cn("text-[8px] sm:text-[10px] uppercase font-bold tracking-wider opacity-90", "text-indigo-400")}>
                                {template.role}
                            </span>
                        </button>
                    ))}
                </div>
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">

                {/* Left: Configuration Controls */}
                <div className="lg:col-span-4 space-y-6">
                    <Card className={cn("h-full border", "bg-[#1A1A1A] border-neutral-800")}>
                        <CardContent className="p-6 space-y-8">

                            {/* Language Selector */}
                            <div className="space-y-3">
                                <label className={cn("text-sm font-medium", "text-neutral-200")}>
                                    Communication Language
                                </label>
                                <div className="grid grid-cols-1 gap-2">
                                    {LANGUAGE_MAP.map((lang) => (
                                        <button
                                            key={lang.value}
                                            onClick={() => updateSettings({ preferred_language: lang.value })}
                                            className={cn(
                                                "px-4 py-3 rounded-xl text-xs font-medium border transition-all flex items-center justify-between",
                                                settings?.preferred_language === lang.value
                                                    ? "bg-white/[0.08] border-white/20 text-white"
                                                    : "bg-transparent border-neutral-800 text-neutral-400 hover:bg-white/[0.02]"
                                            )}
                                        >
                                            <span className="flex items-center gap-3">
                                                <span className="text-lg leading-none">{lang.flag}</span>
                                                {lang.label}
                                            </span>
                                            {settings?.preferred_language === lang.value && (
                                                <Check className="w-3.5 h-3.5" />
                                            )}
                                        </button>
                                    ))}
                                </div>
                            </div>

                            <div className="h-px w-full bg-neutral-100 dark:bg-white/[0.06]" />

                            {/* Creativity Slider */}
                            <div className="space-y-4">
                                <div className="flex items-center justify-between">
                                    <label className={cn("text-sm font-medium", "text-neutral-200")}>
                                        Creativity Level
                                    </label>
                                    <span className={cn("text-xs font-mono tabular-nums px-2 py-1 rounded-md bg-neutral-100 dark:bg-neutral-800", "text-white")}>
                                        {localTemperature.toFixed(1)} / 2.0
                                    </span>
                                </div>
                                <div className="pt-2 pb-1">
                                    <Slider
                                        value={localTemperature * 100}
                                        max={200}
                                        step={5} // 0.05 increments
                                        onChange={(e) => {
                                            const newVal = e.target.value / 100;
                                            setLocalTemperature(newVal);
                                            // Clear existing timeout before setting new one
                                            if (temperatureTimeoutRef.current) {
                                                clearTimeout(temperatureTimeoutRef.current);
                                            }
                                            // Debounce updates to avoid DB spam
                                            temperatureTimeoutRef.current = setTimeout(() => {
                                                updateSettings({ temperature: newVal });
                                            }, 500);
                                        }}
                                        aria-label="Creativity Level"
                                    />
                                </div>
                                <div className="flex justify-between text-[10px] uppercase tracking-wider font-semibold text-neutral-400">
                                    <span>Focused (0.0)</span>
                                    <span>Creative (2.0)</span>
                                </div>
                            </div>

                            <div className="h-px w-full bg-neutral-100 dark:bg-white/[0.06]" />

                            {/* Tone Selector */}
                            <div className="space-y-3">
                                <label className={cn("text-sm font-medium", "text-neutral-200")}>
                                    Conversation Style
                                </label>
                                <div className="grid grid-cols-2 gap-2">
                                    {STYLE_MAP.map((style) => {
                                        const Icon = style.icon;
                                        return (
                                            <button
                                                key={style.value}
                                                onClick={() => updateSettings({ conversation_style: style.value })}
                                                className={cn(
                                                    "px-3 py-3 rounded-xl text-xs font-medium border transition-all flex flex-col items-center gap-2 text-center",
                                                    settings?.conversation_style === style.value
                                                        ? "bg-white/[0.08] border-white/20 text-white"
                                                        : "bg-transparent border-neutral-800 text-neutral-400 hover:bg-white/[0.02]"
                                                )}
                                            >
                                                <Icon className="w-4 h-4 opacity-70" />
                                                {style.label}
                                            </button>
                                        );
                                    })}
                                </div>
                            </div>
                        </CardContent>
                    </Card>
                </div>

                {/* Right: Custom Instruction Editor */}
                <div className="lg:col-span-8">
                    <Card className={cn(
                        "h-full flex flex-col border overflow-hidden",
                        "bg-[#1A1A1A] border-neutral-800"
                    )}>
                        <div className="px-4 py-4 sm:px-6 border-b border-neutral-100 dark:border-white/[0.06] flex flex-col sm:flex-row items-center justify-between gap-4">
                            <div className="flex items-center gap-2 self-start sm:self-auto">
                                <Brain className={cn("w-4 h-4", "text-indigo-400")} />
                                <div>
                                    <h3 className={cn("text-sm font-semibold", "text-neutral-200")}>
                                        System Instructions
                                    </h3>
                                </div>
                            </div>

                            <div className="flex items-center gap-2 sm:gap-3 w-full sm:w-auto overflow-x-auto pb-1 sm:pb-0">
                                <div className="flex items-center gap-2 mr-1 sm:mr-2 border-r border-neutral-100 dark:border-white/10 pr-3 sm:pr-4 shrink-0">
                                    <Toggle
                                        checked={settings?.is_custom_prompt_enabled || false}
                                        onChange={(e) => updateSettings({ is_custom_prompt_enabled: e.target.checked })}
                                        size="sm"
                                        label={settings?.is_custom_prompt_enabled ? "Enabled" : "Disabled"}
                                    />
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
                                        variant={localPrompt !== settings?.system_prompt_custom ? "primary" : "secondary"}
                                        className="h-8 text-[10px] sm:text-xs gap-1.5 sm:gap-2 min-w-[90px] sm:min-w-[110px]"
                                    >
                                        <Save className="w-3 sm:w-3.5 h-3 sm:h-3.5" />
                                        {localPrompt !== settings?.system_prompt_custom ? "Save Changes" : "Saved"}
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
                                    ? "Describe exactly how your AI should behave, what it should know, and how it should interact with users..."
                                    : "Enable custom mode to edit the system instructions manually."}
                                className={cn(
                                    "w-full h-full min-h-[400px] sm:min-h-[500px] p-4 sm:p-8 bg-transparent border-0 resize-none text-[13px] sm:text-sm leading-relaxed outline-none transition-colors font-sans",
                                    "text-neutral-200 placeholder:text-neutral-600",
                                    !settings?.is_custom_prompt_enabled && "opacity-50 cursor-not-allowed select-none grayscale"
                                )}
                            />

                            {/* Character Count */}
                            <div className="absolute bottom-4 right-6 flex items-center gap-2">
                                {localPrompt.length >= MAX_PROMPT_LENGTH && (
                                    <div className="flex items-center gap-1.5 text-xs text-amber-500 bg-amber-500/10 px-2 py-1 rounded-md">
                                        <AlertCircle className="w-3 h-3" />
                                        <span>Limit reached</span>
                                    </div>
                                )}
                                <div className={cn(
                                    "text-xs font-medium py-1 px-2.5 rounded-md transition-colors",
                                    "bg-white/[0.03] text-neutral-500"
                                )}>
                                    {localPrompt.length} / {MAX_PROMPT_LENGTH} characters
                                </div>
                            </div>
                        </div>


                    </Card>
                </div>
            </div>
        </motion.div>
    );
};

export default PersonalitySettings;
