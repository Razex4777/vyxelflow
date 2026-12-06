/**
 * Dashboard Layout - Main Entry Point
 * Re-exports modular components from layout/ folder
 */

import { useState, useEffect, useCallback } from 'react';
import Sidebar from './sidebar';
import { AgentChatProvider } from './dashboard_agent/AgentChatContext';
import { UnsavedChangesProvider, useUnsavedChanges, UnsavedChangesBanner } from '../../global';
import { Meteors } from '../../global/components/ui/Meteors';
import {
  NAVBAR_HEIGHT_DESKTOP,
  NAVBAR_HEIGHT_MOBILE,
  CONTENT_GAP,
  CONTENT_GAP_MOBILE,
  SIDEBAR_MIN_WIDTH,
  Navbar,
  MainContent,
  AgentSidebar,
  PricingModal,
  useSidebarDrag,
  useAgentDrag
} from './layout';

const DashboardContent = () => {
  const [isMobileMenuOpen, setIsMobileMenuOpen] = useState(false);
  const [isPricingOpen, setIsPricingOpen] = useState(false);
  const [isDesktop, setIsDesktop] = useState(() => typeof window !== 'undefined' && window.innerWidth >= 1024);

  // Sidebar drag state
  const {
    sidebarWidth,
    isSidebarDragging,
    isCollapsed,
    mode,
    setMode,
    handleSidebarDragStart,
    toggleCollapse
  } = useSidebarDrag();

  // Agent drag state
  const {
    isAgentOpen,
    agentWidth,
    isAgentDragging,
    handleAgentDragStart,
    toggleAgent,
    closeAgent
  } = useAgentDrag();

  // Unsaved changes
  const { isDirty, isWarning, isSaving, onSave, onReset, clearWarning } = useUnsavedChanges();

  // Auto-clear the warning state ~600ms after it fires. The banner runs
  // its own framer-motion shake keyed on `isWarning`, so we just need
  // to flip the flag back so the next nav attempt re-fires it.
  useEffect(() => {
    if (!isWarning) return;
    const t = setTimeout(() => clearWarning(), 600);
    return () => clearTimeout(t);
  }, [isWarning, clearWarning]);

  const handleSave = useCallback(async () => {
    if (!onSave) return;
    try {
      await onSave();
    } catch (err) {
      console.error('[DashboardLayout] Save failed:', err);
    }
  }, [onSave]);

  const handleReset = useCallback(() => {
    if (onReset) onReset();
  }, [onReset]);

  useEffect(() => {
    const mql = window.matchMedia('(min-width: 1024px)');
    const handler = (e: MediaQueryListEvent) => setIsDesktop(e.matches);
    setIsDesktop(mql.matches);
    mql.addEventListener('change', handler);
    return () => mql.removeEventListener('change', handler);
  }, []);

  // Derived values
  const navbarHeight = isDesktop ? NAVBAR_HEIGHT_DESKTOP : NAVBAR_HEIGHT_MOBILE;
  const gap = isDesktop ? CONTENT_GAP : CONTENT_GAP_MOBILE;
  const currentSidebarWidth = isDesktop ? (mode === 'hover' ? 0 : (isCollapsed ? SIDEBAR_MIN_WIDTH : sidebarWidth)) : 0;
  const currentAgentWidth = isDesktop && isAgentOpen ? agentWidth : 0;

  return (
    <div
      className="h-[100dvh] w-full overflow-hidden font-sans text-zinc-100 relative"
    >
      {/* ── Immersive Dark Background ── */}
      <div
        className="fixed inset-0 -z-10 bg-[#050508]"
        style={{
          backgroundImage: `
            radial-gradient(circle at 15% 50%, rgba(197, 240, 74, 0.03), transparent 25%),
            radial-gradient(circle at 85% 30%, rgba(29, 30, 38, 0.4), transparent 30%)
          `
        }}
      >
        <Meteors number={15} />
      </div>

      {/* Navbar */}
      <Navbar
        navbarHeight={navbarHeight}
        isDesktop={isDesktop}
        isCollapsed={isCollapsed}
        mode={mode}
        isAgentOpen={isAgentOpen}
        onMobileMenuOpen={() => setIsMobileMenuOpen(true)}
        onToggleCollapse={toggleCollapse}
        onToggleAgent={toggleAgent}
      />

      {/* Mobile menu backdrop */}
      {!isDesktop && isMobileMenuOpen && (
        <button
          type="button"
          aria-label="Close menu"
          onClick={() => setIsMobileMenuOpen(false)}
          className="fixed inset-0 z-40 bg-black/80"
        />
      )}

      {/* Sidebar */}
      <Sidebar
        isMobileMenuOpen={isMobileMenuOpen}
        setIsMobileMenuOpen={setIsMobileMenuOpen}
        onUpgradeClick={() => setIsPricingOpen(true)}
        width={sidebarWidth}
        isCollapsed={isCollapsed}
        mode={mode}
        setMode={setMode}
        onToggleCollapse={toggleCollapse}
        onDragStart={handleSidebarDragStart}
        isDragging={isSidebarDragging}
        topOffset={isDesktop ? navbarHeight + gap : 0}
        bottomOffset={isDesktop ? gap : 0}
      />

      {/* Main Content */}
      <MainContent
        navbarHeight={navbarHeight}
        currentSidebarWidth={currentSidebarWidth}
        currentAgentWidth={currentAgentWidth}
        isAgentOpen={isAgentOpen}
        isDesktop={isDesktop}
        isSidebarDragging={isSidebarDragging}
        isAgentDragging={isAgentDragging}
      />

      {/* Agent Sidebar */}
      <AgentSidebar
        isDesktop={isDesktop}
        isAgentOpen={isAgentOpen}
        agentWidth={agentWidth}
        navbarHeight={navbarHeight}
        isAgentDragging={isAgentDragging}
        onAgentDragStart={handleAgentDragStart}
        onClose={closeAgent}
      />

      {/* Pricing Modal */}
      <PricingModal
        isOpen={isPricingOpen}
        onClose={() => setIsPricingOpen(false)}
      />

      {/* Unsaved Changes Banner */}
      <UnsavedChangesBanner
        isOpen={isDirty}
        onSave={handleSave}
        onReset={handleReset}
        isSaving={isSaving}
        isWarning={isWarning}
        sidebarOffset={`${currentSidebarWidth}px`}
      />
    </div>
  );
};

const DashboardLayout = () => (
  <UnsavedChangesProvider>
    {/* One shared agent-chat instance for the whole dashboard, so an in-flight
        turn survives switching between the fullscreen agent and the dock. */}
    <AgentChatProvider>
      <DashboardContent />
    </AgentChatProvider>
  </UnsavedChangesProvider>
);

export default DashboardLayout;
