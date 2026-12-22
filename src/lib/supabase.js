import { createClient } from '@supabase/supabase-js';
import { validateConfig } from '../auth/validation.js';

const supabaseUrl = import.meta.env.VITE_SUPABASE_URL?.trim();
const supabaseAnonKey = import.meta.env.VITE_SUPABASE_ANON_KEY?.trim();

// A provider may redirect to the configured site root instead of a deep link.
const callbackType = new URLSearchParams(location.hash.slice(1)).get('type');
if (callbackType === 'recovery' && location.hash.includes('access_token=')) {
  history.replaceState(null, '', '/reset-password' + location.hash);
}
const emailChanged = callbackType === 'email_change';
if (emailChanged) history.replaceState(null, '', '/profile');

export const configurationError = validateConfig(supabaseUrl, supabaseAnonKey);
export const isSupabaseConfigured = !configurationError;

export const supabase = isSupabaseConfigured
  ? createClient(supabaseUrl, supabaseAnonKey, {
      auth: {
        persistSession: true,
        autoRefreshToken: true,
        detectSessionInUrl: location.pathname === '/reset-password' && callbackType === 'recovery',
      },
    })
  : null;

if (supabase && emailChanged) {
  // Refresh this browser's own identity. Never adopt a session from an email-change URL.
  supabase.auth
    .getSession()
    .then(({ data }) => {
      if (data.session) return supabase.auth.refreshSession();
    })
    .catch(() => {});
}
