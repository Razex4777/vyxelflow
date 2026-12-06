import { useEffect, useRef } from 'react';
import { gsap } from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import { Facebook, UploadCloud, TrendingUp, ArrowRight, LucideIcon } from 'lucide-react';
import { cn } from '../../../utils/cn';

gsap.registerPlugin(ScrollTrigger);

type WorkflowItem = {
  id: string;
  title: string;
  desc: string;
  icon: LucideIcon;
  type: "workflow";
};

type StoryItem = {
  id: number;
  title: string;
  metric: string;
  image: string;
  desc: string;
  type: "story";
};

type GalleryItem = WorkflowItem | StoryItem;

const WORKFLOW_STEPS: WorkflowItem[] = [
  {
    id: "01",
    title: "Connect",
    desc: "Link your Facebook, Instagram, or WhatsApp accounts in one click.",
    icon: Facebook,
    type: "workflow"
  },
  {
    id: "02",
    title: "Configure",
    desc: "Set up AI agents with your brand voice, keywords, and automation rules.",
    icon: UploadCloud,
    type: "workflow"
  },
  {
    id: "03",
    title: "Scale",
    desc: "Watch your AI agents handle conversations and grow engagement 24/7.",
    icon: TrendingUp,
    type: "workflow"
  }
];

const SUCCESS_STORIES: StoryItem[] = [
  {
    id: 1,
    title: "Beauty Brand",
    metric: "3.5x Engagement",
    image: "/assets/success/cosmetics.png",
    desc: "AI agents handling 1,500 conversations/day",
    type: "story"
  },
  {
    id: 2,
    title: "SaaS Platform",
    metric: "+120% Leads",
    image: "/assets/success/tech.png",
    desc: "Fully automated lead qualification",
    type: "story"
  },
  {
    id: 3,
    title: "Fashion Label",
    metric: "98% Response Rate",
    image: "/assets/success/fashion.png",
    desc: "From DM to conversion in minutes",
    type: "story"
  },
  {
    id: 4,
    title: "Real Estate Agency",
    metric: "500 Leads/Day",
    image: "/assets/success/home-decor.png",
    desc: "Full multi-platform automation",
    type: "story"
  }
];

const ALL_ITEMS: GalleryItem[] = [...WORKFLOW_STEPS, ...SUCCESS_STORIES];

const GallerySlider = () => {
  const sectionRef = useRef<HTMLDivElement>(null);
  const sliderRef = useRef<HTMLDivElement>(null);
  const triggerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const slider = sliderRef.current;
    const trigger = triggerRef.current;

    if (!slider || !trigger) return;

    const ctx = gsap.context(() => {
      gsap.to(slider, {
        x: () => -(slider.scrollWidth - window.innerWidth + 100),
        ease: "none",
        scrollTrigger: {
          trigger: trigger,
          start: "top top",
          end: () => `+=${slider.scrollWidth}`,
          pin: true,
          scrub: 1,
          invalidateOnRefresh: true,
        }
      });

      // Skew effect on scroll
      ScrollTrigger.create({
        trigger: trigger,
        start: "top top",
        end: () => `+=${slider.scrollWidth}`,
        onUpdate: (self) => {
          const skew = self.getVelocity() / 300;
          gsap.to(".gallery-card", {
            skewX: skew,
            overwrite: true,
            duration: 0.1
          });
        }
      });

    }, sectionRef);

    return () => ctx.revert();
  }, []);

  return (
    <section ref={sectionRef} id="gallery" className="bg-[#0a0a0a] overflow-hidden">
      <div ref={triggerRef} className="h-screen flex items-center relative">
        <div className="absolute top-8 left-6 sm:top-10 sm:left-10 md:top-12 md:left-12 z-10 mix-blend-difference">
          <h2 className="text-2xl sm:text-4xl md:text-6xl font-['Inter'] font-bold text-white mb-3 sm:mb-4 uppercase tracking-tighter">
            How It Works <span className="text-[#D4AF37]">&</span><br />
            Success <span className="text-[#D4AF37]">Stories</span>
          </h2>
          <p className="text-neutral-400 max-w-md text-sm sm:text-base">
            See the process and the results.
          </p>
        </div>

        <div ref={sliderRef} className="flex gap-5 sm:gap-8 md:gap-12 px-6 sm:px-12 md:px-24 pt-24 sm:pt-28 md:pt-32 items-center h-full w-fit">
          {ALL_ITEMS.map((item) => (
            <div
              key={item.id}
              className={cn(
                "gallery-card relative group rounded-[2rem] overflow-hidden border transition-all duration-500",
                item.type === 'workflow'
                  ? "w-[85vw] sm:w-[80vw] md:w-[25vw] h-[50vh] bg-[#0f0f0f] border-white/10 hover:border-[#D4AF37]/50"
                  : "w-[85vw] sm:w-[80vw] md:w-[40vw] h-[60vh] border-white/10 shadow-2xl"
              )}
            >
              {item.type === 'workflow' ? (
                // Workflow Card Design
                <div className="h-full flex flex-col p-6 sm:p-8 md:p-10 justify-between relative overflow-hidden">
                  {/* Background Image */}
                  <img
                    src="/assets/features/workflow-bg.png"
                    alt="Background"
                    className="absolute inset-0 w-full h-full object-cover opacity-40"
                  />

                  {/* Gradient Overlays */}
                  <div className="absolute inset-0 bg-gradient-to-br from-[#0f0f0f]/90 via-[#0f0f0f]/50 to-[#D4AF37]/10" />
                  <div className="absolute inset-0 bg-gradient-to-t from-[#0f0f0f] via-transparent to-transparent" />

                  <div className="relative z-10">
                    <div className="w-10 h-10 sm:w-12 sm:h-12 rounded-xl bg-[#D4AF37]/10 flex items-center justify-center mb-5 sm:mb-6 text-[#D4AF37] backdrop-blur-md border border-[#D4AF37]/20">
                      <item.icon className="w-5 h-5 sm:w-6 sm:h-6" />
                    </div>
                    <div className="text-xs sm:text-sm font-mono text-[#D4AF37] mb-2">STEP {item.id}</div>
                    <h3 className="text-2xl sm:text-3xl font-bold text-white mb-3 sm:mb-4 font-['Inter']">{item.title}</h3>
                    <p className="text-neutral-300 leading-relaxed font-light text-sm sm:text-base">{item.desc}</p>
                  </div>

                  <div className="w-8 h-8 rounded-full border border-white/20 flex items-center justify-center group-hover:border-[#D4AF37] group-hover:text-[#D4AF37] transition-colors relative z-10">
                    <ArrowRight className="w-4 h-4" />
                  </div>
                </div>
              ) : (
                // Success Story Card Design
                <>
                  <img
                    src={item.image}
                    alt={item.title}
                    className="w-full h-full object-cover transition-transform duration-700 group-hover:scale-110"
                  />
                  <div className="absolute inset-0 bg-gradient-to-t from-black/90 via-black/20 to-transparent p-6 sm:p-10 flex flex-col justify-end">
                    <div className="transform translate-y-4 group-hover:translate-y-0 transition-transform duration-500">
                      <span className="text-[#D4AF37] font-bold tracking-widest uppercase text-xs sm:text-sm mb-2 block">{item.metric}</span>
                      <h3 className="text-2xl sm:text-4xl font-bold text-white mb-2 font-['Inter']">{item.title}</h3>
                      <p className="text-neutral-300 opacity-0 group-hover:opacity-100 transition-opacity duration-500 delay-100 text-sm sm:text-lg">
                        {item.desc}
                      </p>
                    </div>
                  </div>
                </>
              )}
            </div>
          ))}
        </div>
      </div>
    </section>
  );
};

export default GallerySlider;
