import type { LucideIcon } from 'lucide-react';

export type SearchCategory =
  | 'navigation'
  | 'skills'
  | 'protocols'
  | 'studio'
  | 'tools'
  | 'settings'
  | 'insights'
  | 'gateway';

export interface SearchItem {
  id: string;
  title: string;
  description?: string;
  category: SearchCategory;
  icon: LucideIcon;
  path: string;
  badge?: string;
  disabled?: boolean;
  keywords?: string[];
}

export interface SearchGroup {
  category: SearchCategory;
  label: string;
  items: SearchItem[];
}
