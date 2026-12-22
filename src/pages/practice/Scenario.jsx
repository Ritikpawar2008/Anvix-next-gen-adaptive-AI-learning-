import { useState } from 'react';
import { useNavigate } from 'react-router';
import {
  Gavel,
  BriefcaseBusiness,
  FlaskConical,
  Code2,
  Users,
  MapPin,
  Stethoscope,
  Pause,
  RotateCcw,
  Send,
} from 'lucide-react';
import { useAuth } from '../../auth/AuthContext';
const icons = {
  Courtroom: Gavel,
  Consultation: Stethoscope,
  Business: BriefcaseBusiness,
  Experiment: FlaskConical,
  Code: Code2,
  Meeting: Users,
  Field: MapPin,
};
const format = (x) =>
  Number(x.toPrecision(5)).toLocaleString(undefined, { maximumSignificantDigits: 5 });
export function Timeline({ row }) {
  return (
    <ol className="lab-log">
      {row.responses.map((t, i) => (
        <li key={i}>
          <small>
            TURN {i + 1} · {t.verb} · {t.actor.role}
          </small>
          <p>{t.reasoning}</p>
          {t.evidence.length > 0 && <p>Used · {t.evidence.join(' · ')}</p>}
          {t.settings.map((v, j) => (
            <span key={j}>
              {row.environment.controls[j].label}: {format(v)} {row.environment.controls[j].unit}{' '}
            </span>
          ))}
          {t.code && (
            <details>
              <summary>Submitted code</summary>
              <pre>{t.code}</pre>
            </details>
          )}
          <strong>{t.actor.name}</strong>
          <p>{t.reply}</p>
          <strong>Consequence</strong>
          <p>{t.consequence}</p>
          {t.readings.map((v, j) => (
            <span key={j}>
              {row.environment.indicators[j].label}: {format(v)}{' '}
              {row.environment.indicators[j].unit}{' '}
            </span>
          ))}
        </li>
      ))}
    </ol>
  );
}
function Actors({ env, actor, pick }) {
  const court = env.layout === 'Courtroom';
  return (
    <div className={court ? 'lab-court' : 'lab-row'}>
      {env.actors.map((a, i) => (
        <button
          key={i}
          type="button"
          onClick={() => pick(i)}
          aria-pressed={actor === i}
          className={court && /judge|justice|magistrate/i.test(a.role) ? 'lab-bench' : ''}
        >
          <span>
            {a.role}
            <small>{a.name}</small>
          </span>
        </button>
      ))}
    </div>
  );
}
function Instruments({ env, turns, values, set }) {
  return (
    <>
      {env.indicators.length > 0 && (
        <section className="lab-metrics">
          {env.indicators.map((m, i) => (
            <div key={i}>
              <small>{m.label}</small>
              <h3>
                {format(m.value)} {m.unit}
              </h3>
              <progress aria-label={m.label} value={m.value - m.low} max={m.high - m.low} />
              {turns.length > 1 && <p>Previous · {format(turns.at(-2).readings[i])}</p>}
            </div>
          ))}
        </section>
      )}
      {env.controls.map((c, i) => (
        <label key={i}>
          {c.label} · {format(values[i])} {c.unit}
          <input
            type="range"
            min={c.low}
            max={c.high}
            step="any"
            value={values[i]}
            onChange={(e) => set(values.map((v, j) => (j === i ? +e.target.value : v)))}
          />
          <span className="lab-header">
            <small>{c.low}</small>
            <small>{c.high}</small>
          </span>
        </label>
      ))}
      {env.layout === 'Experiment' && turns.length > 0 && (
        <div className="lab-table">
          <table>
            <caption>Trial log · simulated readings</caption>
            <thead>
              <tr>
                <th>Trial</th>
                {[...env.controls, ...env.indicators].map((c, i) => (
                  <th key={i}>
                    {c.label} ({c.unit})
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {turns.map((t, i) => (
                <tr key={i}>
                  <td>{i + 1}</td>
                  {[...t.settings, ...t.readings].map((v, j) => (
                    <td key={j}>{format(v)}</td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </>
  );
}
export default function Scenario({ row, api, show, busy, exit, run }) {
  const { session } = useAuth();
  const navigate = useNavigate();
  const url = '/simulation/runs/' + row.id;
  const env = row.environment,
    n = row.responses.length,
    limit = row.config.rounds;
  const Icon = icons[env.layout];
  const paused = row.status === 'paused';
  const [brief, briefing] = useState(!n && !paused);
  const key = 'lab:' + session.user.id + ':' + row.id + ':' + n;
  const [draft, set] = useState(() => {
    try {
      return JSON.parse(sessionStorage.getItem(key)) || {};
    } catch {
      return {};
    }
  });
  const values = draft.settings || env.controls.map((c) => c.value);
  const actor = draft.actor ?? (env.layout === 'Courtroom'
    ? Math.max(0, env.actors.findIndex((a) => /witness/i.test(a.role)))
    : 0),
    verb = draft.verb || env.verbs[0],
    evidence = draft.evidence || [];
  function edit(delta) {
    const next = { ...draft, ...delta };
    set(next);
    try {
      sessionStorage.setItem(key, JSON.stringify(next));
    } catch {
      /* server progress unaffected */
    }
  }
  function control(action) {
    if (
      action === 'restart' &&
      !confirm('Start this scenario again? The original run stays in History.')
    )
      return;
    run('Updating activity…', async () => {
      const r = await api(url + '/control', 'POST', {
        revision: row.revision,
        action,
        request_id: crypto.randomUUID(),
      });
      show(r);
      if (action === 'restart') navigate({ search: '?run=' + r.id });
      if (action === 'resume') briefing(false);
    });
  }
  function submit(e) {
    e.preventDefault();
    run('Resolving your decision…', async () => {
      const next = await api(url + '/act', 'POST', {
        revision: row.revision,
        actor,
        verb,
        evidence,
        settings: values,
        reasoning: draft.reasoning,
        code: env.layout === 'Code' ? (draft.code ?? env.code) : '',
      });
      set({});
      show(next);
      try {
        sessionStorage.removeItem(key);
      } catch {
        /* unavailable */
      }
      document.getElementById('lab-turn')?.focus();
    });
  }
  function complete() {
    if (n < limit && !confirm('Finish now and evaluate only the decisions made so far?')) return;
    run('Reviewing the evidence…', async () =>
      show(await api(url + '/evaluate', 'POST', { revision: row.revision })),
    );
  }
  return (
    <>
      <div className="lab-header">
        <div className="lab-row">
          <Icon />
          <strong>
            {env.layout} · {env.student_role}
          </strong>
          <span>
            {n}/{limit} decisions
          </span>
        </div>
        <div className="lab-row">
          <button disabled={!!busy} onClick={() => control(paused ? 'resume' : 'pause')}>
            <Pause size={15} />
            {paused ? 'Resume' : 'Pause'}
          </button>
          <button disabled={!!busy} onClick={() => control('restart')}>
            <RotateCcw size={15} />
            Restart
          </button>
          <button disabled={!!busy} onClick={exit}>
            Save & exit
          </button>
        </div>
      </div>
      {paused ? (
        <div className="lab-feature">
          <h2>Scenario paused</h2>
          <p>Completed turns are saved. Resume to continue your role.</p>
        </div>
      ) : (
        <div className="lab-split">
          <section>
            <div className="lab-feature" id="lab-turn" tabIndex={-1}>
              <small>{n ? 'AFTER DECISION ' + n : 'THE SITUATION'}</small>
              {n > 0 && (
                <>
                  <h3>{row.responses.at(-1).actor.name}</h3>
                  <p>{row.responses.at(-1).reply}</p>
                </>
              )}
              <p>{env.situation}</p>
              <h2>{n === limit ? 'Review your decisions and finish.' : env.decision}</h2>
            </div>
            {brief ? (
              <article className="lab-paper">
                <h2>Your role · {env.student_role}</h2>
                <p>{env.background}</p>
                <h3>Objectives</h3>
                {env.objectives.map((o) => (
                  <p key={o}>• {o}</p>
                ))}
                <button className="lab-primary" onClick={() => briefing(false)}>
                  Enter {env.layout.toLowerCase()}
                </button>
              </article>
            ) : (
              <form onSubmit={submit} className="lab-paper">
                <fieldset disabled={!!busy || n >= limit}>
                  <legend>
                    {env.layout === 'Courtroom'
                      ? 'Address the court'
                      : env.layout === 'Consultation'
                        ? 'Speak to'
                        : 'Direct your action to'}
                  </legend>
                  <Actors env={env} actor={actor} pick={(actor) => edit({ actor })} />
                  <Instruments
                    env={env}
                    turns={row.responses}
                    values={values}
                    set={(settings) => edit({ settings })}
                  />
                  {env.layout === 'Code' && (
                    <label>
                      Source or proposed patch · reviewed without execution
                      <textarea
                        rows={10}
                        spellCheck={false}
                        className="lab-code"
                        value={draft.code ?? env.code}
                        maxLength={6000}
                        onChange={(e) => edit({ code: e.target.value })}
                      />
                    </label>
                  )}
                  {n < limit && (
                    <>
                      <label>
                        Action
                        <select value={verb} onChange={(e) => edit({ verb: e.target.value })}>
                          {env.verbs.map((v) => (
                            <option key={v}>{v}</option>
                          ))}
                        </select>
                      </label>
                      <label>
                        {verb} · {env.actors[actor].role}
                        <textarea
                          maxLength={1600}
                          rows={4}
                          value={draft.reasoning || ''}
                          placeholder="Say what you would do or ask, and why…"
                          onChange={(e) => edit({ reasoning: e.target.value })}
                        />
                      </label>
                      <button className="lab-primary" disabled={!draft.reasoning?.trim()}>
                        <Send size={16} />
                        Submit decision
                      </button>
                    </>
                  )}
                </fieldset>
                {n > 0 && (
                  <button type="button" disabled={!!busy} onClick={complete}>
                    Finish & evaluate
                  </button>
                )}
              </form>
            )}
          </section>
          <aside className="lab-paper">
            <details open={brief}>
              <summary>Brief & constraints</summary>
              <p>{env.background}</p>
              {env.rules.map((x) => (
                <p key={x}>• {x}</p>
              ))}
              <h3>Evaluation criteria</h3>
              <p>{env.criteria.join(' · ')}</p>
            </details>
            <h3>
              {env.layout === 'Courtroom'
                ? 'Exhibits'
                : env.layout === 'Consultation'
                  ? 'Patient record'
                  : 'Available resources'}
            </h3>
            {env.resources.map((r, i) => (
              <details
                key={i}
                open={i === 0 || row.responses.at(-1)?.discoveries.some((d) => d.label === r.label)}
              >
                <summary>{r.label}</summary>
                <p>{r.detail}</p>
                {!brief && n < limit && (
                  <button
                    disabled={!!busy}
                    aria-pressed={evidence.includes(i)}
                    onClick={() =>
                      edit({
                        evidence: evidence.includes(i)
                          ? evidence.filter((v) => v !== i)
                          : [...evidence, i],
                      })
                    }
                  >
                    {evidence.includes(i) ? 'Attached' : 'Use in decision'}
                  </button>
                )}
              </details>
            ))}
            {n > 0 && (
              <>
                <h3>Decision timeline</h3>
                <Timeline row={row} />
              </>
            )}
          </aside>
        </div>
      )}
    </>
  );
}
