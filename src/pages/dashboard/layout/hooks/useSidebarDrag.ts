/**
 * Sidebar Drag Hook
 * Performance: rAF-throttled mousemove, CSS class for cursor/userSelect
 */

import { useState, useCallback, useEffect, useRef } from 'react';
import {
  SIDEBAR_MIN_WIDTH,
  SIDEBAR_MAX_WIDTH,
  SIDEBAR_DEFAULT_WIDTH,
  SIDEBAR_SNAP_THRESHOLD
} from '../constants';

export type SidebarMode = 'expanded' | 'collapsed' | 'hover';

export const useSidebarDrag = () => {
  const [sidebarWidth, setSidebarWidth] = useState(SIDEBAR_DEFAULT_WIDTH);
  const [isSidebarDragging, setIsSidebarDragging] = useState(false);
  const [mode, setMode] = useState<SidebarMode>(() => {
    if (typeof window !== 'undefined') {
      const savedMode = localStorage.getItem('vyxel_sidebar_mode');
      if (savedMode === 'expanded' || savedMode === 'collapsed' || savedMode === 'hover') {
        return savedMode;
      }
    }
    return 'expanded';
  });

  
  // Use ref to track current width for event handlers to avoid stale closures
  const sidebarWidthRef = useRef(sidebarWidth);
  const rafRef = useRef(0);
  
  // Keep ref in sync with state
  useEffect(() => {
    sidebarWidthRef.current = sidebarWidth;
  }, [sidebarWidth]);

  useEffect(() => {
    if (typeof window !== 'undefined') {
      localStorage.setItem('vyxel_sidebar_mode', mode);
    }
  }, [mode]);

  const isCollapsed = mode === 'collapsed' || (mode === 'expanded' && sidebarWidth <= SIDEBAR_SNAP_THRESHOLD);

  const toggleCollapse = useCallback(() => {
    setMode(prev => {
      if (prev === 'expanded') return 'collapsed';
      if (prev === 'collapsed') return 'hover';
      return 'expanded';
    });
    setSidebarWidth(prev => prev <= SIDEBAR_SNAP_THRESHOLD ? SIDEBAR_DEFAULT_WIDTH : prev);
  }, []);

  const handleSidebarDragStart = useCallback(() => {
    setIsSidebarDragging(true);
    document.body.classList.add('is-dragging');
  }, []);

  const handleSidebarDragEnd = useCallback(() => {
    setIsSidebarDragging(false);
    document.body.classList.remove('is-dragging');
    cancelAnimationFrame(rafRef.current);

    // Use ref to get current width, avoiding stale closure
    if (sidebarWidthRef.current < SIDEBAR_SNAP_THRESHOLD) {
      setSidebarWidth(SIDEBAR_MIN_WIDTH);
      setMode('collapsed');
    } else {
      setMode('expanded');
    }
  }, []); // No dependencies - uses ref for sidebarWidth

  // Global mouse event listeners — rAF-throttled
  useEffect(() => {
    if (isSidebarDragging) {
      const handleMouseMove = (e: MouseEvent) => {
        cancelAnimationFrame(rafRef.current);
        rafRef.current = requestAnimationFrame(() => {
          const newWidth = Math.max(SIDEBAR_MIN_WIDTH, Math.min(SIDEBAR_MAX_WIDTH, e.clientX));
          setSidebarWidth(newWidth);
        });
      };
      const handleMouseUp = () => handleSidebarDragEnd();

      window.addEventListener('mousemove', handleMouseMove);
      window.addEventListener('mouseup', handleMouseUp);
      return () => {
        cancelAnimationFrame(rafRef.current);
        window.removeEventListener('mousemove', handleMouseMove);
        window.removeEventListener('mouseup', handleMouseUp);
        document.body.classList.remove('is-dragging');
      };
    }
  }, [isSidebarDragging, handleSidebarDragEnd]);

  return {
    sidebarWidth,
    isSidebarDragging,
    isCollapsed,
    mode,
    setMode,
    handleSidebarDragStart,
    toggleCollapse
  };
};
