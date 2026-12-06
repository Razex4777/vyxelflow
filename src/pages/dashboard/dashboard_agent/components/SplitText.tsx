/**
 * SplitText — Custom text splitting + GSAP stagger animation
 *
 * Replaces the premium GSAP SplitText plugin with a manual approach:
 * splits text into <span> per char/word, then animates each with
 * gsap.fromTo() stagger. Uses @gsap/react useGSAP hook.
 *
 * No premium plugins required — only gsap core.
 */

import { useRef, useMemo } from 'react';
import { useGSAP } from '@gsap/react';
import gsap from 'gsap';

type SplitType = 'chars' | 'words' | 'lines';

interface AnimationProps {
  opacity?: number;
  y?: number;
  x?: number;
  scale?: number;
  rotateX?: number;
  rotateY?: number;
  rotateZ?: number;
  filter?: string;
  [key: string]: unknown;
}

interface SplitTextProps {
  text: string;
  className?: string;
  tag?: keyof JSX.IntrinsicElements;
  splitType?: SplitType;
  delay?: number;
  duration?: number;
  stagger?: number;
  ease?: string;
  from?: AnimationProps;
  to?: AnimationProps;
  onComplete?: () => void;
}

/** Defaults for from/to if not provided */
const DEFAULT_FROM: AnimationProps = {
  opacity: 0,
  y: 20,
  filter: 'blur(4px)',
};

const DEFAULT_TO: AnimationProps = {
  opacity: 1,
  y: 0,
  filter: 'blur(0px)',
};

/**
 * Split a string into renderable segments based on splitType.
 * Each segment gets its own <span> for individual animation.
 */
function splitIntoSegments(
  text: string,
  type: SplitType,
): { segment: string; isSpace: boolean }[] {
  if (type === 'chars') {
    return text.split('').map((ch) => ({
      segment: ch,
      isSpace: ch === ' ',
    }));
  }

  if (type === 'words') {
    const parts: { segment: string; isSpace: boolean }[] = [];
    const tokens = text.split(/(\s+)/);
    for (const token of tokens) {
      if (/^\s+$/.test(token)) {
        parts.push({ segment: token, isSpace: true });
      } else if (token.length > 0) {
        parts.push({ segment: token, isSpace: false });
      }
    }
    return parts;
  }

  // 'lines' — treat the whole text as one segment (no splitting)
  return [{ segment: text, isSpace: false }];
}

export const SplitText = ({
  text,
  className = '',
  tag: Tag = 'div',
  splitType = 'chars',
  delay = 0,
  duration = 0.5,
  stagger = 0.03,
  ease = 'power3.out',
  from = DEFAULT_FROM,
  to = DEFAULT_TO,
  onComplete,
}: SplitTextProps) => {
  const containerRef = useRef<HTMLDivElement>(null);

  const segments = useMemo(
    () => splitIntoSegments(text, splitType),
    [text, splitType],
  );

  useGSAP(
    () => {
      if (!containerRef.current) return;

      const targets = containerRef.current.querySelectorAll(
        '[data-split-segment]',
      );
      if (targets.length === 0) return;

      gsap.fromTo(
        targets,
        { ...from },
        {
          ...to,
          duration,
          stagger,
          delay,
          ease,
          onComplete,
        },
      );
    },
    { scope: containerRef, dependencies: [text, delay, duration, stagger] },
  );

  return (
    // @ts-expect-error — dynamic tag element
    <Tag ref={containerRef} className={className} aria-label={text}>
      {segments.map((seg, i) =>
        seg.isSpace ? (
          <span key={`space-${i}`} style={{ display: 'inline' }}>
            &nbsp;
          </span>
        ) : (
          <span
            key={`seg-${i}`}
            data-split-segment
            style={{
              display: 'inline-block',
              willChange: 'transform, opacity, filter',
            }}
          >
            {seg.segment}
          </span>
        ),
      )}
    </Tag>
  );
};
