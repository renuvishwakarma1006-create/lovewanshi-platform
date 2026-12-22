import { createClient } from '@supabase/supabase-js';

/**
 * Supabase connection. The publishable key is designed to ship in browser code:
 * row-level security in the database decides what each visitor can read or write.
 * Override both with VITE_SUPABASE_URL / VITE_SUPABASE_PUBLISHABLE_KEY.
 */
/** The address the page was opened with, captured before Supabase tidies OAuth / email-link details out of it. */
export const initialAuthUrl = typeof window === 'undefined'
  ? { search: '', hash: '', path: '' }
  : { search: window.location.search, hash: window.location.hash, path: window.location.pathname };

export const SUPABASE_URL = import.meta.env.VITE_SUPABASE_URL || 'https://hmvigwwbphxphrhbyjxn.supabase.co';
const url = import.meta.env.VITE_SUPABASE_URL || 'https://hmvigwwbphxphrhbyjxn.supabase.co';
const key = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY || 'sb_publishable_A9CzMEGrafFX8fnUwbtlXA_xj1Q1z9W';
export const SUPABASE_KEY = key;

/**
 * "Keep me signed in": when switched off, the session lives in sessionStorage and
 * ends when the browser tab is closed; otherwise it stays in localStorage.
 */
const REMEMBER_KEY = 'lw.auth.remember';
export const setRememberSession = (remember: boolean) => { try { localStorage.setItem(REMEMBER_KEY, remember ? '1' : '0'); } catch { /* storage blocked */ } };
export const rememberSession = () => { try { return localStorage.getItem(REMEMBER_KEY) !== '0'; } catch { return true; } };
const authStorage = {
  getItem: (k: string) => { try { return localStorage.getItem(k) ?? sessionStorage.getItem(k); } catch { return null; } },
  setItem: (k: string, v: string) => {
    try {
      if (rememberSession()) { localStorage.setItem(k, v); sessionStorage.removeItem(k); }
      else { sessionStorage.setItem(k, v); localStorage.removeItem(k); }
    } catch { /* storage blocked */ }
  },
  removeItem: (k: string) => { try { localStorage.removeItem(k); sessionStorage.removeItem(k); } catch { /* storage blocked */ } },
};

export const supabase = createClient(url, key, {
  auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: true, storageKey: 'lw.auth', storage: authStorage },
});
