/**
 * SidebarNavigation — Renders the core/studio navigation tree
 *
 * Handles parent items, child items, grandchild items,
 * expand/collapse state, active detection, and disabled items.
 */

import { motion, AnimatePresence } from 'framer-motion';
import { ChevronDown } from 'lucide-react';
import { useLocation } from 'react-router-dom';
import { cn } from '../../../utils/cn';
import { NAVIGATION, PROTOCOLS_NAVIGATION, STUDIO_NAVIGATION } from './navigation';
import { DirectorNavBadge } from './DirectorNavBadge';
import { SidebarTooltip } from './SidebarTooltip';
import type { AppMode } from './ModeSwitcher';

interface SidebarNavigationProps {
  appMode: AppMode;
  isCollapsed: boolean;
  expandedItems: string[];
  toggleExpand: (path: string) => void;
  onToggleCollapse: () => void;
  safeNavigate: (path: string) => void;
  timeoutRef: React.MutableRefObject<NodeJS.Timeout | null>;
}

export function SidebarNavigation({
  appMode,
  isCollapsed,
  expandedItems,
  toggleExpand,
  onToggleCollapse,
  safeNavigate,
  timeoutRef,
}: SidebarNavigationProps) {
  const location = useLocation();

  return (
    <AnimatePresence mode="wait">
      <motion.div
        key={appMode}
        initial={{ opacity: 0, x: -10 }}
        animate={{ opacity: 1, x: 0 }}
        exit={{ opacity: 0, x: 10 }}
        transition={{ duration: 0.2 }}
        className="space-y-6"
      >
        {(appMode === 'core' ? NAVIGATION : appMode === 'protocols' ? PROTOCOLS_NAVIGATION : STUDIO_NAVIGATION).map((group) => (
          <div key={group.group} className="relative">
            {!isCollapsed && (
              <h3 className="text-[10px] font-bold uppercase tracking-widest mb-3 mt-4 px-2 text-white/40">
                {group.group}
              </h3>
            )}
            <div className="space-y-1">
              {group.items.map((item) => {
                const isParentActive = (item.end || item.path === '/dashboard')
                  ? location.pathname === item.path
                  : location.pathname.startsWith(item.path);
                const hasChildren = item.children && item.children.length > 0;
                const isExpanded = expandedItems.includes(item.path);

                return (
                  <div key={item.path} className="space-y-1">
                    {/* Parent Item */}
                    <button type="button" aria-expanded={hasChildren ? isExpanded : undefined}
                      onClick={(e) => {
                        if (hasChildren) {
                          e.preventDefault();
                          if (isCollapsed) {
                            onToggleCollapse();
                            if (timeoutRef.current) clearTimeout(timeoutRef.current);
                            timeoutRef.current = setTimeout(() => {
                              toggleExpand(item.path);
                              timeoutRef.current = null;
                            }, 150);
                          } else {
                            if (timeoutRef.current) clearTimeout(timeoutRef.current);
                            toggleExpand(item.path);
                          }
                        } else {
                          safeNavigate(item.path);
                        }
                      }}
                      className={cn(
                        "w-full appearance-none bg-transparent text-left flex items-center rounded-xl group relative select-none",
                        "transition-all duration-300 border",
                        isCollapsed ? "justify-center p-2.5 mx-1" : "justify-between px-3 py-2.5",
                        !hasChildren && isParentActive
                          ? "bg-white/[0.08] border-white/[0.05] text-white shadow-sm"
                          : "text-neutral-400 hover:text-white hover:bg-white/[0.04] border-transparent",
                        hasChildren && isParentActive && !isExpanded && "text-white bg-white/[0.02] border-white/[0.02]"
                      )}
                      style={{ cursor: 'pointer' }}
                    >
                      {isCollapsed && (
                        <SidebarTooltip>
                          {item.name}
                        </SidebarTooltip>
                      )}
                      <div className={cn("flex items-center relative z-10", isCollapsed ? "" : "gap-3.5")}>
                        <div className="relative">
                          <item.icon className={cn(
                            "w-[18px] h-[18px] transition-all duration-300 ease-out",
                            (isParentActive || (hasChildren && isExpanded)) ? "text-white drop-shadow-[0_0_8px_rgba(255,255,255,0.3)]" : "text-neutral-400"
                          )} />
                        </div>
                        {!isCollapsed && (
                          <span className={cn(
                            "text-[13px] transition-all duration-300",
                            (hasChildren && isExpanded) || (isParentActive && !hasChildren) ? "font-semibold tracking-wide" : "font-medium"
                          )}>
                            {item.name}
                          </span>
                        )}
                      </div>

                      {!isCollapsed && (
                        <div className="flex items-center gap-2">
                          {/* Director live status badge on AI Agent item */}
                          {item.path === '/dashboard/agent' && <DirectorNavBadge />}
                          {item.badge && (
                            <span className={cn(
                              "text-[9px] font-bold px-1.5 py-0.5 rounded shadow-sm",
                              (isParentActive && !hasChildren)
                                ? "bg-white/20 text-white"
                                : "bg-emerald-500/10 text-emerald-400"
                            )}>
                              {item.badge}
                            </span>
                          )}
                          {hasChildren && (
                            <ChevronDown className={cn(
                              "w-4 h-4 transition-transform duration-500 ease-out text-white/50",
                              isExpanded ? "-rotate-180" : "rotate-0"
                            )} />
                          )}
                        </div>
                      )}
                    </button>

                    {/* Children Items (supports 2-level nesting + disabled) */}
                    {!isCollapsed && hasChildren && (
                      <motion.div
                        initial={false}
                        animate={{ 
                          height: isExpanded ? "auto" : 0,
                          opacity: isExpanded ? 1 : 0,
                          marginTop: isExpanded ? 4 : 0
                        }}
                        transition={{ duration: 0.3, ease: [0.25, 1, 0.5, 1] }}
                        className="overflow-hidden"
                      >
                        <div className="pl-4 pb-1">
                          <div className="space-y-0.5 border-l border-dashed ml-2.5 pl-2 border-white/20">
                            {item.children?.map(child => (
                              <ChildNavItem
                                key={child.path}
                                child={child}
                                expandedItems={expandedItems}
                                toggleExpand={toggleExpand}
                                safeNavigate={safeNavigate}
                                locationPathname={location.pathname}
                              />
                            ))}
                          </div>
                        </div>
                      </motion.div>
                    )}
                  </div>
                );
              })}
            </div>
          </div>
        ))}
      </motion.div>
    </AnimatePresence>
  );
}

// ─── Child Nav Item (extracted to reduce nesting) ───

interface ChildNavItemProps {
  child: any;
  expandedItems: string[];
  toggleExpand: (path: string) => void;
  safeNavigate: (path: string) => void;
  locationPathname: string;
}

function ChildNavItem({ child, expandedItems, toggleExpand, safeNavigate, locationPathname }: ChildNavItemProps) {
  const hasGrandchildren = child.children && child.children.length > 0;
  const isChildExpanded = expandedItems.includes(child.path);
  const isChildActive = hasGrandchildren
    ? locationPathname.startsWith(child.path)
    : locationPathname === child.path;
  const isDisabled = child.disabled === true;

  return (
    <div className="space-y-0.5">
      <button
        onClick={() => {
          if (isDisabled) return;
          if (hasGrandchildren) {
            toggleExpand(child.path);
          } else {
            safeNavigate(child.path);
          }
        }}
        aria-expanded={hasGrandchildren ? isChildExpanded : undefined}
        className={cn(
          "w-full flex items-center gap-3 px-3 py-2 rounded-lg text-[13px] font-medium text-left",
          "transition-colors duration-200 border",
          isDisabled && "opacity-40 pointer-events-none",
          !isDisabled && isChildActive
            ? "bg-white/[0.06] text-white border-white/[0.05] shadow-sm"
            : !isDisabled && "text-neutral-400 hover:text-white hover:bg-white/[0.04] border-transparent"
        )}
        style={{ cursor: isDisabled ? 'default' : 'pointer' }}
      >
        {child.icon ? <child.icon className="w-3.5 h-3.5" /> : <div className="w-1.5 h-1.5 rounded-full bg-current opacity-60" />}
        <span className="flex-1">{child.name}</span>
        {isDisabled && (
          <span className="text-[8px] font-bold uppercase tracking-widest px-1.5 py-0.5 rounded bg-white/5 text-white/30 border border-white/5">
            Soon
          </span>
        )}
        {!isDisabled && hasGrandchildren && (
          <ChevronDown className={cn(
            "w-3.5 h-3.5 transition-transform duration-300 ease-out text-white/40",
            isChildExpanded ? "-rotate-180" : "rotate-0"
          )} />
        )}
      </button>

      {/* Grandchildren (level 3) */}
      {!isDisabled && hasGrandchildren && (
        <motion.div
          initial={false}
          animate={{ 
            height: isChildExpanded ? "auto" : 0,
            opacity: isChildExpanded ? 1 : 0,
            marginTop: isChildExpanded ? 2 : 0
          }}
          transition={{ duration: 0.3, ease: [0.25, 1, 0.5, 1] }}
          className="overflow-hidden"
        >
          <div className="pl-3 pb-0.5">
            <div className="space-y-0.5 border-l border-dotted ml-2 pl-2 border-white/15">
              {child.children?.map((grandchild: any) => {
                const isGrandActive = locationPathname === grandchild.path;
                return (
                  <button
                    key={grandchild.path}
                    onClick={() => safeNavigate(grandchild.path)}
                    className={cn(
                      "w-full flex items-center gap-2.5 px-2.5 py-1.5 rounded-md text-[12px] font-medium text-left border",
                      "transition-colors duration-200",
                      isGrandActive
                        ? "bg-white/10 text-white border-white/[0.05]"
                        : "text-white/50 hover:text-white hover:bg-white/[0.04] border-transparent"
                    )}
                    style={{ cursor: 'pointer' }}
                  >
                    {grandchild.icon ? <grandchild.icon className="w-3 h-3" /> : <div className="w-1 h-1 rounded-full bg-current opacity-50" />}
                    <span>{grandchild.name}</span>
                  </button>
                );
              })}
            </div>
          </div>
        </motion.div>
      )}
    </div>
  );
}
