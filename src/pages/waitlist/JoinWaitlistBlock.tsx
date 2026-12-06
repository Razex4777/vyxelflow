/**
 * JoinWaitlistBlock — the /waitlist page's signup form.
 *
 * Front-of-house it says "waitlist"; behind it is the exact same pipeline as the
 * landing page's NewsletterBlock: Turnstile → newsletter-subscribe Edge Function
 * → newsletter_subscriptions table. The widget stamps `join_waitlist`, one of the
 * two actions the Edge Function accepts.
 */
import { useState, useRef } from 'react';
import { motion } from 'motion/react';
import { Turnstile, type TurnstileInstance } from '@marsidev/react-turnstile';
import { AlertCircle, CheckCircle2, ArrowRight } from 'lucide-react';
import { newsletterService } from '../../supabase/newsletter';
import { TURNSTILE_SITE_KEY, IS_TURNSTILE_ENABLED } from '../../utils/turnstileSiteKey';

export default function JoinWaitlistBlock() {
    const [email, setEmail] = useState('');
    const [isLoading, setIsLoading] = useState(false);
    const [isSuccess, setIsSuccess] = useState(false);
    const [error, setError] = useState<string | null>(null);
    const [turnstileToken, setTurnstileToken] = useState<string | null>(null);
    const [showWidget, setShowWidget] = useState(false);
    const turnstileRef = useRef<TurnstileInstance>(null);

    const handleSubmit = async (e: React.FormEvent) => {
        e.preventDefault();
        if (!email) return;
        if (IS_TURNSTILE_ENABLED && !turnstileToken) {
            setError('Please complete the security check first');
            setShowWidget(true);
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
            turnstileRef.current?.reset();
            setTurnstileToken(null);
        } finally {
            setIsLoading(false);
        }
    };

    if (isSuccess) {
        return (
            <motion.div
                initial={{ scale: 0.95, opacity: 0 }}
                animate={{ scale: 1, opacity: 1 }}
                className="mt-6 w-full rounded-2xl border border-[#c4f500]/25 bg-[#c4f500]/[0.07] p-5 text-center"
            >
                <div className="mx-auto mb-2.5 grid h-10 w-10 place-items-center rounded-full bg-[#c4f500]">
                    <CheckCircle2 className="h-5 w-5 text-black" />
                </div>
                <p className="text-sm font-bold text-white">You're on the waitlist!</p>
                <p className="mt-1 text-xs text-zinc-400">We'll email you the moment access opens.</p>
            </motion.div>
        );
    }

    return (
        // @container: the form must lay out against ITS OWN width, not the
        // viewport's. This block renders both in a wide hero and in a narrow
        // right-hand card, so a viewport breakpoint (sm:flex-row) would go
        // horizontal on a 640px phone-landscape even while the card column is
        // only ~340px wide, squashing the input to nothing.
        <div className="@container mt-6 w-full">
            <form
                onSubmit={handleSubmit}
                className="flex flex-col gap-2 rounded-2xl border border-white/[0.08] bg-white/[0.03] p-1.5 transition-colors focus-within:border-[#c4f500]/40 @[26rem]:flex-row @[26rem]:rounded-full"
            >
                <input
                    type="email"
                    required
                    value={email}
                    placeholder="Your email address"
                    onChange={(e) => {
                        setEmail(e.target.value);
                        if (error) setError(null);
                        if (e.target.value.length > 3) setShowWidget(true);
                    }}
                    // min-w-0 lets the input shrink inside the flex row instead of
                    // forcing the button off the edge at narrow container widths.
                    className="w-full min-w-0 flex-1 bg-transparent px-4 py-3 text-sm text-white placeholder:text-zinc-500 focus:outline-none @[26rem]:px-5"
                />
                <button
                    type="submit"
                    disabled={isLoading || (IS_TURNSTILE_ENABLED && !turnstileToken)}
                    className="flex min-h-[46px] shrink-0 items-center justify-center gap-2 rounded-xl bg-gradient-to-b from-[#e2ff66] to-[#c4f500] px-5 text-sm font-extrabold text-[#071008] transition hover:-translate-y-0.5 active:translate-y-0 disabled:cursor-not-allowed disabled:opacity-50 disabled:hover:translate-y-0 @[26rem]:rounded-full @[26rem]:px-6"
                >
                    <span>{isLoading ? 'Joining…' : 'Join waitlist'}</span>
                    {!isLoading && <ArrowRight className="h-4 w-4" />}
                </button>
            </form>

            {error && (
                <p className="mt-2.5 flex items-start gap-1.5 px-1 text-xs leading-5 text-red-400">
                    <AlertCircle className="mt-0.5 h-3.5 w-3.5 shrink-0" /> <span>{error}</span>
                </p>
            )}

            {IS_TURNSTILE_ENABLED && showWidget && (
                <motion.div
                    initial={{ height: 0, opacity: 0 }}
                    animate={{ height: 'auto', opacity: 1, marginTop: 14 }}
                    // The Turnstile iframe has a fixed 300px width and cannot shrink;
                    // it must be allowed to scroll rather than widen its parent and
                    // push the whole page into horizontal overflow on small phones.
                    className="max-w-full overflow-x-auto"
                >
                    <Turnstile
                        ref={turnstileRef}
                        siteKey={TURNSTILE_SITE_KEY}
                        options={{ action: 'join_waitlist', theme: 'dark', size: 'normal' }}
                        onSuccess={(token) => { setTurnstileToken(token); setError(null); }}
                        onError={() => { setTurnstileToken(null); setError('Security check failed. Please try again.'); }}
                        onExpire={() => { setTurnstileToken(null); turnstileRef.current?.reset(); }}
                    />
                </motion.div>
            )}
        </div>
    );
}
