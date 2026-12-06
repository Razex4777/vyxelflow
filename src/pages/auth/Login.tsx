import { useState, useEffect, useRef, useCallback } from 'react';
import { Link, useNavigate, useLocation } from 'react-router-dom';
import {
  Mail, Lock, ArrowRight, ArrowLeft, Sparkles,
  AlertCircle, CheckCircle, ShieldCheck, RefreshCw, Key
} from 'lucide-react';
import { Player } from '@lottiefiles/react-lottie-player';
import { motion, AnimatePresence } from 'framer-motion';
import { Turnstile, type TurnstileInstance } from '@marsidev/react-turnstile';
import AuthLayout from './components/AuthLayout';
import AuthInput from './components/AuthInput';
import { cn } from '../../utils/cn';
import { LOTTIE } from '../../utils/constants';
import { authService } from '../../supabase';
import { supabase } from '../../supabase/core';
import { passwordResetService } from '../../smtp-services/password-reset';
import { backupCodeService } from '../../supabase/two_factor_auth';
import { MIN_PASSWORD_LENGTH } from '../../utils/auth-config';

// Turnstile site key - leave empty or set to 'disabled' to skip CAPTCHA in development
const TURNSTILE_SITE_KEY = import.meta.env.VITE_TURNSTILE_SITE_KEY || '';
const IS_LOCALHOST = typeof window !== 'undefined' && (window.location.hostname === 'localhost' || window.location.hostname === '127.0.0.1');
const IS_TURNSTILE_ENABLED = !IS_LOCALHOST && TURNSTILE_SITE_KEY && TURNSTILE_SITE_KEY !== 'disabled' && TURNSTILE_SITE_KEY !== 'your_turnstile_site_key_here';

type View = 'login' | 'forgot' | 'reset-code' | 'reset-password' | 'mfa';

// Direction of the slide animation
const slideVariants = {
  enter: (dir: number) => ({ x: dir > 0 ? 60 : -60, opacity: 0 }),
  center: { x: 0, opacity: 1 },
  exit: (dir: number) => ({ x: dir > 0 ? -60 : 60, opacity: 0 }),
};

const transition = { duration: 0.22, ease: [0.4, 0, 0.2, 1] };

// View order for determining slide direction (mfa is outside the normal order)
const VIEW_ORDER: View[] = ['login', 'forgot', 'reset-code', 'reset-password', 'mfa'];

const Login = () => {
  const navigate = useNavigate();
  const location = useLocation();

  // --- Login state ---
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const [rememberMe, setRememberMe] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);
  const [turnstileToken, setTurnstileToken] = useState<string | null>(null);
  const [turnstileStatus, setTurnstileStatus] = useState<'loading' | 'solved' | 'error'>('loading');
  const turnstileRef = useRef<TurnstileInstance>(null);


  // --- Forgot / Reset state ---
  const [view, setView] = useState<View>('login');
  const [prevView, setPrevView] = useState<View>('login');
  const [resetEmail, setResetEmail] = useState('');
  const [resetSessionToken, setResetSessionToken] = useState('');
  const [resetCode, setResetCode] = useState(['', '', '', '', '', '']);
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [resetSuccess, setResetSuccess] = useState(false);
  const [forgotLoading, setForgotLoading] = useState(false);
  const [resendCooldown, setResendCooldown] = useState(0);
  const [resendCount, setResendCount] = useState(0);
  const [resendSuccess, setResendSuccess] = useState(false);
  const RESEND_COOLDOWN = 60;
  const MAX_RESENDS = 3;
  // --- MFA challenge state ---
  const [mfaCode, setMfaCode] = useState('');
  const [mfaLoading, setMfaLoading] = useState(false);
  const [mfaError, setMfaError] = useState<string | null>(null);
  const [mfaUseBackup, setMfaUseBackup] = useState(false);
  const [backupCode, setBackupCode] = useState('');

  const cooldownRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const codeRefs = useRef<(HTMLInputElement | null)[]>([]);

  const slideDir = VIEW_ORDER.indexOf(view) - VIEW_ORDER.indexOf(prevView);

  const goTo = (next: View) => {
    setPrevView(view);
    setView(next);
    setError(null);
  };

  // Cooldown timer for resend reset code
  const startResetCooldown = useCallback((seconds = 60) => {
    if (cooldownRef.current) clearInterval(cooldownRef.current);
    setResendCooldown(seconds);
    cooldownRef.current = setInterval(() => {
      setResendCooldown(prev => {
        if (prev <= 1) { clearInterval(cooldownRef.current!); cooldownRef.current = null; return 0; }
        return prev - 1;
      });
    }, 1000);
  }, []);

  // Cleanup on unmount
  useEffect(() => () => { if (cooldownRef.current) clearInterval(cooldownRef.current); }, []);

  // Check for success message from registration
  useEffect(() => {
    if (location.state?.message) {
      setSuccessMessage(location.state.message);
    }
  }, [location.state]);

  // Listen for Auth Changes (especially for OAuth popup flow)
  useEffect(() => {
    const { data: { subscription } } = authService.onAuthStateChange(async (event, session) => {
      if (event === 'SIGNED_IN' && session) {
        await authService.syncGoogleProfile();
        navigate('/dashboard');
      }
    });
    return () => { subscription.unsubscribe(); };
  }, [navigate]);


  // --- Password strength ---
  const getPasswordStrength = () => {
    if (!newPassword) return { score: 0, label: '', color: '' };
    let score = 0;
    if (newPassword.length >= MIN_PASSWORD_LENGTH) score++;
    if (/[A-Z]/.test(newPassword)) score++;
    if (/[0-9]/.test(newPassword)) score++;
    if (/[^A-Za-z0-9]/.test(newPassword)) score++;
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

  // ---------- Handlers ----------

  const handleLoginSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    if (IS_TURNSTILE_ENABLED && !turnstileToken) {
      setError('Please complete the security verification');
      return;
    }
    setIsLoading(true);
    try {
      await authService.signIn({ email, password, captchaToken: turnstileToken || undefined });

      // Check MFA assurance level — if user has 2FA enrolled but not verified
      const { data: aalData } = await supabase.auth.mfa.getAuthenticatorAssuranceLevel();
      if (aalData?.nextLevel === 'aal2' && aalData.nextLevel !== aalData.currentLevel) {
        // Needs MFA challenge — stay on login page and show challenge screen
        goTo('mfa');
        return;
      }

      navigate('/dashboard');
    } catch (err: unknown) {
      setError((err as Error).message || 'Invalid email or password');
      turnstileRef.current?.reset();
      setTurnstileToken(null);
      setTurnstileStatus('loading');
    } finally {
      setIsLoading(false);
    }
  };

  const handleSendResetCode = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    if (!resetEmail) { setError('Please enter your email address'); return; }
    setForgotLoading(true);
    try {
      const result = await passwordResetService.sendResetCode(resetEmail);
      setResetSessionToken(result.sessionToken || '');
      setResendCount(0);
      startResetCooldown(RESEND_COOLDOWN);
      goTo('reset-code');
    } catch (err: unknown) {
      setError((err as Error).message || 'Failed to send reset code');
    } finally {
      setForgotLoading(false);
    }
  };

  const handleResendResetCode = async () => {
    if (resendCooldown > 0 || resendCount >= MAX_RESENDS || forgotLoading) return;
    setForgotLoading(true);
    setError(null);
    setResendSuccess(false);
    setResetCode(['', '', '', '', '', '']);
    try {
      const result = await passwordResetService.sendResetCode(resetEmail);
      setResetSessionToken(result.sessionToken || '');
      setResendCount(prev => prev + 1);
      setResendSuccess(true);
      startResetCooldown(RESEND_COOLDOWN);
      setTimeout(() => setResendSuccess(false), 4000);
    } catch (err: unknown) {
      setError((err as Error).message || 'Failed to resend code');
    } finally {
      setForgotLoading(false);
    }
  };

  const handleCodeChange = (index: number, value: string) => {
    if (!/^\d*$/.test(value)) return;
    const newCode = [...resetCode];
    newCode[index] = value.slice(-1);
    setResetCode(newCode);
    if (value && index < 5) codeRefs.current[index + 1]?.focus();
    if (newCode.every(d => d) && newCode.join('').length === 6) {
      goTo('reset-password');
    }
  };

  const handleCodeKeyDown = (index: number, e: React.KeyboardEvent) => {
    if (e.key === 'Backspace' && !resetCode[index] && index > 0) {
      codeRefs.current[index - 1]?.focus();
    }
  };

  const handleCodePaste = (e: React.ClipboardEvent) => {
    e.preventDefault();
    const pasted = e.clipboardData.getData('text').replace(/\D/g, '').slice(0, 6);
    const newCode = [...resetCode];
    for (let i = 0; i < pasted.length; i++) newCode[i] = pasted[i];
    setResetCode(newCode);
    if (pasted.length === 6) goTo('reset-password');
  };

  const handleResetPassword = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    if (newPassword.length < MIN_PASSWORD_LENGTH) {
      setError(`Password must be at least ${MIN_PASSWORD_LENGTH} characters`); return;
    }
    if (!/[A-Z]/.test(newPassword)) { setError('Password must contain at least one uppercase letter'); return; }
    if (!/[0-9]/.test(newPassword)) { setError('Password must contain at least one digit'); return; }
    if (!/[!@#$%^&*()_+\-=\[\]{};':"\\|,.<>\/?]/.test(newPassword)) {
      setError('Password must contain at least one special character'); return;
    }
    if (newPassword !== confirmPassword) { setError('Passwords do not match'); return; }

    setForgotLoading(true);
    try {
      await passwordResetService.verifyCodeAndResetPassword(resetEmail, resetCode.join(''), resetSessionToken, newPassword);
      setResetSuccess(true);
      setTimeout(() => {
        setEmail(resetEmail);
        setSuccessMessage('Password reset successful! Please sign in.');
        setResetSuccess(false);
        setResetEmail(''); setResetSessionToken(''); setResetCode(['', '', '', '', '', '']);
        setNewPassword(''); setConfirmPassword('');
        goTo('login');
      }, 2000);
    } catch (err: unknown) {
      setError((err as Error).message || 'Failed to reset password');
    } finally {
      setForgotLoading(false);
    }
  };

  // --- MFA challenge handler ---
  const handleMfaSubmit = async (e: React.FormEvent) => {
    e.preventDefault();

    if (mfaUseBackup) {
      // Backup code path — recovery flow
      const trimmed = backupCode.trim().replace(/-/g, '');
      if (trimmed.length < 8) { setMfaError('Enter a valid backup code'); return; }
      setMfaLoading(true);
      setMfaError(null);
      try {
        const { data: { user } } = await supabase.auth.getUser();
        if (!user) throw new Error('Not authenticated');
        const valid = await backupCodeService.verify(user.id, trimmed.toUpperCase());
        if (!valid) throw new Error('Invalid or already-used backup code');
        // Unenroll TOTP factor so session can proceed at AAL1
        // (backup codes = recovery when authenticator is lost)
        const { data: factors } = await supabase.auth.mfa.listFactors();
        const totpFactor = factors?.totp?.[0];
        if (totpFactor) {
          await supabase.auth.mfa.unenroll({ factorId: totpFactor.id });
          await supabase.auth.refreshSession();
        }
        // Navigate to dashboard with flag to prompt 2FA re-setup
        navigate('/dashboard', { state: { mfaReset: true } });
      } catch (err: unknown) {
        setMfaError((err as Error).message || 'Invalid backup code');
        setBackupCode('');
      } finally {
        setMfaLoading(false);
      }
      return;
    }

    // TOTP path
    if (mfaCode.length !== 6) { setMfaError('Please enter the 6-digit code'); return; }
    setMfaLoading(true);
    setMfaError(null);
    try {
      const { data: factors, error: fErr } = await supabase.auth.mfa.listFactors();
      if (fErr) throw fErr;
      const totpFactor = factors?.totp?.[0];
      if (!totpFactor) throw new Error('No TOTP factor found');
      const { data: ch, error: chErr } = await supabase.auth.mfa.challenge({ factorId: totpFactor.id });
      if (chErr) throw chErr;
      const { error: vErr } = await supabase.auth.mfa.verify({
        factorId: totpFactor.id,
        challengeId: ch.id,
        code: mfaCode,
      });
      if (vErr) throw vErr;
      navigate('/dashboard');
    } catch (err: unknown) {
      setMfaError((err as Error).message || 'Invalid code — please try again');
      setMfaCode('');
    } finally {
      setMfaLoading(false);
    }
  };

  // ---------- View titles ----------
  const viewTitles: Record<View, { title: string; subtitle: string }> = {
    'login': { title: 'Welcome Back', subtitle: 'Sign in to access your Vyxel dashboard' },
    'forgot': { title: 'Forgot Password', subtitle: 'Enter your email to receive a reset code' },
    'reset-code': { title: 'Enter Reset Code', subtitle: `Code sent to ${resetEmail}` },
    'reset-password': { title: 'Set New Password', subtitle: 'Create a strong new password' },
    'mfa': { title: 'Two-Factor Auth', subtitle: 'Verify with your authenticator or a backup code' },
  };

  return (
    <motion.div
      initial={{ x: -100, opacity: 0 }}
      animate={{ x: 0, opacity: 1 }}
      exit={{ x: -100, opacity: 0 }}
      transition={{ duration: 0.3 }}
    >
      <AuthLayout
        title={viewTitles[view].title}
        subtitle={viewTitles[view].subtitle}
        variant="login"
      >
        {/* Animated view container — only slides the form content */}
        <div className="relative overflow-hidden">
          <AnimatePresence mode="wait" custom={slideDir}>
            <motion.div
              key={view}
              custom={slideDir}
              variants={slideVariants}
              initial="enter"
              animate="center"
              exit="exit"
              transition={transition}
            >
              {/* ===================== LOGIN VIEW ===================== */}
              {view === 'login' && (
                <form onSubmit={handleLoginSubmit}>
                  {successMessage && (
                    <div className="mb-4 p-3 rounded-lg bg-green-500/10 border border-green-500/30 flex items-center gap-2 text-green-400 text-sm">
                      <CheckCircle className="w-4 h-4 flex-shrink-0" />
                      {successMessage}
                    </div>
                  )}
                  {error && (
                    <div className="mb-4 p-3 rounded-lg bg-red-500/10 border border-red-500/30 flex items-center gap-2 text-red-400 text-sm">
                      <AlertCircle className="w-4 h-4 flex-shrink-0" />
                      {error}
                    </div>
                  )}

                  <AuthInput label="Email" type="email" placeholder="hello@example.com" icon={Mail} value={email} onChange={setEmail} />
                  <AuthInput label="Password" type="password" placeholder="••••••••••••" icon={Lock} value={password} onChange={setPassword} />

                  <div className="flex items-center justify-between mb-6">
                    <label className="flex items-center gap-2 cursor-pointer group">
                      <div className="relative">
                        <input type="checkbox" checked={rememberMe} onChange={(e) => setRememberMe(e.target.checked)} className="sr-only" />
                        <div className={cn("w-5 h-5 rounded border-2 transition-all duration-300", rememberMe ? "bg-[#D4AF37] border-[#D4AF37]" : "border-white/20 group-hover:border-white/40")}>
                          {rememberMe && (
                            <svg className="w-full h-full text-black p-0.5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3">
                              <polyline points="20 6 9 17 4 12" />
                            </svg>
                          )}
                        </div>
                      </div>
                      <span className="text-sm text-neutral-400 group-hover:text-white transition-colors">Remember me</span>
                    </label>
                    <button
                      type="button"
                      onClick={() => { setResetEmail(email); goTo('forgot'); }}
                      className="text-sm text-[#D4AF37] hover:text-white transition-colors"
                    >
                      Forgot password?
                    </button>
                  </div>

                  {IS_TURNSTILE_ENABLED && (
                    <div className="mb-6">
                      <div className={cn("flex items-center gap-2 mb-3 text-sm", turnstileStatus === 'solved' ? 'text-green-400' : 'text-neutral-400')}>
                        <ShieldCheck className={cn("w-4 h-4", turnstileStatus === 'solved' && 'text-green-400')} />
                        <span>
                          {turnstileStatus === 'loading' && "Verifying you're human..."}
                          {turnstileStatus === 'solved' && 'Verification complete!'}
                          {turnstileStatus === 'error' && 'Verification failed. Please try again.'}
                        </span>
                      </div>
                      <div className="flex justify-center">
                        <Turnstile
                          ref={turnstileRef}
                          siteKey={TURNSTILE_SITE_KEY}
                          options={{ theme: 'dark', size: 'normal' }}
                          onSuccess={(token) => { setTurnstileToken(token); setTurnstileStatus('solved'); }}
                          onError={() => { setTurnstileToken(null); setTurnstileStatus('error'); setError('Security verification failed. Please refresh and try again.'); }}
                          onExpire={() => { setTurnstileToken(null); setTurnstileStatus('loading'); turnstileRef.current?.reset(); }}
                        />
                      </div>
                    </div>
                  )}

                  <button
                    type="submit"
                    disabled={isLoading || (IS_TURNSTILE_ENABLED && !turnstileToken)}
                    className={cn("w-full py-4 rounded-lg font-bold uppercase tracking-wider text-sm transition-all duration-300", "bg-[#D4AF37] hover:bg-white text-black", "flex items-center justify-center gap-2", "hover:scale-[1.02] active:scale-[0.98]", "disabled:opacity-50 disabled:cursor-not-allowed disabled:hover:scale-100")}
                  >
                    {isLoading ? <div className="w-5 h-5 border-2 border-black/30 border-t-black rounded-full animate-spin" /> : <><span>Sign In</span><ArrowRight className="w-4 h-4" /></>}
                  </button>

                  <div className="my-8 flex items-center gap-4">
                    <div className="h-px bg-white/10 flex-grow" />
                    <span className="text-xs font-black uppercase tracking-widest text-neutral-600">OR</span>
                    <div className="h-px bg-white/10 flex-grow" />
                  </div>

                  <div className="w-full mb-8">
                    <button
                      type="button"
                      onClick={async () => {
                        setError(null);
                        setIsLoading(true);
                        try {
                          await authService.signInWithGoogle();
                        } catch (err: unknown) {
                          setError((err as Error).message || 'Google login failed');
                        } finally {
                          setIsLoading(false);
                        }
                      }}
                      disabled={isLoading || (IS_TURNSTILE_ENABLED && !turnstileToken)}
                      className={cn("w-full py-4 rounded-lg font-bold uppercase tracking-wider text-sm transition-all duration-300", "bg-white/5 border border-white/10 text-white hover:bg-white/10 hover:border-[#D4AF37]/30", "flex items-center justify-center gap-3", "hover:scale-[1.02] active:scale-[0.98]", "disabled:opacity-50")}
                    >
                      <svg className="w-5 h-5" viewBox="0 0 24 24">
                        <path d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z" fill="#4285F4" />
                        <path d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z" fill="#34A853" />
                        <path d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l3.66-2.84z" fill="#FBBC05" />
                        <path d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z" fill="#EA4335" />
                      </svg>
                      <span>Continue with Google</span>
                    </button>
                  </div>

                  <div className="mt-8 text-center">
                    <p className="text-neutral-400 mb-4">
                      Don't have an account?{' '}
                      <Link to="/register" className="text-[#D4AF37] hover:text-white transition-colors font-medium inline-flex items-center gap-1">
                        Create one <Sparkles className="w-4 h-4" />
                      </Link>
                    </p>
                    <div className="flex items-center justify-center gap-2 text-neutral-500 text-xs">
                      <div className="w-6 h-6"><Player autoplay loop src={LOTTIE.security} style={{ height: '100%', width: '100%' }} /></div>
                      <span>256-bit SSL Encrypted</span>
                    </div>
                  </div>
                </form>
              )}

              {/* ===================== MFA CHALLENGE VIEW ===================== */}
              {view === 'mfa' && (
                <form onSubmit={handleMfaSubmit}>
                  <div className="mb-6 flex items-center gap-3 p-4 rounded-xl bg-blue-500/10 border border-blue-500/20">
                    <ShieldCheck className="w-5 h-5 text-blue-400 shrink-0" />
                    <p className="text-sm text-blue-300">
                      {mfaUseBackup
                        ? 'Enter one of your backup recovery codes to sign in.'
                        : 'Open your authenticator app and enter the 6-digit code to continue.'}
                    </p>
                  </div>

                  {mfaError && (
                    <div className="mb-4 p-3 rounded-lg bg-red-500/10 border border-red-500/30 flex items-center gap-2 text-red-400 text-sm">
                      <AlertCircle className="w-4 h-4 flex-shrink-0" />
                      {mfaError}
                    </div>
                  )}

                  {!mfaUseBackup ? (
                    <div className="mb-6">
                      <label className="block text-xs font-bold text-neutral-400 uppercase tracking-wider mb-2">
                        Authentication Code
                      </label>
                      <input
                        type="text"
                        inputMode="numeric"
                        maxLength={6}
                        value={mfaCode}
                        onChange={(e) => setMfaCode(e.target.value.replace(/\D/g, ''))}
                        className="w-full bg-white/5 border border-white/10 rounded-lg py-4 px-4 text-white text-xl tracking-[0.5em] text-center focus:ring-2 focus:ring-blue-500/50 focus:border-blue-400 outline-none transition-all"
                        placeholder="000000"
                        autoFocus
                      />
                    </div>
                  ) : (
                    <div className="mb-6">
                      <label className="block text-xs font-bold text-neutral-400 uppercase tracking-wider mb-2">
                        Backup Recovery Code
                      </label>
                      <input
                        type="text"
                        maxLength={9}
                        value={backupCode}
                        onChange={(e) => {
                          const val = e.target.value.toUpperCase().replace(/[^A-Z0-9-]/g, '');
                          setBackupCode(val);
                        }}
                        className="w-full bg-white/5 border border-white/10 rounded-lg py-4 px-4 text-white text-xl tracking-[0.2em] text-center focus:ring-2 focus:ring-amber-500/50 focus:border-amber-400 outline-none transition-all font-mono"
                        placeholder="XXXX-XXXX"
                        autoFocus
                      />
                      <p className="text-xs text-neutral-600 mt-2 text-center">Each code can only be used once.</p>
                    </div>
                  )}

                  <button
                    type="submit"
                    disabled={mfaLoading || (!mfaUseBackup && mfaCode.length !== 6) || (mfaUseBackup && backupCode.replace(/-/g, '').length < 8)}
                    className="w-full py-4 rounded-lg font-bold uppercase tracking-wider text-sm bg-[#D4AF37] hover:bg-white text-black transition-all duration-300 flex items-center justify-center gap-2 hover:scale-[1.02] active:scale-[0.98] disabled:opacity-50 disabled:cursor-not-allowed disabled:hover:scale-100"
                  >
                    {mfaLoading ? <div className="w-5 h-5 border-2 border-black/30 border-t-black rounded-full animate-spin" /> : <><span>Verify</span><ArrowRight className="w-4 h-4" /></>}
                  </button>

                  {/* Toggle between TOTP and backup code */}
                  <div className="mt-4 text-center">
                    <button
                      type="button"
                      onClick={() => { setMfaUseBackup(!mfaUseBackup); setMfaError(null); }}
                      className="text-sm text-neutral-500 hover:text-[#D4AF37] transition-colors inline-flex items-center gap-1.5"
                    >
                      <Key className="w-3.5 h-3.5" />
                      {mfaUseBackup ? 'Use authenticator code instead' : 'Use backup code instead'}
                    </button>
                  </div>

                  <div className="mt-4 text-center">
                    <button
                      type="button"
                      onClick={async () => {
                        try {
                          await authService.signOut();
                        } catch (err) {
                          console.error('Failed to sign out before changing account:', err);
                        }
                        setMfaCode('');
                        setBackupCode('');
                        setMfaUseBackup(false);
                        setMfaError(null);
                        goTo('login');
                      }}
                      className="text-[#D4AF37] hover:text-white transition-colors font-medium inline-flex items-center gap-2"
                    >
                      <ArrowLeft className="w-4 h-4" /> Sign in with a different account
                    </button>
                  </div>
                </form>
              )}

              {/* ===================== FORGOT VIEW ===================== */}
              {view === 'forgot' && (
                <form onSubmit={handleSendResetCode}>
                  {error && (
                    <div className="mb-4 p-3 rounded-lg bg-red-500/10 border border-red-500/30 flex items-center gap-2 text-red-400 text-sm">
                      <AlertCircle className="w-4 h-4 flex-shrink-0" />
                      {error}
                    </div>
                  )}

                  <AuthInput label="Email" type="email" placeholder="hello@example.com" icon={Mail} value={resetEmail} onChange={setResetEmail} />

                  <p className="text-neutral-400 text-sm mb-6">
                    We'll send a 6-digit verification code to your email address.
                  </p>

                  <button
                    type="submit"
                    disabled={forgotLoading}
                    className={cn("w-full py-4 rounded-lg font-bold uppercase tracking-wider text-sm transition-all duration-300", "bg-[#D4AF37] hover:bg-white text-black", "flex items-center justify-center gap-2", "hover:scale-[1.02] active:scale-[0.98]", "disabled:opacity-50 disabled:cursor-not-allowed disabled:hover:scale-100")}
                  >
                    {forgotLoading ? <div className="w-5 h-5 border-2 border-black/30 border-t-black rounded-full animate-spin" /> : <><span>Send Reset Code</span><ArrowRight className="w-4 h-4" /></>}
                  </button>

                  <div className="mt-8 text-center">
                    <button type="button" onClick={() => goTo('login')} className="text-[#D4AF37] hover:text-white transition-colors font-medium inline-flex items-center gap-2">
                      <ArrowLeft className="w-4 h-4" /> Back to Sign In
                    </button>
                    <div className="flex items-center justify-center gap-2 text-neutral-500 text-xs mt-4">
                      <div className="w-6 h-6"><Player autoplay loop src={LOTTIE.security} style={{ height: '100%', width: '100%' }} /></div>
                      <span>256-bit SSL Encrypted</span>
                    </div>
                  </div>
                </form>
              )}

              {/* ===================== RESET CODE VIEW ===================== */}
              {view === 'reset-code' && (
                <form onSubmit={(e) => { e.preventDefault(); if (resetCode.join('').length === 6) goTo('reset-password'); else setError('Please enter the complete 6-digit code'); }}>
                  {/* Animated banners */}
                  <AnimatePresence>
                    {resendSuccess && (
                      <motion.div key="resend-ok" initial={{ opacity: 0, y: -8 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }}
                        className="mb-4 p-3 rounded-lg bg-blue-500/10 border border-blue-500/30 flex items-center gap-2 text-blue-400 text-sm">
                        <ShieldCheck className="w-4 h-4 flex-shrink-0" />
                        New code sent! Check your inbox.
                      </motion.div>
                    )}
                    {error && !resendSuccess && (
                      <motion.div key="code-err" initial={{ opacity: 0, y: -8 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }}
                        className="mb-4 p-3 rounded-lg bg-red-500/10 border border-red-500/30 flex items-center gap-2 text-red-400 text-sm">
                        <AlertCircle className="w-4 h-4 flex-shrink-0" />
                        {error}
                      </motion.div>
                    )}
                  </AnimatePresence>

                  <div className="mb-6">
                    <div className="flex items-center justify-between mb-3">
                      <label className="text-sm font-medium text-neutral-300">Verification Code</label>
                      <span className="text-xs text-neutral-600">Expires in 15 min</span>
                    </div>
                    <div className="flex gap-2 sm:gap-3 justify-center">
                      {resetCode.map((digit, index) => (
                        <input
                          key={index}
                          ref={(el) => { codeRefs.current[index] = el; }}
                          type="text"
                          inputMode="numeric"
                          maxLength={1}
                          value={digit}
                          onChange={(e) => handleCodeChange(index, e.target.value)}
                          onKeyDown={(e) => handleCodeKeyDown(index, e)}
                          onPaste={handleCodePaste}
                          className={cn(
                            "w-12 h-14 sm:w-14 sm:h-16 text-center text-2xl font-bold rounded-xl border-2 transition-all duration-300",
                            "bg-white/5 text-white focus:outline-none",
                            digit ? "border-[#D4AF37] shadow-lg shadow-[#D4AF37]/20" : "border-white/10 focus:border-[#D4AF37]/50"
                          )}
                        />
                      ))}
                    </div>
                  </div>

                  <button
                    type="submit"
                    className={cn("w-full py-4 rounded-lg font-bold uppercase tracking-wider text-sm transition-all duration-300", "bg-[#D4AF37] hover:bg-white text-black", "flex items-center justify-center gap-2", "hover:scale-[1.02] active:scale-[0.98]")}
                  >
                    <span>Verify Code</span><ArrowRight className="w-4 h-4" />
                  </button>

                  {/* Resend section */}
                  <div className="mt-6">
                    <div className="flex items-center justify-center gap-2">
                      <span className="text-neutral-400 text-sm">Didn't receive it?</span>
                      <button
                        type="button"
                        onClick={handleResendResetCode}
                        disabled={resendCooldown > 0 || resendCount >= MAX_RESENDS || forgotLoading}
                        className={cn(
                          "inline-flex items-center gap-1.5 text-sm font-medium transition-all duration-300",
                          resendCooldown === 0 && resendCount < MAX_RESENDS && !forgotLoading
                            ? "text-[#D4AF37] hover:text-white cursor-pointer"
                            : "text-neutral-600 cursor-not-allowed"
                        )}
                      >
                        <RefreshCw className={cn("w-3.5 h-3.5", forgotLoading && "animate-spin")} />
                        {forgotLoading ? 'Sending...' : resendCount >= MAX_RESENDS ? 'Limit reached' : resendCooldown > 0 ? `Resend in ${resendCooldown}s` : 'Resend code'}
                      </button>
                    </div>
                    <div className="flex items-center justify-center gap-1.5 mt-3">
                      {Array.from({ length: MAX_RESENDS }).map((_, i) => (
                        <div key={i} className={cn("w-1.5 h-1.5 rounded-full transition-all duration-300", i < resendCount ? "bg-[#D4AF37]" : "bg-white/15")} />
                      ))}
                      <span className="text-xs text-neutral-600 ml-1">
                        {MAX_RESENDS - resendCount} resend{MAX_RESENDS - resendCount !== 1 ? 's' : ''} left
                      </span>
                    </div>
                  </div>
                </form>
              )}

              {/* ===================== RESET PASSWORD VIEW ===================== */}
              {view === 'reset-password' && (
                <form onSubmit={handleResetPassword}>
                  {resetSuccess ? (
                    <div className="mb-4 p-3 rounded-lg bg-green-500/10 border border-green-500/30 flex items-center gap-2 text-green-400 text-sm">
                      <CheckCircle className="w-4 h-4 flex-shrink-0" />
                      Password reset successful! Redirecting...
                    </div>
                  ) : (
                    <>
                      {error && (
                        <div className="mb-4 p-3 rounded-lg bg-red-500/10 border border-red-500/30 flex items-center gap-2 text-red-400 text-sm">
                          <AlertCircle className="w-4 h-4 flex-shrink-0" />
                          {error}
                        </div>
                      )}

                      <div className="mb-4 p-3 rounded-lg bg-blue-500/10 border border-blue-500/30 flex items-center gap-2 text-blue-400 text-sm">
                        <ShieldCheck className="w-4 h-4 flex-shrink-0" />
                        Enter your new password below.
                      </div>

                      <AuthInput label="New Password" type="password" placeholder="••••••••••••" icon={Lock} value={newPassword} onChange={setNewPassword} />

                      {newPassword && (
                        <div className="mb-5 -mt-3">
                          <div className="flex gap-1 mb-1">
                            {[1, 2, 3, 4].map((level) => (
                              <div key={level} className={cn("h-1 flex-1 rounded-full transition-all duration-300", level <= passwordStrength.score ? passwordStrength.color : "bg-white/10")} />
                            ))}
                          </div>
                          <p className={cn("text-xs", passwordStrength.score <= 1 ? "text-red-400" : passwordStrength.score === 2 ? "text-orange-400" : passwordStrength.score === 3 ? "text-yellow-400" : "text-green-400")}>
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
                        error={confirmPassword && newPassword !== confirmPassword ? "Passwords don't match" : undefined}
                      />
                    </>
                  )}

                  <button
                    type="submit"
                    disabled={forgotLoading || resetSuccess}
                    className={cn("w-full py-4 rounded-lg font-bold uppercase tracking-wider text-sm transition-all duration-300", "bg-[#D4AF37] hover:bg-white text-black", "flex items-center justify-center gap-2", "hover:scale-[1.02] active:scale-[0.98]", "disabled:opacity-50 disabled:cursor-not-allowed disabled:hover:scale-100")}
                  >
                    {forgotLoading ? <div className="w-5 h-5 border-2 border-black/30 border-t-black rounded-full animate-spin" /> : <><span>Reset Password</span><ArrowRight className="w-4 h-4" /></>}
                  </button>

                  <div className="mt-8 text-center">
                    <button type="button" onClick={() => goTo('reset-code')} className="text-[#D4AF37] hover:text-white transition-colors font-medium inline-flex items-center gap-2">
                      <ArrowLeft className="w-4 h-4" /> Edit Code
                    </button>
                  </div>
                </form>
              )}
            </motion.div>
          </AnimatePresence>
        </div>
      </AuthLayout>
    </motion.div>
  );
};

export default Login;
