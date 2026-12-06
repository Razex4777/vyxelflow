import React, { useState, useRef } from 'react';
import { motion } from 'framer-motion';
import { Turnstile, type TurnstileInstance } from '@marsidev/react-turnstile';
import { newsletterService } from '../../../supabase/newsletter';
import { AlertCircle, CheckCircle2, ArrowRight } from 'lucide-react';
import { cn } from '../../../utils/cn';

import { TURNSTILE_SITE_KEY, IS_TURNSTILE_ENABLED } from '../../../utils/turnstileSiteKey';

export default function NewsletterBlock() {
  const [email, setEmail] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const [isSuccess, setIsSuccess] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [turnstileToken, setTurnstileToken] = useState<string | null>(null);
  const [turnstileStatus, setTurnstileStatus] = useState<'idle' | 'loading' | 'solved' | 'error'>('idle');
  const turnstileRef = useRef<TurnstileInstance>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!email) return;

    if (IS_TURNSTILE_ENABLED && !turnstileToken) {
      setError('Please complete the security verification first');
      setTurnstileStatus('loading');
      return;
    }

    setIsLoading(true);
    setError(null);

    try {
      await newsletterService.subscribe(email, turnstileToken);
      setIsSuccess(true);
      setEmail('');
    } catch {
      setError('Something went wrong. Please try again later.');
      if (IS_TURNSTILE_ENABLED) {
        turnstileRef.current?.reset();
        setTurnstileToken(null);
        setTurnstileStatus('idle');
      }
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <motion.div
      initial={{ opacity: 0, y: 40 }}
      whileInView={{ opacity: 1, y: 0 }}
      viewport={{ once: true, margin: '-80px' }}
      transition={{ duration: 0.9, ease: [0.22, 1, 0.36, 1] }}
      className="newsletter-block w-full"
    >
      <div className="relative overflow-hidden rounded-[2rem] md:rounded-[2.5rem] border border-white/[0.06]">

        {/* ── Diagonal Italic Lines Background ── */}
        <div className="absolute inset-0 bg-gradient-to-br from-[#132f1e] via-[#0f2518] to-[#0a1c12]" />
        <svg
          className="absolute inset-0 w-full h-full pointer-events-none opacity-[0.18]"
          preserveAspectRatio="none"
        >
          <defs>
            <pattern
              id="newsletter-diag-lines"
              width="28"
              height="28"
              patternUnits="userSpaceOnUse"
              patternTransform="rotate(-40)"
            >
              <line x1="0" y1="0" x2="0" y2="28" stroke="white" strokeWidth="0.8" />
            </pattern>
          </defs>
          <rect width="100%" height="100%" fill="url(#newsletter-diag-lines)" />
        </svg>

        {/* Ambient glow — subtle warm spots */}
        <div className="absolute -top-16 -right-16 w-[350px] h-[350px] bg-[#C4F500]/[0.06] blur-[100px] rounded-full pointer-events-none" />
        <div className="absolute -bottom-16 -left-16 w-[250px] h-[250px] bg-[#1a3d25]/60 blur-[80px] rounded-full pointer-events-none" />

        {/* ── Content ── */}
        <div className="relative z-10 px-8 py-12 md:px-14 md:py-14 lg:px-16 lg:py-16 flex flex-col md:flex-row items-center justify-between gap-8 md:gap-12">

          {/* Left: Copy */}
          <div className="flex-1 max-w-lg text-center md:text-left">
            <h3 className="text-3xl md:text-[2.5rem] font-bold text-white mb-3 leading-[1.15] tracking-tight">
              Subscribe To Our<br />Newsletter
            </h3>
            <p className="text-zinc-400 text-sm md:text-[15px] leading-relaxed max-w-md">
              Get the latest updates, AI strategies, and actionable insights delivered straight to your inbox.
            </p>
          </div>

          {/* Right: Form */}
          <div className="flex-1 w-full max-w-lg relative flex flex-col items-center md:items-end">
            {isSuccess ? (
              <motion.div
                initial={{ scale: 0.9, opacity: 0 }}
                animate={{ scale: 1, opacity: 1 }}
                className="bg-[#C4F500]/10 border border-[#C4F500]/20 rounded-2xl p-6 text-center w-full"
              >
                <div className="w-12 h-12 bg-[#C4F500] rounded-full flex items-center justify-center mx-auto mb-3">
                  <CheckCircle2 className="w-6 h-6 text-black" />
                </div>
                <h4 className="text-white font-bold mb-1 text-lg">You're Subscribed!</h4>
                <p className="text-sm text-zinc-400">Thanks for joining. Check your inbox soon.</p>
              </motion.div>
            ) : (
              <div className="w-full">
                <form onSubmit={handleSubmit} className="relative flex flex-col sm:flex-row rounded-full bg-white/[0.04] border border-white/[0.08] focus-within:border-[#C4F500]/40 transition-colors p-1.5 md:p-2 shadow-[0_4px_20px_rgba(0,0,0,0.3)]">
                  <input
                    type="email"
                    value={email}
                    onChange={(e) => {
                      setEmail(e.target.value);
                      if (error) setError(null);
                      if (e.target.value.length > 3 && turnstileStatus === 'idle') {
                        setTurnstileStatus('loading');
                      }
                    }}
                    required
                    placeholder="Your Email Address"
                    className="flex-1 bg-transparent border-none text-white px-5 sm:px-6 py-3 sm:py-3.5 focus:ring-0 focus:outline-none text-sm md:text-base placeholder:text-zinc-500 w-full"
                  />

                  {/* ── 3D Subscribe Button (matching Hero/Benefits) ── */}
                  <button
                    type="submit"
                    disabled={isLoading || (IS_TURNSTILE_ENABLED && !turnstileToken)}
                    className={cn(
                      "group/btn relative flex-shrink-0 mt-2 sm:mt-0 flex items-center justify-center gap-2 rounded-full font-extrabold uppercase tracking-wide text-sm transition-all duration-300 py-3.5 px-7 overflow-hidden cursor-pointer",
                      "bg-gradient-to-b from-[#E2FF66] to-[#C4F500] text-black",
                      "shadow-[0_8px_25px_-5px_rgba(196,245,0,0.45),inset_0_2px_4px_rgba(255,255,255,0.5)]",
                      "ring-1 ring-[#C4F500]/50",
                      "hover:shadow-[0_14px_35px_-5px_rgba(196,245,0,0.55),inset_0_2px_4px_rgba(255,255,255,0.6)]",
                      "hover:-translate-y-0.5 active:scale-[0.97] active:translate-y-0",
                      isLoading && "opacity-70 cursor-not-allowed hover:translate-y-0",
                      (IS_TURNSTILE_ENABLED && !turnstileToken) && "opacity-50 cursor-not-allowed hover:translate-y-0 hover:shadow-none"
                    )}
                  >
                    {/* Shine sweep */}
                    <span className="absolute inset-0 bg-gradient-to-r from-transparent via-white/30 to-transparent translate-x-[-200%] group-hover/btn:translate-x-[200%] transition-transform duration-700 ease-in-out" />
                    <span className="relative z-10 flex items-center gap-2">
                      {isLoading ? 'Subscribing...' : 'Subscribe Now'}
                      {!isLoading && <ArrowRight className="w-4 h-4" />}
                    </span>
                  </button>
                </form>

                {/* Error message */}
                {error && (
                  <div className="mt-3 flex items-center gap-1.5 text-red-400 text-xs px-4">
                    <AlertCircle className="w-3.5 h-3.5 flex-shrink-0" />
                    <span>{error}</span>
                  </div>
                )}
              </div>
            )}

            {/* Turnstile — smoothly appears when typing */}
            {IS_TURNSTILE_ENABLED && !isSuccess && turnstileStatus !== 'idle' && (
              <motion.div
                initial={{ height: 0, opacity: 0 }}
                animate={{ height: 'auto', opacity: 1, marginTop: 16 }}
                className="w-full flex justify-center md:justify-end overflow-hidden"
              >
                <Turnstile
                  ref={turnstileRef}
                  siteKey={TURNSTILE_SITE_KEY}
                  options={{ action: 'subscribe_newsletter', theme: 'dark', size: 'normal' }}
                  onSuccess={(token) => {
                    setTurnstileToken(token);
                    setTurnstileStatus('solved');
                    setError(null);
                  }}
                  onError={() => {
                    setTurnstileToken(null);
                    setTurnstileStatus('error');
                    setError('Security verification failed. Please try again.');
                  }}
                  onExpire={() => {
                    setTurnstileToken(null);
                    setTurnstileStatus('loading');
                    turnstileRef.current?.reset();
                  }}
                />
              </motion.div>
            )}
          </div>
        </div>
      </div>
    </motion.div>
  );
}
