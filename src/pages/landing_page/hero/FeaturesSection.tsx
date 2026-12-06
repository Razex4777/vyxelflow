import React from 'react';
import FeatureCarousel from '@/components/ui/feature-carousel';
import { Terminal } from 'lucide-react';

const FeaturesSection = () => {
  return (
    <section id="features" className="w-full relative py-20 bg-background overflow-hidden text-foreground">
        <div className="max-w-[1400px] mx-auto px-6 mb-12 flex flex-col items-center text-center">
           <div className="flex items-center gap-2 text-xs font-mono text-primary uppercase tracking-widest mb-4">
             <Terminal className="w-4 h-4" />
             vyxel-edge-mcp: feature_carousel_initialized
           </div>
           
           <h2 className="text-4xl md:text-5xl xl:text-7xl font-black tracking-tight mb-6 leading-[1.1]">
             Unleash the <span className="text-primary">God Mode.</span>
           </h2>
           <p className="text-muted-foreground text-base md:text-lg xl:text-xl leading-relaxed font-light max-w-2xl">
             Explore all cutting-edge capabilities baked into the Vyxel Flow ecosystem. Select any module to view live details.
           </p>
        </div>
        
        <FeatureCarousel />
    </section>
  );
};

export default FeaturesSection;
