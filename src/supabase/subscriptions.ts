import { supabase } from './core';
import type { Subscription } from './types';

export const subscriptionsService = {
  /**
   * Get current user's active subscription
   */
  async getActiveSubscription(): Promise<Subscription | null> {
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) return null;

    const { data, error } = await supabase
      .from('subscriptions')
      .select('*')
      .eq('user_id', user.id)
      .eq('status', 'active')
      .order('created_at', { ascending: false })
      .limit(1)
      .single();

    if (error && error.code !== 'PGRST116') throw error; // Ignore "no rows" error
    return data;
  },

  /**
   * Get subscription with plan details
   */
  async getSubscriptionWithPlan() {
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) return null;

    const { data, error } = await supabase
      .from('subscriptions')
      .select(`
        *,
        plan:plans(*)
      `)
      .eq('user_id', user.id)
      .eq('status', 'active')
      .order('created_at', { ascending: false })
      .limit(1)
      .single();

    if (error && error.code !== 'PGRST116') throw error;
    return data;
  },

  /**
   * Get all subscriptions for current user (history)
   */
  async getSubscriptionHistory(): Promise<Subscription[]> {
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) return [];

    const { data, error } = await supabase
      .from('subscriptions')
      .select(`
        *,
        plan:plans(name, price)
      `)
      .eq('user_id', user.id)
      .order('created_at', { ascending: false });

    if (error) throw error;
    return data;
  },

  /**
   * Check if user has an active subscription
   */
  async hasActiveSubscription(): Promise<boolean> {
    const subscription = await this.getActiveSubscription();
    return !!subscription;
  },

  /**
   * Get remaining days of subscription
   */
  async getRemainingDays(): Promise<number | null> {
    const subscription = await this.getActiveSubscription();
    if (!subscription?.expires_at) return null; // Starter plan never expires

    const expiresAt = new Date(subscription.expires_at);
    const now = new Date();
    const diffTime = expiresAt.getTime() - now.getTime();
    const diffDays = Math.ceil(diffTime / (1000 * 60 * 60 * 24));

    return diffDays > 0 ? diffDays : 0;
  },
};
