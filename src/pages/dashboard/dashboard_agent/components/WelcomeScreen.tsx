/**
 * WelcomeScreen — Premium AI command center welcome state
 *
 * Features:
 * - Ambient floating gradient orbs + dot grid background texture
 * - Animated logo with pulsing glow ring
 * - Gradient text greeting with GSAP SplitText reveal
 * - Capability chips row — quick glance at AI powers
 * - Auto-rotating suggestion cards with colored accents (3 visible, 5s cycle)
 * - Fully responsive — viewport-contained, no scroll
 */

import { useState, useEffect, useCallback } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import {
  BarChart3,
  Users,
  TrendingUp,
  Bot,
  MessageCircle,
  Zap,
  Crown,
  Calendar,
  ArrowRight,
  ShieldCheck,
  BrainCircuit,
  Wrench,
  Rocket,
  Layers,
  Search,
  LayoutDashboard,
  Target,
} from 'lucide-react';
import { SplitText } from './SplitText';

const LOGO_URL = '/vyxel-logo-transparent.webp';

// ═══════════════════════════════════════════════════════════════
// TYPES
// ═══════════════════════════════════════════════════════════════

interface WelcomeScreenProps {
  onSuggestionClick: (text: string) => void;
  ownerName?: string;
}

interface Suggestion {
  icon: React.ElementType;
  title: string;
  description: string;
  actionText: string;
  gradient: string;
  iconBg: string;
  iconColor: string;
}

// ═══════════════════════════════════════════════════════════════
// DATA
// ═══════════════════════════════════════════════════════════════

const SUGGESTIONS: Suggestion[] = [
  {
    icon: BarChart3,
    title: 'Page Performance',
    description: 'Comprehensive breakdown of reach, engagement rates, and key metrics over the last week.',
    actionText: 'How did my page perform this week?',
    gradient: 'from-blue-500 to-cyan-400',
    iconBg: 'bg-blue-500/10',
    iconColor: 'text-blue-400',
  },
  {
    icon: Users,
    title: 'Audience Insights',
    description: 'Identify most active customers, loyal fans, and core demographics.',
    actionText: 'Show me my most active customers',
    gradient: 'from-emerald-500 to-teal-400',
    iconBg: 'bg-emerald-500/10',
    iconColor: 'text-emerald-400',
  },
  {
    icon: TrendingUp,
    title: 'Growth Strategy',
    description: 'Personalized recommendations to sustainably scale community engagement.',
    actionText: 'What can I do to grow engagement?',
    gradient: 'from-amber-500 to-orange-400',
    iconBg: 'bg-amber-500/10',
    iconColor: 'text-amber-400',
  },
  {
    icon: Bot,
    title: 'AI Chatbot Audit',
    description: 'Review automated response flows, tweak prompts, and optimize settings.',
    actionText: 'Review my AI chatbot settings',
    gradient: 'from-purple-500 to-violet-400',
    iconBg: 'bg-purple-500/10',
    iconColor: 'text-purple-400',
  },
  {
    icon: MessageCircle,
    title: 'Conversation Summary',
    description: 'Summarize latest inquiries, support tickets, and user questions.',
    actionText: 'Summarize recent conversations',
    gradient: 'from-rose-500 to-pink-400',
    iconBg: 'bg-rose-500/10',
    iconColor: 'text-rose-400',
  },
  {
    icon: Zap,
    title: 'Instant Improvements',
    description: 'Three high-impact tasks you can implement right now to boost performance.',
    actionText: 'What quick wins can I implement today?',
    gradient: 'from-indigo-500 to-blue-400',
    iconBg: 'bg-indigo-500/10',
    iconColor: 'text-indigo-400',
  },
  {
    icon: Rocket,
    title: 'Content Generation',
    description: 'Draft highly engaging social media posts tailored to your brand voice.',
    actionText: 'Draft posts for next week',
    gradient: 'from-fuchsia-500 to-pink-500',
    iconBg: 'bg-fuchsia-500/10',
    iconColor: 'text-fuchsia-400',
  },
  {
    icon: Layers,
    title: 'A/B Testing Ideas',
    description: 'Generate variations of ad copy and visuals to test for higher conversions.',
    actionText: 'Suggest A/B tests for active campaign',
    gradient: 'from-cyan-500 to-blue-500',
    iconBg: 'bg-cyan-500/10',
    iconColor: 'text-cyan-400',
  },
  {
    icon: Search,
    title: 'Competitor Analysis',
    description: 'Track how similar pages are growing and spot specific opportunities.',
    actionText: 'Analyze competitor performance',
    gradient: 'from-orange-500 to-red-400',
    iconBg: 'bg-orange-500/10',
    iconColor: 'text-orange-400',
  },
  {
    icon: LayoutDashboard,
    title: 'Content Calendar',
    description: 'Review and optimize your upcoming scheduled posts and campaigns.',
    actionText: 'Review my content calendar',
    gradient: 'from-lime-500 to-green-500',
    iconBg: 'bg-lime-500/10',
    iconColor: 'text-lime-400',
  },
  {
    icon: Target,
    title: 'Goal Tracking',
    description: 'Check progress towards monthly follower and engagement targets.',
    actionText: 'Check progress on monthly goals',
    gradient: 'from-pink-500 to-rose-400',
    iconBg: 'bg-pink-500/10',
    iconColor: 'text-pink-400',
  },
  {
    icon: BrainCircuit,
    title: 'Sentiment Analysis',
    description: 'Get an overview of how your audience feels based on latest comments.',
    actionText: 'Analyze brand sentiment',
    gradient: 'from-teal-500 to-emerald-400',
    iconBg: 'bg-teal-500/10',
    iconColor: 'text-teal-400',
  }
];

const CAPABILITIES = [
  { icon: MessageCircle, label: 'Conversations' },
  { icon: BarChart3, label: 'Analytics' },
  { icon: Zap, label: 'Automation' },
  { icon: ShieldCheck, label: 'Moderation' },
  { icon: Wrench, label: 'Page Tools' },
  { icon: BrainCircuit, label: 'AI Skills' },
];

const MORNING_GREETINGS = [
  "Good morning! Ready for a productive day?",
  "Rise and shine! Let's crush today's goals.",
  "Morning! What's the focus for today?",
  "Good morning! Your dashboard is ready.",
];

const AFTERNOON_GREETINGS = [
  "Good afternoon! Let's check on your progress.",
  "Hope your day is going well. Here's your latest data.",
  "Afternoon hustle! What's next on the agenda?",
  "Keeping the momentum going? Let's dive in.",
];

const EVENING_GREETINGS = [
  "Good evening! Need a quick end-of-day summary?",
  "Winding down? Let's review today's impact.",
  "Evening! Here's how things are looking.",
  "Good evening! A perfect time for some quiet analysis.",
];

const GREETING_PREFIXES = [
  "Welcome back,",
  "Great to see you,",
  "Hello again,",
  "Ready to build,",
  "Glad you're here,",
];

// ═══════════════════════════════════════════════════════════════
// ANIMATION VARIANTS
// ═══════════════════════════════════════════════════════════════

const CONTAINER_VARIANTS = {
  hidden: { opacity: 0 },
  visible: {
    opacity: 1,
    transition: { staggerChildren: 0.08, delayChildren: 0.1 },
  },
};

const ITEM_VARIANTS = {
  hidden: { opacity: 0, y: 18, filter: 'blur(6px)' },
  visible: {
    opacity: 1,
    y: 0,
    filter: 'blur(0px)',
    transition: {
      opacity: { type: 'spring', stiffness: 100, damping: 18 },
      y: { type: 'spring', stiffness: 100, damping: 18 },
      filter: { type: 'tween', duration: 0.4, ease: 'easeOut' },
    },
  },
};

const CARD_VARIANTS = {
  enter: { opacity: 0, y: 24, scale: 0.95 },
  center: { opacity: 1, y: 0, scale: 1 },
  exit: { opacity: 0, y: -18, scale: 0.97 },
};

// ═══════════════════════════════════════════════════════════════
// DOT GRID BACKGROUND STYLE
// ═══════════════════════════════════════════════════════════════

const DOT_GRID_STYLE: React.CSSProperties = {
  backgroundImage: 'radial-gradient(circle, rgba(255,255,255,0.4) 1px, transparent 1px)',
  backgroundSize: '20px 20px',
};

// ═══════════════════════════════════════════════════════════════
// COMPONENT
// ═══════════════════════════════════════════════════════════════

const SuggestionCard = ({ suggestion, onClick }: { suggestion: Suggestion, onClick: (text: string) => void }) => {
  const Icon = suggestion.icon;
  return (
    <button
      type="button"
      onClick={() => onClick(suggestion.actionText)}
      className="group relative flex flex-col text-left rounded-2xl overflow-hidden transition-all duration-300 bg-[#15161e] border border-white/[0.06] hover:border-white/[0.14] hover:shadow-2xl hover:shadow-black/30 w-[280px] sm:w-[320px] lg:w-[360px] h-[220px] shrink-0"
    >
      {/* Colored accent bar */}
      <div className={`h-[3px] w-full bg-gradient-to-r ${suggestion.gradient} opacity-40 group-hover:opacity-90 transition-opacity duration-300`} />

      <div className="p-5 sm:p-6 flex flex-col flex-1">
        {/* Icon + Title */}
        <div className="flex items-start gap-4 mb-4">
          <div className={`w-12 h-12 rounded-2xl ${suggestion.iconBg} border border-white/[0.06] flex items-center justify-center shrink-0 group-hover:scale-110 transition-transform duration-300`}>
            <Icon className={`w-5 h-5 ${suggestion.iconColor}`} />
          </div>
          <div className="flex-1 min-w-0 pt-1">
            <h3 className="text-sm sm:text-[15px] font-semibold text-zinc-200 group-hover:text-white transition-colors leading-snug">
              {suggestion.title}
            </h3>
          </div>
        </div>

        {/* Description */}
        <p className="text-xs sm:text-[13px] text-zinc-500 group-hover:text-zinc-400 leading-relaxed max-h-[60px] overflow-hidden flex-1 transition-colors duration-200">
          {suggestion.description}
        </p>

        {/* Action CTA */}
        <div className="flex items-center gap-2 text-xs sm:text-[13px] font-medium text-zinc-500 group-hover:text-blue-400 transition-all duration-200 mt-auto pt-3 border-t border-white/[0.04] group-hover:border-white/[0.08]">
          <ArrowRight className="w-3.5 h-3.5 group-hover:translate-x-1 transition-transform duration-200" />
          <span className="truncate">{suggestion.actionText}</span>
        </div>
      </div>

      {/* Background watermark icon */}
      <div className="absolute -right-4 -bottom-4 pointer-events-none">
        <Icon className={`w-28 h-28 ${suggestion.iconColor} opacity-[0.025] group-hover:opacity-[0.06] transition-opacity duration-500`} />
      </div>

      {/* Bottom glow */}
      <div className={`absolute bottom-0 inset-x-0 h-20 bg-gradient-to-t ${suggestion.gradient} opacity-0 group-hover:opacity-[0.05] transition-opacity duration-500 pointer-events-none`} />
    </button>
  );
};

export const WelcomeScreen = ({
  onSuggestionClick,
  ownerName,
}: WelcomeScreenProps) => {
  const firstName = ownerName?.split(' ')[0] || 'there';

  const [randomPrefix, setRandomPrefix] = useState('Welcome back,');
  const [randomSubtitle, setRandomSubtitle] = useState('Good to see you!');
  const [currentDate, setCurrentDate] = useState('');

  // Split suggestions into top and bottom rows
  const midIndex = Math.ceil(SUGGESTIONS.length / 2);
  const topRow = SUGGESTIONS.slice(0, midIndex);
  const bottomRow = SUGGESTIONS.slice(midIndex);

  useEffect(() => {
    setRandomPrefix(GREETING_PREFIXES[Math.floor(Math.random() * GREETING_PREFIXES.length)]);

    const hour = new Date().getHours();
    let subtitles = EVENING_GREETINGS;
    if (hour < 12) subtitles = MORNING_GREETINGS;
    else if (hour < 18) subtitles = AFTERNOON_GREETINGS;

    setRandomSubtitle(subtitles[Math.floor(Math.random() * subtitles.length)]);

    const dateStr = new Intl.DateTimeFormat('en-US', {
      weekday: 'long',
      month: 'long',
      day: 'numeric',
    }).format(new Date());
    setCurrentDate(dateStr);
  }, []);

  return (
    <motion.div
      variants={CONTAINER_VARIANTS}
      initial="hidden"
      animate="visible"
      className="relative flex flex-col items-center pt-8 overflow-x-hidden w-full h-full min-h-0 selection:bg-blue-500/30"
    >
      <style>{`
        @keyframes marquee {
          from { transform: translateX(0); }
          to { transform: translateX(-50%); }
        }
        @keyframes marquee-reverse {
          from { transform: translateX(-50%); }
          to { transform: translateX(0); }
        }
        .animate-marquee {
          animation: marquee 50s linear infinite;
        }
        .animate-marquee-reverse {
          animation: marquee-reverse 50s linear infinite;
        }
      `}</style>

      {/* ── AMBIENT BACKGROUND ── */}
      <div className="absolute inset-0 overflow-hidden pointer-events-none">
        {/* Floating gradient orbs */}
        <div className="absolute -top-24 -left-24 w-80 h-80 rounded-full bg-blue-500/[0.035] animate-float-slow" />
        <div className="absolute -bottom-32 -right-20 w-[28rem] h-[28rem] rounded-full bg-purple-500/[0.025] animate-float-slower" />
        <div
          className="absolute top-1/3 right-1/4 w-64 h-64 rounded-full bg-emerald-500/[0.02] animate-float-slow"
          style={{ animationDelay: '-12s' }}
        />
        {/* Dot grid texture */}
        <div className="absolute inset-0 opacity-[0.035]" style={DOT_GRID_STYLE} />
      </div>

      {/* ── CONTENT ── */}
      <div className="relative z-10 w-full max-w-4xl flex flex-col items-center justify-center flex-1">

        {/* Logo with animated glow ring */}
        <motion.div variants={ITEM_VARIANTS} className="mb-3 sm:mb-4 relative flex items-center justify-center">
          {/* Glow ring */}
          <div className="absolute inset-[-5px] rounded-2xl bg-gradient-to-br from-blue-500/20 via-purple-500/10 to-cyan-500/15 animate-pulse-slow blur-sm" />
          <div className="relative w-13 h-13 sm:w-15 sm:h-15 lg:w-[4.25rem] lg:h-[4.25rem] rounded-2xl bg-[#15161d] border border-white/[0.08] flex items-center justify-center shadow-lg shadow-black/30 overflow-hidden">
            {LOGO_URL ? (
              <img
                src={LOGO_URL}
                alt="Vyxel"
                className="w-7 h-7 sm:w-9 sm:h-9 lg:w-10 lg:h-10 object-contain"
                draggable={false}
              />
            ) : (
              <BrainCircuit className="w-7 h-7 text-zinc-400" />
            )}
          </div>
        </motion.div>

        {/* Brand badge */}
        <motion.div variants={ITEM_VARIANTS} className="mb-2.5 sm:mb-3">
          <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-gradient-to-r from-[#1a1b24] to-[#14151c] border border-white/[0.06] shadow-sm">
            <Crown className="w-3 h-3 text-amber-500" />
            <span className="text-[10px] font-bold text-zinc-400 tracking-[0.14em] uppercase">
              AI Assistant
            </span>
          </div>
        </motion.div>

        {/* Greeting — animated reveal */}
        <motion.div variants={ITEM_VARIANTS} className="text-center mb-1.5">
          <h2 className="text-xl sm:text-2xl md:text-3xl lg:text-[2.5rem] font-bold tracking-tight leading-tight flex items-center justify-center gap-1.5 sm:gap-2.5 flex-wrap">
            <SplitText
              key={randomPrefix}
              text={randomPrefix}
              splitType="words"
              delay={0.1}
              duration={0.4}
              stagger={0.06}
              ease="easeOut"
              from={{ opacity: 0, y: 12 }}
              to={{ opacity: 1, y: 0 }}
              tag="span"
              className="inline-flex text-zinc-100"
            />
            <motion.span
              initial={{ opacity: 0, y: 14, scale: 0.9 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              transition={{ delay: 0.4, duration: 0.5, ease: [0.22, 1, 0.36, 1] }}
              className="text-blue-400"
            >
              {firstName}
            </motion.span>
          </h2>
        </motion.div>

        {/* Subtitle + Date */}
        <motion.div variants={ITEM_VARIANTS} className="mb-4 sm:mb-5 text-center flex flex-col items-center gap-1.5 sm:gap-2">
          <p className="text-xs sm:text-sm text-zinc-400 font-medium tracking-wide flex items-center gap-2.5">
            <span className="relative flex h-2 w-2">
              <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-emerald-400 opacity-75" />
              <span className="relative inline-flex rounded-full h-2 w-2 bg-emerald-500 shadow-[0_0_8px_rgba(16,185,129,0.5)]" />
            </span>
            {randomSubtitle}
          </p>
          <div className="flex items-center gap-1.5 px-3 py-1 rounded-full bg-white/[0.03] border border-white/[0.05]">
            <Calendar className="w-3 h-3 text-zinc-500" />
            <span className="text-[10px] text-zinc-500 uppercase tracking-[0.12em] font-semibold">
              {currentDate}
            </span>
          </div>
        </motion.div>

        {/* Capability chips — quick glance at AI powers */}
        <motion.div variants={ITEM_VARIANTS} className="mb-5 sm:mb-6">
          <div className="flex flex-wrap justify-center gap-1.5 sm:gap-2">
            {CAPABILITIES.map((cap, i) => {
              const CapIcon = cap.icon;
              return (
                <motion.div
                  key={cap.label}
                  initial={{ opacity: 0, scale: 0.7, y: 8 }}
                  animate={{ opacity: 1, scale: 1, y: 0 }}
                  transition={{
                    delay: 0.55 + i * 0.06,
                    duration: 0.35,
                    ease: [0.22, 1, 0.36, 1],
                  }}
                  className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-white/[0.03] border border-white/[0.05] text-zinc-500 hover:text-zinc-300 hover:border-white/[0.1] hover:bg-white/[0.05] transition-all duration-200 cursor-default"
                >
                  <CapIcon className="w-3 h-3" />
                  <span className="text-[10px] font-medium tracking-wide">{cap.label}</span>
                </motion.div>
              );
            })}
          </div>
        </motion.div>

        {/* ── MARQUEE SUGGESTION CARDS ── */}
        <motion.div
          variants={ITEM_VARIANTS}
          className="w-[100vw] max-w-[1600px] mt-2 relative overflow-hidden [mask-image:linear-gradient(to_right,transparent_0%,black_15%,black_85%,transparent_100%)] space-y-4"
        >
          {/* Top Row Marquee */}
          <div className="flex w-max animate-marquee hover:[animation-play-state:paused] py-2">
            {[...topRow, ...topRow].map((suggestion, idx) => (
              <div key={`top-${idx}`} className="px-2">
                <SuggestionCard suggestion={suggestion} onClick={onSuggestionClick} />
              </div>
            ))}
          </div>

          {/* Bottom Row Marquee */}
          <div className="flex w-max animate-marquee-reverse hover:[animation-play-state:paused] pb-4">
            {[...bottomRow, ...bottomRow].map((suggestion, idx) => (
              <div key={`bottom-${idx}`} className="px-2">
                <SuggestionCard suggestion={suggestion} onClick={onSuggestionClick} />
              </div>
            ))}
          </div>
        </motion.div>

      </div>
    </motion.div>
  );
};
