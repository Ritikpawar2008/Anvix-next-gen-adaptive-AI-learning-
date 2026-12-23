import { lazy, Suspense } from 'react';
import { BrowserRouter, Route, Routes } from 'react-router';
import Learning from './pages/practice/Learning';
import Profile from './pages/profile/Profile';
import { ResetPassword } from './pages/profile/Security';
import LandingPage from './pages/landing';
import AuthProvider from './auth/AuthProvider';
import { GuestRoute, ProtectedRoute } from './auth/AuthRoutes';
import AuthPage from './pages/auth/AuthPage';
import Dashboard, { AppLayout } from './pages/dashboard/Dashboard';

const KonvaPrototypePage = lazy(() => import('./prototypes/konva/KonvaPrototypePage'));
const Mentor = lazy(() => import('./pages/mentor/Mentor'));
const Practice = lazy(() => import('./pages/practice/Practice'));
const Study = lazy(() => import('./pages/study/Study'));

function App() {
  const prototype = (
      <Suspense
        fallback={
          <div style={{ padding: 24, fontFamily: 'Inter, sans-serif' }}>
            Loading ANVIX Konva Prototype...
          </div>
        }
      >
        <KonvaPrototypePage />
      </Suspense>
    );
  return <BrowserRouter><AuthProvider><Routes>
    <Route path="/" element={window.location.hash === '#/prototype/konva' ? prototype : <LandingPage />} />
    <Route path="/prototype/konva" element={prototype} />
    <Route path="/reset-password" element={<ResetPassword />} />
    <Route element={<GuestRoute />}>
      <Route path="/login" element={<AuthPage mode="login" />} />
      <Route path="/signup" element={<AuthPage mode="signup" />} />
    </Route>
    <Route element={<ProtectedRoute />}><Route element={<Learning />}><Route element={<AppLayout />}>
      <Route path="/dashboard" element={<Dashboard />} />
      <Route path="/mentor" element={<Suspense fallback={<p className="anvix-loader" role="status">Loading Mentor…</p>}><Mentor /></Suspense>} />
      <Route path="/notes" element={<Suspense fallback={<p className="anvix-loader" role="status">Opening your library…</p>}><Study /></Suspense>} />
      <Route path="/practice" element={<Suspense fallback={<p className="anvix-loader" role="status">Opening Practice Lab…</p>}><Practice /></Suspense>} />
      <Route path="/profile" element={<Profile />} />
    </Route></Route></Route>
    <Route path="*" element={<main className="auth-session-loading"><h1>Page not found</h1><a href="/">Return to ANVIX</a></main>} />
  </Routes></AuthProvider></BrowserRouter>;
}

export default App;

