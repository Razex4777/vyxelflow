/**
 * SmartActionChips — AI-Powered Contextual Follow-Up Chips
 *
 * Calls /api/dashboard_agent/smart-chips (Groq) to generate
 * context-aware follow-ups based on the actual conversation.
 * Appears after the AI finishes a response. Clicking a chip sends
 * the pre-built prompt directly as a new message.
 */

import { useState, useEffect, useRef, useMemo, useCallback } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import {
    Sparkles, Scissors, FileText, MessageSquare, Languages, List,
    Code, Send, Copy, BarChart3, Image, ArrowRight, RefreshCw,
    User, Star, AlertTriangle, Eye, Edit, Trash2, Download,
} from 'lucide-react';
import type { AgentMessage, AgentStatus } from '../types';
import { cn } from '../../../../utils/cn';
import { isRTLText } from '../../../../utils/rtl';

interface SmartActionChipsProps {
    messages: AgentMessage[];
    status: AgentStatus;
    onSend: (text: string) => void;
}

interface ActionChip {
    label: string;
    prompt: string;
    icon: string;
    variant: 'default' | 'accent';
}

// Map icon string → React component
const ICON_MAP: Record<string, React.FC<{ className?: string }>> = {
    scissors: Scissors,
    file: FileText,
    message: MessageSquare,
    languages: Languages,
    list: List,
    sparkles: Sparkles,
    code: Code,
    send: Send,
    copy: Copy,
    chart: BarChart3,
    image: Image,
    'arrow-right': ArrowRight,
    refresh: RefreshCw,
    user: User,
    star: Star,
    alert: AlertTriangle,
    eye: Eye,
    edit: Edit,
    trash: Trash2,
    download: Download,
};

/**
 * Fetches AI-generated smart chips from the backend.
 */
async function fetchSmartChips(
    messages: AgentMessage[],
    signal: AbortSignal
): Promise<ActionChip[]> {
    try {
        console.log('[SmartChips] 🔄 Fetching chips...');
        const supabaseModule = await import('../../../../supabase/core/client');
        const supabase = supabaseModule.getSupabase();
        if (!supabase) {
            console.warn('[SmartChips] ❌ No supabase client');
            return [];
        }

        const { data: { session } } = await supabase.auth.getSession();
        if (!session?.access_token) {
            console.warn('[SmartChips] ❌ No auth session');
            return [];
        }

        console.log('[SmartChips] 📤 Sending request with', messages.length, 'messages');

        const response = await fetch('/api/dashboard_agent/smart-chips', {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json',
                'Authorization': `Bearer ${session.access_token}`,
            },
            body: JSON.stringify({
                messages: messages
                    .filter((m) => m.role === 'user' || m.role === 'assistant')
                    .slice(-8)
                    .map((m) => ({
                        role: m.role,
                        content: m.content.substring(0, 600)
                    })),
            }),
            signal,
        });

        console.log('[SmartChips] 📥 Response status:', response.status);

        if (!response.ok) {
            const errText = await response.text();
            console.error('[SmartChips] ❌ Non-OK response:', response.status, errText);
            return [];
        }

        const data = await response.json() as { chips?: ActionChip[] };
        console.log('[SmartChips] ✅ Parsed response:', JSON.stringify(data));
        console.log('[SmartChips] 📊 Chips count:', data.chips?.length ?? 0);

        return data.chips || [];
    } catch (err) {
        if (err instanceof DOMException && err.name === 'AbortError') {
            console.log('[SmartChips] ⏹️ Fetch aborted (normal)');
        } else {
            console.error('[SmartChips] 💥 Fetch error:', err);
        }
        return [];
    }
}

export const SmartActionChips = ({ messages, status, onSend }: SmartActionChipsProps) => {
    const [chips, setChips] = useState<ActionChip[]>([]);
    const [isLoading, setIsLoading] = useState(false);
    const abortRef = useRef<AbortController | null>(null);

    // Track the last assistant message ID we generated chips for
    const lastChipMsgId = useRef<string | null>(null);

    // Store messages in a ref so the fetch always has the latest data
    // without causing re-renders that abort the in-flight request
    const messagesRef = useRef(messages);
    messagesRef.current = messages;

    // Derive a STABLE string ID for the last non-streaming assistant message.
    // useMemo on `messages` recalculates every render (new array ref),
    // but the resulting ID string is === stable across renders.
    const lastAssistantMsgId = useMemo(() => {
        for (let i = messages.length - 1; i >= 0; i--) {
            if (messages[i].role === 'assistant' && !messages[i].isStreaming) {
                return messages[i].id;
            }
        }
        return null;
    }, [messages]);

    // Fetch chips when the agent finishes responding
    // CRITICAL: Only depend on `status` and `lastAssistantMsgId` (a stable string),
    // NOT `messages` (which is a new array ref every render and would cause
    // the cleanup function to abort the in-flight fetch).
    useEffect(() => {
        if (status !== 'idle' || !lastAssistantMsgId) {
            setChips([]);
            return;
        }

        // Don't re-fetch for the same message
        if (lastChipMsgId.current === lastAssistantMsgId) return;

        // Cancel previous fetch
        if (abortRef.current) abortRef.current.abort();
        const controller = new AbortController();
        abortRef.current = controller;

        setIsLoading(true);
        lastChipMsgId.current = lastAssistantMsgId;

        // Use messagesRef.current so we always get the latest messages
        // without needing `messages` in the dependency array
        fetchSmartChips(messagesRef.current, controller.signal).then((result) => {
            if (!controller.signal.aborted) {
                setChips(result);
                setIsLoading(false);
            }
        });

        return () => { controller.abort(); };
    }, [status, lastAssistantMsgId]);

    const handleChipClick = useCallback((chip: ActionChip) => {
        onSend(chip.prompt);
        setChips([]); // Clear after sending
        lastChipMsgId.current = null; // Allow re-fetch for next response
    }, [onSend]);

    // Hide if not idle, no chips, or still loading
    const isVisible = status === 'idle' && chips.length > 0 && messages.length > 0;

    return (
        <AnimatePresence>
            {isVisible && (
                <motion.div
                    initial={{ opacity: 0, y: 6 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0, y: 6 }}
                    transition={{ duration: 0.2, ease: 'easeOut' }}
                    className="px-3 pt-2 pb-0 flex flex-wrap gap-1.5"
                >
                    {chips.map((chip) => {
                        const IconComponent = ICON_MAP[chip.icon] || Sparkles;
                        const isRtl = isRTLText(chip.label);
                        return (
                            <button
                                key={chip.label}
                                type="button"
                                dir={isRtl ? 'rtl' : undefined}
                                onClick={() => handleChipClick(chip)}
                                className={cn(
                                    'inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-[11px] font-medium',
                                    'border transition-all duration-150 active:scale-95',
                                    isRtl && 'font-arabic text-[12px] pb-[6px]', // Slight bump for Arabic legibility
                                    chip.variant === 'accent'
                                        ? 'bg-blue-500/10 border-blue-500/20 text-blue-400 hover:bg-blue-500/20 hover:border-blue-500/30'
                                        : 'bg-white/[0.03] border-white/[0.08] text-zinc-400 hover:bg-white/[0.06] hover:text-zinc-300 hover:border-white/[0.12]'
                                )}
                            >
                                <IconComponent className="w-3 h-3 shrink-0" />
                                <span className={cn(isRtl && "mb-[-2px]")}>{chip.label}</span>
                            </button>
                        );
                    })}
                </motion.div>
            )}

            {/* Subtle loading shimmer while chips are being generated */}
            {isLoading && status === 'idle' && messages.length > 0 && (
                <motion.div
                    initial={{ opacity: 0 }}
                    animate={{ opacity: 1 }}
                    exit={{ opacity: 0 }}
                    className="px-3 pt-2 pb-0 flex gap-1.5"
                >
                    {[1, 2, 3].map((i) => (
                        <div
                            key={i}
                            className="h-6 rounded-lg bg-white/[0.03] border border-white/[0.05] animate-pulse"
                            style={{ width: `${50 + i * 20}px` }}
                        />
                    ))}
                </motion.div>
            )}
        </AnimatePresence>
    );
};
