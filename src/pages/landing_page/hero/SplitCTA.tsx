import { useRef, useEffect } from 'react';
import { Link } from 'react-router-dom';
import { gsap } from 'gsap';
import { Player } from '@lottiefiles/react-lottie-player';
import { ArrowRight } from 'lucide-react';
import { LOTTIE } from '../../../utils/constants';

const SplitCTA = () => {
  const sectionRef = useRef<HTMLElement>(null);

  useEffect(() => {
    const ctx = gsap.context(() => {
      gsap.fromTo(".cta-title",
        { x: -100, opacity: 0 },
        {
          x: 0,
          opacity: 1,
          duration: 1,
          scrollTrigger: {
            trigger: sectionRef.current,
            start: "top 70%",
          }
        }
      );

      gsap.fromTo(".cta-year",
        { scale: 0.5, opacity: 0 },
        {
          scale: 1,
          opacity: 1,
          duration: 1.2,
          scrollTrigger: {
            trigger: sectionRef.current,
            start: "top 60%",
          }
        }
      );
    }, sectionRef);

    return () => ctx.revert();
  }, []);

  return (
    <section id="cta" ref={sectionRef} className="flex flex-col lg:flex-row min-h-[700px] border-b border-white/5">
      <div className="lg:w-1/2 p-6 sm:p-10 md:p-12 lg:p-24 flex flex-col justify-center bg-[#0a0a0a] relative overflow-hidden">
        <div className="absolute top-0 left-0 w-full flex justify-between px-6 sm:px-10 md:px-12 opacity-5 pointer-events-none h-full">
          {[...Array(5)].map((_, i) => (
            <div key={i} className="h-full w-[1px] bg-white" />
          ))}
        </div>

        <h2 className="cta-title text-3xl sm:text-5xl md:text-7xl font-bold uppercase tracking-tighter text-[#D4AF37] mb-6 sm:mb-8 relative z-10 font-['Orbitron']">
          Ready to<br />Scale<br />Faster?
        </h2>
        <p className="text-neutral-500 max-w-md mb-8 sm:mb-12 text-sm sm:text-lg font-light relative z-10">
          Join 500+ businesses who've automated their Meta presence with AI agents. 
          Start with a free trial — no credit card required.
        </p>
        <div className="flex flex-col sm:flex-row gap-4 relative z-10">
          <Link to="/register" className="group relative flex items-center justify-center gap-2.5 px-8 py-4 bg-gradient-to-b from-[#E2FF66] to-[#C4F500] text-black rounded-full font-extrabold text-[14px] tracking-wide transition-all duration-300 shadow-[0_8px_25px_-5px_rgba(196,245,0,0.5),inset_0_2px_4px_rgba(255,255,255,0.5)] ring-1 ring-[#C4F500]/50 hover:shadow-[0_15px_35px_-5px_rgba(196,245,0,0.6),inset_0_2px_4px_rgba(255,255,255,0.6)] hover:-translate-y-1 active:scale-[0.98] active:translate-y-0 overflow-hidden w-full sm:w-auto">
            <span className="relative z-10 drop-shadow-sm flex items-center gap-2">Start Free Trial <ArrowRight className="w-4 h-4 transition-transform group-hover:translate-x-0.5" /></span>
          </Link>
          <Link to="/login" className="group flex items-center justify-center gap-2.5 px-8 py-4 w-full sm:w-auto rounded-full font-bold text-[14px] tracking-wide text-white bg-gradient-to-b from-zinc-800 to-zinc-900 border border-white/5 transition-all duration-300 shadow-[0_8px_20px_rgba(0,0,0,0.3),inset_0_2px_4px_rgba(255,255,255,0.05)] ring-1 ring-inset ring-white/5 hover:shadow-[0_12px_25px_rgba(0,0,0,0.4),inset_0_2px_4px_rgba(255,255,255,0.1)] hover:-translate-y-1 active:scale-[0.98] active:translate-y-0">
            View Demo
          </Link>
        </div>
      </div>

      <div className="lg:w-1/2 relative bg-neutral-900 min-h-[400px] lg:min-h-full overflow-hidden flex items-center justify-center">
        <Player src={LOTTIE.growth} autoplay loop className="w-full h-full scale-110 sm:scale-125 opacity-40" />
        <div className="cta-year absolute inset-0 flex items-center justify-center">
          <span className="text-[6rem] sm:text-[10rem] md:text-[16rem] font-bold text-[#D4AF37]/20 tracking-tighter leading-none font-['Orbitron']">2026</span>
        </div>
        <div className="absolute top-1/2 left-1/2 transform -translate-x-1/2 -translate-y-1/2">
          {/* Removed the center icon as the Lottie is now a rocket/chart which stands on its own */}
        </div>
      </div>
    </section>
  );
};

export default SplitCTA;
