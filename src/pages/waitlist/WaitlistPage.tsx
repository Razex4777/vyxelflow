import { ArrowLeft, ArrowUp, Sparkles } from 'lucide-react';
import { motion, useReducedMotion } from 'motion/react';
import { Link } from 'react-router-dom';
import { WAITLIST_SCENARIOS } from './scenarios';
import ProtocolNetwork from './ProtocolNetwork';
import JoinWaitlistBlock from './JoinWaitlistBlock';

// Every visual ships as WebP at several widths. `base` names the file stem; the
// renderer expands it into a srcset so a phone never downloads a desktop-sized
// image. STORY_WIDTHS/HERO_WIDTHS are the native pixel widths of the sources.
const STORY_WIDTHS = [640, 1024, 1586];
const HERO_WIDTHS = [640, 1024, 1600];

// React 18 forwards the standards-compliant lowercase attribute without the
// unknown-prop warning emitted for its React 19 camel-case equivalent.
const HIGH_PRIORITY_IMAGE_PROPS = { fetchpriority: 'high' } as const;

const srcSet = (base: string, widths: number[]) =>
  widths.map((width) => `${base}-${width}.webp ${width}w`).join(', ');

const STORY_VISUALS = [
  { id: 'comment-bridge', title: 'Comment Bridge', base: '/assets/waitlist/story-comment-bridge', alt: 'Comment Bridge turns Sarah’s public product question into a qualified private reservation conversation.' },
  { id: 'moderation', title: 'Moderation + Anti-Spam', base: '/assets/waitlist/story-moderation-antispam', alt: 'Vyxel Flow detects a spam comment, hides it, records a strike, and preserves an audit trail.' },
  { id: 'urgence', title: 'Urgence Protocol', base: '/assets/waitlist/story-urgence', alt: 'Urgence detects a frustrated customer, creates a priority handover, and attaches payment context for the owner.' },
  { id: 'soul', title: 'Anticipatory Soul', base: '/assets/waitlist/story-anticipatory-soul', alt: 'Anticipatory Soul understands an onboarding mission and prepares the useful next step before Tuesday’s meeting.' },
  { id: 'voice', title: 'Voice Protocol', base: '/assets/waitlist/story-voice', alt: 'Voice Protocol understands a Darija voice note, matches the active order, and replies with the delivery window.' },
  { id: 'tools', title: 'Connected Tools', base: '/assets/waitlist/story-connected-tools', alt: 'Connected Tools checks hoodie inventory, requests owner approval, and confirms order VF-2847.' },
];

export default function WaitlistPage() {
  const reduceMotion = useReducedMotion();
  return (
    <main className="min-h-[100dvh] overflow-x-hidden bg-[#080d16] text-white selection:bg-[#c4f500]/30">
      <div className="pointer-events-none fixed inset-0 bg-[radial-gradient(circle_at_15%_10%,rgba(196,245,0,0.08),transparent_32%),radial-gradient(circle_at_90%_30%,rgba(212,175,55,0.06),transparent_28%)]" />
      <div className="relative mx-auto max-w-[1440px] px-4 pb-16 pt-4 sm:px-8 sm:pb-20 sm:pt-6 lg:px-12">
        <nav className="flex items-center justify-between rounded-full border border-white/[0.08] bg-[#0c131f]/95 px-3.5 py-2.5 backdrop-blur-xl sm:px-5 sm:py-3">
          <Link to="/" className="flex items-center gap-3">
            <img src="/vyxel-logo-transparent.webp" alt="Vyxel Flow" width="32" height="32" className="h-8 w-8 object-contain" />
            <span className="text-xs font-black tracking-[0.12em] sm:text-sm">VYXEL FLOW</span>
          </Link>
          <Link to="/" className="flex items-center gap-2 rounded-full border border-white/10 px-4 py-2 text-xs font-semibold text-zinc-300 transition hover:border-white/20 hover:text-white">
            <ArrowLeft className="h-3.5 w-3.5" /><span className="hidden sm:inline">Back to the website</span><span className="sm:hidden">Back</span>
          </Link>
        </nav>

        {/* grid-cols-1 is load-bearing: without it the implicit auto track sizes
            to the heading's max-content (~768px) and overflows phone viewports. */}
        <section id="join" className="grid grid-cols-1 items-center gap-8 pb-12 pt-12 sm:gap-10 sm:pb-16 sm:pt-16 lg:grid-cols-[1.05fr_0.95fr] lg:pb-24 lg:pt-24">
          <motion.div initial={reduceMotion ? false : { opacity: 0, y: 24 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.7 }}>
            <div className="mb-5 inline-flex items-center gap-2 rounded-full border border-[#c4f500]/25 bg-[#c4f500]/[0.06] px-3 py-1.5 text-[9px] font-bold uppercase tracking-[0.16em] text-[#c4f500] sm:mb-6 sm:px-3.5 sm:text-[10px] sm:tracking-[0.18em]">
              <Sparkles className="h-3.5 w-3.5" /> Private pre-launch access
            </div>
            <h1 className="max-w-3xl text-[clamp(2.35rem,11vw,4.25rem)] font-extrabold leading-[1.01] tracking-[-0.05em]">
              See what Vyxel Flow does inside a real conversation.
            </h1>
            <p className="mt-5 max-w-2xl text-[15px] leading-7 text-zinc-400 sm:mt-6 sm:text-lg sm:leading-8">
              Comments, DMs, voice notes, frustration, follow-ups and tool actions—coordinated in one Messenger-native operating layer.
            </p>
            <div className="-mx-4 mt-7 flex snap-x gap-2 overflow-x-auto px-4 pb-2 [scrollbar-width:none] sm:mx-0 sm:flex-wrap sm:overflow-visible sm:px-0 sm:pb-0">
              {WAITLIST_SCENARIOS.map((scenario) => (
                <a key={scenario.id} href={`#${scenario.id}`} className="shrink-0 snap-start rounded-full border border-white/[0.08] bg-white/[0.035] px-3 py-2 text-[11px] font-semibold text-zinc-400 transition hover:border-white/[.16] hover:text-white">
                  {scenario.eyebrow}
                </a>
              ))}
            </div>
          </motion.div>

          {/* Signup card — its own grid cell, so it fills the right column on
              desktop and stacks under the copy on phones/tablets. */}
          <motion.div
            initial={reduceMotion ? false : { opacity: 0, y: 24 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.7, delay: 0.12 }}
            className="w-full lg:justify-self-end"
          >
            <div className="rounded-[24px] border border-white/[0.08] bg-white/[0.02] p-5 backdrop-blur-sm sm:rounded-[28px] sm:p-7 lg:max-w-md">
              <h2 className="text-[19px] font-extrabold leading-tight tracking-[-0.02em] sm:text-[22px]">
                Join the launch waitlist
              </h2>
              <p className="mt-2 text-[13px] leading-6 text-zinc-400 sm:text-sm">
                Be first in when access opens. No spam—just the launch.
              </p>
              <JoinWaitlistBlock />
            </div>
          </motion.div>
        </section>

        <section className="space-y-2.5 overflow-hidden rounded-[22px] border border-white/[0.08] bg-[#0b111b] p-2 sm:space-y-4 sm:rounded-[28px] sm:p-5">
          <img
            src="/assets/waitlist/vyxelflow-command-network-v2-1600.webp"
            srcSet={srcSet('/assets/waitlist/vyxelflow-command-network-v2', HERO_WIDTHS)}
            sizes="(min-width: 1440px) 1400px, 100vw"
            alt="Vyxel Flow command center connecting Messenger to protocols and tools"
            width="1672" height="941" decoding="async"
            {...HIGH_PRIORITY_IMAGE_PROPS}
            className="aspect-[1672/941] w-full rounded-[14px] bg-black object-contain sm:rounded-[18px]"
          />
          <div className="grid grid-cols-1 gap-2.5 sm:gap-4 lg:grid-cols-2">
            <img
              src="/assets/waitlist/vyxelflow-comment-orchestration-v2-1024.webp"
              srcSet={srcSet('/assets/waitlist/vyxelflow-comment-orchestration-v2', HERO_WIDTHS)}
              sizes="(min-width: 1024px) 50vw, 100vw"
              alt="A public comment flowing through Vyxel protocols into Messenger and an order tool"
              width="1672" height="941" loading="lazy" decoding="async"
              className="aspect-[1672/941] w-full rounded-[14px] bg-black object-contain sm:rounded-[18px]"
            />
            <img
              src="/assets/waitlist/comment-bridge-flow-1024.webp"
              srcSet={srcSet('/assets/waitlist/comment-bridge-flow', HERO_WIDTHS)}
              sizes="(min-width: 1024px) 50vw, 100vw"
              alt="Comment Bridge moving a public question into Messenger"
              width="1672" height="941" loading="lazy" decoding="async"
              className="aspect-[1672/941] w-full rounded-[14px] bg-black object-contain sm:rounded-[18px]"
            />
          </div>
        </section>

        <div className="relative pt-8"><ProtocolNetwork /></div>

        <section className="py-12 sm:py-20 lg:py-28">
          <div className="mb-7 sm:mb-10">
            <p className="text-[10px] font-bold uppercase tracking-[0.2em] text-[#c4f500]">Live product stories</p>
            <h2 className="mt-3 max-w-2xl text-[clamp(1.6rem,6.5vw,2.25rem)] font-extrabold leading-[1.12] tracking-[-0.035em]">Six situations. One coordinated agent.</h2>
          </div>
          <div className="grid grid-cols-1 gap-3 sm:gap-5 lg:grid-cols-2">
            {STORY_VISUALS.map((story, index) => (
              <motion.figure
                id={story.id}
                key={story.id}
                initial={reduceMotion ? false : { opacity: 0, y: 24 }}
                whileInView={{ opacity: 1, y: 0 }}
                viewport={{ once: true, margin: '-80px' }}
                transition={{ duration: .55, delay: index % 2 * .08 }}
                className="group scroll-mt-8 overflow-hidden rounded-[20px] border border-white/[0.08] bg-[#0b111b] p-1.5 sm:rounded-[24px] sm:p-2"
              >
                <div className="overflow-hidden rounded-[15px] sm:rounded-[17px]">
                  <img
                    src={`${story.base}-1024.webp`}
                    srcSet={srcSet(story.base, STORY_WIDTHS)}
                    sizes="(min-width: 1024px) 50vw, 100vw"
                    alt={story.alt}
                    width="1586" height="992" loading="lazy" decoding="async"
                    className="aspect-[1586/992] w-full bg-black object-contain transition-transform duration-700 ease-out group-hover:scale-[1.015]"
                  />
                </div>
                <figcaption className="flex items-center justify-between px-3 pb-2 pt-3 text-xs font-bold text-zinc-300">
                  <span>{story.title}</span><span className="h-1.5 w-1.5 rounded-full bg-[#c4f500] shadow-[0_0_12px_#c4f500]" />
                </figcaption>
              </motion.figure>
            ))}
          </div>
        </section>

        <section className="mx-auto max-w-2xl border-t border-white/[0.08] pt-14 text-center">
          <p className="text-sm leading-7 text-zinc-500">Vyxel Flow is preparing for launch. Join the list and we’ll tell you when access opens.</p>
          {/* One form on the page: this CTA scrolls back up to the hero form
              instead of mounting a second Turnstile challenge. */}
          <a
            href="#join"
            className="group mx-auto mt-8 flex min-h-[52px] w-full max-w-md items-center justify-center gap-2 rounded-xl bg-gradient-to-b from-[#e2ff66] to-[#c4f500] px-4 text-sm font-extrabold text-[#071008] transition hover:-translate-y-0.5 active:translate-y-0 sm:rounded-2xl sm:px-6 sm:text-base"
          >
            <span>Join the launch waitlist</span>
            <ArrowUp className="h-4 w-4 transition-transform group-hover:-translate-y-0.5" />
          </a>
        </section>
      </div>
    </main>
  );
}
