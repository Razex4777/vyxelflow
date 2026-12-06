export type UserType = 'normal' | 'admin';

// ── Owner Hotline: the owner's linked personal messaging channels ──
export interface OwnerChannelPageLink {
  psid: string;
  linked_at: string;
}

export interface OwnerFacebookChannel {
  profile_url?: string | null;
  /** page_id → the owner's personal PSID on that page (verified via pairing code) */
  pages?: Record<string, OwnerChannelPageLink>;
  /** attempts = wrong-guess counter; the webhook cancels pairing at 5 */
  pending_code?: { code: string; page_id: string; expires_at: string; attempts?: number } | null;
}

export interface OwnerChannels {
  facebook?: OwnerFacebookChannel | null;
  // Future channels — shape TBD, kept Json-compatible for supabase-js typing
  instagram?: Record<string, any> | null;
  whatsapp?: Record<string, any> | null;
}

export interface Profile {
  id: string;
  email: string;
  full_name: string | null;
  avatar_url: string | null;
  banner_url: string | null;
  phone: string | null;
  plan_id: string;
  user_type: UserType;
  auto_renew: boolean;
  owner_channels: OwnerChannels | null;
  created_at: string;
  updated_at: string;
}

// Profile with joined plan data (for dashboard queries)
export interface ProfileWithPlan extends Profile {
  plan?: {
    name: string;
    price: number;
    billing_cycle: string;
    max_active_protocols: number | null;
    max_active_tools: number | null;
    max_integrations: number | null;
    benefits: string[] | null;
    monthly_token_limit: number | null;
    agent_skills_limits?: {
      max_custom_skills: number;
      max_custom_skill_size_kb: number;
      max_active_platform_skills: number;
    } | null;
  };
}

export interface ProfileInsert {
  id: string;
  email: string;
  full_name?: string | null;
  avatar_url?: string | null;
  banner_url?: string | null;
  phone?: string | null;
  plan_id?: string;
  user_type?: UserType;
  auto_renew?: boolean;
  created_at?: string;
  updated_at?: string;
}

export interface ProfileUpdate {
  id?: string;
  email?: string;
  full_name?: string | null;
  avatar_url?: string | null;
  banner_url?: string | null;
  phone?: string | null;
  plan_id?: string;
  user_type?: UserType;
  auto_renew?: boolean;
  owner_channels?: OwnerChannels | null;
  created_at?: string;
  updated_at?: string;
}
