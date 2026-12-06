"use client";

import React, { useState, useEffect, useCallback } from "react";
import { m, LazyMotion, domAnimation, AnimatePresence } from "framer-motion";
import {
  MessageSquare,
  Code,
  TrendingUp,
  Activity,
  Mic,
  Globe,
  ShieldAlert,
  BarChart3,
  Lock,
} from "lucide-react";
import { cn } from "@/utils/cn";
import gsap from "gsap";
import { useGSAP } from "@gsap/react";
import { ScrollTrigger } from "gsap/ScrollTrigger";

gsap.registerPlugin(ScrollTrigger);

const CAROUSEL_CONTAINER_CLASSES = cn(
  "relative overflow-hidden flex flex-col min-h-[600px] border border-border/40 bg-background shadow-2xl transition-all duration-300 hover:shadow-[0_0_50px_rgba(212,175,55,0.1)]",
  "rounded-[2.5rem] lg:rounded-[3rem] lg:aspect-[4/5] xl:aspect-[3/4]"
);

// Vyxel/Confirmily SaaS Features
const FEATURES = [
  {
    id: "omnichannel",
    label: "Omnichannel AI Agency",
    icon: MessageSquare,
    image: "https://images.unsplash.com/photo-1552068751-34cb5cf059b5?q=80&w=1200",
    description: "Autonomously manage Instagram, Facebook, and WhatsApp DMs 24/7.",
  },
  {
    id: "genui",
    label: "Zero-Code Architect",
    icon: Code,
    image: "https://images.unsplash.com/photo-1555066931-4365d14bab8c?q=80&w=1200",
    description: "Generate webstores and booking sites from a single prompt.",
  },
  {
    id: "creator",
    label: "Creator Growth Engine",
    icon: TrendingUp,
    image: "https://images.unsplash.com/photo-1611162617474-5b21e879e113?q=80&w=1200",
    description: "Explode your social following across Facebook, Instagram, and WhatsApp.",
  },
  {
    id: "sentiment",
    label: "Sentiment Engine",
    icon: Activity,
    image: "https://images.unsplash.com/photo-1551288049-bbda38a10ad5?q=80&w=1200",
    description: "Real-time AI analysis to instantly nuke spam and classify intent.",
  },
  {
    id: "voice",
    label: "Voice MultiModal",
    icon: Mic,
    image: "https://images.unsplash.com/photo-1589254065878-42c9da997008?q=80&w=1200",
    description: "Process live audio and fire back AI voice notes in 30+ dialects.",
  },
  {
    id: "browser",
    label: "Edge Browser Relay",
    icon: Globe,
    image: "https://images.unsplash.com/photo-1451187580459-43490279c0fa?q=80&w=1200",
    description: "Cloudflare Durable Objects linking an Edge MCP directly into Chrome.",
  },
  {
    id: "urgence",
    label: "The Urgence Protocol",
    icon: ShieldAlert,
    image: "https://images.unsplash.com/photo-1550751827-4bd374c3f58b?q=80&w=1200",
    description: "Silent AI-to-Human handover for VIPs and angry customers.",
  },
  {
    id: "analytics",
    label: "Real-time Analytics",
    icon: BarChart3,
    image: "https://images.unsplash.com/photo-1460925895917-afdab827c52f?q=80&w=1200",
    description: "Live pipeline views, conversion tracking, and latency metrics.",
  },
  {
    id: "security",
    label: "Enterprise Security",
    icon: Lock,
    image: "https://images.unsplash.com/photo-1563986768609-322da13575f3?q=80&w=1200",
    description: "Bank-grade encryption protecting your audience data.",
  },
];

const AUTO_PLAY_INTERVAL = 3000;
const ITEM_HEIGHT = 65;

const wrap = (min: number, max: number, v: number) => {
  const rangeSize = max - min;
  return ((((v - min) % rangeSize) + rangeSize) % rangeSize) + min;
};

export function FeatureCarousel() {
  const [step, setStep] = useState(0);
  const [isPaused, setIsPaused] = useState(false);
  const containerRef = React.useRef<HTMLDivElement>(null);

  useGSAP(() => {
    gsap.fromTo(containerRef.current,
      { opacity: 0, scale: 0.8, rotationY: 15 },
      {
        opacity: 1, 
        scale: 1, 
        rotationY: 0, 
        duration: 1, 
        ease: 'power3.out',
        scrollTrigger: {
          trigger: containerRef.current,
          start: 'top 85%',
        }
      }
    );
  }, { scope: containerRef });

  const currentIndex =
    ((step % FEATURES.length) + FEATURES.length) % FEATURES.length;

  const nextStep = useCallback(() => {
    setStep((prev) => prev + 1);
  }, []);

  const handleChipClick = (index: number) => {
    const diff = (index - currentIndex + FEATURES.length) % FEATURES.length;
    if (diff > 0) setStep((s) => s + diff);
  };

  useEffect(() => {
    if (isPaused) return;
    const interval = setInterval(nextStep, AUTO_PLAY_INTERVAL);
    return () => clearInterval(interval);
  }, [nextStep, isPaused]);

  const getCardStatus = (index: number) => {
    const diff = index - currentIndex;
    const len = FEATURES.length;

    let normalizedDiff = diff;
    if (diff > len / 2) normalizedDiff -= len;
    if (diff < -len / 2) normalizedDiff += len;

    if (normalizedDiff === 0) return "active";
    if (normalizedDiff === -1) return "prev";
    if (normalizedDiff === 1) return "next";
    return "hidden";
  };

  return (
    <LazyMotion features={domAnimation}>
    <div ref={containerRef} className="w-full max-w-7xl mx-auto md:p-8 font-['Inter'] [perspective:1200px]">
      <div className={CAROUSEL_CONTAINER_CLASSES}>
        {/* Top/List Side: Features List */}
        <div className="w-full min-h-[250px] md:min-h-[300px] relative z-30 flex flex-col items-center justify-center overflow-hidden px-8 bg-muted/30 border-b border-border/40 py-6">
          <div className="relative w-full h-full flex items-center justify-center lg:justify-start z-20">
            {FEATURES.map((feature, index) => {
              const isActive = index === currentIndex;
              const distance = index - currentIndex;
              const wrappedDistance = wrap(
                -(FEATURES.length / 2),
                FEATURES.length / 2,
                distance
              );

              return (
                <m.div
                  key={feature.id}
                  style={{
                    height: ITEM_HEIGHT,
                    width: "100%",
                  }}
                  animate={{
                    y: wrappedDistance * ITEM_HEIGHT,
                    opacity: 1 - Math.abs(wrappedDistance) * 0.35,
                    scale: isActive ? 1.05 : 0.95,
                  }}
                  transition={{
                    type: "spring",
                    stiffness: 90,
                    damping: 22,
                    mass: 1,
                  }}
                  className="absolute flex items-center justify-center w-full"
                >
                  <button
                    onClick={() => handleChipClick(index)}
                    onMouseEnter={() => setIsPaused(true)}
                    onMouseLeave={() => setIsPaused(false)}
                    className={cn(
                      "relative flex items-center gap-4 px-6 py-3.5 rounded-full transition-all duration-700 text-left group border mx-auto w-fit",
                      isActive
                        ? "bg-white text-zinc-950 border-white shadow-[0_0_30px_rgba(255,255,255,0.2)] z-10 scale-105"
                        : "bg-transparent text-foreground/60 border-border/50 hover:border-border hover:text-foreground"
                    )}
                  >
                    <div
                      className={cn(
                        "flex items-center justify-center transition-colors duration-500",
                        isActive ? "text-[#5865F2]" : "text-foreground/40"
                      )}
                    >
                      <feature.icon
                        size={18}
                        strokeWidth={2}
                      />
                    </div>

                    <span className="font-bold text-sm md:text-[15px] tracking-tight whitespace-nowrap uppercase">
                      {feature.label}
                    </span>
                  </button>
                </m.div>
              );
            })}
          </div>
        </div>

        {/* Bottom Side: Image Cards */}
        <div 
          className="flex-1 min-h-[400px] w-full relative bg-secondary/20 flex items-center justify-center py-12 px-6 overflow-hidden"
          onMouseEnter={() => setIsPaused(true)}
          onMouseLeave={() => setIsPaused(false)}
        >
          <div className="relative w-full max-w-[360px] aspect-[4/5] flex items-center justify-center pointer-events-none sm:pointer-events-auto">
            {FEATURES.map((feature, index) => {
              const status = getCardStatus(index);
              const isActive = status === "active";
              const isPrev = status === "prev";
              const isNext = status === "next";

              return (
                <m.div
                  key={feature.id}
                  initial={false}
                  animate={{
                    x: isActive ? 0 : isPrev ? -100 : isNext ? 100 : 0,
                    scale: isActive ? 1 : isPrev || isNext ? 0.85 : 0.7,
                    opacity: isActive ? 1 : isPrev || isNext ? 0.4 : 0,
                    rotate: isPrev ? -3 : isNext ? 3 : 0,
                    zIndex: isActive ? 20 : isPrev || isNext ? 10 : 0,
                    pointerEvents: isActive ? "auto" : "none",
                  }}
                  transition={{
                    type: "spring",
                    stiffness: 260,
                    damping: 25,
                    mass: 0.8,
                  }}
                  className="absolute inset-0 rounded-[2rem] md:rounded-[2.8rem] overflow-hidden border-4 md:border-8 border-background bg-background origin-center shadow-lg"
                >
                  <img
                    src={feature.image}
                    alt={feature.label}
                    className={cn(
                      "w-full h-full object-cover transition-all duration-700",
                      isActive
                        ? "grayscale-0 blur-0"
                        : "grayscale blur-[2px] brightness-75"
                    )}
                  />

                  <AnimatePresence>
                    {isActive && (
                      <m.div
                        initial={{ opacity: 0, y: 20 }}
                        animate={{ opacity: 1, y: 0 }}
                        exit={{ opacity: 0, y: 10 }}
                        className="absolute inset-x-0 bottom-0 p-6 sm:p-8 bg-background border-t border-border flex flex-col justify-end"
                      >
                        <div className="bg-muted text-muted-foreground px-4 py-1.5 rounded-full text-[11px] font-bold uppercase tracking-[0.2em] w-fit mb-3 border border-border">
                          {index + 1} • {feature.label}
                        </div>
                        <p className="text-foreground font-medium text-xl md:text-2xl leading-tight tracking-tight">
                          {feature.description}
                        </p>
                      </m.div>
                    )}
                  </AnimatePresence>
                </m.div>
              );
            })}
          </div>
        </div>
      </div>
    </div>
    </LazyMotion>
  );
}

export default FeatureCarousel;
