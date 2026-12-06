import { useState } from 'react';
import { Eye, EyeOff, LucideIcon } from 'lucide-react';
import { cn } from '../../../utils/cn';

interface AuthInputProps {
  label: string;
  type: string;
  placeholder: string;
  icon: LucideIcon;
  value: string;
  onChange: (value: string) => void;
  error?: string;
  onFocus?: () => void;
  onBlur?: () => void;
}

const AuthInput = ({ label, type, placeholder, icon: Icon, value, onChange, error, onFocus, onBlur }: AuthInputProps) => {
  const [showPassword, setShowPassword] = useState(false);
  const [isFocused, setIsFocused] = useState(false);
  const isPassword = type === 'password';

  return (
    <div className="mb-4 sm:mb-5">
      <label className="block text-xs sm:text-sm font-medium text-[var(--text-muted)] mb-2 uppercase tracking-wider">
        {label}
      </label>
      <div className={cn(
        "relative group transition-all duration-300",
        isFocused && "transform scale-[1.02]"
      )}>
        {/* Glow effect on focus */}
        <div className={cn(
          "absolute -inset-0.5 bg-gradient-to-r from-[var(--primary)] to-[var(--secondary)] rounded-lg opacity-0 blur transition-opacity duration-300",
          isFocused && "opacity-30"
        )} />

        <div className="relative flex items-center">
          <Icon className={cn(
            "absolute left-3 sm:left-4 w-4 h-4 sm:w-5 sm:h-5 transition-colors duration-300",
            isFocused ? "text-[var(--primary)]" : "text-[var(--text-muted)]"
          )} />
          <input
            type={isPassword && showPassword ? 'text' : type}
            placeholder={placeholder}
            value={value}
            onChange={(e) => onChange(e.target.value)}
            autoComplete="off"
            data-form-type="other"
            data-lpignore="true"
            data-1p-ignore
            onFocus={() => {
              setIsFocused(true);
              onFocus?.();
            }}
            onBlur={() => {
              setIsFocused(false);
              onBlur?.();
            }}
            className={cn(
              "w-full bg-[var(--bg-main)] border border-[var(--border-color)] rounded-lg pl-10 sm:pl-12 pr-10 sm:pr-12 py-3 sm:py-4 text-sm text-[var(--text-main)] placeholder-[var(--text-muted)]/70",
              "focus:outline-none focus:border-[var(--primary)] transition-all duration-300",
              error ? "border-red-500" : ""
            )}
          />
          {isPassword && (
            <button
              type="button"
              onClick={() => setShowPassword(!showPassword)}
              className="absolute right-3 sm:right-4 text-[var(--text-muted)] hover:text-[var(--text-main)] transition-colors"
            >
              {showPassword ? <EyeOff className="w-4 h-4 sm:w-5 sm:h-5" /> : <Eye className="w-4 h-4 sm:w-5 sm:h-5" />}
            </button>
          )}
        </div>
      </div>
      {error && (
        <p className="mt-2 text-xs sm:text-sm text-red-500 font-medium">{error}</p>
      )}
    </div>
  );
};

export default AuthInput;
