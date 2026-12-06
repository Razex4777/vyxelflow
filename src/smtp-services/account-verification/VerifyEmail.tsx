import { useState, useRef, useEffect, useCallback } from 'react';
import { useNavigate, useLocation } from 'react-router-dom';
import { Mail, ArrowRight, AlertCircle, CheckCircle, RefreshCw, ShieldCheck } from 'lucide-react';
import { motion, AnimatePresence } from 'framer-motion';
import AuthLayout from '../../pages/auth/components/AuthLayout';
import { cn } from '../../utils/cn';
import {
  accountVerificationService,
  RESEND_COOLDOWN_SECONDS,
  MAX_RESENDS,
} from './index';
import { supabase } from '../../supabase';

const VerifyEmail = () => {
  const navigate = useNavigate();
  const location = useLocation();
  const { email, password: registrationPassword, fullName } = location.state || {};

  const [code, setCode] = useState(['', '', '', '', '', '']);
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);

  // Resend state
  const [resendLoading, setResendLoading] = useState(false);
  const [resendSuccess, setResendSuccess] = useState(false);
  const [cooldown, setCooldown] = useState(0);
  const [resendCount, setResendCount] = useState(0);
  const cooldownRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const inputRefs = useRef<(HTMLInputElement | null)[]>([]);

  // Redirect if no email in state or no session token
  useEffect(() => {
    if (!email || !registrationPassword || !accountVerificationService.hasActiveSession()) {
      navigate('/register');
    }
  }, [email, registrationPassword, navigate]);

  // Sync cooldown from service on mount (handles page refresh)
  useEffect(() => {
    const info = accountVerificationService.getResendInfo();
    setResendCount(info.count);
    if (info.cooldownLeft > 0) startCooldownTimer(info.cooldownLeft);
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  const startCooldownTimer = useCallback((seconds: number) => {
    if (cooldownRef.current) clearInterval(cooldownRef.current);
    setCooldown(seconds);
    cooldownRef.current = setInterval(() => {
      setCooldown(prev => {
        if (prev <= 1) {
          clearInterval(cooldownRef.current!);
          cooldownRef.current = null;
          return 0;
        }
        return prev - 1;
      });
    }, 1000);
  }, []);

  useEffect(() => () => { if (cooldownRef.current) clearInterval(cooldownRef.current); }, []);

  // ---------- Code input handlers ----------
  const handleInputChange = (index: number, value: string) => {
    if (!/^\d*$/.test(value)) return;
    const newCode = [...code];
    newCode[index] = value.slice(-1);
    setCode(newCode);
    setError(null);
    if (value && index < 5) inputRefs.current[index + 1]?.focus();
  };

  const handleKeyDown = (index: number, e: React.KeyboardEvent) => {
    if (e.key === 'Backspace' && !code[index] && index > 0) {
      inputRefs.current[index - 1]?.focus();
    }
  };

  const handlePaste = (e: React.ClipboardEvent) => {
    e.preventDefault();
    const pasted = e.clipboardData.getData('text').replace(/\D/g, '').slice(0, 6);
    const newCode = [...code];
    pasted.split('').forEach((digit, i) => { if (i < 6) newCode[i] = digit; });
    setCode(newCode);
    inputRefs.current[Math.min(pasted.length, 5)]?.focus();
  };

  // ---------- Verify ----------
  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const fullCode = code.join('');
    if (fullCode.length !== 6) { setError('Please enter the 6-digit code'); return; }

    setIsLoading(true);
    setError(null);

    try {
      await accountVerificationService.verifyCode({ email, code: fullCode, password: registrationPassword });

      // Auto sign-in
      const { error: signInError } = await supabase.auth.signInWithPassword({
        email, password: registrationPassword,
      });

      if (!signInError) {
        setSuccess('Account verified! Redirecting to dashboard...');
        setTimeout(() => navigate('/dashboard'), 1500);
        return;
      }

      setSuccess('Account verified! Redirecting to login...');
      setTimeout(() => navigate('/login', {
        state: { message: 'Account created successfully! Please sign in.' }
      }), 2000);
    } catch (err: unknown) {
      setError((err as Error).message);
      setCode(['', '', '', '', '', '']);
      inputRefs.current[0]?.focus();
    } finally {
      setIsLoading(false);
    }
  };

  // ---------- Resend ----------
  const handleResend = async () => {
    if (cooldown > 0 || resendCount >= MAX_RESENDS || resendLoading) return;
    setResendLoading(true);
    setError(null);
    setResendSuccess(false);
    setCode(['', '', '', '', '', '']);

    try {
      await accountVerificationService.resendVerificationCode({
        email,
        password: registrationPassword,
        fullName: fullName || '',
      });

      const newCount = resendCount + 1;
      setResendCount(newCount);
      setResendSuccess(true);
      startCooldownTimer(RESEND_COOLDOWN_SECONDS);
      inputRefs.current[0]?.focus();
      setTimeout(() => setResendSuccess(false), 4000);
    } catch (err: unknown) {
      setError((err as Error).message);
    } finally {
      setResendLoading(false);
    }
  };

  if (!email) return null;

  const resendExhausted = resendCount >= MAX_RESENDS;
  const canResend = !resendExhausted && cooldown === 0 && !resendLoading;

  return (
    <motion.div
      initial={{ opacity: 0, y: 20 }}
      animate={{ opacity: 1, y: 0 }}
      exit={{ opacity: 0, y: -20 }}
      transition={{ duration: 0.3 }}
    >
      <AuthLayout
        title="Verify Email"
        subtitle="Enter the 6-digit code sent to your email"
        variant="register"
      >
        {/* Email badge */}
        <div className="text-center mb-6">
          <div className="inline-flex items-center gap-2 bg-white/5 border border-white/10 rounded-full px-4 py-2">
            <Mail className="w-4 h-4 text-[#D4AF37]" />
            <span className="text-sm text-neutral-300">{email}</span>
          </div>
        </div>

        <form onSubmit={handleSubmit}>
          {/* Success banner */}
          <AnimatePresence>
            {success && (
              <motion.div
                initial={{ opacity: 0, y: -8 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }}
                className="mb-4 p-3 rounded-lg bg-green-500/10 border border-green-500/30 flex items-center gap-2 text-green-400 text-sm"
              >
                <CheckCircle className="w-4 h-4 flex-shrink-0" />
                {success}
              </motion.div>
            )}

            {resendSuccess && !success && (
              <motion.div
                initial={{ opacity: 0, y: -8 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }}
                className="mb-4 p-3 rounded-lg bg-blue-500/10 border border-blue-500/30 flex items-center gap-2 text-blue-400 text-sm"
              >
                <ShieldCheck className="w-4 h-4 flex-shrink-0" />
                New code sent! Check your inbox.
              </motion.div>
            )}

            {error && (
              <motion.div
                initial={{ opacity: 0, y: -8 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }}
                className="mb-4 p-3 rounded-lg bg-red-500/10 border border-red-500/30 flex items-center gap-2 text-red-400 text-sm"
              >
                <AlertCircle className="w-4 h-4 flex-shrink-0" />
                {error}
              </motion.div>
            )}
          </AnimatePresence>

          {/* 6-Digit Code Input */}
          <div className="mb-6">
            <div className="flex items-center justify-between mb-3">
              <label className="text-sm text-neutral-400">Verification Code</label>
              {/* Expiry hint */}
              <span className="text-xs text-neutral-600">Expires in 15 min</span>
            </div>
            <div className="flex justify-center gap-3" onPaste={handlePaste}>
              {code.map((digit, index) => (
                <input
                  key={index}
                  ref={(el) => (inputRefs.current[index] = el)}
                  type="text"
                  inputMode="numeric"
                  maxLength={1}
                  value={digit}
                  onChange={(e) => handleInputChange(index, e.target.value)}
                  onKeyDown={(e) => handleKeyDown(index, e)}
                  className={cn(
                    "w-12 h-14 text-center text-2xl font-bold rounded-xl border-2 transition-all duration-300",
                    "bg-white/5 text-white outline-none",
                    digit ? "border-[#D4AF37] shadow-lg shadow-[#D4AF37]/20" : "border-white/20",
                    "focus:border-[#D4AF37] focus:bg-white/10"
                  )}
                  autoFocus={index === 0}
                />
              ))}
            </div>
          </div>

          {/* Verify Button */}
          <button
            type="submit"
            disabled={isLoading || code.join('').length !== 6}
            className={cn(
              "w-full py-4 rounded-lg font-bold uppercase tracking-wider text-sm transition-all duration-300",
              "bg-[#D4AF37] hover:bg-white text-black",
              "flex items-center justify-center gap-2",
              "hover:scale-[1.02] active:scale-[0.98]",
              "disabled:opacity-50 disabled:cursor-not-allowed disabled:hover:scale-100"
            )}
          >
            {isLoading
              ? <div className="w-5 h-5 border-2 border-black/30 border-t-black rounded-full animate-spin" />
              : <><span>Verify Account</span><ArrowRight className="w-4 h-4" /></>
            }
          </button>

          {/* Resend Section */}
          <div className="mt-6">
            <div className="flex items-center justify-center gap-2">
              <span className="text-neutral-400 text-sm">Didn't receive it?</span>
              <button
                type="button"
                onClick={handleResend}
                disabled={!canResend}
                className={cn(
                  "inline-flex items-center gap-1.5 text-sm font-medium transition-all duration-300",
                  canResend
                    ? "text-[#D4AF37] hover:text-white cursor-pointer"
                    : "text-neutral-600 cursor-not-allowed"
                )}
              >
                <RefreshCw className={cn("w-3.5 h-3.5", resendLoading && "animate-spin")} />
                {resendLoading
                  ? 'Sending...'
                  : resendExhausted
                    ? 'Limit reached'
                    : cooldown > 0
                      ? `Resend in ${cooldown}s`
                      : `Resend code`}
              </button>
            </div>

            {/* Resend counter dots */}
            <div className="flex items-center justify-center gap-1.5 mt-3">
              {Array.from({ length: MAX_RESENDS }).map((_, i) => (
                <div
                  key={i}
                  className={cn(
                    "w-1.5 h-1.5 rounded-full transition-all duration-300",
                    i < resendCount ? "bg-[#D4AF37]" : "bg-white/15"
                  )}
                />
              ))}
              <span className="text-xs text-neutral-600 ml-1">
                {MAX_RESENDS - resendCount} resend{MAX_RESENDS - resendCount !== 1 ? 's' : ''} left
              </span>
            </div>

            {resendExhausted && (
              <p className="text-center text-xs text-neutral-500 mt-2">
                No more resends.{' '}
                <button
                  type="button"
                  onClick={() => { accountVerificationService.clearSession(); navigate('/register'); }}
                  className="text-[#D4AF37] hover:text-white transition-colors"
                >
                  Register again
                </button>
              </p>
            )}
          </div>
        </form>
      </AuthLayout>
    </motion.div>
  );
};

export default VerifyEmail;
