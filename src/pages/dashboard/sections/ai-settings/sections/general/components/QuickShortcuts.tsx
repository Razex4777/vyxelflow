import { motion } from 'framer-motion';
import { Link } from 'react-router-dom';
import {
  ArrowUpRight,
  Shield,
  Workflow,
  Brain,
} from 'lucide-react';

/* ─── Cross-link tile to other AI Brain sections ───────── */

interface ShortcutTile {
  to: string;
  title: string;
  description: string;
  icon: typeof Brain;
  accent: string;
}

const TILES: ShortcutTile[] = [
  {
    to: '/dashboard/owner-inbox?tab=safety',
    title: 'Safety & Access',
    description: 'Blacklist users, auto-block spam, control who reaches the bot',
    icon: Shield,
    accent: '#f87171',
  },
  {
    to: '/dashboard/tools',
    title: 'Tools & Integrations',
    description: 'Connect Sheets, Stripe, CRMs — give the bot real-world reach',
    icon: Workflow,
    accent: '#60a5fa',
  },
  {
    to: '/dashboard/skills',
    title: 'Skills',
    description: 'Compose recipes the AI can call to handle multi-step tasks',
    icon: Brain,
    accent: '#34d399',
  },
];

const containerVariants = {
  hidden: {},
  show: { transition: { staggerChildren: 0.06 } },
};

const tileVariants = {
  hidden: { opacity: 0, y: 12 },
  show: {
    opacity: 1,
    y: 0,
    transition: { duration: 0.45, ease: [0.25, 0.46, 0.45, 0.94] },
  },
};

export const QuickShortcuts = () => {
  return (
    <motion.div
      variants={containerVariants}
      initial="hidden"
      animate="show"
      className="grid grid-cols-1 sm:grid-cols-2 gap-4"
    >
      {TILES.map((tile) => (
        <motion.div key={tile.to} variants={tileVariants}>
          <Link
            to={tile.to}
            className="group relative flex items-start gap-4 p-5 rounded-2xl bg-[#1a1b23] border border-white/[0.06] hover:border-white/[0.12] transition-colors duration-300 overflow-hidden"
          >
            {/* Hover glow */}
            <div
              className="absolute inset-0 rounded-2xl opacity-0 group-hover:opacity-100 transition-opacity duration-300 pointer-events-none"
              style={{
                boxShadow: `0 0 25px -6px ${tile.accent}22, 0 4px 40px -10px ${tile.accent}12`,
              }}
            />
            <div
              className="absolute top-0 left-0 w-full h-px pointer-events-none"
              style={{
                background:
                  'linear-gradient(90deg, transparent 10%, rgba(255,255,255,0.04) 50%, transparent 90%)',
              }}
            />

            {/* Icon */}
            <div
              className="shrink-0 w-11 h-11 rounded-xl flex items-center justify-center"
              style={{
                backgroundColor: tile.accent + '14',
                boxShadow: `0 0 0 1px ${tile.accent}20, 0 0 10px -3px ${tile.accent}15`,
              }}
            >
              <tile.icon className="w-5 h-5" style={{ color: tile.accent }} />
            </div>

            {/* Body */}
            <div className="flex-1 min-w-0">
              <div className="flex items-center justify-between gap-2 mb-1">
                <h3 className="text-white font-semibold text-sm tracking-tight">
                  {tile.title}
                </h3>
                <ArrowUpRight className="w-4 h-4 text-neutral-500 group-hover:text-white transition-colors" />
              </div>
              <p className="text-[12px] text-neutral-400 leading-relaxed">
                {tile.description}
              </p>
            </div>

            {/* Bottom accent */}
            <div
              className="absolute bottom-0 left-0 w-full h-0.5 pointer-events-none opacity-0 group-hover:opacity-100 transition-opacity duration-300"
              style={{
                background: `linear-gradient(90deg, transparent 5%, ${tile.accent}40 50%, transparent 95%)`,
              }}
            />
          </Link>
        </motion.div>
      ))}
    </motion.div>
  );
};
