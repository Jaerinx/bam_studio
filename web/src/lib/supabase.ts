import { createClient } from '@supabase/supabase-js'

const url = import.meta.env.VITE_SUPABASE_URL
const key = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY

export const isSupabaseConfigured = Boolean(url && key)

export const supabase = createClient(url || 'https://placeholder.supabase.co', key || 'public-placeholder', {
  auth: {
    persistSession: true,
    autoRefreshToken: true,
    detectSessionInUrl: true,
    flowType: 'pkce',
  },
})

export function oauthRedirectTo() {
  return `${window.location.origin}${window.location.pathname}`
}

export function functionsUrl() {
  return import.meta.env.VITE_FUNCTIONS_URL || `${url}/functions/v1`
}
