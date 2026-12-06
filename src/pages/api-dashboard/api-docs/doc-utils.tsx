/**
 * Docs — Shared Utilities \u0026 Constants
 * =======================================
 * Section definitions, helpers, and constants used across doc components.
 */

import { useState } from 'react';
import { Copy, Check } from 'lucide-react';

// Import markdown files as raw strings
import doc00 from '../docs/00-quick-start.md?raw';
import doc01 from '../docs/01-authentication.md?raw';
import doc02 from '../docs/02-models.md?raw';
import doc03 from '../docs/03-chat-completions.md?raw';
import doc04 from '../docs/04-rate-limits.md?raw';

/* ─── Section Registry ─── */
export interface DocSection {
  id: string;
  title: string;
  content: string;
  type: 'normal' | 'endpoint';
}

export const SECTIONS: DocSection[] = [
  { id: 'quick-start', title: 'Quick Start', content: doc00, type: 'normal' },
  { id: 'authentication', title: 'Authentication', content: doc01, type: 'normal' },
  { id: 'models', title: 'Models', content: doc02, type: 'normal' },
  { id: 'chat-completions', title: 'Chat Completions', content: doc03, type: 'endpoint' },
  { id: 'rate-limits-errors', title: 'Rate Limits & Errors', content: doc04, type: 'normal' },
];

export const AVAILABLE_MODELS = [
  { id: 'gemini-3.1-pro', label: 'VyxelFlow Pro', badge: 'flagship' },
  { id: 'gemini-3-flash-thinking', label: 'VyxelFlow Flash Reasoning', badge: 'fast' },
  { id: 'deepseek-chat', label: 'VyxelFlow Chat', badge: 'new' },
  { id: 'deepseek-reasoner', label: 'VyxelFlow Reasoner', badge: 'deep' },
];

export const GATEWAY_URL = 'https://gateway.vyxelflow.com';

/* ─── Animation ─── */
export const fadeUp = {
  initial: { opacity: 0, y: 15 },
  animate: { opacity: 1, y: 0, transition: { duration: 0.4 } },
  exit: { opacity: 0, y: -15, transition: { duration: 0.3 } },
};

/* ─── Helpers ─── */
export const makeSlug = (text: string) =>
  text.toLowerCase().replace(/[^\w\s-]/g, '').replace(/\s+/g, '-');

export const extractText = (node: any): string => {
  if (typeof node === 'string') return node;
  if (typeof node === 'number') return String(node);
  if (Array.isArray(node)) return node.map(extractText).join('');
  if (node && node.props && node.props.children) return extractText(node.props.children);
  return '';
};

/* ─── Heading Type ─── */
export interface Heading {
  id: string;
  title: string;
  level: number;
}

/* ─── Copy Button ─── */
export const CopyButton = ({ text }: { text: string }) => {
  const [copied, setCopied] = useState(false);

  const handleCopy = () => {
    navigator.clipboard.writeText(text);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  return (
    <button
      onClick={handleCopy}
      className="p-1.5 rounded-md hover:bg-white/[0.1] text-zinc-400 hover:text-white transition-colors border border-transparent hover:border-white/10"
      title="Copy code"
    >
      {copied ? <Check className="w-4 h-4 text-[#c5f04a]" /> : <Copy className="w-4 h-4" />}
    </button>
  );
};
