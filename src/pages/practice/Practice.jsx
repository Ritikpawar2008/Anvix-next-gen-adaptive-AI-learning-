import {Schedule,Suggestions} from './Schedule';
import Scenario from './Scenario';
import HistoryList from './History';
import Recommend from './Recommend';
import { useCallback, useEffect, useRef, useState } from 'react';
import { useSearchParams, Link } from 'react-router';
import { ArrowLeft, ArrowRight, ClipboardCheck, History, Waypoints, Trophy } from 'lucide-react';
import { useLearning, domains, levels } from './profile';
import Assessment from './Assessment';
import Report from './Report';

const tabs = {
  assessment: [
    'Practice & Assessments',
    ClipboardCheck,
    'Test your understanding',
    'Choose a format or combine short answers with real decisions.',
  ],
  simulation: [
    'Simulations',
    Waypoints,
    'Step into a scenario',
    'Take on a role, inspect the evidence and see the consequences of each decision.',
  ],
  challenge: [
    'Challenge Lab',
    Trophy,
    'Solve a mission',
    'Work through a practical problem with optional hints.',
  ],
  history: ['History', History],
};
const base = {
  assessment: '/evaluator/assessment',
  simulation: '/simulation/runs',
  challenge: '/evaluator/challenge',
};
export default function Practice() {
  const { api, profile, onboarding, error: profileError, retry } = useLearning();
  const [params, navigate] = useSearchParams();
  const id = params.get('run');
  const tab = Object.hasOwn(tabs, params.get('tab')) ? params.get('tab') : 'simulation';
  const [row, show] = useState(null),
    [error, report] = useState(''),
    [busy, wait] = useState(''),
    [attempt, refresh] = useState(0);
  const lock = useRef(false);
  const run = useCallback(async (label, fn) => {
    if (lock.current) return;
    lock.current = true;
    report('');
    wait(label);
    try {
      return await fn();
    } catch (e) {
      report(e.message || 'Could not connect. Retry when online.');
    } finally {
      wait('');
      lock.current = false;
    }
  }, []);
  const current = row?.id === id ? row : null;
  useEffect(() => {
    if (!id || current) return;
    let stopped = false;
    const c = new AbortController();
    const t = setTimeout(
      () =>
        api('/simulation/runs/' + encodeURIComponent(id), 'GET', undefined, { signal: c.signal })
          .then((r) => {
            if (!stopped) show(r);
          })
          .catch((e) => {
            if (!stopped) report(e.message);
          }),
      0,
    );
    return () => {
      stopped = true;
      clearTimeout(t);
      c.abort();
    };
  }, [id, current, api, attempt]);
  function go(t) {
    show(null);
    report('');
    navigate({ tab: t });
  }
  function launch(kind, config) {
    run('Preparing your ' + kind + '…', async () => {
      const r = await api(base[kind], 'POST', config);
      show(r);
      navigate({ run: r.id });
    });
  }
  const common = { row: current, api, run, busy, show, report, exit: () => go('history') };
  return (
    <div className="lab">
      <header className="lab-header">
        <div>
          <small>ANVIX / {current ? current.kind.toUpperCase() : 'PRACTICE'}</small>
          <h1 id="workspace-title" tabIndex={-1}>
            {current?.title || 'Practice Lab'}
          </h1>
        </div>
        {id && current?.status !== 'in_progress' && (
          <button disabled={!!busy} onClick={() => go('history')}>
            <ArrowLeft size={16} />
            History
          </button>
        )}
      </header>
      {error && (
        <div role="alert">
          {error}{' '}
          {!id && tab !== 'history' ? (
            <button type="submit" form="lab-launch" disabled={!!busy}>Retry</button>
          ) : (
            <button
              onClick={() => {
                report('');
                if (id && !current) refresh((n) => n + 1);
              }}
            >
              {id && !current ? 'Retry' : 'Dismiss'}
            </button>
          )}
        </div>
      )}
      {busy && (
        <p role="status" className="lab-working anvix-loader">
          {busy}
        </p>
      )}
      {id ? (
        current ? (
          <div key={id}>
            {current.status === 'completed' ? (
              <Report {...common} />
            ) : current.kind !== 'simulation' ? (
              <Assessment {...common} />
            ) : current.kind === 'simulation' ? (
              <Scenario {...common} />
            ) : null}
          </div>
        ) : (
          !error && <p role="status">Opening your attempt…</p>
        )
      ) : (
        <>
          <nav className="lab-row lab-tabs" aria-label="Practice areas">
            {Object.entries(tabs).map(([key, [label, Icon]]) => (
              <button
                disabled={!!busy}
                key={key}
                aria-current={tab === key ? 'page' : undefined}
                onClick={() => go(key)}
              >
                <Icon size={17} />
                {label}
              </button>
            ))}
          </nav>
          {['assessment','history'].includes(tab)&&<Schedule/>}
          {profileError && <button onClick={retry}>{profileError} · Retry profile</button>}
          {tab === 'history' && <HistoryList api={api} />}
          {!profile && !profileError && tab !== 'history' && <p role="status">Loading profile…</p>}
          {profile && !onboarding && tab !== 'history' && (
            <Setup key={tab + params.toString()} {...{ profile, tab, launch, busy, params, api }} />
          )}
        </>
      )}
      <p className="lab-foot">
        Fictional educational practice. AI feedback is for learning only. It is not an official grade,
        professional advice, certification or a substitute for supervised clinical training.
      </p>
    </div>
  );
}

function Setup({ profile, tab, launch, busy, params, api }) {
  const {settings}=useLearning();
  function preferredLevel(domain){
    const fixed=settings.teaching.difficulty;
    return fixed==='Adaptive' ? settings.education[domain]?.level || profile.level : fixed;
  }
  const [form, set] = useState(() => ({
    request_id: crypto.randomUUID(),
    domain: params.get('domain') || profile.domains[0] || (tab==='simulation'?'Professional skills':''),
    level: levels.includes(params.get('level')) ? params.get('level') : preferredLevel(params.get('domain') || profile.domains[0]),
    topic: params.get('topic') || '',
    ...(tab === 'assessment'
      ? { format: 'Mixed', count: 3, minutes: 0 }
      : tab === 'simulation'
        ? { layout: 'Auto', role: '', rounds: 5 }
        : { track: 'Adaptive' }),
  }));
  function edit(k, v) {
    set({ ...form, [k]: v, ...(k==='domain'&&profile.domains.includes(v)?{level:preferredLevel(v)}:{}), request_id: crypto.randomUUID() });
  }
  const [, Icon, title, lead] = tabs[tab];
  return (
    <div className="lab-split">
      <form
        id="lab-launch"
        className="lab-paper"
        onSubmit={(e) => {
          e.preventDefault();
          launch(tab, { ...form, domain: form.domain.trim(), topic: form.topic.trim() });
        }}
      >
        <fieldset disabled={!!busy}>
          <h2>{title}</h2>
          <p>{lead}</p>
          <div className="lab-grid">
            <label>
              Subject or domain
              <input
                list="lab-domains"
                required
                maxLength={90}
                placeholder="Choose or type a subject"
                value={form.domain}
                onChange={(e) => edit('domain', e.target.value)}
              />
              <datalist id="lab-domains">
                {[...new Set([...profile.domains, ...domains])].map((d) => (
                  <option key={d}>{d}</option>
                ))}
              </datalist>
            </label>
            <label>
              Difficulty
              <select value={form.level} onChange={(e) => edit('level', e.target.value)}>
                {levels.map((v) => (
                  <option key={v}>{v}</option>
                ))}
              </select>
            </label>
          </div>
          {tab==='simulation'&&form.domain.trim()&&<Suggestions key={form.domain+form.level} domain={form.domain.trim()} level={form.level} {...{launch,busy,api}}/>}
          <label>
            {tab === 'simulation' ? 'Or design a custom situation' : 'Topic'}
            <textarea
              required
              maxLength={180}
              rows={3}
              placeholder={
                tab === 'simulation'
                  ? 'Describe a situation you want to handle…'
                  : 'What would you like to practise?'
              }
              value={form.topic}
              onChange={(e) => edit('topic', e.target.value)}
            />
          </label>
          {tab === 'simulation' && (
            <>
              <div className="lab-grid">
                <label>
                  Environment
                  <select value={form.layout} onChange={(e) => edit('layout', e.target.value)}>
                    {[
                      'Auto',
                      'Courtroom',
                      'Consultation',
                      'Business',
                      'Experiment',
                      'Code',
                      'Meeting',
                      'Field',
                    ].map((v) => (
                      <option key={v}>{v}</option>
                    ))}
                  </select>
                </label>
                <label>
                  Your role (optional)
                  <input
                    maxLength={100}
                    value={form.role}
                    placeholder="Let the coach assign a role"
                    onChange={(e) => edit('role', e.target.value)}
                  />
                </label>
                <label>
                  Decision limit
                  <select value={form.rounds} onChange={(e) => edit('rounds', Number(e.target.value))}>
                    {[2, 3, 5, 8, 12].map((v) => (
                      <option key={v}>{v}</option>
                    ))}
                  </select>
                </label>
              </div>
            </>
          )}
          {tab === 'challenge' && (
            <label>
              Mission type
              <select value={form.track} onChange={(e) => edit('track', e.target.value)}>
                {[
                  'Adaptive',
                  'Logical reasoning',
                  'Coding',
                  'Critical thinking',
                  'Problem solving',
                  'Subject mission',
                ].map((v) => (
                  <option key={v}>{v}</option>
                ))}
              </select>
            </label>
          )}
          {tab === 'assessment' && (
            <div className="lab-grid">
              <label>
                Question format
                <select value={form.format} onChange={(e) => edit('format', e.target.value)}>
                  {['Mixed', 'Multiple choice', 'Descriptive', 'Scenario'].map((v) => (
                    <option key={v}>{v}</option>
                  ))}
                </select>
              </label>
              <label>
                Questions
                <input
                  type="number"
                  min={1}
                  max={10}
                  required
                  value={form.count || ''}
                  onChange={(e) => edit('count', Number(e.target.value))}
                />
              </label>
              <label>
                Time limit
                <select value={form.minutes} onChange={(e) => edit('minutes', Number(e.target.value))}>
                  {[0, 5, 10, 20, 30, 60].map((v) => (
                    <option key={v} value={v}>
                      {v ? v + ' minutes' : 'Untimed'}
                    </option>
                  ))}
                </select>
              </label>
            </div>
          )}
          <button className="lab-primary" disabled={!form.topic.trim() || !form.domain.trim()}>
            Start {tab}
            <ArrowRight size={16} />
          </button>
        </fieldset>
      </form>
      <aside>
        <div className="lab-feature">
          <Icon size={30} />
          <small>YOUR FOCUS</small>
          <h2>{form.domain || 'Choose your own direction'}</h2>
          <p>{profile.goals.join(' · ') || 'Set learning goals to personalise your practice.'}</p>
          <Link to="/profile">Edit interests →</Link>
        </div>
        <Recommend api={api} />
      </aside>
    </div>
  );
}
