import { useEffect, useRef, useState, useCallback } from 'react';
import { supabase, configurationError } from '../lib/supabase';
import { AuthContext } from './AuthContext';
import { createAuthService } from './service';
import { isSignedIn, observeSession } from './observeSession';

const service = createAuthService(supabase, configurationError);
export default function AuthProvider({ children }) {
  const [session, setSession] = useState(null);
  const active = useRef(null);
  const [loading, setLoading] = useState(Boolean(supabase));
  const [sessionError, setSessionError] = useState('');
  const [recovery, setRecovery] = useState(false);
  useEffect(() => {
    if (!supabase) return;
    return observeSession(supabase, ({ session: nextSession, error, event }) => {
      if (event==='PASSWORD_RECOVERY') setRecovery(true);
      if (!nextSession || event==='USER_UPDATED') setRecovery(false);
      active.current = isSignedIn(nextSession) ? nextSession : null;
      setSession(active.current);
      setLoading(false);
      setSessionError(error);
    });
  }, []);
  const userId = session?.user.id;
  const accessToken = useCallback(async (rejectedToken) => {
    const current = active.current;
    if (!current || current.user.id !== userId) throw Error('Session changed. Please sign in again.');
    if (current.access_token !== rejectedToken) return current.access_token;
    // Only refresh on a real 401. Supabase publishes TOKEN_REFRESHED to the
    // same observer that drives the guard, Dashboard and sidebar.
    const { data, error } = await supabase.auth.refreshSession();
    if (error?.name === 'AuthRetryableFetchError') {
      throw Error('Could not reconnect to Supabase. Check your connection and retry.');
    }
    if (error || !isSignedIn(data.session) || data.session.user.id !== userId ||
        active.current?.user.id !== userId) {
      throw Error('Your session has expired. Please sign in again.');
    }
    return data.session.access_token;
  }, [userId]);
  return <AuthContext.Provider value={{ session, recovery, accessToken, loading, sessionError, configurationError, ...service }}>{children}</AuthContext.Provider>;
}
