"use client";

import React, { useState } from "react";
import { motion, useTransform, AnimatePresence, useMotionValue, useSpring } from "framer-motion";
import { cn } from "../../../utils/cn";

export interface AnimatedTooltipItem {
  id: number;
  name: string;
  designation: string;
  image: string;
}

interface AnimatedTooltipProps {
  items: AnimatedTooltipItem[];
  className?: string;
}

export const AnimatedTooltip = ({ items, className }: AnimatedTooltipProps) => {
  const [hoveredIndex, setHoveredIndex] = useState<number | null>(null);
  const springConfig = { stiffness: 100, damping: 5 };
  const x = useMotionValue(0);
  const rotate = useSpring(
    useTransform(x, [-100, 100], [-45, 45]),
    springConfig
  );
  const translateX = useSpring(
    useTransform(x, [-100, 100], [-50, 50]),
    springConfig
  );

  const handleMouseMove = (event: React.MouseEvent<HTMLDivElement>) => {
    const halfWidth = event.currentTarget.offsetWidth / 2;
    x.set(event.nativeEvent.offsetX - halfWidth);
  };

  return (
    <div className={cn("flex items-center", className)}>
      {items.map((item) => (
        <div
          className="relative -mr-4 group"
          key={item.id}
          onMouseEnter={() => setHoveredIndex(item.id)}
          onMouseLeave={() => setHoveredIndex(null)}
        >
          <AnimatePresence mode="popLayout">
            {hoveredIndex === item.id && (
              <motion.div
                initial={{ opacity: 0, y: 20, scale: 0.6 }}
                animate={{
                  opacity: 1,
                  y: 0,
                  scale: 1,
                  transition: {
                    type: "spring",
                    stiffness: 260,
                    damping: 10,
                  },
                }}
                exit={{ opacity: 0, y: 20, scale: 0.6 }}
                style={{
                  translateX: translateX,
                  rotate: rotate,
                  whiteSpace: "nowrap",
                }}
                className="absolute -top-20 left-1/2 -translate-x-1/2 flex flex-col items-center justify-center rounded-xl bg-[#0a0a0a] border border-white/10 z-50 shadow-2xl px-4 py-3 min-w-[160px]"
              >
                <div className="absolute inset-x-10 z-30 w-[20%] -bottom-px h-[2px] bg-gradient-to-r from-transparent via-[#C4F500] to-transparent" />
                <div className="absolute left-10 z-30 w-[40%] -bottom-px h-[2px] bg-gradient-to-r from-transparent via-cyan-500 to-transparent" />
                <div className="font-bold text-white text-sm relative z-30 text-center">
                  {item.name}
                </div>
                <div className="text-neutral-400 text-xs text-center mt-0.5">
                  {item.designation}
                </div>
              </motion.div>
            )}
          </AnimatePresence>

          <div
            onMouseMove={handleMouseMove}
            className="relative rounded-full overflow-hidden border-2 border-black/50 group-hover:scale-110 group-hover:z-30 group-hover:border-white/20 transition-transform duration-300 bg-cover bg-center"
            style={{ width: 44, height: 44, backgroundImage: `url(${item.image})` }}
          />
        </div>
      ))}
    </div>
  );
};
