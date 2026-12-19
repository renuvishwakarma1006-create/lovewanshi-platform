import { createClient } from '@supabase/supabase-js';

/**
 * Supabase connection. The publishable key is designed to ship in browser code:
 * row-level security in the database decides what each visitor can read or write.
 * Override both with VITE_SUPABASE_URL / VITE_SUPABASE_PUBLISHABLE_KEY.
 */
const url = import.meta.env.VITE_SUPABASE_URL || 'https://hmvigwwbphxphrhbyjxn.supabase.co';
const key = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY || 'sb_publishable_A9CzMEGrafFX8fnUwbtlXA_xj1Q1z9W';

export const supabase = createClient(url, key, {
  auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: true, storageKey: 'lw.auth' },
});
