import { useEffect, useState, useRef } from 'react';
import { gsap } from 'gsap';
import './TextPill.css';

/**
 * Images that crossfade inside the pill.
 * Using generated custom minimal 3D blender-style imagery.
 */
const PILL_IMAGES = [
  '/images/text-pill/img1.webp',
  '/images/text-pill/img2.webp',
  '/images/text-pill/img3.webp',
  '/images/text-pill/img4.webp',
  '/images/text-pill/img5.webp',
  '/images/text-pill/img6.webp',
  '/images/text-pill/img7.webp',
];

const INTERVAL_MS = 2500;

const TextPill = () => {
  const [activeIndex, setActiveIndex] = useState(0);
  const imageRefs = useRef<(HTMLImageElement | null)[]>([]);

  useEffect(() => {
    // Initial setup: first image is fully visible, others are hidden/scaled
    imageRefs.current.forEach((img, i) => {
      if (!img) return;
      if (i === 0) {
        gsap.set(img, { autoAlpha: 1, scale: 1 });
      } else {
        gsap.set(img, { autoAlpha: 0, scale: 1.1 });
      }
    });

    const interval = setInterval(() => {
      setActiveIndex((prev) => {
        const next = (prev + 1) % PILL_IMAGES.length;
        
        const currentImg = imageRefs.current[prev];
        const nextImg = imageRefs.current[next];

        // GSAP Crossfade Animation
        if (currentImg && nextImg) {
          // Fade out current with a subtle zoom out
          gsap.to(currentImg, { autoAlpha: 0, scale: 1.05, duration: 0.8, ease: "power2.inOut" });
          
          // Fade in next with a slight scale down effect for depth
          gsap.fromTo(nextImg, 
            { autoAlpha: 0, scale: 1.1 }, 
            { autoAlpha: 1, scale: 1, duration: 0.8, ease: "power2.inOut" }
          );
        }

        return next;
      });
    }, INTERVAL_MS);

    return () => clearInterval(interval);
  }, []);

  return (
    <span
      className="inline-flex items-center align-middle mx-1 sm:mx-2"
      aria-label="intelligent insights imagery"
    >
      <span className="text-pill-capsule relative">
        {PILL_IMAGES.map((src, index) => (
          <img
            key={src}
            ref={(el) => {
              imageRefs.current[index] = el;
            }}
            src={src}
            alt=""
            className="text-pill-image absolute inset-0 w-full h-full object-cover"
            draggable={false}
          />
        ))}
      </span>
    </span>
  );
};

export default TextPill;
