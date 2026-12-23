import { useEffect, useState, useSyncExternalStore } from 'react';
import { Link, NavLink, Outlet, useLocation } from 'react-router';
import { LayoutDashboard, Sparkles, BookOpen, FlaskConical, UserRound, ArrowUpRight, ArrowRight, LogOut, CalendarDays } from 'lucide-react';
import { useAuth } from '../../auth/AuthContext';
import AcademicProgress from './AcademicProgress';
import Install from '../../Install';
import Plan from './Plan';
import { useLearning } from '../practice/profile';
import { authErrorMessage } from '../../auth/validation';
import { getApiBase } from '../../lib/apiBase';
import AnvixLogo from '../../components/AnvixLogo';
import './dashboard.css';

const items = [ ['/dashboard', 'Dashboard', LayoutDashboard], ['/mentor', 'AI Mentor', Sparkles], ['/notes', 'Notes & Study', BookOpen], ['/practice', 'Practice Lab', FlaskConical], ['/profile', 'Profile', UserRound] ];
function followSystem(update) {
  const query = window.matchMedia?.('(prefers-color-scheme: dark)');
  query?.addEventListener('change', update);
  return () => query?.removeEventListener('change', update);
}
const systemTheme = () => window.matchMedia?.('(prefers-color-scheme: dark)').matches ? 'Dark' : 'Light';
export function AppLayout() {
  const { pathname } = useLocation();
  const { signOut } = useAuth();
  const { settings } = useLearning() || {};
  const appearance = settings?.appearance;
  const system = useSyncExternalStore(followSystem,systemTheme,()=> 'Light');
  const theme = appearance?.theme==='System'?system:appearance?.theme;
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const selected = Math.max(0, items.findIndex(([path]) => pathname === path));
  useEffect(() => { document.getElementById('workspace-title')?.focus(); }, [pathname]);
  async function logout() { setBusy(true); try { await signOut(); } catch (err) { setError(authErrorMessage(err)); } finally { setBusy(false); } }
  return <div className="workspace" data-theme={theme} data-motion={appearance?.reduced_motion?'reduce':undefined} data-text={appearance?.large_text?'large':undefined}><a className="workspace-skip" href="#workspace-main">Skip to content</a><aside className="workspace-rail">
    <Link className="workspace-logo" to="/" aria-label="ANVIX home"><AnvixLogo layout="symbol" variant="light" className="anvix-rail-logo" decorative /></Link>
    <nav aria-label="Main navigation" style={{ '--active': selected }}><div className="rail-flow" aria-hidden="true" /><div className="rail-indicator" aria-hidden="true" />{items.map(([path, label, Icon]) => <NavLink key={path} to={path} end title={label}><Icon size={22} /><span>{label}</span></NavLink>)}</nav>
    <button className="workspace-logout" onClick={logout} disabled={busy}><LogOut size={19} /><span>{busy ? 'Signing out' : 'Sign out'}</span></button>
  </aside><main id="workspace-main" className="workspace-main">{error && <p role="alert" className="dashboard-notice">{error}</p>}<Outlet /></main></div>;
}

export default function Dashboard() {
  const { session } = useAuth();
  const [state, setState] = useState({ loading: true });
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 12000);
    let active = true;
    async function load() {
      setState({ loading: true });
      const base = getApiBase();
      if (base === null) { setState({ error: 'Dashboard data is not configured yet. Your learning space is ready; connect the backend and Supabase tables to see your progress.' }); return; }
      try {
        const response = await fetch(`${base}/api/v1/dashboard`, { headers: { Authorization: `Bearer ${session.access_token}` }, signal: controller.signal });
        if (!response.ok) {
          const messages = { 401: 'Your session has expired. Sign out and sign in again.', 403: 'Your learning data could not be accessed.', 503: 'Dashboard data is unavailable. Check backend configuration and Supabase migrations.' };
          throw new Error(messages[response.status] || 'Unable to load your learning space. Please try again.');
        }
        const data = await response.json();
        if (active) setState({ data });
      } catch (err) { if (active) setState({ error: err.name === 'TypeError' || err.name === 'AbortError' ? 'Unable to reach your learning data. Check your connection and try again.' : err.message }); }
      finally { clearTimeout(timer); }
    }
    load(); return () => { active = false; clearTimeout(timer); controller.abort(); };
  }, [session.access_token, attempt]);
  const data = state.data;
  const { settings, photo } = useLearning() || {};
  const name = settings?.personal.full_name || data?.profile?.full_name || session.user.user_metadata?.full_name || 'learner';
  const stats = data?.overview;
  const hour = new Date().getHours();
  return <>
    <header className="dashboard-top"><Link to="/" aria-label="ANVIX home"><AnvixLogo variant="auto" className="anvix-header-logo" decorative /></Link><div><span><CalendarDays size={15} />{new Intl.DateTimeFormat(undefined, { weekday: 'short', month: 'short', day: 'numeric' }).format(new Date())}</span><Link className="dashboard-avatar" to="/profile" aria-label="Open profile">{photo ? <img src={photo} alt="" /> : name.slice(0, 1).toUpperCase()}</Link></div></header>
    <section className="dashboard-welcome"><p className="dashboard-kicker">YOUR PERSONAL LEARNING SPACE</p><h1 id="workspace-title" tabIndex={-1}>Good {hour < 12 ? 'morning' : hour < 18 ? 'afternoon' : 'evening'}, {name.split(' ')[0]}<span>.</span></h1><p>A little curiosity today. A clearer understanding tomorrow.</p></section>
    {state.loading && <p className="dashboard-notice" role="status"><span className="anvix-loader">Loading your learning space…</span></p>}
    {state.error && <div className="dashboard-notice" role="status"><span>{state.error}</span><button onClick={() => setAttempt(n => n + 1)}>Retry</button></div>}
    {data && <><Plan /><Install /><AcademicProgress/></>}
    {data?.limited && <p className="dashboard-notice">Overview covers up to 1,000 recorded topics and sessions.</p>}
    <section className="dashboard-overview" aria-label="Learning overview">{[['Learning progress', stats?.progress == null ? '—' : `${stats.progress}%`, 'Average recorded mastery'], ['Topics studied', stats?.topics ?? '—', 'Concepts in your learning twin'], ['Needs attention', stats?.attention ?? '—', 'Mastery below 60%'], ['Upcoming revision', stats?.upcoming ?? '—', 'Scheduled topics'], ['Exam readiness', 'Not assessed', 'Requires independent assessment']].map(([label, value, hint]) => <div key={label}><h2>{label}</h2><strong>{value}</strong><p>{hint}</p></div>)}</section>
    <section className="dashboard-start"><div><p className="dashboard-kicker">ONE IDEA CAN CHANGE EVERYTHING</p><h2>Where will your curiosity take you?</h2><p>Your learning twin starts with a conversation. Bring a question, explore a concept, and build understanding at your pace.</p><Link to="/mentor">Open AI Mentor <ArrowRight size={18} /></Link></div><div className="dashboard-orbit" aria-hidden="true"><div /><AnvixLogo variant="auto" showTagline className="anvix-orbit-logo" decorative /><span>THINK · CONNECT · UNDERSTAND</span></div></section>
    <div className="dashboard-lists"><section><div className="dashboard-section-title"><h2>Pick up where you left off</h2><span>RECENT ACTIVITY</span></div>{data?.activity?.length ? data.activity.map(item => <Link className="dashboard-row" key={item.id} to={item.practice?`/practice?run=${encodeURIComponent(item.id)}`:`/mentor?session=${encodeURIComponent(item.id)}`}>{item.practice?<FlaskConical size={20}/>:<BookOpen size={20} />}<div><strong>{item.topic}</strong><small>{item.practice?`Practice · ${item.status==='completed'?item.score+'%':item.status.replace('_',' ')} · `:''}{new Date(item.started_at).toLocaleDateString()}</small></div><ArrowUpRight size={18} /></Link>) : <div className="dashboard-empty"><BookOpen size={24} /><h3>{state.loading ? 'Looking for your sessions…' : state.error ? 'Your activity will appear here' : 'A fresh page, ready for you'}</h3><p>Your recent topics and a way back into each session will live here.</p></div>}</section>
    <section><div className="dashboard-section-title"><h2>Make it stick</h2><span>REVISION SCHEDULE</span></div>{data?.revisions?.length ? data.revisions.map(item => <Link className="dashboard-row" key={item.concept_key} to={`/mentor?topic=${encodeURIComponent(item.concept_key)}`}><CalendarDays size={20} /><div><strong>{item.concept_title}</strong><small>{item.due ? 'Due for revision' : new Date(item.next_review_at).toLocaleDateString()}</small></div><ArrowUpRight size={18} /></Link>) : <div className="dashboard-empty"><CalendarDays size={24} /><h3>{state.loading ? 'Checking your schedule…' : state.error ? 'Your revision schedule belongs here' : 'Room for your next breakthrough'}</h3><p>Scheduled reviews will appear as your learning twin develops.</p></div>}</section></div>
    <nav className="dashboard-quick" aria-label="Learning tools">{items.slice(1, 4).map(([path, label, Icon], index) => <Link key={path} to={path}><Icon size={21} /><div><strong>{label}</strong><small>{['Explore ideas with your learning twin', 'A home for your growing understanding', 'Turn understanding into confidence'][index]}</small></div><ArrowUpRight size={18} /></Link>)}</nav>
  </>;
}

export function WorkspacePlaceholder({ title }) {
  const { session } = useAuth();
  return <section className="workspace-placeholder"><p className="dashboard-kicker">ANVIX WORKSPACE</p><h1 id="workspace-title" tabIndex={-1}>{title}</h1><p>{title === 'Profile' ? `Signed in as ${session.user.email}. Profile editing and settings are coming in a future update.` : title === 'AI Mentor' ? 'Your AI conversations, voice explanations, and Fabric.js whiteboard will share this space. This workspace is not available yet.' : 'This workspace is not available yet. Your dashboard is ready to explore.'}</p><Link to="/dashboard">Back to dashboard <ArrowRight size={18} /></Link></section>;
}
