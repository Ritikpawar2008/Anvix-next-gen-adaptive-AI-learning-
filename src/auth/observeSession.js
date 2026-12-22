export function isSignedIn(session) {
  return Boolean(session?.user?.id && typeof session.access_token === 'string' && session.access_token.trim());
}

// Subscribe before restoration so a stale getSession result cannot undo a new event.
export function observeSession(client, onChange) {
  let active = true;
  let eventReceived = false;
  const { data: { subscription } } = client.auth.onAuthStateChange((event, session) => {
    if (!active) return;
    eventReceived = true;
    onChange({ event, session, error: '' });
  });
  client.auth.getSession().then(({ data, error }) => {
    if (!active || eventReceived) return;
    onChange({ session: error ? null : data.session, error: error ? 'Your session could not be restored. Please sign in again.' : '' });
  }).catch(() => {
    if (active && !eventReceived) onChange({ session: null, error: 'Unable to restore your session. Check your connection and sign in again.' });
  });
  return () => { active = false; subscription.unsubscribe(); };
}
