export interface FacebookPageLocation {
  city?: string;
  country?: string;
  latitude?: number;
  longitude?: number;
  state?: string;
  street?: string;
  zip?: string;
}

export interface FacebookPage {
  page_id: string;
  page_name: string | null;
  access_token: string;
  created_at: string;
  updated_at: string;
  bot_active: boolean;
  about?: string | null;
  category?: string | null;
  category_list?: { id: string; name: string }[] | null;
  fan_count?: number;
  followers_count?: number;
  talking_about_count?: number;
  were_here_count?: number;
  rating_count?: number;
  overall_star_rating?: number | null;
  picture_url?: string | null;
  cover_url?: string | null;
  website?: string | null;
  phone?: string | null;
  emails?: string[] | null;
  location?: FacebookPageLocation | null;
  hours?: Record<string, string> | null;
  is_verified?: boolean;
  link?: string | null;
  username?: string | null;
}

export interface FBPage {
  id: string;
  name: string;
  access_token: string;
  about?: string;
  category?: string;
  category_list?: { id: string; name: string }[];
  fan_count?: number;
  followers_count?: number;
  talking_about_count?: number;
  were_here_count?: number;
  rating_count?: number;
  overall_star_rating?: number;
  picture?: { data: { url: string } };
  cover?: { source: string };
  website?: string;
  phone?: string;
  emails?: string[];
  location?: Record<string, any>;
  hours?: Record<string, string>;
  is_verified?: boolean;
  link?: string;
  username?: string;
}

export interface IntegrationEntity {
  id: string; // The FB page ID
  name: string;
  platform: 'facebook';
  originalData: FBPage;
}

export interface ConnectedAccount {
  id: string; // page_id
  name: string; // page_name
  platform: 'facebook';
  picture_url: string | null;
  bot_active: boolean;
  category?: string | null;
  about?: string | null;
  followers_count: number;
  secondary_count: number; // fan_count
  secondary_count_label: string; // "likes"
  location_text?: string | null;
  is_verified?: boolean;
  link?: string | null;
  created_at: string;
  access_token?: string;
}

declare global {
  interface Window {
    FB: any;
    fbAsyncInit: () => void;
  }
}
