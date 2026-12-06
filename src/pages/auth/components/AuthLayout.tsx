import { useEffect, useRef } from 'react';
import type { ReactNode } from 'react';
import { gsap } from 'gsap';
import { Player } from '@lottiefiles/react-lottie-player';
import { Link } from 'react-router-dom';
import { LOTTIE, IMAGES } from '../../../utils/constants';

interface AuthLayoutProps {
  children: ReactNode;
  title: string;
  subtitle: string;
  variant?: 'login' | 'register';
}

const AuthLayout = ({ children, title, subtitle, variant = 'login' }: AuthLayoutProps) => {
  const containerRef = useRef<HTMLDivElement>(null);
  const formRef = useRef<HTMLDivElement>(null);
  const imageRef = useRef<HTMLImageElement>(null);

  const isLogin = variant === 'login';

  useEffect(() => {
    const ctx = gsap.context(() => {
      // Animate background orbs
      gsap.to('.auth-orb-1', {
        x: 50, y: -30, duration: 8, repeat: -1, yoyo: true, ease: 'sine.inOut'
      });
      gsap.to('.auth-orb-2', {
        x: -40, y: 50, duration: 10, repeat: -1, yoyo: true, ease: 'sine.inOut', delay: 1
      });
      gsap.to('.auth-orb-3', {
        x: 30, y: 40, duration: 12, repeat: -1, yoyo: true, ease: 'sine.inOut', delay: 2
      });

      // Form entrance animation
      gsap.fromTo(formRef.current,
        { y: 50, opacity: 0 },
        { y: 0, opacity: 1, duration: 1, ease: 'power3.out', delay: 0.3 }
      );

      // Image floating animation
      if (imageRef.current) {
        gsap.to(imageRef.current, {
          y: -20, duration: 3, repeat: -1, yoyo: true, ease: 'sine.inOut'
        });
      }
    }, containerRef);

    return () => ctx.revert();
  }, []);

  return (
    <div ref={containerRef} className="min-h-screen bg-[var(--bg-main)] flex relative overflow-hidden transition-colors duration-300">
      {/* Animated Background Orbs */}
      <div className="auth-orb-1 absolute top-20 left-20 w-[500px] h-[500px] bg-[var(--primary)]/10 rounded-full blur-[150px] pointer-events-none" />
      <div className="auth-orb-2 absolute bottom-20 right-20 w-[400px] h-[400px] bg-[var(--secondary)]/10 rounded-full blur-[120px] pointer-events-none" />
      <div className="auth-orb-3 absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-[600px] h-[600px] bg-[var(--color-gold)]/5 rounded-full blur-[180px] pointer-events-none" />

      {/* Grid Background */}
      <div className="absolute inset-0 opacity-5 pointer-events-none">
        <div className="absolute inset-0" style={{
          backgroundImage: `linear-gradient(to right, var(--text-main) 1px, transparent 1px), linear-gradient(to bottom, var(--text-main) 1px, transparent 1px)`,
          backgroundSize: '60px 60px',
        }} />
      </div>

      {/* Left Side - Branding */}
      <div className="hidden lg:flex lg:w-1/2 flex-col justify-between p-12 relative z-10">
        {/* Logo */}
        <Link to="/" className="flex items-center gap-3 group">
          <img src="/vyxel-logo-transparent.webp" alt="VYXEL FLOW" className="h-12 w-12" />
        </Link>

        {/* Center Content */}
        <div className="flex-1 flex flex-col justify-center max-w-lg">
          {/* AI-Generated Image with Lottie overlay */}
          <div className="relative mb-8">
            <img
              ref={imageRef}
              src={isLogin ? IMAGES.secureVault : IMAGES.rocketSuccess}
              alt={isLogin ? "Secure Dashboard" : "Launch Your Success"}
              className="w-72 h-72 object-contain drop-shadow-2xl"
            />
            {/* Lottie animation overlay */}
            <div className="absolute -bottom-4 -right-4 w-32 h-32">
              <Player
                autoplay
                loop
                src={isLogin ? LOTTIE.security : LOTTIE.fingerprint}
                style={{ height: '100%', width: '100%' }}
              />
            </div>
          </div>

          <h1 className="text-5xl font-bold text-[var(--text-main)] mb-4 font-['Orbitron'] tracking-tight">
            {isLogin ? (
              <>Access Your<br /><span className="text-[var(--primary)]">AI Manager</span></>
            ) : (
              <>Scale Your<br /><span className="text-[var(--primary)]">Business</span></>
            )}
          </h1>
          <p className="text-[var(--text-muted)] text-lg">
            {isLogin
              ? "Manage tasks, view analytics, and configure your AI agents in one place."
              : "Join 500+ businesses automating their workflows with powerful AI agents."
            }
          </p>

          {/* Small Lottie accent */}
          <div className="mt-6 flex items-center gap-4">
            <div className="w-12 h-12">
              <Player autoplay loop src={LOTTIE.aiRobot} style={{ height: '100%', width: '100%' }} />
            </div>
            <span className="text-sm text-[var(--text-muted)]">Powered by Advanced Voice AI</span>
          </div>
        </div>

        {/* Bottom Stats */}
        <div className="flex gap-12">
          <div>
            <div className="text-3xl font-bold text-[var(--primary)]">99.8%</div>
            <div className="text-[var(--text-muted)] text-sm uppercase tracking-wider">Accuracy</div>
          </div>
          <div>
            <div className="text-3xl font-bold text-[var(--text-main)]">&lt;2s</div>
            <div className="text-[var(--text-muted)] text-sm uppercase tracking-wider">Response</div>
          </div>
          <div>
            <div className="text-3xl font-bold text-[var(--text-main)]">24/7</div>
            <div className="text-[var(--text-muted)] text-sm uppercase tracking-wider">Active</div>
          </div>
        </div>
      </div>

      {/* Right Side - Form */}
      <div className="w-full lg:w-1/2 flex items-center justify-center p-4 sm:p-6 lg:p-12 relative z-10">
        <div
          ref={formRef}
          className="w-full max-w-md bg-[var(--bg-surface)]/50 backdrop-blur-xl p-5 sm:p-8 rounded-3xl border border-[var(--border-color)] shadow-2xl"
        >
          {/* Mobile Logo */}
          <Link to="/" className="flex lg:hidden items-center gap-3 mb-8 sm:mb-12 justify-center">
            <img src="/vyxel-logo-transparent.webp" alt="VYXEL FLOW" className="h-10 w-10" />
          </Link>

          {/* Form Header */}
          <div className="mb-6 sm:mb-8">
            <h2 className="text-2xl sm:text-3xl font-bold text-[var(--text-main)] mb-2 font-['Orbitron']">{title}</h2>
            <p className="text-sm sm:text-base text-[var(--text-muted)]">{subtitle}</p>
          </div>

          {/* Form Content */}
          {children}
        </div>
      </div>
    </div>
  );
};

export default AuthLayout;
