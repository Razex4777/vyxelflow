import { supabase } from './core';
import type { Plan, PlanName } from './types';

export const plansService = {
  /**
   * Get all active plans
   */
  async getPlans(): Promise<Plan[]> {
    const { data, error } = await supabase
      .from('plans')
      .select('*')
      .eq('is_active', true)
      .order('price', { ascending: true });

    if (error) throw error;
    return data;
  },

  /**
   * Get a specific plan by name
   */
  async getPlanByName(name: PlanName): Promise<Plan | null> {
    const { data, error } = await supabase
      .from('plans')
      .select('*')
      .eq('name', name)
      .single();

    if (error) throw error;
    return data;
  },

  /**
   * Get a specific plan by ID
   */
  async getPlanById(id: string): Promise<Plan | null> {
    const { data, error } = await supabase
      .from('plans')
      .select('*')
      .eq('id', id)
      .single();

    if (error) throw error;
    return data;
  },

  /**
   * Get the Starter (free) plan
   */
  async getStarterPlan(): Promise<Plan | null> {
    return this.getPlanByName('Starter');
  },
};
