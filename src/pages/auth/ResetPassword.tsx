import { useState, useRef, useEffect } from 'react';
import { Link, useNavigate, useLocation } from 'react-router-dom';
import { Lock, ArrowRight, ArrowLeft, AlertCircle, CheckCircle, ShieldCheck } from 'lucide-react';
import { Player } from '@lottiefiles/react-lottie-player';
import { motion } from 'framer-motion';
import AuthLayout from './components/AuthLayout';
import AuthInput from './components/AuthInput';
import { cn } from '../../utils/cn';
import { LOTTIE } from '../../utils/constants';
import { passwordResetService } from '../../smtp-services/password-reset';
import { MIN_PASSWORD_LENGTH } from '../../utils/auth-config';

const ResetPassword = () => {
  const navigate = useNavigate();
  const location = useLocation();
  const [code, setCode] = useState(['', '', '', '', '', '']);
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState(false);
  const [step, setStep] = useState<'code' | 'password'>('code');
  const inputRefs = useRef<(HTMLInputElement | null)[]>([]);

  const email = location.state?.email;
  const sessionToken = location.state?.sessionToken;

  useEffect(() => {
    // Redirect if no email or session token
    if (!email || !sessionToken) {
      navigate('/forgot-password');
    }
  }, [email, sessionToken, navigate]);

  // Password strength checker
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

  const handleCodeChange = (index: number, value: string) => {
    if (!/^\d*$/.test(value)) return;

    const newCode = [...code];
    newCode[index] = value.slice(-1);
    setCode(newCode);

    // Auto-focus next input
    if (value && index < 5) {
      inputRefs.current[index + 1]?.focus();
    }

    // Auto-submit when all 6 digits entered
    if (newCode.every(d => d) && newCode.join('').length === 6) {
      setStep('password');
    }
  };

  const handleKeyDown = (index: number, e: React.KeyboardEvent) => {
    if (e.key === 'Backspace' && !code[index] && index > 0) {
      inputRefs.current[index - 1]?.focus();
    }
  };

  const handlePaste = (e: React.ClipboardEvent) => {
    e.preventDefault();
    const pastedData = e.clipboardData.getData('text').replace(/\D/g, '').slice(0, 6);
    const newCode = [...code];
    for (let i = 0; i < pastedData.length; i++) {
      newCode[i] = pastedData[i];
    }
    setCode(newCode);
    if (pastedData.length === 6) {
      setStep('password');
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    if (step === 'code') {
      const fullCode = code.join('');
      if (fullCode.length !== 6) {
        setError('Please enter the complete 6-digit code');
        return;
      }
      setStep('password');
      return;
    }

    // Password validation
    if (newPassword.length < MIN_PASSWORD_LENGTH) {
      setError(`Password must be at least ${MIN_PASSWORD_LENGTH} characters`);
      return;
    }

    if (newPassword !== confirmPassword) {
      setError('Passwords do not match');
      return;
    }

    setIsLoading(true);

    try {
      await passwordResetService.verifyCodeAndResetPassword(email, code.join(''), sessionToken, newPassword);
      setSuccess(true);
      // Navigate to login after success
      setTimeout(() => {
        navigate('/login', { state: { message: 'Password reset successful! Please sign in with your new password.' } });
      }, 2000);
    } catch (err: unknown) {
      const error = err as Error;
      setError(error.message || 'Failed to reset password');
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
        title={step === 'code' ? 'Enter Reset Code' : 'Set New Password'}
        subtitle={step === 'code' ? `We sent a code to ${email}` : 'Create a strong new password'}
        variant="login"
      >
        <form onSubmit={handleSubmit}>
          {/* Success Message */}
          {success && (
            <div className="mb-4 p-3 rounded-lg bg-green-500/10 border border-green-500/30 flex items-center gap-2 text-green-400 text-sm">
              <CheckCircle className="w-4 h-4 flex-shrink-0" />
              Password reset successful! Redirecting to login...
            </div>
          )}

          {/* Error Message */}
          {error && (
            <div className="mb-4 p-3 rounded-lg bg-red-500/10 border border-red-500/30 flex items-center gap-2 text-red-400 text-sm">
              <AlertCircle className="w-4 h-4 flex-shrink-0" />
              {error}
            </div>
          )}

          {step === 'code' ? (
            <>
              {/* Code Input */}
              <div className="mb-6">
                <label className="block text-sm font-medium text-neutral-300 mb-3">
                  Verification Code
                </label>
                <div className="flex gap-2 sm:gap-3 justify-center">
                  {code.map((digit, index) => (
                    <input
                      key={index}
                      ref={(el) => { inputRefs.current[index] = el; }}
                      type="text"
                      inputMode="numeric"
                      maxLength={1}
                      value={digit}
                      onChange={(e) => handleCodeChange(index, e.target.value)}
                      onKeyDown={(e) => handleKeyDown(index, e)}
                      onPaste={handlePaste}
                      className={cn(
                        "w-12 h-14 sm:w-14 sm:h-16 text-center text-2xl font-bold rounded-xl border-2 transition-all duration-300",
                        "bg-white/5 text-white focus:outline-none",
                        digit
                          ? "border-[#D4AF37] shadow-lg shadow-[#D4AF37]/20"
                          : "border-white/10 focus:border-[#D4AF37]/50"
                      )}
                    />
                  ))}
                </div>
                <p className="text-center text-neutral-500 text-xs mt-3">
                  Code expires in 15 minutes
                </p>
              </div>
            </>
          ) : (
            <>
              {/* Code verified indicator */}
              <div className="mb-4 p-3 rounded-lg bg-green-500/10 border border-green-500/30 flex items-center gap-2 text-green-400 text-sm">
                <ShieldCheck className="w-4 h-4 flex-shrink-0" />
                Code verified! Now set your new password.
              </div>

              {/* New Password */}
              <AuthInput
                label="New Password"
                type="password"
                placeholder="••••••••••••"
                icon={Lock}
                value={newPassword}
                onChange={setNewPassword}
              />

              {/* Password Strength Indicator */}
              {newPassword && (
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

              {/* Confirm Password */}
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

          {/* Submit Button */}
          <button
            type="submit"
            disabled={isLoading || success}
            className={cn(
              "w-full py-4 rounded-lg font-bold uppercase tracking-wider text-sm transition-all duration-300",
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
                {step === 'code' ? 'Verify Code' : 'Reset Password'}
                <ArrowRight className="w-4 h-4" />
              </>
            )}
          </button>

          {/* Back Links */}
          <div className="mt-8 text-center">
            {step === 'password' ? (
              <button
                type="button"
                onClick={() => setStep('code')}
                className="text-[#D4AF37] hover:text-white transition-colors font-medium inline-flex items-center gap-2"
              >
                <ArrowLeft className="w-4 h-4" />
                Edit Code
              </button>
            ) : (
              <Link 
                to="/forgot-password" 
                className="text-[#D4AF37] hover:text-white transition-colors font-medium inline-flex items-center gap-2"
              >
                <ArrowLeft className="w-4 h-4" />
                Request New Code
              </Link>
            )}
            
            {/* Security Badge */}
            <div className="flex items-center justify-center gap-2 text-neutral-500 text-xs mt-4">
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

export default ResetPassword;
