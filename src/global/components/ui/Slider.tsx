import { useRef, useState, forwardRef, useEffect } from 'react';
import { motion } from 'framer-motion';
import { cn } from '../../../utils/cn';

export interface SliderProps {
  value: number;
  min?: number;
  max?: number;
  step?: number;
  onChange?: (event: { target: { value: number } }) => void;
  className?: string;
  label?: string;
  description?: string;
  showValue?: boolean;
  formatValue?: (value: number) => string;
  // color prop is unused but kept for interface compatibility if needed
  color?: string;
  variant?: 'safety' | 'voice' | 'default' | 'cyan';
  disabled?: boolean;
}

export const Slider = forwardRef<HTMLDivElement, SliderProps>(({
  value,
  min = 0,
  max = 100,
  step = 1,
  onChange,
  className,
  label,
  description,
  showValue = true,
  formatValue = (v) => String(v),
  variant = 'default',
  disabled = false,
}, ref) => {
  const containerRef = useRef<HTMLDivElement>(null);
  const [isDragging, setIsDragging] = useState(false);

  // Refs to hold latest props for event handlers to avoid stale closures
  const minRef = useRef(min);
  const maxRef = useRef(max);
  const stepRef = useRef(step);
  const onChangeRef = useRef(onChange);
  const valueRef = useRef(value);

  useEffect(() => {
    minRef.current = min;
    maxRef.current = max;
    stepRef.current = step;
    onChangeRef.current = onChange;
    valueRef.current = value;
  }, [min, max, step, onChange, value]);

  // Variant styles
  const styles = {
    default: {
      track: 'bg-neutral-800',
      fill: 'bg-white',
      thumb: 'bg-white',
      glow: 'shadow-[0_0_15px_rgba(255,255,255,0.5)]',
      text: 'text-white'
    },
    safety: {
      track: 'bg-orange-950/30',
      fill: 'bg-orange-500',
      thumb: 'bg-orange-500',
      glow: 'shadow-[0_0_20px_rgba(249,115,22,0.6)]',
      text: 'text-orange-500'
    },
    voice: {
      track: 'bg-purple-950/30',
      fill: 'bg-purple-500',
      thumb: 'bg-purple-500',
      glow: 'shadow-[0_0_20px_rgba(168,85,247,0.6)]',
      text: 'text-purple-500'
    },
    cyan: {
      track: 'bg-cyan-950/30',
      fill: 'bg-cyan-500',
      thumb: 'bg-cyan-500',
      glow: 'shadow-[0_0_20px_rgba(6,182,212,0.6)]',
      text: 'text-cyan-500'
    }
  };

  // Determine variant based on prop or infer from context/color if we were smarter
  // For now map provided color prop or variant to styles
  const currentStyle = (variant === 'safety') ? styles.safety :
    (variant === 'voice') ? styles.voice :
      (variant === 'cyan') ? styles.cyan :
        (className?.includes('amber') || className?.includes('orange')) ? styles.safety : // Auto-detect for safety
          (className?.includes('blue') || className?.includes('cyan')) ? styles.cyan : // Auto-detect for cyan
            styles.default;

  // Calculate percentage
  const percentage = (max === min) ? 0 : Math.min(100, Math.max(0, ((value - min) / (max - min)) * 100));

  const updateValueFromPointer = (e: PointerEvent | React.PointerEvent) => {
    if (!containerRef.current) return;

    const currentMin = minRef.current;
    const currentMax = maxRef.current;
    const currentStep = stepRef.current;

    const rect = containerRef.current.getBoundingClientRect();

    // Guard against zero-width container to prevent NaN
    if (!rect.width || rect.width === 0) return;

    const x = Math.max(0, Math.min(rect.width, e.clientX - rect.left));
    const percent = x / rect.width;
    let newValue = currentMin + percent * (currentMax - currentMin);

    // Snap to step
    if (currentStep) {
      newValue = Math.round(newValue / currentStep) * currentStep;
    }

    // Clamp
    newValue = Math.max(currentMin, Math.min(currentMax, newValue));

    if (newValue !== valueRef.current) {
      onChangeRef.current?.({ target: { value: newValue } });
    }
  };

  // Handle pointer events for dragging
  useEffect(() => {
    if (!isDragging) return;

    const handlePointerMove = (e: PointerEvent) => {
      updateValueFromPointer(e);
    };

    const handlePointerUp = () => {
      setIsDragging(false);
    };

    window.addEventListener('pointermove', handlePointerMove);
    window.addEventListener('pointerup', handlePointerUp);

    return () => {
      window.removeEventListener('pointermove', handlePointerMove);
      window.removeEventListener('pointerup', handlePointerUp);
    };
  }, [isDragging]);

  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (disabled) return;
    setIsDragging(true);
    e.currentTarget.setPointerCapture(e.pointerId);
    e.stopPropagation(); // Stop event execution stacking
    updateValueFromPointer(e);
  };

  // Keyboard navigation
  const handleKeyDown = (e: React.KeyboardEvent<HTMLDivElement>) => {
    if (disabled) return;

    const currentMin = minRef.current;
    const currentMax = maxRef.current;
    const currentStep = stepRef.current || 1;
    const currentValue = valueRef.current;

    let newValue = currentValue;

    switch (e.key) {
      case 'ArrowRight':
      case 'ArrowUp':
        newValue = Math.min(currentMax, currentValue + currentStep);
        break;
      case 'ArrowLeft':
      case 'ArrowDown':
        newValue = Math.max(currentMin, currentValue - currentStep);
        break;
      case 'Home':
        newValue = currentMin;
        break;
      case 'End':
        newValue = currentMax;
        break;
      case 'PageUp':
        newValue = Math.min(currentMax, currentValue + (currentStep * 10));
        break;
      case 'PageDown':
        newValue = Math.max(currentMin, currentValue - (currentStep * 10));
        break;
      default:
        return;
    }

    if (newValue !== currentValue) {
      e.preventDefault();
      onChangeRef.current?.({ target: { value: newValue } });
    } else if (['ArrowRight', 'ArrowUp', 'ArrowLeft', 'ArrowDown', 'Home', 'End', 'PageUp', 'PageDown'].includes(e.key)) {
      e.preventDefault();
    }
  };

  return (
    <div className={cn("space-y-3", className)} ref={ref}>
      {(label || showValue) && (
        <div className="flex items-center justify-between mb-2">
          {label && (
            <label
              id={`slider-label-${label?.replace(/\s+/g, '-').toLowerCase()}`}
              className="text-sm font-bold text-neutral-300 tracking-wide"
            >
              {label}
            </label>
          )}
          {showValue && (
            <div className={cn("text-xs font-mono font-bold px-2 py-0.5 rounded-md bg-white/5 border border-white/10", currentStyle.text)}>
              {formatValue(value)}
            </div>
          )}
        </div>
      )}

      <div
        ref={containerRef}
        className={cn(
          "relative h-10 flex items-center cursor-pointer touch-none group outline-none select-none",
          disabled && "opacity-50 cursor-not-allowed"
        )}
        onPointerDown={handlePointerDown}
        onKeyDown={handleKeyDown}
        role="slider"
        aria-valuemin={min}
        aria-valuemax={max}
        aria-valuenow={value}
        aria-label={label || "Slider"}
        aria-labelledby={label ? `slider-label-${label?.replace(/\s+/g, '-').toLowerCase()}` : undefined}
        tabIndex={disabled ? -1 : 0}
      >
        {/* Track Background */}
        <div className={cn("absolute inset-x-0 h-1.5 rounded-full overflow-hidden", currentStyle.track)}>
          {/* Dynamic Gradient Fill */}
          <motion.div
            className={cn("h-full absolute left-0 top-0 bottom-0 rounded-full", currentStyle.fill)}
            style={{ width: `${percentage}%` }}
          />
        </div>

        {/* Thumb */}
        <motion.div
          className={cn(
            "absolute h-4 w-4 rounded-full border-2 border-white ring-2 ring-black/20 z-10",
            currentStyle.thumb,
            currentStyle.glow
          )}
          style={{ left: `${percentage}%`, x: '-50%' }}
          whileHover={!disabled ? { scale: 1.2 } : undefined}
          whileTap={!disabled ? { scale: 0.95 } : undefined}
          transition={{ type: "spring", stiffness: 300, damping: 20 }}
        >
          {/* Tooltip on Drag - only show when actively dragging, not on hover */}
          <div className={cn(
            "absolute -top-8 left-1/2 -translate-x-1/2 px-2 py-1 bg-black/90 text-white text-[10px] font-bold rounded transition-opacity whitespace-nowrap border border-white/10 pointer-events-none",
            (isDragging && !disabled) ? "opacity-100" : "opacity-0"
          )}>
            {formatValue(value)}
          </div>
        </motion.div>
      </div>

      {description && (
        <p className="text-[10px] text-neutral-500 font-medium leading-relaxed mt-1.5">
          {description}
        </p>
      )}
    </div>
  );
});

Slider.displayName = 'Slider';
