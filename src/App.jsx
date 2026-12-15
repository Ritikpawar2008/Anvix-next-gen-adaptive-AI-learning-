import { lazy, Suspense } from 'react';
import LandingPage from './pages/landing';

const KonvaPrototypePage = lazy(() => import('./prototypes/konva/KonvaPrototypePage'));

function isKonvaPrototypeRoute() {
  if (typeof window === 'undefined') return false;
  const path = window.location.pathname.replace(/\/+$/, '');
  return path === '/prototype/konva' || window.location.hash === '#/prototype/konva';
}

function App() {
  if (isKonvaPrototypeRoute()) {
    return (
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
  }

  return <LandingPage />;
}

export default App;

