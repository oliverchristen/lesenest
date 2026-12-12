/// <reference types="vite/client" />

interface ImportMetaEnv {
  /** Project URL, e.g. https://abcd.supabase.co. Leave empty to run without accounts. */
  readonly VITE_SUPABASE_URL?: string
  /** Publishable (public) key of the project; safe to ship to the browser. */
  readonly VITE_SUPABASE_PUBLISHABLE_KEY?: string
}
