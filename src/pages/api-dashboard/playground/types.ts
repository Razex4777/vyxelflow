/**
 * Playground — Shared Types & Constants
 * ========================================
 * Models, message interface, animation variants, and API base URL.
 */

import {
  Brain, Sparkles, MessageSquare, Lightbulb,
} from 'lucide-react';

export const API_BASE = 'https://gateway.vyxelflow.com';

/* ─────────── Model Definition ─────────── */
export interface ModelOption {
  id: string;
  label: string;
  icon: typeof Brain;
  color: string;
  description: string;
  provider: string;
}

export const MODELS: ModelOption[] = [
  {
    id: 'gemini-3.1-pro',
    label: 'Gemini 3.1 Pro',
    icon: Brain,
    color: 'text-purple-400',
    description: 'Most capable — complex tasks + reasoning',
    provider: 'Google',
  },
  {
    id: 'gemini-3-flash-thinking',
    label: 'Gemini 3 Flash Thinking',
    icon: Sparkles,
    color: 'text-cyan-400',
    description: 'Chain-of-thought reasoning',
    provider: 'Google',
  },
  {
    id: 'deepseek-chat',
    label: 'DeepSeek V4',
    icon: MessageSquare,
    color: 'text-blue-400',
    description: 'Fast general chat + code generation',
    provider: 'DeepSeek',
  },
  {
    id: 'deepseek-reasoner',
    label: 'DeepSeek V4 Reasoner',
    icon: Lightbulb,
    color: 'text-amber-400',
    description: 'Deep reasoning with chain-of-thought',
    provider: 'DeepSeek',
  },
];

/* ─────────── Chat Message ─────────── */
export interface ChatMessage {
  id: string;
  role: 'user' | 'assistant' | 'error';
  content: string;
  reasoningContent?: string;
  model?: string;
  timestamp: number;
  latency?: number;
  /** Generated images in this message (OpenAI multimodal array) */
  images?: { url: string; alt?: string }[];
}

/* ─────────── Animation Variants ─────────── */
export const fadeUp = {
  initial: { opacity: 0, y: 12 },
  animate: { opacity: 1, y: 0, transition: { duration: 0.3 } },
};

export const msgVariant = {
  initial: { opacity: 0, y: 8, scale: 0.98 },
  animate: { opacity: 1, y: 0, scale: 1, transition: { duration: 0.25, ease: [0.16, 1, 0.3, 1] } },
};
