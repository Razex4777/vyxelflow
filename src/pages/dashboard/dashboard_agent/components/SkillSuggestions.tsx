import { memo, useState, useEffect, useRef, useCallback, useMemo } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { 
  Sparkles, MessageSquare, ShoppingCart, Calendar, 
  Phone, User, Briefcase, Zap, Target, 
  Headphones, CreditCard, Clock, Search, X
} from 'lucide-react';
import { cn } from '../../../../utils/cn';

interface SkillInfo {
  slug: string;
  name: string;
  description: string;
  category: string;
  icon?: string;
  color?: string;
  source: 'platform' | 'custom';
  isEnabled: boolean;
}

interface SkillSuggestionsProps {
  skills: SkillInfo[];
  filterText: string;
  onSelect: (slug: string) => void;
  onClose: () => void;
}

const ICON_MAP: Record<string, React.FC<{ className?: string }>> = {
  sparkles: Sparkles,
  message: MessageSquare,
  'shopping-cart': ShoppingCart,
  calendar: Calendar,
  phone: Phone,
  user: User,
  briefcase: Briefcase,
  zap: Zap,
  target: Target,
  headphones: Headphones,
  'credit-card': CreditCard,
  clock: Clock,
};

function getIconComponent(iconName: string | undefined) {
  return ICON_MAP[iconName || ''] || Zap;
}

function highlightMatch(text: string, filter: string) {
  if (!filter.trim()) return text;
  
  const lowerText = text.toLowerCase();
  const lowerFilter = filter.toLowerCase();
  const index = lowerText.indexOf(lowerFilter);
  
  if (index === -1) return text;
  
  return (
    <>
      {text.slice(0, index)}
      <span className="text-white font-semibold">{text.slice(index, index + filter.length)}</span>
      {text.slice(index + filter.length)}
    </>
  );
}

export const SkillSuggestions = memo(function SkillSuggestions({
  skills,
  filterText,
  onSelect,
  onClose,
}: SkillSuggestionsProps) {
  const [selectedIndex, setSelectedIndex] = useState(0);
  const listRef = useRef<HTMLDivElement>(null);
  const itemRefs = useRef<Map<number, HTMLDivElement>>(new Map());

  const filteredSkills = useMemo(() => {
    if (!filterText.trim()) {
      return skills.filter(s => s.isEnabled);
    }
    
    const lowerFilter = filterText.toLowerCase();
    return skills.filter(s => 
      s.isEnabled && (
        s.name.toLowerCase().includes(lowerFilter) ||
        s.description.toLowerCase().includes(lowerFilter) ||
        s.category.toLowerCase().includes(lowerFilter)
      )
    );
  }, [skills, filterText]);

  useEffect(() => {
    setSelectedIndex(0);
  }, [filterText]);

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      switch (e.key) {
        case 'ArrowDown':
          e.preventDefault();
          setSelectedIndex(prev => 
            prev < filteredSkills.length - 1 ? prev + 1 : 0
          );
          break;
        case 'ArrowUp':
          e.preventDefault();
          setSelectedIndex(prev => 
            prev > 0 ? prev - 1 : filteredSkills.length - 1
          );
          break;
        case 'Enter':
          e.preventDefault();
          if (filteredSkills[selectedIndex]) {
            onSelect(filteredSkills[selectedIndex].slug);
          }
          break;
        case 'Escape':
          e.preventDefault();
          onClose();
          break;
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [filteredSkills, selectedIndex, onSelect, onClose]);

  useEffect(() => {
    const currentItem = itemRefs.current.get(selectedIndex);
    if (currentItem) {
      currentItem.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
    }
  }, [selectedIndex]);

  const handleSelect = useCallback((slug: string) => {
    onSelect(slug);
  }, [onSelect]);

  const getCategoryBadgeColor = (category: string) => {
    const colors: Record<string, string> = {
      'Communication': 'bg-blue-500/20 text-blue-400 border-blue-500/30',
      'Productivity': 'bg-green-500/20 text-green-400 border-green-500/30',
      'Commerce': 'bg-purple-500/20 text-purple-400 border-purple-500/30',
      'Scheduling': 'bg-orange-500/20 text-orange-400 border-orange-500/30',
      'Customer Service': 'bg-pink-500/20 text-pink-400 border-pink-500/30',
      'Analytics': 'bg-cyan-500/20 text-cyan-400 border-cyan-500/30',
      'General': 'bg-zinc-500/20 text-zinc-400 border-zinc-500/30',
      'Custom': 'bg-amber-500/20 text-amber-400 border-amber-500/30',
    };
    return colors[category] || colors['General'];
  };

  return (
    <motion.div
      initial={{ opacity: 0, scale: 0.95, y: 10 }}
      animate={{ opacity: 1, scale: 1, y: 0 }}
      exit={{ opacity: 0, scale: 0.95, y: 5 }}
      transition={{ type: "spring", stiffness: 400, damping: 25 }}
      className="absolute bottom-full left-0 right-0 mb-2 z-50"
    >
      <div 
        ref={listRef}
        className="bg-[#111113] border border-white/[0.08] rounded-xl shadow-2xl overflow-hidden"
      >
        <div className="px-3 py-2.5 border-b border-white/[0.04] flex items-center justify-between">
          <div className="flex items-center gap-2 text-xs text-zinc-500 font-medium tracking-wide">
            <Search className="w-3.5 h-3.5" />
            <span>
              {filterText ? `Skills matching "${filterText}"` : 'Available Skills'}
            </span>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1 rounded-md hover:bg-white/[0.06] text-zinc-500 hover:text-zinc-300 transition-colors"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>

        <div className="max-h-[280px] overflow-y-auto">
          {filteredSkills.length === 0 ? (
            <div className="px-4 py-8 text-center text-zinc-500 text-sm">
              <div className="flex flex-col items-center gap-2">
                <Search className="w-5 h-5 opacity-40" />
                <p>No skills found</p>
                {filterText && (
                  <p className="text-xs text-zinc-600">
                    Try a different search term
                  </p>
                )}
              </div>
            </div>
          ) : (
            <div className="py-1.5">
              {filteredSkills.map((skill, index) => {
                const IconComponent = getIconComponent(skill.icon);
                const isSelected = index === selectedIndex;
                const badgeColor = getCategoryBadgeColor(skill.category);
                
                return (
                  <div
                    key={skill.slug}
                    ref={(el) => {
                      if (el) itemRefs.current.set(index, el);
                    }}
                    onClick={() => handleSelect(skill.slug)}
                    onMouseEnter={() => setSelectedIndex(index)}
                    className={cn(
                      'group flex items-center gap-3 px-3 py-2.5 mx-1.5 rounded-lg cursor-pointer transition-colors duration-150',
                      isSelected 
                        ? 'bg-zinc-800 text-white' 
                        : 'hover:bg-zinc-800/60 text-zinc-300'
                    )}
                  >
                    <div className={cn(
                      "p-1.5 rounded-md transition-colors",
                      isSelected ? "bg-zinc-700" : "bg-zinc-800/80 group-hover:bg-zinc-700/80"
                    )}>
                      <IconComponent className="w-4 h-4 text-zinc-400" />
                    </div>
                    <div className="flex-1 min-w-0 flex flex-col justify-center">
                      <div className="flex items-center gap-2 mb-0.5 flex-wrap">
                        <span className={cn(
                          'text-sm font-medium truncate',
                          isSelected ? 'text-white' : 'text-zinc-200'
                        )}>
                          {highlightMatch(skill.name, filterText)}
                        </span>
                        <span className="text-[9px] uppercase tracking-wider font-semibold px-1.5 py-0.5 rounded border leading-none bg-zinc-800/50 border-zinc-700 text-zinc-400 shrink-0">
                          {skill.category}
                        </span>
                        <span className="text-[10px] font-mono text-zinc-500 bg-zinc-800/50 px-1.5 py-0.5 rounded ml-auto shrink-0 border border-zinc-700/50 tracking-wide">
                          /{skill.slug}
                        </span>
                      </div>
                      <p className={cn(
                        "text-[11px] truncate leading-none mt-0.5 pt-0.5",
                        isSelected ? "text-zinc-400" : "text-zinc-500"
                      )}>
                        {highlightMatch(skill.description, filterText)}
                      </p>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        <div className="px-3 py-2 border-t border-white/[0.06] flex items-center gap-4 text-[10px] text-zinc-600">
          <span className="flex items-center gap-1">
            <kbd className="px-1.5 py-0.5 rounded bg-white/[0.06] text-zinc-400 font-mono">↑</kbd>
            <kbd className="px-1.5 py-0.5 rounded bg-white/[0.06] text-zinc-400 font-mono">↓</kbd>
            <span>Navigate</span>
          </span>
          <span className="flex items-center gap-1">
            <kbd className="px-1.5 py-0.5 rounded bg-white/[0.06] text-zinc-400 font-mono">↵</kbd>
            <span>Select</span>
          </span>
          <span className="flex items-center gap-1">
            <kbd className="px-1.5 py-0.5 rounded bg-white/[0.06] text-zinc-400 font-mono">esc</kbd>
            <span>Close</span>
          </span>
        </div>
      </div>
    </motion.div>
  );
});
