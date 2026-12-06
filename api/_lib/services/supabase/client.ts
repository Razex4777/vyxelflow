/**
 * Supabase Client Singleton
 */

import { createClient, SupabaseClient } from '@supabase/supabase-js';

let supabase: SupabaseClient | null = null;

export function getSupabaseClient(): SupabaseClient {
  if (!supabase) {
    const url = process.env.VITE_SUPABASE_URL || process.env.SUPABASE_URL;
    const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
    if (!url || !serviceKey) throw new Error('Missing Supabase credentials');
    supabase = createClient(url, serviceKey, {
      auth: { persistSession: false },
      global: {
        fetch: (url: RequestInfo | URL, options: RequestInit = {}) => {
          const timeout = 30000; // 30 second timeout
          const controller = new AbortController();
          const timeoutId = setTimeout(() => controller.abort(), timeout);
          
          let signal: AbortSignal;
          const userSignal = options.signal as AbortSignal | undefined;
          if (userSignal) {
            // Compose both signals - abort if either fires
            if (typeof AbortSignal.any === 'function') {
              signal = AbortSignal.any([userSignal, controller.signal]);
            } else {
              // Fallback for environments without AbortSignal.any
              // Check if userSignal is already aborted BEFORE adding listeners
              if (userSignal.aborted) {
                controller.abort();
                signal = controller.signal;
              } else {
                // Forward propagation: if user cancels, cancel our timeout
                userSignal.addEventListener('abort', () => controller.abort());
                signal = controller.signal;
              }
            }
          } else {
            signal = controller.signal;
          }
           
          return fetch(url, {
            ...options,
            signal
          }).finally(() => clearTimeout(timeoutId));
        }
      }
    });
  }
  return supabase;
}
