import { Navigate, Outlet, useLocation } from 'react-router';
import { useAuth } from './AuthContext';
import { safeReturnPath } from './validation';
export function SessionLoading() {
  return <div className="auth-session-loading" role="status"><span className="anvix-loader">Restoring your ANVIX session…</span></div>;
}
export function ProtectedRoute() {
  const { session, loading } = useAuth();
  const location = useLocation();
  if (loading) return <SessionLoading />;
  return session ? <Outlet key={session.user.id} /> : <Navigate to="/login" replace state={{ from: location.pathname + location.search }} />;
}
export function GuestRoute() {
  const { session, loading } = useAuth();
  const location = useLocation();
  if (loading) return <SessionLoading />;
  return session ? <Navigate to={safeReturnPath(location.state?.from)} replace /> : <Outlet />;
}
