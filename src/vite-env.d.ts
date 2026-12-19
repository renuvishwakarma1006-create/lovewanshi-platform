/// <reference types="vite/client" />

interface ImportMetaEnv {
  readonly VITE_SUPABASE_URL?: string;
  readonly VITE_SUPABASE_PUBLISHABLE_KEY?: string;
  /** 'live' (default) or 'demo' to force the sample-data mode */
  readonly VITE_DATA_MODE?: string;
}
interface ImportMeta { readonly env: ImportMetaEnv }
