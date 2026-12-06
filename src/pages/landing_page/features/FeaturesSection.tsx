import { useRef, useState, useCallback, useEffect } from 'react';
import gsap from 'gsap';
import { useGSAP } from '@gsap/react';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import {
  Bot, Share2, Wrench, BarChart3, Globe, Plug,
  Sparkles, BookOpenCheck, ShieldCheck
} from 'lucide-react';

gsap.registerPlugin(useGSAP, ScrollTrigger);

// ─── Feature Data ───────────────────────────────────────────────────────────

interface ServiceFeature {
  title: string;
  description: string;
  coverImage: string;  // tilts back on hover (background scene)
  charImage?: string;  // optional foreground layer that pops forward on hover
  icon: React.ReactNode;
  accent: string;
  tag: string;
}

const SERVICE_FEATURES: ServiceFeature[] = [
  {
    title: 'AI Business Agent',
    description:
      'Your tireless AI co-pilot that manages customer conversations, resolves tickets, processes orders, and handles every aspect of your business autonomously — 24/7, zero downtime.',
    coverImage: '/images/features/ai-agent-cover.webp',
    charImage: '/images/features/ai-agent-char_tmp.webp',
    icon: <Bot className="w-[18px] h-[18px] sm:w-5 sm:h-5" />,
    accent: '#C4F500',
    tag: 'Core Engine',
  },
  {
    title: 'Knowledge Base',
    description:
      'Turn real conversations, uploads, and approved answers into a living business brain. Your agent draws on the facts you trust instead of making customers wait for the same answer twice.',
    coverImage: '/images/features/knowledge-base-cover.png',
    charImage: '/images/features/knowledge-base-char.png',
    icon: <BookOpenCheck className="w-[18px] h-[18px] sm:w-5 sm:h-5" />,
    accent: '#c5f04a',
    tag: 'Business Brain',
  },
  {
    title: 'Director Mode',
    description:
      'Put a proactive supervisor on every shift. The Director reviews your agent on your cadence, catches missed work, and turns each review into a clear report you can act on.',
    coverImage: '/images/features/director-mode-cover.png',
    icon: <ShieldCheck className="w-[18px] h-[18px] sm:w-5 sm:h-5" />,
    accent: '#c5f04a',
    tag: 'Proactive Review',
  },
  {
    title: 'Social Media Manager',
    description:
      'Post content, publish stories, reply to comments & DMs, run ad campaigns, manage sponsorships, and monitor engagement — all from a single AI-powered command center.',
    coverImage: '/images/features/social-cover.webp',
    charImage: '/images/features/social-char_tmp.webp',
    icon: <Share2 className="w-[18px] h-[18px] sm:w-5 sm:h-5" />,
    accent: '#8b5cf6',
    tag: 'Social Suite',
  },
  {
    title: 'Tools & Protocols',
    description:
      'A rich ecosystem of 50+ integrated tools and intelligent protocols — from smart escalation to anti-spam, comment bridge, and engagement automation — all configurable per business.',
    coverImage: '/images/features/tools-cover.webp',
    charImage: '/images/features/tools-char_tmp.webp',
    icon: <Wrench className="w-[18px] h-[18px] sm:w-5 sm:h-5" />,
    accent: '#06b6d4',
    tag: 'Ecosystem',
  },
  {
    title: 'Advanced Analytics',
    description:
      'Deep insight dashboards for every channel — track sentiment, response times, conversion funnels, engagement rates, and ROI across all your social platforms in real-time.',
    coverImage: '/images/features/analytics-cover.webp',
    charImage: '/images/features/analytics-char_tmp_new.webp',
    icon: <BarChart3 className="w-[18px] h-[18px] sm:w-5 sm:h-5" />,
    accent: '#10b981',
    tag: 'Intelligence',
  },
  {
    title: 'AI Web Builder',
    description:
      'Describe your vision; our AI builds it. Generate production-ready business websites, landing pages, and storefronts with custom branding — deployed in minutes, not months.',
    coverImage: '/images/features/webbuilder-cover.webp',
    charImage: '/images/features/webbuilder-char_tmp_new.webp',
    icon: <Globe className="w-[18px] h-[18px] sm:w-5 sm:h-5" />,
    accent: '#f59e0b',
    tag: 'Coming Soon',
  },
  {
    title: '50+ Integrations',
    description:
      'Seamlessly connect to Instagram, Facebook, WhatsApp, Shopify, Stripe, Gmail, Slack, and 40+ more tools — your AI agent speaks every platform your business uses.',
    coverImage: '/images/features/integrations-cover.webp',
    charImage: '/images/features/integrations-char_tmp_new.webp',
    icon: <Plug className="w-[18px] h-[18px] sm:w-5 sm:h-5" />,
    accent: '#ec4899',
    tag: 'Connect',
  },
];

import {
  SiSupabase, SiShopify, SiGoogle, SiZendesk, SiStripe,
  SiHubspot, SiWhatsapp, SiX, SiNotion,
  SiDiscord, SiMailchimp
} from 'react-icons/si';
// Salesforce, Slack & OpenAI were removed from Simple Icons (trademark); use Font Awesome's brand glyphs instead.
import { FaSalesforce, FaSlack, FaRobot } from 'react-icons/fa';

interface Integration {
  name: string;
  icon: React.ReactNode;
}

const INTEGRATIONS: Integration[] = [
  { name: 'Composio', icon: <Sparkles className="w-10 h-10 md:w-12 md:h-12 text-white" /> },
  { name: 'Supabase', icon: <SiSupabase className="w-10 h-10 md:w-12 md:h-12 text-white" /> },
  { name: 'Shopify', icon: <SiShopify className="w-10 h-10 md:w-12 md:h-12 text-white" /> },
  { name: 'Google Workspace', icon: <SiGoogle className="w-10 h-10 md:w-12 md:h-12 text-white" /> },
  { name: 'Zendesk', icon: <SiZendesk className="w-10 h-10 md:w-12 md:h-12 text-white" /> },
  { name: 'Stripe', icon: <SiStripe className="w-10 h-10 md:w-12 md:h-12 text-white" /> },
  { name: 'HubSpot', icon: <SiHubspot className="w-10 h-10 md:w-12 md:h-12 text-white" /> },
  { name: 'WhatsApp', icon: <SiWhatsapp className="w-10 h-10 md:w-12 md:h-12 text-white" /> },
  { name: 'X (Twitter)', icon: <SiX className="w-10 h-10 md:w-12 md:h-12 text-white" /> },
  { name: 'Salesforce', icon: <FaSalesforce className="w-10 h-10 md:w-12 md:h-12 text-white" /> },
  { name: 'Notion', icon: <SiNotion className="w-10 h-10 md:w-12 md:h-12 text-white" /> },
  { name: 'Slack', icon: <FaSlack className="w-10 h-10 md:w-12 md:h-12 text-white" /> },
  { name: 'Discord', icon: <SiDiscord className="w-10 h-10 md:w-12 md:h-12 text-white" /> },
  { name: 'OpenAI', icon: <FaRobot className="w-10 h-10 md:w-12 md:h-12 text-white" /> },
  { name: 'Mailchimp', icon: <SiMailchimp className="w-10 h-10 md:w-12 md:h-12 text-white" /> },
];

// ─── 3D Hover Styles (exact CodePen structure) ──────────────────────────────

const FEATURE_3D_STYLES = `
  /* The card is the perspective container */
  .fcard {
    position: relative;
    display: flex;
    justify-content: center;
    align-items: flex-end;
    padding: 0;
    perspective: 2500px;
  }

  /* Cover image fills the wrapper */
  .fcard-cover {
    width: 100%;
    height: 100%;
    object-fit: cover;
    display: block;
  }

  /* Wrapper: tilts back on hover, sits behind character via z-index:-1 */
  .fcard-wrapper {
    transition: all 0.5s;
    position: absolute;
    inset: 0;
    z-index: 1;
    border-radius: 14px;
    overflow: hidden;
  }

  /* ::before — top-to-bottom dark gradient (hidden until hover) */
  .fcard-wrapper::before {
    content: "";
    opacity: 0;
    width: 100%;
    height: 100%;
    transition: all 0.5s;
    position: absolute;
    left: 0;
    top: 0;
    z-index: 2;
    background-image: linear-gradient(
      to top,
      transparent 46%,
      rgba(12, 13, 19, 0.5) 68%,
      rgba(12, 13, 19) 97%
    );
  }

  /* ::after — bottom-to-top dark gradient (always on) */
  .fcard-wrapper::after {
    content: "";
    opacity: 1;
    width: 100%;
    height: 80px;
    transition: all 0.5s;
    position: absolute;
    left: 0;
    bottom: 0;
    z-index: 2;
    background-image: linear-gradient(
      to bottom,
      transparent 46%,
      rgba(12, 13, 19, 0.5) 68%,
      rgba(12, 13, 19) 97%
    );
  }

  /* Hover: tilt the wrapper back */
  .fcard:hover .fcard-wrapper {
    transform: perspective(900px) translateY(-5%) rotateX(25deg) translateZ(0);
    box-shadow: 2px 35px 32px -8px rgba(0, 0, 0, 0.75);
  }

  /* Hover: reveal top gradient */
  .fcard:hover .fcard-wrapper::before,
  .fcard-wrapper::after {
    opacity: 1;
  }

  /* Hover: taller bottom gradient */
  .fcard:hover .fcard-wrapper::after {
    height: 120px;
  }

  /* Character: hidden by default, pops forward on hover */
  .fcard-character {
    width: 100%;
    opacity: 0;
    transition: all 0.5s;
    position: absolute;
    bottom: 0;
    left: 0;
    z-index: 2;
    pointer-events: none;
    object-fit: contain;
  }

  .fcard:hover .fcard-character {
    opacity: 1;
    transform: translate3d(0%, -15%, 100px);
  }
`;

// ─── Single Service Card ────────────────────────────────────────────────────

function ServiceCard({ feature }: { feature: ServiceFeature }) {
  return (
    <div className="feature-card relative group rounded-[20px] border border-white/[0.08] bg-gradient-to-b from-[#10141d] via-[#0d1219] to-[#0a0e14] p-5 sm:p-[26px] transition-all duration-500 ease-out hover:-translate-y-2 hover:border-white/[0.15] hover:shadow-[0_24px_48px_-12px_rgba(0,0,0,0.6)]">
      
      {/* Colored Top Accent Line */}
      <div 
        className="absolute top-0 inset-x-0 h-[2px] opacity-50 group-hover:opacity-100 transition-opacity duration-500 z-10 rounded-t-[20px]"
        style={{ background: `linear-gradient(90deg, transparent, ${feature.accent}, transparent)` }}
      />

      {/* ── Image Scene — exact CodePen card structure ── */}
      <div className="fcard w-full" style={{ height: '220px' }}>
        {/* Wrapper: covers image, tilts back, has ::before and ::after gradients */}
        <div className="fcard-wrapper">
          <img
            src={feature.coverImage}
            alt={feature.title}
            className="fcard-cover"
            loading="lazy"
          />
        </div>

        {/* Character: hidden, pops forward on hover */}
        {feature.charImage && (
          <img
            src={feature.charImage}
            alt={`${feature.title} character`}
            className="fcard-character"
            loading="lazy"
          />
        )}
      </div>

      {/* ── Content Area ── */}
      <div className="pt-5 sm:pt-6 px-1 pb-0 relative z-10">
        <div className="flex items-center gap-2 mb-3">
          <div 
            className="w-7 h-7 rounded-lg flex items-center justify-center border border-white/[0.08]"
            style={{ backgroundColor: `${feature.accent}15`, color: feature.accent }}
          >
            {feature.icon}
          </div>
          <span className="text-[11px] font-bold tracking-[0.15em] uppercase" style={{ color: feature.accent }}>
            {feature.tag}
          </span>
        </div>
        
        <h4 className="text-[18px] sm:text-[20px] font-bold text-white mb-2 group-hover:drop-shadow-md transition-all duration-300">
          {feature.title}
        </h4>
        <p className="text-[14px] sm:text-[15px] text-zinc-400 leading-[1.6] mb-0 group-hover:text-zinc-300 transition-colors duration-300">
          {feature.description}
        </p>
      </div>
    </div>
  );
}

// ─── Features Section ───────────────────────────────────────────────────────

export default function FeaturesSection() {
  const sectionRef = useRef<HTMLElement>(null);
  const [tickerPaused, setTickerPaused] = useState(false);

  const handleTickerEnter = useCallback(() => setTickerPaused(true), []);
  const handleTickerLeave = useCallback(() => setTickerPaused(false), []);

  useGSAP(() => {
    // Reveal animation timeline
    const tl = gsap.timeline({
      scrollTrigger: {
        trigger: sectionRef.current,
        start: 'top 75%',
      }
    });

    tl.fromTo('.feature-header-elem',
      { y: 50, opacity: 0, scale: 0.8, rotationX: -15 },
      { y: 0, opacity: 1, scale: 1, rotationX: 0, duration: 1, stagger: 0.15, ease: 'back.out(1.7)' }
    )
    .fromTo('.feature-card',
      { y: 100, opacity: 0, rotationY: 15, rotationX: 20, transformOrigin: 'bottom center' },
      { y: 0, opacity: 1, rotationY: 0, rotationX: 0, duration: 1.2, stagger: 0.1, ease: 'expo.out' },
      '-=0.5'
    );

    // ⚡ Ticker loop is now pure CSS — no GSAP repeat:-1 needed.
  }, { scope: sectionRef });

  return (
    <section
      ref={sectionRef}
      id="features"
      className="relative pb-20 pt-10 md:pb-28 md:pt-12 overflow-hidden"
    >
      {/* Inject 3D hover CSS */}
      <style dangerouslySetInnerHTML={{ __html: FEATURE_3D_STYLES }} />

      <div className="relative z-10 w-full max-w-[1400px] mx-auto px-5 sm:px-6 lg:px-8">
        {/* ── Section Header ── */}
        <div className="text-center mb-16 md:mb-[62px] max-w-3xl mx-auto flex flex-col items-center">
          <div className="feature-header-elem inline-flex items-center gap-2 text-[18px] font-medium text-[#C4F500] mb-3">
            <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className="text-[#C4F500]">
              <path d="M12 2v20M17 5H9.5a3.5 3.5 0 0 0 0 7h5a3.5 3.5 0 0 1 0 7H6"/>
            </svg>
            <span>Our Services</span>
          </div>

          <h2 className="feature-header-elem text-3xl sm:text-4xl md:text-5xl lg:text-[50px] font-bold tracking-tight text-white mb-0 leading-[1.2]">
            Your Business Goals with the{' '}
            <span className="text-transparent bg-clip-text bg-gradient-to-r from-[#C4F500] via-[#d4ff4a] to-[#9ABF00]">Confidence</span>
          </h2>
        </div>

        {/* ── Integrations Marquee (Minimal & In-Container) ── */}
        <div className="mb-20 md:mb-28 w-full">
          <div className="text-center mb-10">
            <h3 className="text-[13px] md:text-[15px] font-bold tracking-[0.25em] text-white/40 uppercase">
              Agents Instantly Integrate With
            </h3>
          </div>

          <style>{`
            @keyframes features-ticker-scroll {
              0% { transform: translate3d(0, 0, 0); }
              100% { transform: translate3d(-50%, 0, 0); }
            }
          `}</style>
          <div className="relative w-full overflow-hidden [mask-image:_linear-gradient(to_right,transparent_0,_black_15%,_black_85%,transparent_100%)] flex items-center">
            <div
              className="flex w-max"
              style={{
                animation: 'features-ticker-scroll 35s linear infinite',
                animationPlayState: tickerPaused ? 'paused' : 'running',
                willChange: 'transform',
                backfaceVisibility: 'hidden',
              }}
              onMouseEnter={handleTickerEnter}
              onMouseLeave={handleTickerLeave}
            >
              {/* Duplicate the integrations list for a seamless infinite scroll loop */}
              {[...Array(2)].map((_, i) => (
                <div key={i} className="flex gap-16 md:gap-24 px-8 md:px-12 items-center">
                  {INTEGRATIONS.map((intg, j) => (
                    <div
                      key={`${i}-${j}-${intg.name}`}
                      className="group flex flex-col md:flex-row items-center gap-4 opacity-[0.45] hover:opacity-100 hover:scale-[1.15] transition-all duration-300 cursor-pointer"
                    >
                      <div className="drop-shadow-lg">
                        {intg.icon}
                      </div>
                      <span className="text-[20px] md:text-[24px] font-bold text-white tracking-wide whitespace-nowrap drop-shadow-xl group-hover:text-[#C4F500]">
                        {intg.name}
                      </span>
                    </div>
                  ))}
                </div>
              ))}
            </div>
          </div>
        </div>

        {/* ── Services Grid ── */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5 md:gap-6" style={{ perspective: '1200px' }}>
          {SERVICE_FEATURES.map((feature) => (
            <div key={feature.title} style={{ transformStyle: 'preserve-3d' }}>
              <ServiceCard feature={feature} />
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}
