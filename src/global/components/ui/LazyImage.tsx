import { useState, useRef, useEffect, type FC, type SyntheticEvent } from 'react';
import { cn } from '../../../utils/cn';
import { getCloudflareProxiedUrl } from '@/supabase';

interface LazyImageProps {
    src: string;
    alt: string;
    className?: string;
    placeholderClassName?: string;
    /** Blur placeholder color or low-res image */
    placeholder?: string;
    /** Root margin for intersection observer (default: 100px) */
    rootMargin?: string;
    /** Threshold for intersection observer (default: 0.1) */
    threshold?: number;
    /** Callback when image loads */
    onLoad?: () => void;
    /** Callback on error */
    onError?: (e: SyntheticEvent<HTMLImageElement>) => void;
}

/**
 * LazyImage - Performance-optimized image component with lazy loading
 * Uses Intersection Observer API to defer loading until image enters viewport
 */
export const LazyImage: FC<LazyImageProps> = ({
    src,
    alt,
    className,
    placeholderClassName,
    placeholder,
    rootMargin = '100px',
    threshold = 0.1,
    onLoad,
    onError
}) => {
    const [isLoaded, setIsLoaded] = useState(false);
    const [isInView, setIsInView] = useState(false);
    const [hasError, setHasError] = useState(false);
    const imgRef = useRef<HTMLDivElement>(null);

    useEffect(() => {
        const element = imgRef.current;
        if (!element) return;

        const observer = new IntersectionObserver(
            ([entry]) => {
                if (entry.isIntersecting) {
                    setIsInView(true);
                    observer.disconnect();
                }
            },
            { rootMargin, threshold }
        );

        observer.observe(element);

        return () => observer.disconnect();
    }, [rootMargin, threshold]);

    const handleLoad = () => {
        setIsLoaded(true);
        onLoad?.();
    };

    const handleError = (e: SyntheticEvent<HTMLImageElement>) => {
        setHasError(true);
        onError?.(e);
    };

    return (
        <div ref={imgRef} className={cn("relative overflow-hidden", className)}>
            {/* Placeholder / Skeleton */}
            {!isLoaded && !hasError && (
                <div
                    className={cn(
                        "absolute inset-0 animate-pulse",
                        placeholder ? "" : "bg-neutral-800/50",
                        placeholderClassName
                    )}
                    style={placeholder ? { backgroundImage: `url(${placeholder})`, backgroundSize: 'cover', filter: 'blur(10px)' } : undefined}
                />
            )}

            {/* Actual Image - only load when in view */}
            {isInView && (
                <img
                    src={getCloudflareProxiedUrl(src) || src}
                    alt={alt}
                    loading="lazy"
                    decoding="async"
                    onLoad={handleLoad}
                    onError={handleError}
                    className={cn(
                        "w-full h-full object-cover transition-opacity duration-500",
                        isLoaded ? "opacity-100" : "opacity-0"
                    )}
                />
            )}

            {/* Error state */}
            {hasError && (
                <div className="absolute inset-0 flex items-center justify-center bg-neutral-900/50 text-neutral-500 text-xs">
                    Failed to load
                </div>
            )}
        </div>
    );
};

export default LazyImage;
