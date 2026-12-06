import { useRef, useEffect } from 'react';
import { gsap } from 'gsap';

const HeroStats = () => {
  const statsRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const ctx = gsap.context(() => {
      gsap.fromTo(".hero-stat-card",
        { y: 30, opacity: 0 },
        {
          y: 0, opacity: 1, duration: 0.6, stagger: 0.1, ease: "power3.out",
          scrollTrigger: { trigger: statsRef.current, start: "top 95%" }
        }
      );
    }, statsRef);
    return () => ctx.revert();
  }, []);

  const stats = [
    { value: "500+", label: "Businesses", sublabel: "Active worldwide", color: "#22c55e" },
    { value: "<1s", label: "Response Time", sublabel: "Across all channels", color: "#D4AF37" },
    { value: "10M+", label: "Messages", sublabel: "Processed monthly", color: "#C4F500" },
    { value: "99.9%", label: "Uptime", sublabel: "Platform reliability", color: "#8b5cf6" },
  ];

  return (
    <div ref={statsRef} className="bg-[#0a0a0a] py-8 border-b border-white/5">
      <div className="max-w-6xl mx-auto px-6">
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 md:gap-4">
          {stats.map((stat, i) => (
            <div
              key={i}
              className="hero-stat-card group relative bg-neutral-900/80 backdrop-blur-xl border border-white/10 rounded-2xl p-4 md:p-5 hover:border-white/20 hover:bg-neutral-800/80 transition-all duration-500 cursor-default overflow-hidden"
            >
              {/* Glow effect */}
              <div
                className="absolute inset-0 opacity-0 group-hover:opacity-20 transition-opacity duration-500 blur-2xl"
                style={{ backgroundColor: stat.color }}
              />

              <div className="relative z-10">
                <div
                  className="text-2xl md:text-3xl font-bold mb-1 font-['Inter'] transition-transform duration-300 group-hover:scale-105"
                  style={{ color: stat.color }}
                >
                  {stat.value}
                </div>
                <div className="text-white text-xs md:text-sm font-medium mb-0.5">{stat.label}</div>
                <div className="text-neutral-500 text-[10px] uppercase tracking-widest font-mono">{stat.sublabel}</div>
              </div>

              {/* Corner accent */}
              <div
                className="absolute top-0 right-0 w-12 h-12 opacity-10"
                style={{
                  background: `linear-gradient(135deg, ${stat.color} 0%, transparent 60%)`,
                  borderRadius: '0 1rem 0 0'
                }}
              />
            </div>
          ))}
        </div>
      </div>
    </div>
  );
};

export default HeroStats;
