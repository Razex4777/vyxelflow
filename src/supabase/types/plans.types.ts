export type PlanName = 'Starter' | 'Lite' | 'Lite Annual' | 'Pro' | 'Pro Annual' | 'Business' | 'Business Annual';

export type BillingCycle = 'monthly' | 'annual';

export interface Plan {
  id: string;
  name: PlanName;
  price: number;
  billing_cycle: BillingCycle;
  benefits: string[];
  max_active_protocols: number | null;
  max_active_tools: number | null;
  max_integrations: number | null;       // null = unlimited
  monthly_token_limit: number | null;    // null = unlimited
  is_active: boolean;
  created_at: string;
}

export interface PlanInsert {
  id?: string;
  name: PlanName;
  price: number;
  billing_cycle?: BillingCycle;
  benefits?: string[];
  max_active_protocols?: number | null;
  max_active_tools?: number | null;
  max_integrations?: number | null;
  monthly_token_limit?: number | null;
  is_active?: boolean;
  created_at?: string;
}

export interface PlanUpdate {
  id?: string;
  name?: PlanName;
  price?: number;
  billing_cycle?: BillingCycle;
  benefits?: string[];
  max_active_protocols?: number | null;
  max_active_tools?: number | null;
  max_integrations?: number | null;
  monthly_token_limit?: number | null;
  is_active?: boolean;
  created_at?: string;
}
