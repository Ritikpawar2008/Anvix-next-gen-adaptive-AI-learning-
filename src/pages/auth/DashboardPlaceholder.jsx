import { useState } from 'react';
import { Link } from 'react-router';
import { useAuth } from '../../auth/AuthContext';
import { authErrorMessage } from '../../auth/validation';
import AnvixLogo from '../../components/AnvixLogo';
import './auth.css';
export default function DashboardPlaceholder() {
  const { session, signOut } = useAuth();
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  async function logout() {
    setBusy(true); setError('');
    try { await signOut(); } catch (err) { setError(authErrorMessage(err)); } finally { setBusy(false); }
  }
  return <main className="auth-placeholder"><AnvixLogo variant="dark" showTagline className="anvix-auth-logo" /><p className="auth-eyebrow">SIGNED IN</p><h1>Welcome to ANVIX.</h1><p>You’re signed in as {session.user.email}.</p><p>Your dashboard is coming next.</p>{error && <p role="alert">{error}</p>}<button className="auth-primary" disabled={busy} onClick={logout}>{busy ? 'Signing out…' : 'Sign out'}</button><Link to="/">Back to home</Link></main>;
}
