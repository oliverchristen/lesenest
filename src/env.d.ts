/// <reference types="vite/client" />

/** The commit this build comes from, or 'dev' (see vite.config.ts). */
declare const __BUILD__: string

interface ImportMetaEnv {
  /** Project URL, e.g. https://abcd.supabase.co. Leave empty to run without accounts. */
  readonly VITE_SUPABASE_URL?: string
  /** Publishable (public) key of the project; safe to ship to the browser. */
  readonly VITE_SUPABASE_PUBLISHABLE_KEY?: string
  /** Public VAPID key for push messages about new volumes. Leave empty to build without push. */
  readonly VITE_VAPID_PUBLIC_KEY?: string
}
