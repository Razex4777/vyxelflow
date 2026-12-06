import { useRef } from 'react';
import gsap from 'gsap';
import { useGSAP } from '@gsap/react';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import { Check, ArrowRight, Sparkles } from 'lucide-react';

gsap.registerPlugin(useGSAP, ScrollTrigger);

const ABOUT_FEATURES = [
  {
    title: 'Multi-Agent Orchestration',
    desc: 'Deploy swarms of specialized AI models that collaborate intelligently to solve complex multi-step enterprise problems — autonomously.',
  },
  {
    title: 'Real-Time Neural Processing',
    desc: 'Enjoy sub-second inference wrapped inside adaptive feedback loops that become exponentially smarter the more you scale.',
  },
];


export default function AboutUsSection() {
  const sectionRef = useRef<HTMLElement>(null);

  useGSAP(() => {
    const tl = gsap.timeline({
      scrollTrigger: { trigger: sectionRef.current, start: 'top 65%' }
    });

    tl.fromTo(
      '.about-card',
      { opacity: 0, x: -60, rotationY: 10 },
      { opacity: 1, x: 0, rotationY: 0, duration: 1.2, ease: 'power3.out' }
    )
    .fromTo(
      '.about-image-wrap',
      { scale: 1.1, opacity: 0, rotationX: 5 },
      { scale: 1, opacity: 1, rotationX: 0, duration: 1.5, ease: 'expo.out' },
      '-=0.8'
    )
    .fromTo('.about-feature-item',
      { opacity: 0, y: 40, rotationX: -45, transformOrigin: 'top center' },
      { opacity: 1, y: 0, rotationX: 0, stagger: 0.15, duration: 0.9, ease: 'back.out(1.4)' },
      '-=1.0'
    );

    // Parallax inner image
    gsap.fromTo('.about-img',
      { yPercent: -15, scale: 1.15 },
      {
        yPercent: 15,
        ease: 'none',
        scrollTrigger: {
          trigger: '.about-image-wrap',
          start: 'top bottom',
          end: 'bottom top',
          scrub: 1.2
        }
      }
    );
  }, { scope: sectionRef });

  return (
    <section
      ref={sectionRef}
      id="about"
      className="relative pb-16 pt-16 md:pb-24 md:pt-20 overflow-hidden z-20"
      style={{ perspective: '1000px' }}
    >
      {/* ── Magical Seam Glow (illuminates the dark void between sections) ── */}
      <div className="absolute top-10 left-1/2 -translate-x-1/2 w-[80%] max-w-[1000px] h-[200px] bg-[radial-gradient(ellipse_at_center,rgba(196,245,0,0.04)_0%,transparent_70%)] pointer-events-none z-0" />
      <div className="absolute top-20 left-1/2 -translate-x-1/2 w-[60%] max-w-[600px] h-[1px] bg-gradient-to-r from-transparent via-[#C4F500]/10 to-transparent pointer-events-none z-0" />

      {/* ── Top fade: dark → transparent (absorbs hero bottom) ── */}
      <div
        className="absolute top-0 left-0 w-full h-80 z-20 pointer-events-none"
        style={{
          background: 'linear-gradient(to bottom, #0a0f1d 0%, rgba(10,15,29,0.95) 20%, rgba(10,15,29,0.7) 40%, rgba(10,15,29,0.35) 65%, transparent 100%)',
        }}
      />

      <div className="relative z-30 w-full max-w-[1400px] mx-auto px-5 sm:px-6 lg:px-8">
        {/* ── About Us Section ── */}
        <div className="mb-20 md:mb-28">
          <div className="flex flex-col lg:flex-row items-center gap-10 lg:gap-0">
            <div className="w-full lg:w-[52%] relative z-20" style={{ perspective: '1200px' }}>
              <div className="about-card relative bg-[#2A2C30] border border-white/[0.08] rounded-[32px] md:rounded-[40px] p-8 md:p-14 shadow-[20px_20px_80px_rgba(0,0,0,0.5)] lg:-mr-16" style={{ transformStyle: 'preserve-3d' }}>
                <div className="absolute top-0 left-0 w-full h-[1px] bg-gradient-to-r from-transparent via-[#C4F500]/30 to-transparent rounded-full" />

                <div className="flex items-center gap-2.5 mb-7">
                  <span className="flex items-center justify-center w-7 h-7 rounded-full bg-[#C4F500]/10 text-[#C4F500]">
                    <Sparkles className="w-3.5 h-3.5" />
                  </span>
                  <span className="text-[#C4F500] font-bold tracking-[0.2em] uppercase text-[13px]">
                    About Vyxell
                  </span>
                </div>

                <h2 className="text-[36px] md:text-[48px] lg:text-[54px] font-bold text-white tracking-[-0.025em] leading-[1.1] mb-6">
                  Achieve Infinite Scale{' '}
                  <span className="text-transparent bg-clip-text bg-gradient-to-r from-[#C4F500] to-[#9ABF00]">
                    With Autonomous AI
                  </span>
                </h2>

                <p className="text-[16px] md:text-[17px] text-white/45 leading-relaxed mb-10 max-w-lg">
                  Unlock unparalleled performance by integrating hyper-intelligent
                  agents directly into your ecosystem. We abstract away complex
                  engineering so you can deploy sophisticated reasoning that
                  operates 24/7.
                </p>

                <div className="space-y-7 mb-12">
                  {ABOUT_FEATURES.map((f) => (
                    <div key={f.title} className="about-feature-item flex items-start gap-4">
                      <div className="flex-shrink-0 mt-1 flex items-center justify-center w-6 h-6 rounded-full bg-[#C4F500]/10 text-[#C4F500]">
                        <Check className="w-3.5 h-3.5" strokeWidth={3} />
                      </div>
                      <div>
                        <h4 className="text-white font-semibold text-[17px] mb-1">
                          {f.title}
                        </h4>
                        <p className="text-white/35 text-[14.5px] leading-relaxed">
                          {f.desc}
                        </p>
                      </div>
                    </div>
                  ))}
                </div>

                <a
                  href="#pricing"
                  className="group relative flex items-center justify-center gap-2.5 px-8 py-4 bg-gradient-to-b from-[#E2FF66] to-[#C4F500] text-black rounded-full font-extrabold text-[15px] tracking-wide transition-all duration-300 shadow-[0_8px_25px_-5px_rgba(196,245,0,0.5),inset_0_2px_4px_rgba(255,255,255,0.5)] ring-1 ring-[#C4F500]/50 hover:shadow-[0_15px_35px_-5px_rgba(196,245,0,0.6),inset_0_2px_4px_rgba(255,255,255,0.6)] hover:-translate-y-1 active:scale-[0.98] active:translate-y-0 overflow-hidden w-fit"
                >
                  <span className="relative z-10 flex items-center gap-2 drop-shadow-sm">
                    Discover Platform
                    <ArrowRight className="w-4 h-4 transition-transform group-hover:translate-x-1" />
                  </span>
                </a>
              </div>
            </div>

            <div className="w-full lg:w-[55%] relative z-10">
              <div className="about-image-wrap relative w-full aspect-video rounded-[28px] md:rounded-[32px] overflow-hidden border border-white/[0.05] shadow-2xl" style={{ transformStyle: 'preserve-3d', perspective: '1000px' }}>
                <div className="absolute inset-0 bg-gradient-to-t from-[#04040a]/40 via-transparent to-transparent z-10 pointer-events-none" />
                <img
                  src="/images/about/about-hero.webp"
                  alt="Futuristic AI Factory — 3D Isometric"
                  className="w-full h-full object-cover about-img"
                  loading="lazy"
                />
                <div className="absolute inset-0 rounded-[28px] md:rounded-[32px] border border-[#C4F500]/[0.08] z-20 pointer-events-none" />
              </div>
            </div>
          </div>
        </div>


      </div>
    </section>
  );
}
