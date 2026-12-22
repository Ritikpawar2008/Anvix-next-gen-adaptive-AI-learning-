import { useEffect, useRef, useState } from 'react';
import {
  Users,
  BookOpen,
  UserRound,
  GraduationCap,
  SlidersHorizontal,
  ShieldCheck,
  Bell,
  Sun,
  Fingerprint,
  Camera,
  ChevronRight,
  Check,
  ArrowUpRight,
} from 'lucide-react';
import { useAuth } from '../../auth/AuthContext';
import { LearningForm } from '../practice/Learning';
import { useLearning } from '../practice/profile';
import { Security, Privacy } from './Security';
import Team from './Team';
import Syllabus from './Syllabus';
import './profile.css';

const sections = [
  ['Personal information', UserRound],
  ['Learning profile', GraduationCap],
  ['Learning preferences', SlidersHorizontal],
  ['Account & security', ShieldCheck],
  ['Notifications', Bell],
  ['Appearance', Sun],
  ['Data & privacy', Fingerprint],
  ['Academic syllabus', BookOpen],
  ['About us', Users],
];
const teaching = [
  [
    'style',
    'Explanation style',
    ['Simple', 'Detailed', 'Step by step', 'Practical', 'Exam focused'],
  ],
  ['pace', 'Learning pace', ['Slow', 'Balanced', 'Fast']],
  ['difficulty', 'Preferred difficulty', ['Adaptive', 'Beginner', 'Intermediate', 'Advanced']],
  ['language', 'Explanation language', ['English', 'Hindi', 'Hinglish', 'Marathi']],
];
const notices = {
  study: 'Study reminders',
  revision: 'Revision reminders',
  practice: 'Practice recommendations',
  simulations: 'Simulation reminders',
  progress: 'Learning progress updates',
  product: 'Product announcements',
};
const prompts = {
  voice: 'Voice narration',
  captions: 'Live captions',
  autoplay: 'Play lessons automatically',
};
const access = { reduced_motion: 'Reduce interface motion', large_text: 'Larger reading text' };
function Toggles({ options, fields, edit }) {
  return Object.entries(options).map(([key, label]) => (
    <label key={key} className="ps-toggle">
      {label}
      <input
        type="checkbox"
        role="switch"
        disabled={key === 'voice' && fields.language === 'Marathi'}
        checked={key === 'voice' && fields.language === 'Marathi' ? false : fields[key]}
        onChange={(e) => edit(key, e.target.checked)}
      />
    </label>
  ));
}
function Teaching({ fields, edit }) {
  return (
    <>
      <p>
        Defaults for Mentor, Practice Lab and Study Assistant. Direct lesson instructions take
        priority.
      </p>
      <div className="ps-grid">
        {teaching.map(([key, label, options]) => (
          <label key={key}>
            {label}
            <select value={fields[key]} onChange={(e) => edit(key, e.target.value)}>
              {options.map((x) => (
                <option key={x}>{x}</option>
              ))}
            </select>
          </label>
        ))}
      </div>
      <h3>Preferred formats</h3>
      <p>Choose any combination. Leave blank for automatic selection.</p>
      <div className="ps-options">
        {['Text', 'Visuals', 'Real-world examples', 'Simulations', 'Practice questions'].map(
          (x) => {
            const active = fields.formats.includes(x);
            return (
              <button
                type="button"
                key={x}
                aria-pressed={active}
                onClick={() =>
                  edit(
                    'formats',
                    active ? fields.formats.filter((f) => f !== x) : [...fields.formats, x],
                  )
                }
              >
                {active && <Check size={15} />}
                {x}
              </button>
            );
          },
        )}
      </div>
      <h3>AI Mentor playback</h3>
      <p>
        The interface stays in English. Choose English, Hindi or Hinglish for narration. Marathi
        explanations are text only.
      </p>
      <Toggles options={prompts} fields={fields} edit={edit} />
    </>
  );
}
function Appearance({ fields, edit }) {
  return (
    <>
      <p>Choose how your signed-in workspace looks. System follows this device.</p>
      <div className="ps-themes">
        {['Light', 'Dark', 'System'].map((theme) => (
          <button
            key={theme}
            type="button"
            data-sample={theme}
            aria-pressed={fields.theme === theme}
            onClick={() => edit('theme', theme)}
          >
            <i aria-hidden="true">
              <b />
              <b />
            </i>
            {theme}
            {theme === fields.theme && <Check size={16} />}
          </button>
        ))}
      </div>
      <h3>Accessibility</h3>
      <Toggles options={access} fields={fields} edit={edit} />
      <p>
        These options affect workspace transitions and reading text. The teaching canvas keeps its
        own zoom controls.
      </p>
    </>
  );
}
function Editor({ section, onDirty, go }) {
  const key = { 0: 'personal', 2: 'teaching', 4: 'notifications', 5: 'appearance' }[section];
  const { settings, save, photo, photoError, retryPhoto } = useLearning();
  const { session } = useAuth();
  const original = settings[key];
  const [fields, set] = useState(original),
    [file, pick] = useState(null),
    [remove, clear] = useState(false);
  const [busy, wait] = useState(false),
    [error, fail] = useState(''),
    [message, tell] = useState('');
  const [preview, show] = useState(null);
  const input = useRef();
  const dirty = !!file || remove || JSON.stringify(fields) !== JSON.stringify(original);
  useEffect(() => {
    onDirty(dirty);
  }, [dirty, onDirty]);
  useEffect(
    () => () => {
      if (preview) URL.revokeObjectURL(preview);
    },
    [preview],
  );
  function edit(k, v) {
    set({ ...fields, [k]: v });
    fail('');
    tell('');
  }
  function reset() {
    pick(null);
    clear(false);
    show(null);
    fail('');
    tell('');
    set(original);
  }
  function select(e) {
    const image = e.target.files[0];
    e.target.value = '';
    if (!image) return;
    tell('');
    if (
      !['image/jpeg', 'image/png', 'image/webp'].includes(image.type) ||
      image.size > 3 * 1024 * 1024 ||
      !image.size
    )
      return fail('Choose a JPG, PNG or WebP up to 3 MB.');
    show(URL.createObjectURL(image));
    pick(image);
    clear(false);
    fail('');
  }
  async function submit(e) {
    e.preventDefault();
    wait(true);
    fail('');
    tell('');
    try {
      let body = { [key]: fields };
      if (key === 'personal') {
        body = new FormData();
        body.set(
          'payload',
          JSON.stringify(Object.fromEntries(Object.entries(fields).map(([k, v]) => [k, v.trim()]))),
        );
        if (file) body.set('image', file);
        body.set('remove', String(remove));
      }
      const next = await save(body);
      set(next[key]);
      pick(null);
      clear(false);
      show(null);
      tell(next.warning || 'Changes saved.');
    } catch (e) {
      fail(e.message);
    } finally {
      wait(false);
    }
  }
  const src = remove ? null : file ? preview : photo;
  return (
    <form onSubmit={submit}>
      <fieldset disabled={busy}>
        {section === 0 && (
          <>
            <p>Manage the details on your student profile.</p>
            <div className="ps-picture">
              <span className="ps-face">
                {src ? (
                  <img
                    src={src}
                    alt="Photo preview"
                    onError={() => fail('The photo could not be displayed.')}
                  />
                ) : (
                  <UserRound size={30} />
                )}
              </span>
              <div>
                <div className="ps-options">
                  <input
                    hidden
                    type="file"
                    ref={input}
                    accept="image/jpeg,image/png,image/webp"
                    aria-label="Profile photo"
                    onChange={select}
                  />
                  <button type="button" onClick={() => input.current.click()}>
                    <Camera size={16} />
                    {src ? 'Replace photo' : 'Upload photo'}
                  </button>
                  {(settings.photo || file) && !remove && (
                    <button
                      type="button"
                      onClick={() => {
                        pick(null);
                        clear(!!settings.photo);
                        tell('');
                        fail('');
                      }}
                    >
                      Remove
                    </button>
                  )}
                  {photoError && (
                    <button type="button" onClick={retryPhoto}>
                      Retry photo
                    </button>
                  )}
                </div>
                <small>
                  {remove ? 'Photo will be removed when saved.' : 'JPG, PNG or WebP · Up to 3 MB'}
                </small>
              </div>
            </div>
            <div className="ps-grid">
              <label>
                Full name
                <input
                  required
                  autoComplete="name"
                  minLength={2}
                  maxLength={100}
                  value={fields.full_name}
                  onChange={(e) => edit('full_name', e.target.value)}
                />
              </label>
              <label>
                Education or preparation level
                <input
                  maxLength={100}
                  placeholder="e.g. Undergraduate"
                  value={fields.education_level}
                  onChange={(e) => edit('education_level', e.target.value)}
                />
              </label>
              <div className="ps-email">
                <span>Email address</span>
                <button
                  type="button"
                  title="Change email in Account & security"
                  onClick={() => go(3)}
                >
                  {session.user.email}
                  <ArrowUpRight size={16} />
                </button>
              </div>
              {Object.entries({
                phone: 'Phone number',
                country: 'Country',
                state: 'State or region',
                city: 'City',
              }).map(([k, label]) => (
                <label key={k}>
                  {label}
                  <input
                    type={k === 'phone' ? 'tel' : 'text'}
                    autoComplete={
                      {
                        phone: 'tel',
                        country: 'country-name',
                        state: 'address-level1',
                        city: 'address-level2',
                      }[k]
                    }
                    placeholder="Optional"
                    maxLength={k === 'phone' ? 24 : 90}
                    value={fields[k]}
                    onChange={(e) => edit(k, e.target.value)}
                  />
                </label>
              ))}
            </div>
            <label>
              Introduction
              <textarea
                maxLength={480}
                rows={3}
                placeholder="What are you curious about?"
                value={fields.bio}
                onChange={(e) => edit('bio', e.target.value)}
              />
            </label>
          </>
        )}
        {section === 2 && <Teaching {...{ fields, edit }} />}
        {section === 4 && (
          <>
            <p>
              Save your preferences for future notifications. ANVIX does not currently send email,
              push or browser reminders.
            </p>
            <Toggles options={notices} fields={fields} edit={edit} />
          </>
        )}
        {section === 5 && <Appearance {...{ fields, edit }} />}
        <div className="ps-actions">
          <small role="status">{message || (dirty ? 'Unsaved changes' : '')}</small>
          <button type="button" disabled={!dirty} onClick={reset}>
            Cancel
          </button>
          <button className="ps-primary" disabled={!dirty}>
            {busy ? 'Saving…' : 'Save changes'}
          </button>
        </div>
        {error && <p role="alert">{error}</p>}
      </fieldset>
    </form>
  );
}
export default function Profile() {
  const { settings, photo, error, retry } = useLearning();
  const { session } = useAuth();
  const [section, select] = useState(0),
    [dirty, mark] = useState(false);
  const email = session.user.email;
  const name = settings?.personal.full_name || session.user.user_metadata?.full_name || '';
  const domain = settings?.learning.domains[0];
  const level =
    settings?.personal.education_level ||
    settings?.education[domain]?.level ||
    (domain ? settings?.learning.level : null);
  useEffect(() => {
    if (!dirty) return;
    function warn(e) {
      e.preventDefault();
      e.returnValue = '';
    }
    function check(e) {
      if (
        e.target.closest('a[href],.workspace-logout') &&
        !e.ctrlKey &&
        !e.metaKey &&
        !confirm('Discard unsaved profile changes?')
      ) {
        e.preventDefault();
        e.stopPropagation();
      }
    }
    window.addEventListener('beforeunload', warn);
    document.addEventListener('click', check, true);
    return () => {
      window.removeEventListener('beforeunload', warn);
      document.removeEventListener('click', check, true);
    };
  }, [dirty]);
  function go(i) {
    if (section === i || (dirty && !confirm('Discard unsaved profile changes?'))) return;
    mark(false);
    select(i);
  }
  return (
    <div className="ps">
      <header className="ps-heading">
        <h1 tabIndex={-1} id="workspace-title">
          Profile &amp; settings
        </h1>
      </header>
      <section className="ps-summary">
        <span className="ps-face">
          {photo ? (
            <img src={photo} alt="" />
          ) : (
            (name || email || '')
              .split(/\s+/)
              .slice(0, 2)
              .map((w) => w[0])
              .join('')
              .toUpperCase()
          )}
        </span>
        <div>
          {name && <h2>{name}</h2>}
          <span>{email}</span>
        </div>
        {(domain || level) && (
          <div className="ps-study">
            <small>LEARNING FOCUS</small>
            <strong>{[domain, level].filter(Boolean).join(' · ')}</strong>
          </div>
        )}
      </section>
      <div className="ps-layout">
        <nav aria-label="Profile sections">
          {sections.map(([title, Icon], i) => (
            <button
              type="button"
              key={title}
              aria-current={section === i ? 'page' : undefined}
              onClick={() => go(i)}
            >
              <Icon size={18} />
              {title}
              {section === i && <ChevronRight size={16} />}
            </button>
          ))}
        </nav>
        <select
          className="ps-mobile"
          aria-label="Profile sections"
          value={section}
          onChange={(e) => go(+e.target.value)}
        >
          {sections.map(([name], i) => (
            <option key={i} value={i}>
              {name}
            </option>
          ))}
        </select>
        <section className="ps-sheet" key={section}>
          <h2>{sections[section][0]}</h2>
          {section === 8 ? (
            <Team />
          ) : section === 7 ? (
            <Syllabus onDirty={mark} />
          ) : section === 3 ? (
            <Security go={go} />
          ) : section === 6 ? (
            <Privacy />
          ) : error ? (
            <button onClick={retry}>{error} · Retry</button>
          ) : !settings ? (
            <p role="status">Loading your profile…</p>
          ) : section === 1 ? (
            <div className="lab">
              <LearningForm onDirty={mark} />
            </div>
          ) : (
            <Editor onDirty={mark} section={section} go={go} />
          )}
        </section>
      </div>
    </div>
  );
}
