import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import { APP_CONFIG, IS_SUPABASE_CONFIGURED } from './config';

let client: SupabaseClient | null = null;

if (IS_SUPABASE_CONFIGURED) {
  client = createClient(APP_CONFIG.supabaseUrl, APP_CONFIG.supabaseAnonKey, {
    auth: {
      persistSession: true,
      autoRefreshToken: true,
      detectSessionInUrl: true,
    },
  });
}

export const supabase = client;
