/**
 * Agent Navigation — AI Agent sidebar nav item definition
 *
 * Centralized here inside dashboard_agent/ so the feature is self-contained.
 * Imported by sidebar/navigation.ts.
 */

import { Sparkles } from 'lucide-react';
import type { NavItem } from '../sidebar/navigation';

export const AGENT_NAV_ITEM: NavItem = {
  name: 'AI Agent',
  icon: Sparkles,
  path: '/dashboard/agent',
  badge: 'New',
};
