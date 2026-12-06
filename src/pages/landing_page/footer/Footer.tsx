import { useRef, useState, useEffect } from 'react';
import { useGSAP } from '@gsap/react';
import gsap from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import { Link } from 'react-router-dom';
import { ArrowUpRight, Terminal } from 'lucide-react';
import './Footer.css';

gsap.registerPlugin(ScrollTrigger);

const Footer = () => {
  const footerRef = useRef<HTMLElement>(null);
  const [footerHeight, setFooterHeight] = useState(0);

  useEffect(() => {
    if (!footerRef.current) return;
    const observer = new ResizeObserver((entries) => {
      if (entries[0]) {
        setFooterHeight(entries[0].contentRect.height);
      }
    });
    observer.observe(footerRef.current);
    return () => observer.disconnect();
  }, []);

  useGSAP(() => {
    if (!footerRef.current) return;

    const ctx = gsap.context(() => {
      gsap.fromTo('.footer-content-stagger',
        { y: 30, opacity: 0 },
        {
          y: 0, opacity: 1, duration: 0.8, stagger: 0.1, ease: 'power3.out',
          scrollTrigger: { trigger: footerRef.current, start: 'top 80%' },
        }
      );
    }, footerRef);

    return () => ctx.revert();
  }, { scope: footerRef });

  return (
    <>
      {/* Spacer to push document height so the user can scroll past the main content to "reveal" the footer */}
      <div 
        className="w-full relative z-0 pointer-events-none" 
        style={{ height: footerHeight }} 
        aria-hidden="true"
      />

      {/* The actual footer is fixed behind the main content (Garage Door Effect) */}
      <footer 
        ref={footerRef} 
        className="footer-root fixed bottom-0 left-0 z-0 w-full min-h-[600px] flex flex-col justify-between overflow-hidden"
      >
      {/* ── Background Image ── */}
      <div 
        className="absolute inset-0 bg-cover bg-center bg-no-repeat opacity-60 z-0 mix-blend-luminosity"
        style={{ backgroundImage: 'url(/footer-bg.webp)' }}
      />
      
      {/* ── Ambient Dark Gradients for blending ── */}
      <div className="absolute inset-0 bg-gradient-to-b from-[#0a0f1d] via-transparent to-[#05070a] z-0 pointer-events-none" />
      <div className="absolute inset-0 bg-gradient-to-r from-[#0a0f1d]/80 via-transparent to-[#0a0f1d]/80 z-0 pointer-events-none" />

      {/* ── Main Content (Center) ── */}
      <div className="relative z-10 flex-1 flex flex-col items-center justify-center px-4 pt-32 pb-20">
        
        {/* Terminal Icon */}
        <div className="footer-content-stagger text-[#C4F500] mb-6 font-mono text-2xl font-bold tracking-widest flex items-center gap-1">
          <Terminal className="w-8 h-8" />
          <span className="animate-pulse">_</span>
        </div>

        {/* Huge Typography */}
        <div className="footer-content-stagger flex flex-col items-center text-center">
          <h2 className="text-[60px] sm:text-[80px] md:text-[110px] lg:text-[140px] font-black uppercase tracking-tight leading-[0.85] text-white select-none">
            INITIATE
          </h2>
          <h2 className="footer-outlined-text text-[60px] sm:text-[80px] md:text-[110px] lg:text-[140px] font-black uppercase tracking-tight leading-[0.85] select-none mt-2">
            PROTOCOL
          </h2>
        </div>

        {/* Subtitle */}
        <p className="footer-content-stagger mt-8 md:mt-10 text-zinc-400 text-[12px] md:text-[14px] uppercase tracking-[0.2em] font-medium text-center max-w-2xl px-4">
          Upgrade your automation standards. Join the Vyxel ecosystem.
        </p>

        {/* Button */}
        <div className="footer-content-stagger mt-10 md:mt-12">
          <button type="button" className="group relative flex items-center justify-center gap-3 px-8 md:px-10 py-4 md:py-5 bg-gradient-to-b from-[#e3ff70] via-[#C4F500] to-[#a8d600] text-black font-extrabold text-[14px] md:text-[15px] uppercase tracking-[0.1em] transition-all duration-300 hover:scale-105 active:scale-95 shadow-[0_0_40px_-10px_rgba(196,245,0,0.5)] border border-[#e8ff8a]/50">
            Activate Program
            <ArrowUpRight className="w-4 h-4 md:w-5 md:h-5 transition-transform duration-300 group-hover:translate-x-1 group-hover:-translate-y-1" />
          </button>
        </div>

      </div>

      {/* ── Bottom Navigation Bar ── */}
      <div className="relative z-10 w-full px-6 md:px-12 lg:px-20 pb-8 pt-8 flex flex-col md:flex-row justify-between items-start md:items-end gap-10 md:gap-0 border-t border-white/[0.04] bg-gradient-to-t from-black to-transparent">
        
        {/* Left Links */}
        <div className="flex gap-16 md:gap-24">
          <div className="flex flex-col gap-3">
            <span className="text-[10px] md:text-[11px] font-bold text-zinc-300 uppercase tracking-[0.2em] mb-1">Sitemap</span>
            <Link to="/" className="text-[10px] md:text-[11px] text-zinc-600 hover:text-[#C4F500] uppercase tracking-[0.15em] transition-colors">Home</Link>
            <a href="#features" className="text-[10px] md:text-[11px] text-zinc-600 hover:text-[#C4F500] uppercase tracking-[0.15em] transition-colors">Lab</a>
            <Link to="/gateway" className="text-[10px] md:text-[11px] text-zinc-600 hover:text-[#C4F500] uppercase tracking-[0.15em] transition-colors">API Gateway</Link>
          </div>

          <div className="flex flex-col gap-3">
            <span className="text-[10px] md:text-[11px] font-bold text-zinc-300 uppercase tracking-[0.2em] mb-1">Resources</span>
            <a href="https://help.vyxelflow.com" target="_blank" rel="noopener noreferrer" className="text-[10px] md:text-[11px] text-zinc-600 hover:text-[#C4F500] uppercase tracking-[0.15em] transition-colors">Help Center</a>
          </div>
          
          <div className="flex flex-col gap-3">
            <span className="text-[10px] md:text-[11px] font-bold text-zinc-300 uppercase tracking-[0.2em] mb-1">Legal</span>
            <Link to="/privacy" className="text-[10px] md:text-[11px] text-zinc-600 hover:text-[#C4F500] uppercase tracking-[0.15em] transition-colors">Privacy</Link>
            <Link to="/terms" className="text-[10px] md:text-[11px] text-zinc-600 hover:text-[#C4F500] uppercase tracking-[0.15em] transition-colors">Terms</Link>
            <Link to="/data-deletion" className="text-[10px] md:text-[11px] text-zinc-600 hover:text-[#C4F500] uppercase tracking-[0.15em] transition-colors">Security</Link>
          </div>
        </div>

        {/* Right Copyright */}
        <div className="flex flex-col items-start md:items-end text-left md:text-right gap-1.5">
          <span className="text-[10px] md:text-[11px] text-zinc-500 uppercase tracking-[0.2em]">
            © {new Date().getFullYear()} Vyxel Inc.
          </span>
          <span className="text-[10px] md:text-[11px] text-zinc-600 uppercase tracking-[0.15em]">
            Sector 7G, Automation Zone
          </span>
        </div>

      </div>
    </footer>
    </>
  );
};

export default Footer;
