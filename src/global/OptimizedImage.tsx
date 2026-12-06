import React, { useState, useRef, useEffect, useCallback, ImgHTMLAttributes } from 'react';

/* ────────────────────────────────────────────────
 * OptimizedImage – Next.js-grade lazy-loading for Vite
 *
 *   • IntersectionObserver-based lazy loading
 *   • Apple-style animated shimmer placeholder
 *   • Native loading="lazy" + decoding="async"
 *   • Smooth fade-in on load
 * ──────────────────────────────────────────────── */

interface OptimizedImageProps extends ImgHTMLAttributes<HTMLImageElement> {
  /** Gradient accent for the shimmer skeleton (tailwind classes) */
  shimmerGradient?: string;
  /** Root margin for IntersectionObserver (preload distance) */
  rootMargin?: string;
  /** Extra wrapper className */
  wrapperClassName?: string;
}

const OptimizedImage: React.FC<OptimizedImageProps> = ({
  src,
  alt = '',
  className = '',
  shimmerGradient = 'from-white/[0.03] via-white/[0.08] to-white/[0.03]',
  rootMargin = '200px',
  wrapperClassName = '',
  ...rest
}) => {
  const [isLoaded, setIsLoaded] = useState(false);
  const [isInView, setIsInView] = useState(false);
  const [hasError, setHasError] = useState(false);
  const imgRef = useRef<HTMLDivElement>(null);

  /* Intersection Observer — start loading when close to viewport */
  useEffect(() => {
    const el = imgRef.current;
    if (!el) return;

    const observer = new IntersectionObserver(
      ([entry]) => {
        if (entry.isIntersecting) {
          setIsInView(true);
          observer.disconnect();
        }
      },
      { rootMargin }
    );

    observer.observe(el);
    return () => observer.disconnect();
  }, [rootMargin]);

  const handleLoad = useCallback(() => setIsLoaded(true), []);
  const handleError = useCallback(() => { setIsLoaded(true); setHasError(true); }, []);

  return (
    <div ref={imgRef} className={`relative overflow-hidden ${wrapperClassName}`}>
      {/* Apple-style shimmer skeleton (visible until image loads) */}
      <div
        className={`absolute inset-0 z-[1] transition-opacity duration-700 ${
          isLoaded ? 'opacity-0 pointer-events-none' : 'opacity-100'
        }`}
      >
        {/* Base dark gradient */}
        <div className="absolute inset-0 bg-gradient-to-br from-[#0a0a0a] via-[#111] to-[#0a0a0a]" />
        {/* Moving shimmer sweep */}
        <div
          className={`absolute inset-0 bg-gradient-to-r ${shimmerGradient} animate-shimmer`}
          style={{ backgroundSize: '1000px 100%' }}
        />
      </div>

      {/* Actual image — only render src when in viewport */}
      {isInView && src && (
        <img
          src={src}
          alt={alt}
          loading="lazy"
          decoding="async"
          onLoad={handleLoad}
          onError={handleError}
          className={`transition-opacity duration-700 ${
            isLoaded ? 'opacity-100' : 'opacity-0'
          } ${className}`}
          {...rest}
        />
      )}
    </div>
  );
};

export default OptimizedImage;
