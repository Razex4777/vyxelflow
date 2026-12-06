import { useState, useRef, useEffect, ReactNode, useId, useCallback } from 'react';
import { ChevronDown, Check } from 'lucide-react';
import { motion, AnimatePresence } from 'framer-motion';
import { cn } from '../../../utils/cn';

export interface SelectOption {
  value: string;
  label: string;
  description?: string;
  icon?: ReactNode;
  flag?: string;
}

export interface SelectProps {
  options: SelectOption[];
  value?: string;
  onChange?: (value: string) => void;
  placeholder?: string;
  className?: string;
  disabled?: boolean;
}

export const Select = ({
  options,
  value,
  onChange,
  placeholder = 'Select option',
  className,
  disabled = false
}: SelectProps) => {
  const [isOpen, setIsOpen] = useState(false);
  const [activeIndex, setActiveIndex] = useState(-1);
  const containerRef = useRef<HTMLDivElement>(null);
  const listboxRef = useRef<HTMLDivElement>(null);
  const buttonRef = useRef<HTMLButtonElement>(null);

  const listboxId = useId();
  const selectedOption = options.find(opt => opt.value === value);
  const selectedIndex = options.findIndex(opt => opt.value === value);

  // Close on outside click
  useEffect(() => {
    const handleClickOutside = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setIsOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  // Reset active index when opening
  useEffect(() => {
    if (isOpen) {
      setActiveIndex(selectedIndex >= 0 ? selectedIndex : 0);
    }
  }, [isOpen, selectedIndex]);

  const selectOption = useCallback((index: number) => {
    if (index >= 0 && index < options.length) {
      onChange?.(options[index].value);
      setIsOpen(false);
      buttonRef.current?.focus();
    }
  }, [options, onChange]);

  const handleKeyDown = useCallback((e: React.KeyboardEvent) => {
    if (!isOpen) {
      if (e.key === 'Enter' || e.key === ' ' || e.key === 'ArrowDown') {
        e.preventDefault();
        setIsOpen(true);
      }
      return;
    }

    if (options.length === 0) {
      if (e.key === 'Escape') {
        e.preventDefault();
        setIsOpen(false);
        buttonRef.current?.focus();
      }
      return;
    }

    const maxIndex = options.length - 1;

    switch (e.key) {
      case 'ArrowDown':
        e.preventDefault();
        setActiveIndex(prev => Math.min(prev + 1, maxIndex));
        break;
      case 'ArrowUp':
        e.preventDefault();
        setActiveIndex(prev => Math.max(prev - 1, 0));
        break;
      case 'Home':
        e.preventDefault();
        setActiveIndex(0);
        break;
      case 'End':
        e.preventDefault();
        setActiveIndex(maxIndex);
        break;
      case 'Enter':
      case ' ':
        e.preventDefault();
        selectOption(activeIndex);
        break;
      case 'Escape':
        e.preventDefault();
        setIsOpen(false);
        buttonRef.current?.focus();
        break;
    }
  }, [isOpen, options.length, activeIndex, selectOption]);

  return (
    <div ref={containerRef} className={cn('relative', className)}>
      {/* Trigger Button */}
      <button
        ref={buttonRef}
        type="button"
        onClick={() => !disabled && setIsOpen(!isOpen)}
        onKeyDown={handleKeyDown}
        disabled={disabled}
        aria-haspopup="listbox"
        aria-expanded={isOpen}
        aria-controls={listboxId}
        className={cn(
          'w-full flex items-center gap-3 px-3 py-2.5 rounded-lg border transition-all duration-200',
          'bg-neutral-950/40 border-neutral-800/50 text-neutral-200 backdrop-blur-sm',
          'hover:bg-neutral-900/60 hover:border-neutral-700/60',
          'focus:outline-none focus:ring-2 focus:ring-neutral-700/40 focus:border-neutral-700/60',
          isOpen && 'ring-2 ring-neutral-700/40 border-neutral-700/60 bg-neutral-900/60',
          disabled && 'opacity-50 cursor-not-allowed'
        )}
      >
        {selectedOption?.flag && (
          <span className="text-xl leading-none flex-shrink-0">{selectedOption.flag}</span>
        )}
        {selectedOption?.icon && (
          <span className="flex-shrink-0 text-zinc-400">{selectedOption.icon}</span>
        )}
        <div className="flex-1 text-left min-w-0">
          <p className={cn(
            "text-xs font-medium truncate",
            selectedOption ? "text-neutral-200" : "text-neutral-500"
          )}>
            {selectedOption?.label || placeholder}
          </p>
          {selectedOption?.description && (
            <p className="text-[10px] text-neutral-500 font-medium truncate mt-0.5">
              {selectedOption.description}
            </p>
          )}
        </div>
        <ChevronDown className={cn(
          'w-4 h-4 text-neutral-500 transition-transform duration-200 flex-shrink-0',
          isOpen && 'rotate-180 text-neutral-300'
        )} />
      </button>

      {/* Dropdown Menu */}
      <AnimatePresence>
        {isOpen && (
          <motion.div
            initial={{ opacity: 0, y: 8, scale: 0.95 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 8, scale: 0.95 }}
            transition={{ duration: 0.2, ease: "easeOut" }}
            ref={listboxRef}
            id={listboxId}
            role="listbox"
            tabIndex={-1}
            onKeyDown={handleKeyDown}
            aria-activedescendant={activeIndex >= 0 && options.length > 0 ? `${listboxId}-option-${activeIndex}` : undefined}
            className={cn(
              'absolute z-50 w-full mt-2 rounded-lg border overflow-hidden',
              'bg-neutral-950 border-neutral-800/50 shadow-[0_20px_40px_-15px_rgba(0,0,0,0.5)] backdrop-blur-xl'
            )}
          >
            <div className="max-h-[280px] overflow-y-auto py-1.5 scrollbar-hide">
              {options.map((option, index) => {
                const isSelected = value === option.value;
                const isActive = activeIndex === index;

                return (
                  <button
                    key={option.value}
                    id={`${listboxId}-option-${index}`}
                    type="button"
                    role="option"
                    aria-selected={isSelected}
                    onClick={() => selectOption(index)}
                    onMouseEnter={() => setActiveIndex(index)}
                    className={cn(
                      'w-full flex items-center gap-3 px-3 py-2 text-left transition-all duration-150',
                      isSelected && 'bg-neutral-800/60 text-neutral-100',
                      !isSelected && isActive && 'bg-neutral-900/40 text-neutral-200',
                      !isSelected && !isActive && 'text-neutral-400 hover:text-neutral-200 hover:bg-neutral-900/20'
                    )}
                  >
                    {option.flag && (
                      <span className="text-lg leading-none flex-shrink-0">{option.flag}</span>
                    )}
                    {option.icon && (
                      <span className={cn(
                        "flex-shrink-0",
                        isSelected ? "text-neutral-300" : (isActive ? "text-neutral-400" : "text-neutral-500")
                      )}>
                        {option.icon}
                      </span>
                    )}
                    <div className="flex-1 min-w-0">
                      <p className="text-xs font-medium truncate">{option.label}</p>
                      {option.description && (
                        <p className={cn(
                          "text-[10px] font-medium truncate mt-0.5",
                          isSelected ? "text-neutral-400" : "text-neutral-500"
                        )}>
                          {option.description}
                        </p>
                      )}
                    </div>
                    {isSelected && (
                      <Check className="w-4 h-4 text-neutral-300 flex-shrink-0" />
                    )}
                  </button>
                );
              })}
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
};

