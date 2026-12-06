/**
 * Models Page — Multi-provider AI model specifications grid
 * ===========================================================
 * Displays all available AI models
 * with verified specs, provider badges, capability tags, and rate limit indicators.
 */

import { motion } from 'framer-motion';
import {
  Zap, Brain, Sparkles, Clock, ArrowUpRight,
  ArrowDownRight, Layers, Tag, Eye, Mic, Video,
  FileText, Wrench, MessageSquare, Lightbulb, Cpu, Code,
} from 'lucide-react';
import { cn } from '../../utils/cn';

const fadeUp = {
  initial: { opacity: 0, y: 12 },
  animate: { opacity: 1, y: 0 },
};

const stagger = { animate: { transition: { staggerChildren: 0.06 } } };

interface ModelSpec {
  id: string;
  displayName: string;
  provider: 'google' | 'deepseek';
  providerLabel: string;
  maxInput: number;
  maxOutput: number;
  context: string;
  category: 'fast' | 'general' | 'reasoning';
  description: string;
  icon: typeof Zap;
  color: string;
  bg: string;
  border: string;
  gradient: string;
  capabilities: { label: string; icon: typeof Zap; enabled: boolean }[];
  badge?: string;
}

const MODELS: ModelSpec[] = [
  {
    id: 'gemini-3.1-pro',
    displayName: 'VyxelFlow Pro',
    provider: 'google',
    providerLabel: 'VyxelFlow',
    maxInput: 1_048_576,
    maxOutput: 65_536,
    context: '1M',
    category: 'general',
    description: 'Most capable model. Unparalleled reasoning, deep code generation, massive context, and native multimodal understanding across text, images, audio, video, and documents.',
    icon: Brain,
    color: 'text-purple-400',
    bg: 'bg-purple-500/10',
    border: 'border-purple-500/20',
    gradient: 'from-purple-500/20 via-purple-500/5 to-transparent',
    capabilities: [
      { label: 'Vision', icon: Eye, enabled: true },
      { label: 'Audio', icon: Mic, enabled: true },
      { label: 'Video', icon: Video, enabled: true },
      { label: 'Docs', icon: FileText, enabled: true },
      { label: 'Tools', icon: Wrench, enabled: true },
    ],
    badge: 'FLAGSHIP',
  },

  {
    id: 'gemini-3-flash-thinking',
    displayName: 'VyxelFlow Flash Reasoning',
    provider: 'google',
    providerLabel: 'VyxelFlow',
    maxInput: 1_048_576,
    maxOutput: 65_536,
    context: '1M',
    category: 'reasoning',
    description: 'Chain-of-thought reasoning at Flash speed. Thinks before it speaks — dramatically reduces hallucination on complex analytical tasks.',
    icon: Sparkles,
    color: 'text-cyan-400',
    bg: 'bg-cyan-500/10',
    border: 'border-cyan-500/20',
    gradient: 'from-cyan-500/20 via-cyan-500/5 to-transparent',
    capabilities: [
      { label: 'Vision', icon: Eye, enabled: true },
      { label: 'Audio', icon: Mic, enabled: true },
      { label: 'Video', icon: Video, enabled: true },
      { label: 'Docs', icon: FileText, enabled: true },
      { label: 'Tools', icon: Wrench, enabled: true },
      { label: 'Thinking', icon: Lightbulb, enabled: true },
    ],
    badge: 'FAST',
  },

  {
    id: 'deepseek-chat',
    displayName: 'VyxelFlow Chat',
    provider: 'deepseek',
    providerLabel: 'VyxelFlow',
    maxInput: 128_000,
    maxOutput: 8_192,
    context: '128K',
    category: 'general',
    description: 'State-of-the-art general chat model with exceptional code generation. Fast inference with high accuracy across diverse tasks.',
    icon: MessageSquare,
    color: 'text-blue-400',
    bg: 'bg-blue-500/10',
    border: 'border-blue-500/20',
    gradient: 'from-blue-500/20 via-blue-500/5 to-transparent',
    capabilities: [
      { label: 'Code', icon: Code, enabled: true },
      { label: 'Chat', icon: MessageSquare, enabled: true },
      { label: 'Vision', icon: Eye, enabled: false },
      { label: 'Audio', icon: Mic, enabled: false },
      { label: 'Tools', icon: Wrench, enabled: false },
    ],
    badge: 'NEW',
  },

  {
    id: 'deepseek-reasoner',
    displayName: 'VyxelFlow Reasoner',
    provider: 'deepseek',
    providerLabel: 'VyxelFlow',
    maxInput: 128_000,
    maxOutput: 8_192,
    context: '128K',
    category: 'reasoning',
    description: 'Deep chain-of-thought reasoning model. Excels at complex math, logic puzzles, and multi-step analytical problems.',
    icon: Lightbulb,
    color: 'text-amber-400',
    bg: 'bg-amber-500/10',
    border: 'border-amber-500/20',
    gradient: 'from-amber-500/20 via-amber-500/5 to-transparent',
    capabilities: [
      { label: 'Code', icon: Code, enabled: true },
      { label: 'Thinking', icon: Lightbulb, enabled: true },
      { label: 'Chat', icon: MessageSquare, enabled: true },
      { label: 'Vision', icon: Eye, enabled: false },
      { label: 'Tools', icon: Wrench, enabled: false },
    ],
    badge: 'DEEP',
  },
];

const categoryConfig: Record<string, { label: string; color: string; bg: string }> = {
  fast: { label: 'Fast', color: 'text-[#c5f04a]', bg: 'bg-[#c5f04a]/10' },
  general: { label: 'General', color: 'text-purple-400', bg: 'bg-purple-500/10' },
  reasoning: { label: 'Reasoning', color: 'text-cyan-400', bg: 'bg-cyan-500/10' },
};

const providerConfig: Record<string, { label: string; color: string; bg: string }> = {
  google: { label: 'VyxelFlow', color: 'text-blue-300', bg: 'bg-blue-500/10' },
  deepseek: { label: 'VyxelFlow', color: 'text-blue-400', bg: 'bg-blue-500/10' },
};

const formatTokens = (tokens: number) => {
  if (tokens >= 1_000_000) return `${(tokens / 1_000_000).toFixed(1)}M`;
  if (tokens >= 1_000) return `${(tokens / 1_000).toFixed(0)}K`;
  return tokens.toString();
};

const ApiModels = () => {
  return (
    <motion.div initial="initial" animate="animate" variants={stagger} className="space-y-6 pb-10">
      {/* Header */}
      <motion.div variants={fadeUp}>
        <h1 className="text-2xl font-bold text-white tracking-tight">AI Models</h1>
        <p className="text-sm text-zinc-400 mt-1">
          Multi-provider intelligence — all models are OpenAI-compatible via the VyxelFlow gateway.
        </p>
      </motion.div>

      {/* Provider Legend — de-duplicated by label so shared labels (e.g. VyxelFlow) render once */}
      <motion.div variants={fadeUp} className="flex flex-wrap gap-3">
        {Array.from(
          Object.values(providerConfig)
            .reduce((map, cfg) => map.set(cfg.label, cfg), new Map<string, { label: string; color: string; bg: string }>())
            .values(),
        ).map((cfg) => (
          <div key={cfg.label} className={cn("inline-flex items-center gap-2 px-3 py-1.5 rounded-full border border-white/[0.06]", cfg.bg)}>
            <span className={cn("w-2 h-2 rounded-full", cfg.color.replace('text-', 'bg-'))} />
            <span className={cn("text-xs font-semibold", cfg.color)}>{cfg.label}</span>
          </div>
        ))}
      </motion.div>

      {/* Model Cards */}
      <motion.div variants={stagger} className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        {MODELS.map((model) => {
          const cat = categoryConfig[model.category];
          const prov = providerConfig[model.provider];
          return (
            <motion.div
              key={model.id}
              variants={fadeUp}
              className={cn(
                "relative rounded-2xl border bg-[#0D0F14] hover:bg-[#11131A] transition-all duration-300 overflow-hidden group",
                model.border
              )}
            >
              {/* Top gradient glow */}
              <div className={cn("absolute top-0 left-0 right-0 h-32 bg-gradient-to-b opacity-60 pointer-events-none", model.gradient)} />

              {/* Header */}
              <div className="relative p-5 pb-4">
                <div className="flex items-start justify-between mb-3">
                  <div className={cn("p-2.5 rounded-xl", model.bg)}>
                    <model.icon className={cn("w-5 h-5", model.color)} />
                  </div>
                  <div className="flex items-center gap-2">
                    {model.badge && (
                      <span className={cn(
                        "text-[9px] font-extrabold uppercase px-2 py-0.5 rounded-full tracking-widest",
                        model.badge === 'NEW' ? 'bg-emerald-500/15 text-emerald-400 border border-emerald-500/20' :
                        model.badge === 'FLAGSHIP' ? 'bg-purple-500/15 text-purple-400 border border-purple-500/20' :
                        model.badge === 'DEEP' ? 'bg-amber-500/15 text-amber-400 border border-amber-500/20' :
                        'bg-cyan-500/15 text-cyan-400 border border-cyan-500/20'
                      )}>
                        {model.badge}
                      </span>
                    )}
                    <span className={cn("text-[9px] font-bold uppercase px-2 py-0.5 rounded-full", cat.bg, cat.color)}>
                      {cat.label}
                    </span>
                  </div>
                </div>
                <h3 className="text-lg font-bold text-white mb-0.5">{model.displayName}</h3>
                <p className={cn("text-[10px] font-semibold mb-2", prov.color)}>{model.providerLabel}</p>
                <p className="text-xs text-zinc-500 leading-relaxed">{model.description}</p>
              </div>

              {/* Capabilities Row */}
              <div className="px-5 pb-4">
                <div className="flex flex-wrap gap-1.5">
                  {model.capabilities.map((cap) => (
                    <div
                      key={cap.label}
                      className={cn(
                        "inline-flex items-center gap-1 px-2 py-1 rounded-md text-[9px] font-semibold border transition-all",
                        cap.enabled
                          ? "bg-white/[0.04] border-white/[0.08] text-zinc-300"
                          : "bg-transparent border-white/[0.03] text-zinc-700 line-through"
                      )}
                    >
                      <cap.icon className="w-2.5 h-2.5" />
                      {cap.label}
                    </div>
                  ))}
                </div>
              </div>

              {/* Specs Grid */}
              <div className="border-t border-white/[0.04] p-5 pt-4">
                <div className="grid grid-cols-2 gap-3">
                  <div className="p-3 rounded-xl bg-white/[0.02] border border-white/[0.04]">
                    <div className="flex items-center gap-1.5 mb-1.5">
                      <ArrowUpRight className="w-3 h-3 text-blue-400" />
                      <span className="text-[10px] text-zinc-500 uppercase tracking-wider font-medium">Max Input</span>
                    </div>
                    <p className="text-lg font-bold text-white">{formatTokens(model.maxInput)}</p>
                    <p className="text-[10px] text-zinc-600">tokens</p>
                  </div>
                  <div className="p-3 rounded-xl bg-white/[0.02] border border-white/[0.04]">
                    <div className="flex items-center gap-1.5 mb-1.5">
                      <ArrowDownRight className="w-3 h-3 text-emerald-400" />
                      <span className="text-[10px] text-zinc-500 uppercase tracking-wider font-medium">Max Output</span>
                    </div>
                    <p className="text-lg font-bold text-white">{formatTokens(model.maxOutput)}</p>
                    <p className="text-[10px] text-zinc-600">tokens</p>
                  </div>
                  <div className="p-3 rounded-xl bg-white/[0.02] border border-white/[0.04]">
                    <div className="flex items-center gap-1.5 mb-1.5">
                      <Layers className="w-3 h-3 text-amber-400" />
                      <span className="text-[10px] text-zinc-500 uppercase tracking-wider font-medium">Context</span>
                    </div>
                    <p className="text-lg font-bold text-white">{model.context}</p>
                    <p className="text-[10px] text-zinc-600">window</p>
                  </div>
                  <div className="p-3 rounded-xl bg-white/[0.02] border border-white/[0.04]">
                    <div className="flex items-center gap-1.5 mb-1.5">
                      <Tag className="w-3 h-3 text-zinc-400" />
                      <span className="text-[10px] text-zinc-500 uppercase tracking-wider font-medium">Model ID</span>
                    </div>
                    <p className="group relative text-xs font-mono font-bold text-white truncate">{model.id}<span className="kb-tooltip kb-tooltip-bottom">{model.id}</span></p>
                    <p className="text-[10px] text-zinc-600">slug</p>
                  </div>
                </div>
              </div>

              {/* Usage Example */}
              <div className="border-t border-white/[0.04] p-4">
                <code className="text-[11px] font-mono text-zinc-500">
                  "model": "<span className={model.color}>{model.id}</span>"
                </code>
              </div>
            </motion.div>
          );
        })}
      </motion.div>

      {/* Info Note */}
      <motion.div variants={fadeUp} className="rounded-xl border border-white/[0.06] bg-white/[0.02] p-4 flex items-start gap-3">
        <Cpu className="w-4 h-4 text-zinc-500 mt-0.5 shrink-0" />
        <div className="text-xs text-zinc-500">
          <p className="font-medium text-zinc-400 mb-1">Multi-provider Architecture</p>
          <p>All models are accessible through a single unified API. Rate limits are per-model, per-plan. Flagship models natively support multimodal inputs — text, images, audio, video, and documents.</p>
        </div>
      </motion.div>
    </motion.div>
  );
};

export default ApiModels;
