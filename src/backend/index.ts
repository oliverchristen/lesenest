import type { Backend } from './types'

const url = import.meta.env.VITE_SUPABASE_URL
const key = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY

/** Without server settings the app runs on its own and keeps the library in the browser. */
export const backendConfigured = Boolean(url && key)

let backend: Promise<Backend> | null = null

export function loadBackend(): Promise<Backend> | null {
  if (!url || !key) return null
  backend ??= import('./supabase').then(({ createSupabaseBackend }) => createSupabaseBackend(url, key))
  return backend
}

export type { Account, Backend } from './types'
