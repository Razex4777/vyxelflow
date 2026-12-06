export type SubscriptionStatus = 'active' | 'canceled' | 'expired';

export interface Subscription {
  id: string;
  user_id: string;
  plan_id: string;
  status: SubscriptionStatus;
  started_at: string;
  expires_at: string | null;
  auto_renew: boolean;
  created_at: string;
}

export interface SubscriptionInsert {
  id?: string;
  user_id: string;
  plan_id: string;
  status?: SubscriptionStatus;
  started_at?: string;
  expires_at?: string | null;
  auto_renew?: boolean;
  created_at?: string;
}

export interface SubscriptionUpdate {
  id?: string;
  user_id?: string;
  plan_id?: string;
  status?: SubscriptionStatus;
  started_at?: string;
  expires_at?: string | null;
  auto_renew?: boolean;
  created_at?: string;
}
