import React from 'react';
import type { LucideIcon } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { motion } from 'framer-motion';
import { Blocks, ArrowRight, Plug } from 'lucide-react';
import { cn } from '../../../../../utils/cn';

interface NoPagesStateProps {
  /** Page/section title (unused in render but available for context) */
  title?: string;
  /** Subtitle description */
  description?: string;
  /** Icon for the header area */
  headerIcon?: LucideIcon;
  /** Main heading text inside the card */
  bodyTitle?: string;
  /** Body paragraph text */
  bodyText?: string;
}

export const NoPagesState = ({
  bodyTitle = 'No Integrations Connected',
  bodyText = 'Your workspace needs an active connection to function. Head over to the Integrations Hub to choose and configure your platforms.',
  headerIcon: HeaderIcon,
}: NoPagesStateProps) => {
  const navigate = useNavigate();

  return (
    <div className="flex-1 flex flex-col items-center justify-center w-full h-full min-h-[calc(100vh-100px)] px-4">
      <motion.div
        initial={{ opacity: 0, y: 20 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.8, ease: [0.16, 1, 0.3, 1] }}
        className="relative w-full max-w-3xl flex flex-col items-center text-center"
      >
        {/* 3D Modern Box Composition */}
        <div className="relative mb-12 perspective-[1200px]">
          <motion.div
            initial={{ rotateX: 20, rotateY: -20 }}
            animate={{ 
              rotateX: [20, 15, 20], 
              rotateY: [-20, -15, -20],
              y: [0, -10, 0]
            }}
            transition={{ 
              duration: 6, 
              repeat: Infinity, 
              ease: "easeInOut" 
            }}
            className="relative w-40 h-40"
            style={{ transformStyle: 'preserve-3d' }}
          >
            {/* Back Glow */}
            <div className="absolute inset-0 bg-neutral-500/10 blur-3xl rounded-full" />
            
            {/* Layers */}
            <div 
              className="absolute inset-0 rounded-2xl border border-white/[0.03] bg-[#0a0a0a]/80 backdrop-blur-sm shadow-xl"
              style={{ transform: 'translateZ(-40px)' }}
            />
            <div 
              className="absolute inset-4 rounded-xl border border-white/[0.05] bg-[#111]/90 backdrop-blur-md shadow-xl"
              style={{ transform: 'translateZ(-20px)' }}
            />
            <div 
              className="absolute inset-8 rounded-xl border border-white/[0.1] bg-[#1a1a1a] shadow-2xl flex items-center justify-center overflow-hidden"
              style={{ transform: 'translateZ(20px)' }}
            >
                <div className="absolute inset-0 bg-gradient-to-br from-white/[0.1] to-transparent pointer-events-none" />
                {HeaderIcon ? <HeaderIcon className="w-10 h-10 text-neutral-400" strokeWidth={1} /> : <Blocks className="w-10 h-10 text-neutral-400" strokeWidth={1} />}
            </div>
          </motion.div>
        </div>

        {/* Typography */}
        <motion.h2 
          initial={{ opacity: 0, y: 10 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.2, duration: 0.8, ease: "easeOut" }}
          className="text-3xl md:text-4xl font-semibold text-white tracking-tight mb-4"
        >
          {bodyTitle}
        </motion.h2>
        
        <motion.p 
          initial={{ opacity: 0, y: 10 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.3, duration: 0.8, ease: "easeOut" }}
          className="text-neutral-400 text-lg max-w-lg mb-10 leading-relaxed"
        >
          {bodyText}
        </motion.p>

        {/* CTA */}
        <motion.button
          initial={{ opacity: 0, y: 10 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.4, duration: 0.8, ease: "easeOut" }}
          onClick={() => navigate('/dashboard/integration')}
          className={cn(
            "group relative inline-flex items-center gap-3 px-8 py-4 rounded-full font-medium text-sm transition-all duration-300",
            "bg-white text-black hover:bg-neutral-100 hover:scale-[1.02]",
            "shadow-[0_0_40px_-10px_rgba(255,255,255,0.2)]"
          )}
        >
          <Plug className="w-4 h-4 opacity-70" />
          <span>Go to Integrations</span>
          <ArrowRight className="w-4 h-4 opacity-70 transition-transform group-hover:translate-x-1" />
        </motion.button>
      </motion.div>
    </div>
  );
};
