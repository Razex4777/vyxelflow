/**
 * VoiceSettings — Full TTS/Voice protocol configuration UI.
 * Decoupled from EngagementSettings. Powered by VyxelFlow TTS engine.
 */

import { useState, useRef, useEffect } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import {
    Mic2, Volume2, Music, Wand2, Play, Pause,
    Disc, FileAudio, Sparkles, BrainCircuit,
    Drama, BookOpen, Edit2, Settings2, Check, X,
    RotateCcw, Fingerprint
} from 'lucide-react';
import { Card, CardContent, Toggle, Slider, Button, Badge, Dialog, DialogContent, DialogHeader } from '@/global/components/ui';
import { useToast } from '@/global/contexts/ToastContext';
import { cn } from '@/utils/cn';
import { Tooltip } from '@/components/ui/Tooltip';
import type { VoiceConfig, TTSMode, TTSVoiceName } from '@/supabase/types/protocols.types';
import { DEFAULT_VOICE_CONFIG } from '@/supabase/types/protocols.types';
import { DEFAULT_VOICE_PROFILES, type VoiceProfileData } from '../data/voice-profiles';
import { AutoTextarea } from '@/pages/dashboard/sections/knowledge-base/components/AutoTextarea';
import { AdaptivePersonaCard } from './AdaptivePersonaCard';

// ─── Constants ───────────────────────────────────────────────────────────────

interface VoiceEntry {
    id: TTSVoiceName;
    label: string;
    accent: string;
    type: 'MALE' | 'FEMALE' | 'NEUTRAL';
    avatar?: string;
}

const VOICES: VoiceEntry[] = [
    // ── Bright / Upbeat ──
    { id: 'Zephyr',        label: 'Zephyr',        accent: 'Bright',         type: 'NEUTRAL', avatar: '/images/voices/zephyr.webp' },
    { id: 'Puck',          label: 'Puck',          accent: 'Upbeat',         type: 'MALE',    avatar: '/images/voices/puck.webp' },
    { id: 'Laomedeia',     label: 'Laomedeia',     accent: 'Upbeat',         type: 'FEMALE',  avatar: '/images/voices/laomedeia.webp' },
    { id: 'Sadachbia',     label: 'Sadachbia',     accent: 'Lively',         type: 'FEMALE',  avatar: '/images/voices/sadachbia.webp' },
    // ── Warm / Friendly ──
    { id: 'Achird',        label: 'Achird',        accent: 'Friendly',       type: 'MALE',    avatar: '/images/voices/achird.webp' },
    { id: 'Sulafat',       label: 'Sulafat',       accent: 'Warm',           type: 'FEMALE',  avatar: '/images/voices/sulafat.webp' },
    { id: 'Vindemiatrix',  label: 'Vindemiatrix',  accent: 'Gentle',         type: 'FEMALE',  avatar: '/images/voices/vindemiatrix.webp' },
    { id: 'Erinome',       label: 'Erinome',       accent: 'Clear',          type: 'FEMALE',  avatar: '/images/voices/erinome.webp' },
    // ── Professional / Informative ──
    { id: 'Charon',        label: 'Charon',        accent: 'Informative',    type: 'MALE',    avatar: '/images/voices/charon.webp' },
    { id: 'Rasalgethi',    label: 'Rasalgethi',    accent: 'Informative',    type: 'MALE',    avatar: '/images/voices/rasalgethi.webp' },
    { id: 'Sadaltager',    label: 'Sadaltager',    accent: 'Knowledgeable',  type: 'MALE',    avatar: '/images/voices/sadaltager.webp' },
    { id: 'Schedar',       label: 'Schedar',       accent: 'Even',           type: 'MALE',    avatar: '/images/voices/schedar.webp' },
    // ── Firm / Authoritative ──
    { id: 'Kore',          label: 'Kore',          accent: 'Firm',           type: 'FEMALE',  avatar: '/images/voices/kore.webp' },
    { id: 'Orus',          label: 'Orus',          accent: 'Firm',           type: 'MALE',    avatar: '/images/voices/orus.webp' },
    { id: 'Alnilam',       label: 'Alnilam',       accent: 'Firm',           type: 'MALE',    avatar: '/images/voices/alnilam.webp' },
    { id: 'Iapetus',       label: 'Iapetus',       accent: 'Clear',          type: 'MALE',    avatar: '/images/voices/iapetus.webp' },
    // ── Smooth / Polished ──
    { id: 'Algieba',       label: 'Algieba',       accent: 'Smooth',         type: 'FEMALE',  avatar: '/images/voices/algieba.webp' },
    { id: 'Despina',       label: 'Despina',       accent: 'Smooth',         type: 'FEMALE',  avatar: '/images/voices/despina.webp' },
    // ── Casual / Easy-going ──
    { id: 'Zubenelgenubi', label: 'Zubenelgenubi', accent: 'Casual',         type: 'MALE',    avatar: '/images/voices/zubenelgenubi.webp' },
    { id: 'Callirrhoe',    label: 'Callirrhoe',    accent: 'Easy-going',     type: 'FEMALE',  avatar: '/images/voices/callirrhoe.webp' },
    { id: 'Umbriel',       label: 'Umbriel',       accent: 'Easy-going',     type: 'NEUTRAL', avatar: '/images/voices/umbriel.webp' },
    // ── Character / Expressive ──
    { id: 'Fenrir',        label: 'Fenrir',        accent: 'Excitable',      type: 'MALE',    avatar: '/images/voices/fenrir.webp' },
    { id: 'Leda',          label: 'Leda',          accent: 'Youthful',       type: 'FEMALE',  avatar: '/images/voices/leda.webp' },
    { id: 'Aoede',         label: 'Aoede',         accent: 'Breezy',         type: 'FEMALE',  avatar: '/images/voices/aoede.webp' },
    { id: 'Autonoe',       label: 'Autonoe',       accent: 'Bright',         type: 'FEMALE',  avatar: '/images/voices/autonoe.webp' },
    { id: 'Enceladus',     label: 'Enceladus',     accent: 'Breathy',        type: 'FEMALE',  avatar: '/images/voices/enceladus.webp' },
    { id: 'Achernar',      label: 'Achernar',      accent: 'Soft',           type: 'FEMALE',  avatar: '/images/voices/achernar.webp' },
    // ── Mature / Bold ──
    { id: 'Gacrux',        label: 'Gacrux',        accent: 'Mature',         type: 'MALE',    avatar: '/images/voices/gacrux.webp' },
    { id: 'Pulcherrima',   label: 'Pulcherrima',   accent: 'Forward',        type: 'FEMALE',  avatar: '/images/voices/pulcherrima.webp' },
    { id: 'Algenib',       label: 'Algenib',       accent: 'Gravelly',       type: 'MALE',    avatar: '/images/voices/algenib.webp' },
];

const TTS_MODES: { id: TTSMode; label: string; icon: React.ComponentType<{ className?: string }>; desc: string }[] = [
    { id: 'text_only',   label: 'Text Only',   icon: Volume2,  desc: 'Bot always replies with text.'         },
    { id: 'voice_only',  label: 'Voice Only',  icon: Mic2,     desc: 'Always replies with voice audio.'      },
    { id: 'random',      label: 'Mixed Mode',  icon: Music,    desc: 'Randomly uses text or voice.'          },
    { id: 'ai_decides',  label: 'Smart Auto',  icon: Wand2,    desc: 'AI decides contextually per message.'  },
];

const TYPE_COLOR: Record<string, string> = {
    MALE:    'text-neutral-300',
    FEMALE:  'text-neutral-300',
    NEUTRAL: 'text-neutral-300',
};

// ─── Profile Status Helpers ──────────────────────────────────────────────────

/** Returns count of how many fields in the profile have content */
function getProfileFieldCount(profile: VoiceProfileData): number {
    return [
        profile.audio_profile_name,
        profile.audio_profile_scene,
        profile.director_notes,
        profile.voice_style_prompt,
    ].filter(Boolean).length;
}

/** Section metadata used in both the summary dots and the modal fields */
const PROFILE_SECTIONS = [
    { key: 'audio_profile_name' as const, label: 'Profile',   short: 'Name',     icon: Drama,        accent: 'amber',   badge: '§1 · AUDIO PROFILE',    placeholder: 'e.g. Sara — Friendly Customer Care Agent', description: 'Character persona name shown at the top of the TTS prompt.', maxLength: 64 },
    { key: 'audio_profile_scene' as const, label: 'Scene',    short: 'Scene',    icon: BookOpen,     accent: 'cyan',    badge: '§2 · THE SCENE',         placeholder: 'e.g. A friendly agent helping a curious buyer explore products.', description: 'Conversational context — who is speaking to whom and why.', maxLength: 300 },
    { key: 'director_notes' as const,      label: 'Director', short: 'Director', icon: Sparkles,     accent: 'violet',  badge: "§3 · DIRECTOR'S NOTES", placeholder: 'e.g. Speak warmly and patiently. Pause for emphasis.', description: 'Vocal style, pacing, and accent guidance — how to deliver.', maxLength: 400 },
    { key: 'voice_style_prompt' as const,  label: 'Context',  short: 'Context',  icon: BrainCircuit, accent: 'fuchsia', badge: '§4 · SAMPLE CONTEXT',    placeholder: 'e.g. You are Sara, a warm and knowledgeable agent who loves helping people.', description: 'Character background & identity — who they are, not how to speak.', maxLength: 500 },
] as const;

// All four profile sections share the single brand accent — matches the
// knowledge base / overview / settings design language (no rainbow accents).
const BRAND_ACCENT_STYLE = {
    dot: 'bg-[#c5f04a]',
    bg: 'bg-[#c5f04a]/5',
    border: 'border-[#c5f04a]/20',
    focusBorder: 'focus:border-[#c5f04a]/30',
    ring: 'focus:ring-[#c5f04a]/25',
    ringColor: 'ring-[#c5f04a]/30',
    text: 'text-[#c5f04a]',
    badge: 'bg-[#c5f04a]/10 text-[#c5f04a] border-[#c5f04a]/20',
};

const ACCENT_STYLES: Record<string, typeof BRAND_ACCENT_STYLE> = {
    amber: BRAND_ACCENT_STYLE,
    cyan: BRAND_ACCENT_STYLE,
    violet: BRAND_ACCENT_STYLE,
    fuchsia: BRAND_ACCENT_STYLE,
};

// ─── Configure Modal (extracted to satisfy Rules of Hooks) ───────────────────

interface ConfigureModalProps {
    voiceId: string;
    effectiveConfig: VoiceConfig;
    onSave: (voiceId: string, updates: Partial<VoiceProfileData>) => void;
    onClose: () => void;
    /** Adaptive Persona owns tuning — show the base profile read-only, no editing */
    readOnly?: boolean;
}

function ConfigureModal({ voiceId, effectiveConfig, onSave, onClose, readOnly = false }: ConfigureModalProps) {
    const toast = useToast();
    const currentProfile = effectiveConfig.voice_profiles?.[voiceId] || DEFAULT_VOICE_PROFILES[voiceId] || {
        audio_profile_name: null, audio_profile_scene: null, director_notes: null, voice_style_prompt: null,
    };
    const voiceEntry = VOICES.find(v => v.id === voiceId);

    const initialProfile = {
        audio_profile_name:  currentProfile.audio_profile_name || '',
        audio_profile_scene: currentProfile.audio_profile_scene || '',
        director_notes:      currentProfile.director_notes || '',
        voice_style_prompt:  currentProfile.voice_style_prompt || '',
    };

    const [localProfile, setLocalProfile] = useState<Record<string, string>>(initialProfile);
    const [activeTab, setActiveTab] = useState(0);

    const filledCount = getProfileFieldCount(localProfile as any);

    const updateField = (key: string, value: string) => {
        setLocalProfile(prev => ({ ...prev, [key]: value }));
    };

    const handleReset = () => {
        const defaultP = DEFAULT_VOICE_PROFILES[voiceId] || { audio_profile_name: '', audio_profile_scene: '', director_notes: '', voice_style_prompt: '' };
        setLocalProfile({
            audio_profile_name: defaultP.audio_profile_name || '',
            audio_profile_scene: defaultP.audio_profile_scene || '',
            director_notes: defaultP.director_notes || '',
            voice_style_prompt: defaultP.voice_style_prompt || '',
        });
        toast.success('Reset to default profile');
    };

    const handleSave = () => {
        onSave(voiceId, {
            audio_profile_name:  localProfile.audio_profile_name || null,
            audio_profile_scene: localProfile.audio_profile_scene || null,
            director_notes:      localProfile.director_notes || null,
            voice_style_prompt:  localProfile.voice_style_prompt || null,
        });
        onClose();
        toast.success('Voice profile saved');
    };

    const activeSec = PROFILE_SECTIONS[activeTab];
    const S = ACCENT_STYLES[activeSec.accent];
    const Icon = activeSec.icon;
    const val = localProfile[activeSec.key] || '';
    const pct = Math.round((val.length / activeSec.maxLength) * 100);
    const isShort = activeSec.key === 'audio_profile_name';
    // Profile sections (§1 Profile, §2 Scene, §3 Director, §4 Context) are always
    // editable — they control the TTS prompt structure independently of Audio Tags.
    // Audio Tags is a separate feature that injects inline [whispers]/[excited]
    // markers; it should NOT gate access to Scene/Director/Context configuration.
    const isDisabled = false;

    return (
        <Dialog open onClose={onClose} className="max-w-2xl overflow-hidden border-0 bg-transparent shadow-none p-0">
            <DialogContent className="p-0 bg-[#0f0f12] border border-white/[0.06] rounded-2xl overflow-hidden shadow-[0_25px_60px_-15px_rgba(0,0,0,0.7)]">

                {/* ── Header ── */}
                <div className="px-5 sm:px-6 pt-5 pb-4">
                    <div className="flex items-center justify-between">
                        <div className="flex items-center gap-3">
                            {voiceEntry?.avatar && (
                                <div className="w-10 h-10 rounded-xl overflow-hidden ring-1 ring-white/[0.08] shrink-0">
                                    <img src={voiceEntry.avatar} alt={voiceEntry.label} className="w-full h-full object-cover" />
                                </div>
                            )}
                            <div>
                                <h2 className="text-base font-semibold text-white tracking-tight">
                                    {voiceEntry?.label || voiceId}
                                </h2>
                                <div className="flex items-center gap-2 mt-1">
                                    {/* Progress dots */}
                                    {PROFILE_SECTIONS.map((sec, idx) => {
                                        const filled = !!(localProfile[sec.key]);
                                        const dotAccent = ACCENT_STYLES[sec.accent];
                                        return (
                                            <div
                                                key={sec.key}
                                                className={cn(
                                                    'w-1.5 h-1.5 rounded-full transition-all duration-300',
                                                    filled ? dotAccent.dot : 'bg-white/[0.12]',
                                                    idx === activeTab && 'scale-150 ring-2 ring-offset-1 ring-offset-[#0f0f12]',
                                                    idx === activeTab && (filled ? ACCENT_STYLES[sec.accent].ringColor : 'ring-white/10'),
                                                )}
                                            />
                                        );
                                    })}
                                    <span className="text-[10px] text-neutral-600 ml-1 font-medium tabular-nums">
                                        {filledCount}/4
                                    </span>
                                </div>
                            </div>
                        </div>
                        <button
                            onClick={onClose}
                            aria-label="Close"
                            className="p-2 -mr-1 rounded-xl text-neutral-600 hover:text-neutral-300 hover:bg-white/[0.04] transition-colors"
                        >
                            <X className="w-4 h-4" />
                        </button>
                    </div>
                </div>

                {/* ── Tab Bar ── */}
                <div className="px-5 sm:px-6 pb-1">
                    <div className="flex gap-1 p-1 bg-white/[0.03] rounded-xl border border-white/[0.04]">
                        {PROFILE_SECTIONS.map((sec, idx) => {
                            const TabIcon = sec.icon;
                            const tabAccent = ACCENT_STYLES[sec.accent];
                            const isActive = idx === activeTab;
                            const hasFill = !!(localProfile[sec.key]);
                            return (
                                <button
                                    key={sec.key}
                                    onClick={() => setActiveTab(idx)}
                                    className={cn(
                                        'flex-1 flex items-center justify-center gap-1.5 px-2 py-2 rounded-lg text-[11px] font-semibold transition-all duration-200 relative',
                                        isActive
                                            ? 'bg-white/[0.07] text-white shadow-sm'
                                            : 'text-neutral-500 hover:text-neutral-300 hover:bg-white/[0.02]',
                                    )}
                                >
                                    <TabIcon className={cn('w-3.5 h-3.5 shrink-0', isActive ? tabAccent.text : '')} />
                                    <span className="hidden sm:inline truncate">{sec.short}</span>
                                    {hasFill && !isActive && (
                                        <span className={cn('w-1 h-1 rounded-full absolute top-1.5 right-1.5', tabAccent.dot)} />
                                    )}
                                </button>
                            );
                        })}
                    </div>
                </div>

                {/* ── Active Tab Content ── */}
                {/* Capped + scrollable so a fully-grown AutoTextarea never pushes the footer off-screen */}
                <div className="px-5 sm:px-6 py-5 max-h-[55vh] overflow-y-auto scrollbar-custom">
                    <AnimatePresence mode="wait">
                        <motion.div
                            key={activeSec.key}
                            initial={{ opacity: 0, y: 6 }}
                            animate={{ opacity: 1, y: 0 }}
                            exit={{ opacity: 0, y: -6 }}
                            transition={{ duration: 0.15, ease: 'easeOut' }}
                            className={cn('flex flex-col gap-3', isDisabled && 'opacity-40 pointer-events-none')}
                        >
                            {/* Section heading */}
                            <div className="flex items-center justify-between">
                                <div className="flex items-center gap-2">
                                    <Icon className={cn('w-4 h-4', S.text)} />
                                    <span className="text-sm font-semibold text-white">{activeSec.label}</span>
                                </div>
                                <span className={cn(
                                    'text-[9px] font-mono font-semibold px-2 py-0.5 rounded-md border',
                                    S.badge,
                                )}>
                                    {activeSec.badge}
                                </span>
                            </div>

                            <p className="text-xs text-neutral-500 leading-relaxed">{activeSec.description}</p>

                            {/* Input */}
                            {isShort ? (
                                <input
                                    type="text"
                                    value={val}
                                    maxLength={activeSec.maxLength}
                                    readOnly={readOnly}
                                    onChange={(e) => updateField(activeSec.key, e.target.value)}
                                    placeholder={activeSec.placeholder}
                                    autoFocus={!readOnly}
                                    className={cn(
                                        'w-full bg-white/[0.025] border border-white/[0.08] rounded-xl px-4 py-3',
                                        'text-sm text-white/90 placeholder:text-neutral-600',
                                        'focus:outline-none focus:ring-2 focus:bg-white/[0.04] transition-all', S.ring, S.focusBorder,
                                    )}
                                />
                            ) : (
                                <AutoTextarea
                                    value={val}
                                    maxLength={activeSec.maxLength}
                                    readOnly={readOnly}
                                    onChange={(e) => updateField(activeSec.key, e.target.value)}
                                    placeholder={activeSec.placeholder}
                                    minRows={5}
                                    maxRows={18}
                                    autoFocus={!readOnly}
                                    className={cn(
                                        'w-full bg-white/[0.025] border border-white/[0.08] rounded-xl px-4 py-3',
                                        'text-sm text-white/90 placeholder:text-neutral-600 leading-relaxed',
                                        'focus:outline-none focus:ring-2 focus:bg-white/[0.04] transition-all', S.ring, S.focusBorder,
                                    )}
                                />
                            )}

                            {/* Character counter */}
                            <div className="flex items-center gap-2">
                                <div className="flex-1 h-[3px] rounded-full bg-white/[0.04] overflow-hidden">
                                    <motion.div
                                        className={cn('h-full rounded-full', S.dot, pct >= 100 && 'bg-red-500')}
                                        initial={false}
                                        animate={{ width: `${Math.min(pct, 100)}%` }}
                                        transition={{ duration: 0.3, ease: 'easeOut' }}
                                    />
                                </div>
                                <span className={cn('text-[10px] font-mono tabular-nums', pct >= 90 ? 'text-red-400' : 'text-neutral-600')}>
                                    {val.length}/{activeSec.maxLength}
                                </span>
                            </div>

                            {/* Disabled hint */}
                            {isDisabled && (
                                <p className="text-[11px] text-amber-400/60 mt-1 flex items-center gap-1.5">
                                    <Drama className="w-3 h-3" />
                                    Enable Audio Tags to edit this section
                                </p>
                            )}
                            {readOnly && (
                                <p className="text-[11px] text-[#c5f04a]/70 mt-1 flex items-center gap-1.5">
                                    <Fingerprint className="w-3 h-3" />
                                    Adaptive Persona is on — this base profile is read-only. Turn self-tuning off to edit.
                                </p>
                            )}
                        </motion.div>
                    </AnimatePresence>
                </div>

                {/* ── Footer ── */}
                <div className="px-5 sm:px-6 py-3.5 border-t border-white/[0.04] flex items-center justify-between bg-white/[0.01]">
                    {readOnly ? (
                        <>
                            <span className="flex items-center gap-1.5 text-xs font-medium text-neutral-500 select-none">
                                <Fingerprint className="w-3.5 h-3.5 text-[#c5f04a]/60" />
                                Self-tuned by AI
                            </span>
                            <button
                                onClick={onClose}
                                className="px-5 py-2 rounded-xl text-xs font-semibold text-neutral-300 bg-white/[0.05] hover:bg-white/[0.08] border border-white/[0.08] transition-colors"
                            >
                                Close
                            </button>
                        </>
                    ) : (
                        <>
                            <Tooltip text="Reset to default">
                            <button
                                onClick={handleReset}
                                className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium text-neutral-500 hover:text-neutral-300 hover:bg-white/[0.04] transition-colors"
                            >
                                <RotateCcw className="w-3.5 h-3.5" />
                                Reset
                            </button>
                            </Tooltip>

                            <div className="flex items-center gap-3">
                                <button
                                    onClick={onClose}
                                    className="px-4 py-2 rounded-xl text-xs font-medium text-neutral-400 hover:text-neutral-200 hover:bg-white/[0.04] transition-colors hidden sm:block"
                                >
                                    Cancel
                                </button>
                                <button
                                    onClick={handleSave}
                                    className={cn(
                                        'flex items-center gap-2 px-5 py-2 rounded-xl font-bold text-sm text-[#0a0b0d]',
                                        'bg-gradient-to-r from-[#c5f04a] to-[#a8d435] hover:brightness-110',
                                        'transition-all duration-200 active:scale-[0.97]',
                                    )}
                                >
                                    <Check className="w-4 h-4 shrink-0" />
                                    Save
                                </button>
                            </div>
                        </>
                    )}
                </div>
            </DialogContent>
        </Dialog>
    );
}

// ─── Component ───────────────────────────────────────────────────────────────

interface VoiceSettingsProps {
    config?: VoiceConfig;
    onUpdate: (updates: Partial<VoiceConfig>) => void;
}

export const VoiceSettings = ({ config, onUpdate }: VoiceSettingsProps) => {
    const toast = useToast();
    const [previewing, setPreviewing] = useState<string | null>(null);
    /** The voice ID whose profile modal is open, or null */
    const [configureVoiceId, setConfigureVoiceId] = useState<string | null>(null);
    const activeAudioRef = useRef<HTMLAudioElement | null>(null);
    const effectiveConfig: VoiceConfig = { ...DEFAULT_VOICE_CONFIG, ...config };

    useEffect(() => {
        return () => {
            activeAudioRef.current?.pause();
            activeAudioRef.current = null;
        };
    }, []);

    const voiceEnabled = effectiveConfig.tts_mode !== 'text_only';
    /** When Adaptive Persona is on, the AI owns delivery tuning — manual profile editing is locked */
    const selfTuned = effectiveConfig.adaptive_persona_enabled;

    const handleProfileUpdate = (voiceId: string, updates: Partial<VoiceProfileData>) => {
        const currentProfiles = effectiveConfig.voice_profiles || {};
        const voiceProfile = currentProfiles[voiceId] || DEFAULT_VOICE_PROFILES[voiceId] || {};
        onUpdate({
            voice_profiles: {
                ...currentProfiles,
                [voiceId]: {
                    ...voiceProfile,
                    ...updates
                } as any
            }
        });
    };

    const handlePlayPreview = (voiceId: string) => {
        if (activeAudioRef.current) {
            activeAudioRef.current.pause();
            activeAudioRef.current.currentTime = 0;
            const wasPlaying = previewing === voiceId;
            activeAudioRef.current = null;
            setPreviewing(null);
            if (wasPlaying) return;
        }
        toast.info('Voice preview coming soon');
    };

    return (
        <>
        <motion.div
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            className="space-y-6"
        >
            {/* ── Output Mode ───────────────────────────────── */}
            <Card className="overflow-hidden bg-[#1a1b23] border-white/[0.06]">
                <CardContent className="p-0">
                    <div className="p-6 border-b border-white/[0.04]">
                        <div className="flex items-center gap-4">
                            <div className="p-3 rounded-xl bg-[#c5f04a]/10 text-[#c5f04a]">
                                <FileAudio className="w-6 h-6" />
                            </div>
                            <div className="flex-1">
                                <h3 className="font-bold text-lg text-white">Output Mode</h3>
                                <p className="text-sm text-neutral-500">How the bot communicates with users</p>
                            </div>
                            <Badge variant={voiceEnabled ? 'success' : 'default'} className="uppercase">
                                {voiceEnabled ? 'Voice Engine Active' : 'Voice Engine Idle'}
                            </Badge>
                        </div>
                    </div>

                    <div className="p-6 grid grid-cols-1 sm:grid-cols-2 gap-3">
                        {TTS_MODES.map((mode) => (
                            <button
                                key={mode.id}
                                onClick={() => onUpdate({ tts_mode: mode.id })}
                                className={cn(
                                    'relative p-4 rounded-xl border text-left transition-all duration-200 flex flex-col gap-3 group',
                                    effectiveConfig.tts_mode === mode.id
                                        ? 'bg-[#c5f04a]/[0.06] border-[#c5f04a]/40'
                                        : 'bg-transparent border-white/[0.06] hover:bg-white/[0.02] hover:border-white/[0.1]'
                                )}
                            >
                                <div className="flex justify-between items-start w-full">
                                    <mode.icon className={cn(
                                        'w-5 h-5',
                                        effectiveConfig.tts_mode === mode.id
                                            ? 'text-[#c5f04a]'
                                            : 'text-neutral-400 group-hover:text-neutral-300'
                                    )} />
                                    {effectiveConfig.tts_mode === mode.id && (
                                        <div className="w-2 h-2 rounded-full bg-[#c5f04a]" />
                                    )}
                                </div>
                                <div>
                                    <div className={cn(
                                        'font-semibold text-sm mb-1',
                                        effectiveConfig.tts_mode === mode.id ? 'text-white' : 'text-neutral-300'
                                    )}>
                                        {mode.label}
                                    </div>
                                    <div className="text-xs leading-relaxed text-neutral-500">
                                        {mode.desc}
                                    </div>
                                </div>
                            </button>
                        ))}
                    </div>
                </CardContent>
            </Card>

            {/* ── Voice Probability (Mixed Mode only) ───────── */}
            <AnimatePresence>
                {effectiveConfig.tts_mode === 'random' && (
                    <motion.div
                        initial={{ opacity: 0, height: 0 }}
                        animate={{ opacity: 1, height: 'auto' }}
                        exit={{ opacity: 0, height: 0 }}
                        className="overflow-hidden"
                    >
                        <Card className="p-6 bg-[#1a1b23] border-white/[0.06]">
                            <div className="flex items-center justify-between mb-6">
                                <div className="space-y-1">
                                    <h4 className="text-sm font-bold text-white">Voice Probability</h4>
                                    <p className="text-xs text-neutral-500">
                                        Percentage of replies sent as voice audio
                                    </p>
                                </div>
                                <span className="text-2xl font-mono font-bold text-[#c5f04a]">
                                    {effectiveConfig.tts_probability}%
                                </span>
                            </div>
                            <Slider
                                value={effectiveConfig.tts_probability}
                                onChange={(e) => onUpdate({ tts_probability: Number(e.target.value) })}
                                min={0}
                                max={100}
                                step={5}
                                className="py-2"
                            />
                            <div className="flex justify-between mt-2 text-[10px] text-neutral-500 font-mono uppercase tracking-wider">
                                <span>Rarely</span>
                                <span>Often</span>
                                <span>Always</span>
                            </div>
                        </Card>
                    </motion.div>
                )}
            </AnimatePresence>

            {/* ── Adaptive Voice Persona ─────────────────────── */}
            <AdaptivePersonaCard
                config={effectiveConfig}
                onUpdate={onUpdate}
                voiceEnabled={voiceEnabled}
            />

            {/* ── Voice Characters & Profiles ────────────────────── */}
            <Card className={cn(
                'flex flex-col bg-[#1a1b23] border-white/[0.06]',
                !voiceEnabled && 'opacity-60 grayscale-[0.5] pointer-events-none'
            )}>
                <div className="p-6 border-b border-white/[0.04] flex flex-col gap-4 sm:flex-row sm:items-center justify-between">
                    <div className="flex items-center gap-3">
                        <div className="p-2 rounded-lg bg-[#c5f04a]/10 text-[#c5f04a]">
                            <Disc className="w-5 h-5" />
                        </div>
                        <div>
                            <h3 className="font-bold text-lg text-white">Voice Characters & Profiles</h3>
                            <p className="text-xs text-neutral-400">Select a character and configure their specific delivery instructions.</p>
                        </div>
                    </div>
                    {/* Audio Tags toggle */}
                    <div className="flex items-center gap-3 bg-black/20 p-2 pr-4 rounded-full border border-white/5">
                        <div className="w-8 h-8 rounded-full bg-amber-500/20 flex items-center justify-center text-amber-500">
                            <Drama className="w-4 h-4" />
                        </div>
                        <div className="text-xs font-medium text-neutral-300">Audio Tags</div>
                        <Toggle
                            checked={effectiveConfig.audio_tags_enabled}
                            onChange={(e) => onUpdate({ audio_tags_enabled: e.target.checked })}
                        />
                    </div>
                </div>

                <div className="p-6 bg-black/20">
                    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 2xl:grid-cols-4 gap-6">
                        {VOICES.map((voice) => {
                            const isSelected = effectiveConfig.tts_voice === voice.id;
                            const profileData: VoiceProfileData = effectiveConfig.voice_profiles?.[voice.id] || DEFAULT_VOICE_PROFILES[voice.id] || {
                                audio_profile_name: null,
                                audio_profile_scene: null,
                                director_notes: null,
                                voice_style_prompt: null,
                            };
                            
                            return (
                                <motion.div
                                    layout
                                    key={voice.id}
                                    className={cn(
                                        'rounded-2xl border overflow-hidden flex flex-col transition-all duration-500 relative',
                                        isSelected
                                            ? 'bg-[#1a1b23] border-[#c5f04a]/40 ring-1 ring-[#c5f04a]/15 z-10'
                                            : 'bg-neutral-900/50 border-white/5 hover:border-white/10 hover:bg-neutral-900/80 z-0'
                                    )}
                                >
                                    {/* Card Header area (Avatar + Name) */}
                                    <div 
                                        role="button"
                                        tabIndex={voiceEnabled ? 0 : -1}
                                        onClick={() => voiceEnabled && !isSelected && onUpdate({ tts_voice: voice.id })}
                                        className="relative group cursor-pointer"
                                    >
                                        <div className="aspect-square w-full relative bg-neutral-800 overflow-hidden">
                                            {voice.avatar ? (
                                                <img 
                                                    src={voice.avatar} 
                                                    alt={voice.label} 
                                                    className={cn(
                                                        "w-full h-full object-cover transition-transform duration-700",
                                                        !isSelected && "group-hover:scale-105"
                                                    )} 
                                                    loading="lazy"
                                                />
                                            ) : (
                                                <div className="w-full h-full flex items-center justify-center text-5xl font-bold text-neutral-700">
                                                    {voice.id.charAt(0)}
                                                </div>
                                            )}
                                            {/* Gradient overlay for text */}
                                            <div className="absolute inset-x-0 bottom-0 pt-20 pb-4 px-5 bg-gradient-to-t from-black via-black/60 to-transparent flex items-end justify-between pointer-events-none">
                                                <div>
                                                    <div className="font-bold text-lg text-white flex items-center gap-2">
                                                        {voice.label}
                                                        {isSelected && <span className="flex h-2 w-2 rounded-full bg-[#c5f04a] animate-pulse" />}
                                                    </div>
                                                    <div className="text-xs text-neutral-300 flex items-center gap-2 mt-1">
                                                        <span className={cn('uppercase font-bold tracking-wider text-[10px]', TYPE_COLOR[voice.type])}>
                                                            {voice.type}
                                                        </span>
                                                        <span>•</span>
                                                        <span>{voice.accent}</span>
                                                    </div>
                                                </div>
                                                <Button
                                                    size="icon"
                                                    variant="secondary"
                                                    className={cn(
                                                        'w-11 h-11 rounded-full shrink-0 backdrop-blur-md pointer-events-auto transition-transform hover:scale-110',
                                                        previewing === voice.id
                                                            ? 'bg-[#c5f04a] text-[#0a0b0d] hover:brightness-110 border-none'
                                                            : 'bg-white/10 text-white hover:bg-[#c5f04a] hover:text-[#0a0b0d] border border-white/20'
                                                    )}
                                                    onClick={(e) => {
                                                        e.stopPropagation();
                                                        handlePlayPreview(voice.id);
                                                    }}
                                                >
                                                    {previewing === voice.id
                                                        ? <Pause className="w-4 h-4 fill-current" />
                                                        : <Play className="w-4 h-4 fill-current ml-0.5" />
                                                    }
                                                </Button>
                                            </div>
                                        </div>
                                    </div>
                                    
                                    {/* ── Compact summary + Configure button (when selected) ── */}
                                    <AnimatePresence>
                                        {isSelected && (() => {
                                            const vCount = getProfileFieldCount(profileData);
                                            return (
                                                <motion.div
                                                    initial={{ height: 0, opacity: 0 }}
                                                    animate={{ height: 'auto', opacity: 1 }}
                                                    exit={{ height: 0, opacity: 0 }}
                                                    className="overflow-hidden"
                                                >
                                                    <div className="px-4 py-3 border-t border-white/5 bg-black/40 flex items-center justify-between gap-3">
                                                        {/* Status Indicator */}
                                                        <div className="flex items-center gap-2 flex-1 min-w-0">
                                                            <div className={cn('w-2 h-2 rounded-full', vCount > 0 ? 'bg-[#c5f04a]' : 'bg-neutral-700')} />
                                                            <span className={cn('text-[11px] font-semibold tracking-wide uppercase', vCount > 0 ? 'text-[#c5f04a]' : 'text-neutral-500')}>
                                                                {vCount > 0 ? `Active (${vCount}/4)` : 'Not Configured'}
                                                            </span>
                                                        </div>
                                                        {/* Configure button — read-only viewer while Adaptive Persona self-tunes */}
                                                        {selfTuned ? (
                                                            <Tooltip text="Adaptive Persona is on — click to view the base profile (read-only). Turn self-tuning off to edit.">
                                                            <button
                                                                onClick={(e) => { e.stopPropagation(); setConfigureVoiceId(voice.id); }}
                                                                className="flex items-center gap-2 px-3 py-1.5 rounded-lg text-xs font-semibold bg-white/[0.04] text-neutral-400 border border-white/[0.06] hover:bg-white/[0.08] hover:text-neutral-200 transition-all shrink-0"
                                                            >
                                                                <Fingerprint className="w-3.5 h-3.5 text-[#c5f04a]/60" />
                                                                Self-tuned by AI
                                                            </button>
                                                            </Tooltip>
                                                        ) : (
                                                            <button
                                                                onClick={(e) => { e.stopPropagation(); setConfigureVoiceId(voice.id); }}
                                                                className="flex items-center gap-2 px-3 py-1.5 rounded-lg text-xs font-semibold bg-[#c5f04a]/10 text-[#c5f04a] border border-[#c5f04a]/20 hover:bg-[#c5f04a]/20 hover:border-[#c5f04a]/40 transition-all shrink-0"
                                                            >
                                                                <Settings2 className="w-3.5 h-3.5" />
                                                                Configure
                                                            </button>
                                                        )}
                                                    </div>
                                                </motion.div>
                                            );
                                        })()}
                                    </AnimatePresence>
                                </motion.div>
                            );
                        })}
                    </div>
                </div>
            </Card>
        </motion.div>

        {/* ── Configure Voice Profile Modal (read-only while self-tuning) ── */}
        {configureVoiceId && (
            <ConfigureModal
                key={configureVoiceId}
                voiceId={configureVoiceId}
                effectiveConfig={effectiveConfig}
                onSave={handleProfileUpdate}
                onClose={() => setConfigureVoiceId(null)}
                readOnly={selfTuned}
            />
        )}
        </>
    );
};
