import { useEffect, useRef, useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router';
import { ArrowLeft, ArrowRight, Eye, EyeOff, LockKeyhole, LoaderCircle, Mail, UserRound } from 'lucide-react';
import { useAuth } from '../../auth/AuthContext';
import { SessionLoading } from '../../auth/AuthRoutes';
import { isSignedIn } from '../../auth/observeSession';
import { authErrorMessage, passwordScore, safeReturnPath, validateForm } from '../../auth/validation';
import AnvixLogo from '../../components/AnvixLogo';
import './auth.css';

const copy = {
  login: ['Welcome back.', 'Your next breakthrough starts here.', 'Sign in'],
  signup: ['Make room for possibility.', 'Create your account. Start learning your way.', 'Create account'],
};

function Field({ name, label, error, hint, icon: Icon, ...props }) {
  const [visible, setVisible] = useState(false);
  const password = props.type === 'password';
  return <div className="auth-field">
    <label htmlFor={`auth-${name}`}>{label}</label>
    <div className="auth-input-wrap">
      <Icon size={17} aria-hidden="true" />
      <input {...props} id={`auth-${name}`} name={name} type={password && visible ? 'text' : props.type} aria-invalid={Boolean(error)} aria-describedby={error ? `${name}-error` : hint ? `${name}-hint` : undefined} />
      {password && <button className="auth-eye" type="button" onClick={() => setVisible(!visible)} aria-label={`${visible ? 'Hide' : 'Show'} ${label.toLowerCase()}`} aria-pressed={visible}>{visible ? <EyeOff size={18} /> : <Eye size={18} />}</button>}
    </div>
    {hint && !error && <p className="auth-hint" id={`${name}-hint`}>{hint}</p>}
    {error && <p className="auth-field-error" id={`${name}-error`}>{error}</p>}
  </div>;
}

function AuthForm({ mode }) {
  const auth = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const formRef = useRef(null);
  const headingRef = useRef(null);
  const inFlight = useRef(false);
  const mounted = useRef(true);
  const [values, setValues] = useState({ fullName: '', email: '', password: '', confirmPassword: '' });
  const [errors, setErrors] = useState({});
  const [busy, setBusy] = useState(false);
  const [failure, setFailure] = useState('');
  useEffect(() => {
    mounted.current = true;
    headingRef.current?.focus({ preventScroll: true });
    window.scrollTo({ top: 0, behavior: 'instant' });
    return () => { mounted.current = false; };
  }, []);
  const update = (event) => {
    const { name, value } = event.target;
    setValues(current => ({ ...current, [name]: value }));
    setErrors(current => ({ ...current, [name]: undefined }));
    setFailure('');
  };
  const blur = (event) => {
    const name = event.target.name;
    setErrors(current => ({ ...current, [name]: validateForm(mode, values)[name] }));
  };
  async function submit(event) {
    event.preventDefault();
    if (inFlight.current) return;
    const nextErrors = validateForm(mode, values);
    setErrors(nextErrors);
    setFailure('');
    if (Object.keys(nextErrors).length) {
      formRef.current.elements.namedItem(Object.keys(nextErrors)[0])?.focus();
      return;
    }
    inFlight.current = true;
    setBusy(true);
    try {
      if (mode === 'login') {
        const result = await auth.signIn(values.email, values.password);
        if (!mounted.current) return;
        if (isSignedIn(result?.session)) {
          navigate(safeReturnPath(location.state?.from), { replace: true });
        } else {
          setFailure('Sign-in did not return an active session. Please try again.');
        }
      } else {
        const result = await auth.signUp(values.fullName, values.email, values.password);
        if (!mounted.current) return;
        if (isSignedIn(result?.session)) {
          navigate('/dashboard', { replace: true });
        } else {
          setFailure(
            result?.user?.identities?.length === 0
              ? 'An account with this email already exists. Please sign in instead.'
              : 'Account created, but no active session was returned. Disable Email Confirmation in Supabase Auth settings and sign in.',
          );
        }
      }
    } catch (error) {
      if (import.meta.env.DEV) {
        console.error('ANVIX auth error:', { code: error?.code, status: error?.status, name: error?.name });
      }
      if (mounted.current) setFailure(authErrorMessage(error));
    } finally {
      inFlight.current = false;
      if (mounted.current) setBusy(false);
    }
  }
  const score = passwordScore(values.password);
  return <div className="auth-form-content">
    <p className="auth-eyebrow">{mode === 'signup' ? 'BEGIN YOUR JOURNEY' : 'YOUR LEARNING, CONTINUED'}</p>
    <h1 ref={headingRef} tabIndex={-1}>{copy[mode][0]}</h1>
    <p className="auth-description">{copy[mode][1]}</p>
    {auth.configurationError && failure !== auth.configurationError && <div className="auth-notice auth-config" role="status">{auth.configurationError}</div>}
    {auth.sessionError && <div className="auth-notice" role="alert">{auth.sessionError}</div>}
    {failure && <div className="auth-notice" role="alert">{failure}</div>}
    <form ref={formRef} onSubmit={submit} noValidate aria-busy={busy}>
      <fieldset disabled={busy}>
        {mode === 'signup' && <Field name="fullName" label="Full name" type="text" icon={UserRound} value={values.fullName} onChange={update} onBlur={blur} autoComplete="name" maxLength={100} required error={errors.fullName} placeholder="Your full name" />}
        <Field name="email" label="Email address" type="email" icon={Mail} value={values.email} onChange={update} onBlur={blur} autoComplete="email" maxLength={254} required error={errors.email} placeholder="you@example.com" />
        <Field name="password" label="Password" type="password" icon={LockKeyhole} value={values.password} onChange={update} onBlur={blur} autoComplete={mode === 'login' ? 'current-password' : 'new-password'} maxLength={128} required error={errors.password} placeholder={mode === 'login' ? 'Enter your password' : 'Create a strong password'} hint={mode === 'signup' ? '8+ characters, mixed case, and a number or symbol.' : undefined} />
        {mode === 'signup' && <>
          <div className="auth-strength" aria-live="polite"><div aria-hidden="true">{[1, 2, 3, 4].map(level => <span key={level} className={values.password && score >= level ? 'filled' : ''} />)}</div><span>{!values.password ? 'Password strength' : ['Add more variety', 'Weak', 'Fair', 'Good', 'Strong'][score]}</span></div>
          <Field name="confirmPassword" label="Confirm password" type="password" icon={LockKeyhole} value={values.confirmPassword} onChange={update} onBlur={blur} autoComplete="new-password" maxLength={128} required error={errors.confirmPassword} placeholder="Re-enter your password" />
        </>}
        {mode === 'login' && <div className="auth-form-options"><span><LockKeyhole size={13} /> Your session stays signed in</span><Link to="/reset-password">Forgot password?</Link></div>}
        <button className="auth-primary" type="submit" disabled={busy}>{busy ? <><LoaderCircle className="auth-spinner" size={18} />Please wait…</> : <>{copy[mode][2]}<ArrowRight size={18} /></>}</button>
      </fieldset>
    </form>
    <p className="auth-switch">{mode === 'signup' ? 'Already have an account?' : 'New to ANVIX?'} <Link to={mode === 'login' ? '/signup' : '/login'}>{mode === 'login' ? 'Create an account' : 'Sign in'} <ArrowRight size={14} /></Link></p>
    <p className="auth-privacy"><LockKeyhole size={13} /> A personal space for your learning journey.</p>
  </div>;
}

export default function AuthPage({ mode }) {
  const { loading } = useAuth();
  const signup = mode === 'signup';
  useEffect(() => {
    const previousTitle = document.title;
    document.title = `${copy[mode][2]} | ANVIX`;
    return () => { document.title = previousTitle; };
  }, [mode]);
  if (loading) return <SessionLoading />;
  return <main className={`auth-page ${signup ? 'auth-is-signup' : ''}`}>
    <header className="auth-header"><Link to="/" aria-label="ANVIX home"><AnvixLogo variant="dark" showTagline className="anvix-auth-logo" decorative /></Link><Link className="auth-back" to="/"><ArrowLeft size={16} />Back to home</Link></header>
    <section className="auth-card" aria-label="ANVIX account">
      <aside className="auth-story">
        <div className="auth-story-top"><span className="auth-status-dot" /> YOUR ADAPTIVE LEARNING TWIN</div>
        <div className="auth-orbit-art" aria-hidden="true"><div className="auth-orbit orbit-one" /><div className="auth-orbit orbit-two" /><div className="auth-orbit orbit-three" /><div className="auth-core"><AnvixLogo variant="light" showTagline className="anvix-auth-core-logo" decorative /></div><span className="auth-node node-one" /><span className="auth-node node-two" /><span className="auth-node node-three" /><span className="auth-art-label">BUILT AROUND YOU</span></div>
        <div className="auth-story-copy" key={mode}><p className="auth-eyebrow">A DIFFERENT WAY TO LEARN</p><h2>{signup ? <>Your potential.<br /><span>A new perspective.</span></> : <>A mind like yours.<br /><span>A twin that gets it.</span></>}</h2><p>Learning that adapts to how you think.<br />One idea, one connection, one breakthrough at a time.</p><Link className="auth-story-link" to={signup ? '/login' : '/signup'}>{signup ? 'Welcome back. Sign in' : 'Discover your learning twin'}<ArrowRight size={16} /></Link></div>
        <div className="auth-story-bottom"><span>ANVIX / INTELLIGENCE, PERSONALIZED</span><span>01 — ∞</span></div>
      </aside>
      <div className="auth-form-panel"><AuthForm key={mode} mode={mode} /></div>
    </section>
    <footer className="auth-footer"><span>ANVIX · Next-Gen Adaptive AI Learning Twin</span><span>Made for the way you learn.</span></footer>
  </main>;
}
