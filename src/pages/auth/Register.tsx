import { useState, useRef, useEffect } from 'react';
import type { FormEvent } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Mail, Lock, User, ArrowRight, AlertCircle, ShieldCheck } from 'lucide-react';
import { Player } from '@lottiefiles/react-lottie-player';
import { motion } from 'framer-motion';
import { Turnstile, type TurnstileInstance } from '@marsidev/react-turnstile';
import AuthLayout from './components/AuthLayout';
import AuthInput from './components/AuthInput';
import { cn } from '../../utils/cn';
import { LOTTIE } from '../../utils/constants';
import { accountVerificationService, authService } from '../../supabase';
import { MIN_PASSWORD_LENGTH } from '../../utils/auth-config';

// Turnstile site key - leave empty or set to 'disabled' to skip CAPTCHA in development
const TURNSTILE_SITE_KEY = import.meta.env.VITE_TURNSTILE_SITE_KEY || '';
const IS_LOCALHOST = typeof window !== 'undefined' && (window.location.hostname === 'localhost' || window.location.hostname === '127.0.0.1');
const IS_TURNSTILE_ENABLED = !IS_LOCALHOST && TURNSTILE_SITE_KEY && TURNSTILE_SITE_KEY !== 'disabled' && TURNSTILE_SITE_KEY !== 'your_turnstile_site_key_here';

const Register = () => {
  const navigate = useNavigate();
  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const [acceptTerms, setAcceptTerms] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [turnstileToken, setTurnstileToken] = useState<string | null>(null);
  const [turnstileStatus, setTurnstileStatus] = useState<'loading' | 'solved' | 'error'>('loading');
  const turnstileRef = useRef<TurnstileInstance>(null);


  // Listen for Auth Changes (covers OAuth popup success)
  useEffect(() => {
    // Only verify auth state if we are not in the middle of email verification flow
    const { data: { subscription } } = authService.onAuthStateChange(async (event, session) => {
      if (event === 'SIGNED_IN' && session) {
        await authService.syncGoogleProfile();
        navigate('/dashboard');
      }
    });

    return () => {
      subscription.unsubscribe();
    };
  }, [navigate]);


  // Password strength checker
  const getPasswordStrength = () => {
    if (!password) return { score: 0, label: '', color: '' };
    let score = 0;
    if (password.length >= MIN_PASSWORD_LENGTH) score++;
    if (/[A-Z]/.test(password)) score++;
    if (/[0-9]/.test(password)) score++;
    if (/[^A-Za-z0-9]/.test(password)) score++;

    const levels = [
      { score: 0, label: '', color: '' },
      { score: 1, label: 'Weak', color: 'bg-red-500' },
      { score: 2, label: 'Fair', color: 'bg-orange-500' },
      { score: 3, label: 'Good', color: 'bg-yellow-500' },
      { score: 4, label: 'Strong', color: 'bg-green-500' },
    ];
    return levels[score];
  };

  const passwordStrength = getPasswordStrength();

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);

    if (password !== confirmPassword) {
      setError('Passwords do not match');
      return;
    }
    if (!acceptTerms) {
      setError('Please accept the terms and conditions');
      return;
    }
    if (password.length < MIN_PASSWORD_LENGTH) {
      setError(`Password must be at least ${MIN_PASSWORD_LENGTH} characters`);
      return;
    }
    // Enforce same rules as backend (send-verification edge function)
    if (!/[A-Z]/.test(password)) {
      setError('Password must contain at least one uppercase letter');
      return;
    }
    if (!/[0-9]/.test(password)) {
      setError('Password must contain at least one digit');
      return;
    }
    if (!/[!@#$%^&*()_+\-=\[\]{};':"\\|,.<>\/?]/.test(password)) {
      setError('Password must contain at least one special character');
      return;
    }
    // Verify Cloudflare Turnstile
    if (IS_TURNSTILE_ENABLED && !turnstileToken) {
      setError('Please complete the security verification');
      return;
    }

    setIsLoading(true);

    try {
      await accountVerificationService.sendVerificationCode({ email, password, fullName });
      // Navigate to verification page — password passed via Router state (no sessionStorage)
      navigate('/verify-email', { state: { email, fullName, password } });
    } catch (err: unknown) {
      const error = err as Error;
      setError(error.message || 'Failed to send verification code');
      // Reset turnstile on error
      turnstileRef.current?.reset();
      setTurnstileToken(null);
      setTurnstileStatus('loading');
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <motion.div
      initial={{ x: 100, opacity: 0 }}
      animate={{ x: 0, opacity: 1 }}
      exit={{ x: 100, opacity: 0 }}
      transition={{ duration: 0.3 }}
    >
      <AuthLayout
        title="Create Account"
        subtitle="Start your automated journey"
        variant="register"
      >
        <form onSubmit={handleSubmit}>
          {/* Error Message */}
          {error && (
            <div className="mb-4 p-3 rounded-lg bg-red-500/10 border border-red-500/30 flex items-center gap-2 text-red-400 text-xs sm:text-sm">
              <AlertCircle className="w-4 h-4 flex-shrink-0" />
              {error}
            </div>
          )}

          {/* Form Fields */}
          <AuthInput
            label="Full Name"
            type="text"
            placeholder="John Doe"
            icon={User}
            value={fullName}
            onChange={setFullName}
          />
          <AuthInput
            label="Email"
            type="email"
            placeholder="hello@example.com"
            icon={Mail}
            value={email}
            onChange={setEmail}
          />
          <AuthInput
            label="Password"
            type="password"
            placeholder="••••••••••••"
            icon={Lock}
            value={password}
            onChange={setPassword}
          />

          {/* Password Strength Indicator */}
          {password && (
            <div className="mb-5 -mt-3">
              <div className="flex gap-1 mb-1">
                {[1, 2, 3, 4].map((level) => (
                  <div
                    key={level}
                    className={cn(
                      "h-1 flex-1 rounded-full transition-all duration-300",
                      level <= passwordStrength.score ? passwordStrength.color : "bg-white/10"
                    )}
                  />
                ))}
              </div>
              <p className={cn(
                "text-xs",
                passwordStrength.score <= 1 ? "text-red-400" :
                  passwordStrength.score === 2 ? "text-orange-400" :
                    passwordStrength.score === 3 ? "text-yellow-400" : "text-green-400"
              )}>
                Password strength: {passwordStrength.label}
              </p>
            </div>
          )}

          <AuthInput
            label="Confirm Password"
            type="password"
            placeholder="••••••••••••"
            icon={Lock}
            value={confirmPassword}
            onChange={setConfirmPassword}
            error={confirmPassword && password !== confirmPassword ? "Passwords don't match" : undefined}
          />

          {/* Terms & Conditions */}
          <label className="flex items-start gap-3 mb-6 cursor-pointer group">
            <div className="relative mt-0.5">
              <input
                type="checkbox"
                checked={acceptTerms}
                onChange={(e) => setAcceptTerms(e.target.checked)}
                className="sr-only"
              />
              <div className={cn(
                "w-5 h-5 rounded border-2 transition-all duration-300",
                acceptTerms
                  ? "bg-[#D4AF37] border-[#D4AF37]"
                  : "border-white/20 group-hover:border-white/40"
              )}>
                {acceptTerms && (
                  <svg className="w-full h-full text-black p-0.5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3">
                    <polyline points="20 6 9 17 4 12" />
                  </svg>
                )}
              </div>
            </div>
            <span className="text-xs sm:text-sm text-neutral-400 group-hover:text-neutral-300 transition-colors">
              I agree to the{' '}
              <Link to="/terms" className="text-[#D4AF37] hover:underline">Terms of Service</Link>
              {' '}and{' '}
              <Link to="/privacy" className="text-[#D4AF37] hover:underline">Privacy Policy</Link>
            </span>
          </label>

          {/* Cloudflare Turnstile CAPTCHA */}
          {IS_TURNSTILE_ENABLED && (
            <div className="mb-6">
              <div className={cn(
                "flex items-center gap-2 mb-3 text-sm",
                turnstileStatus === 'solved' ? 'text-green-400' : 'text-neutral-400'
              )}>
                <ShieldCheck className={cn(
                  "w-4 h-4",
                  turnstileStatus === 'solved' && 'text-green-400'
                )} />
                <span>
                  {turnstileStatus === 'loading' && 'Verifying you\'re human...'}
                  {turnstileStatus === 'solved' && 'Verification complete!'}
                  {turnstileStatus === 'error' && 'Verification failed. Please try again.'}
                </span>
              </div>
              <div className="flex justify-center">
                <Turnstile
                  ref={turnstileRef}
                  siteKey={TURNSTILE_SITE_KEY}
                  options={{
                    theme: 'dark',
                    size: 'normal',
                  }}
                  onSuccess={(token) => {
                    setTurnstileToken(token);
                    setTurnstileStatus('solved');
                  }}
                  onError={() => {
                    setTurnstileToken(null);
                    setTurnstileStatus('error');
                    setError('Security verification failed. Please refresh and try again.');
                  }}
                  onExpire={() => {
                    setTurnstileToken(null);
                    setTurnstileStatus('loading');
                    turnstileRef.current?.reset();
                  }}
                />
              </div>
            </div>
          )}

          {/* Submit Button */}
          <button
            type="submit"
            disabled={isLoading || !acceptTerms || (IS_TURNSTILE_ENABLED && !turnstileToken)}
            className={cn(
              "w-full py-3.5 sm:py-4 rounded-lg font-bold uppercase tracking-wider text-xs sm:text-sm transition-all duration-300",
              "bg-[#D4AF37] hover:bg-white text-black",
              "flex items-center justify-center gap-2",
              "hover:scale-[1.02] active:scale-[0.98]",
              "disabled:opacity-50 disabled:cursor-not-allowed disabled:hover:scale-100"
            )}
          >
            {isLoading ? (
              <div className="w-5 h-5 border-2 border-black/30 border-t-black rounded-full animate-spin" />
            ) : (
              <>
                Create Account
                <ArrowRight className="w-4 h-4" />
              </>
            )}
          </button>

          {/* Divider */}
          <div className="my-8 flex items-center gap-4">
            <div className="h-px bg-white/10 flex-grow" />
            <span className="text-xs font-black uppercase tracking-widest text-neutral-600">OR</span>
            <div className="h-px bg-white/10 flex-grow" />
          </div>

          {/* OAuth Provider */}
          <div className="w-full mb-8">
            <button
              type="button"
              onClick={async () => {
                setError(null);
                setIsLoading(true);
                try {
                  await authService.signInWithGoogle();
                } catch (err: any) {
                  setError(err.message || 'Google signup failed');
                } finally {
                  setIsLoading(false);
                }
              }}
              disabled={isLoading || (IS_TURNSTILE_ENABLED && !turnstileToken)}
              className={cn(
                "w-full py-4 rounded-lg font-bold uppercase tracking-wider text-sm transition-all duration-300",
                "bg-white/5 border border-white/10 text-white hover:bg-white/10 hover:border-[#D4AF37]/30",
                "flex items-center justify-center gap-3",
                "hover:scale-[1.02] active:scale-[0.98]",
                "disabled:opacity-50"
              )}
            >
              <svg className="w-5 h-5" viewBox="0 0 24 24">
                <path d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z" fill="#4285F4" />
                <path d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z" fill="#34A853" />
                <path d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l3.66-2.84z" fill="#FBBC05" />
                <path d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z" fill="#EA4335" />
              </svg>
              <span>Sign up with Google</span>
            </button>
          </div>

          {/* Sign In Link */}
          <div className="mt-8 text-center">
            <p className="text-neutral-400 mb-4">
              Already have an account?{' '}
              <Link
                to="/login"
                className="text-[#D4AF37] hover:text-white transition-colors font-medium"
              >
                Sign in
              </Link>
            </p>

            {/* Security Badge with Lottie */}
            <div className="flex items-center justify-center gap-2 text-neutral-500 text-xs">
              <div className="w-6 h-6">
                <Player autoplay loop src={LOTTIE.security} style={{ height: '100%', width: '100%' }} />
              </div>
              <span>256-bit SSL Encrypted</span>
            </div>
          </div>
        </form>
      </AuthLayout>
    </motion.div>
  );
};

export default Register;
