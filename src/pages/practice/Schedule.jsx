import { useEffect, useState } from 'react';
import { Link } from 'react-router';
import { useLearning } from './profile';
import './schedule.css';

// Share a pending assignment between route transitions and StrictMode mounts.
const pending = new WeakMap();
function assign(api, week) {
  if (!pending.has(api)) pending.set(api, new Map());
  const jobs = pending.get(api);
  if (!jobs.has(week))
    jobs.set(
      week,
      api('/evaluator/weekly/' + week, 'POST').finally(() => jobs.delete(week)),
    );
  return jobs.get(week);
}

export function Schedule({ compact = false, initial }) {
  const { api } = useLearning() || {};
  const [weeks, set] = useState([]),
    [error, warn] = useState(''),
    [attempt, retry] = useState(0),
    [working, wait] = useState(''),
    [loaded, ready] = useState(false);
  useEffect(() => {
    if (!api) return;
    let closed = false;
    const timer = setTimeout(async () => {
      try {
        const entries = initial ?? await api('/evaluator/weekly');
        if (closed) return;
        set(entries);
        ready(true);
        const current = entries.find((w) => w.state === 'required');
        if (current) {
          wait(current.week);
          const row = await assign(api, current.week);
          if (!closed)
            set(entries.map((e) => (e.week === current.week ? { ...e, id: row.id } : e)));
        }
      } catch (e) {
        if (!closed) warn(e.message);
      } finally {
        if (!closed) wait('');
      }
    }, 0);
    return () => {
      closed = true;
      clearTimeout(timer);
    };
  }, [api, attempt, initial]);
  const due = weeks.filter((w) => !['completed', 'collecting'].includes(w.state));
  if (compact && !due.length && !error) return null;
  return (
    <section className="academic-week" aria-label="Weekly tests">
      <strong>Weekly tests · required</strong>
      {!compact && (
        <p>
          Completed lessons from Monday to Sunday become a test the following Monday. Submit by
          Sunday, 11:59 pm IST. Late submissions remain available.
        </p>
      )}
      {!weeks.length && !error && (
        <p>{loaded ? 'Complete a Mentor lesson to start your schedule.' : 'Checking lessons…'}</p>
      )}
      {(compact ? due.slice(0, 1) : weeks).map((w) => (
        <div key={w.week}>
          <span>
            Week of {w.week} · {w.state}
            {w.state === 'completed' ? ' · ' + w.score + '%' : ' · due ' + w.due}
            {!compact && <small>{w.topics.join(' · ')}</small>}
          </span>
          {w.id ? (
            <Link to={'/practice?run=' + w.id}>
              {w.state === 'completed' ? 'Review' : 'Open test'} →
            </Link>
          ) : (
            w.state !== 'collecting' && (
              <button
                disabled={!!working}
                onClick={async () => {
                  wait(w.week);
                  warn('');
                  try {
                    const row = await assign(api, w.week);
                    set(weeks.map((e) => (e.week === w.week ? { ...e, id: row.id } : e)));
                  } catch (e) {
                    warn(e.message);
                  } finally {
                    wait('');
                  }
                }}
              >
                {working === w.week ? 'Preparing…' : 'Prepare test'}
              </button>
            )
          )}
        </div>
      ))}
      {error && (
        <p role="alert">
          {error}{' '}
          <button
            onClick={() => {
              warn('');
              retry((n) => n + 1);
            }}
          >
            Retry schedule
          </button>
        </p>
      )}
      {compact && due.length > 1 && (
        <Link to="/practice?tab=assessment">All required tests ({due.length}) →</Link>
      )}
    </section>
  );
}
export function Suggestions({ domain, level, launch, busy, api }) {
  const [items, set] = useState([]),
    [error, warn] = useState(''),
    [attempt, retry] = useState(0);
  useEffect(() => {
    let closed = false;
    const timer = setTimeout(async () => {
      try {
        const result = await api('/simulation/suggestions', 'POST', { domain, level });
        if (!closed) set(result.choices);
      } catch (e) {
        if (!closed) warn(e.message);
      }
    }, 650);
    return () => {
      closed = true;
      clearTimeout(timer);
    };
  }, [domain, level, api, attempt]);
  return (
    <div className="scenario-picks">
      <strong>Choose a situation</strong>
      {error ? (
        <p role="alert">{error}</p>
      ) : (
        !items.length && <p role="status">Preparing scenarios for {domain}…</p>
      )}
      {items.map((p, i) => (
        <button
          key={i}
          type="button"
          disabled={!!busy}
          onClick={() =>
            launch('simulation', {
              domain,
              level,
              request_id: crypto.randomUUID(),
              role: p.role,
              layout: p.layout,
              rounds: 5,
              topic: p.situation,
            })
          }
        >
          <small>
            {p.layout} · {p.role}
          </small>
          <strong>{p.title} →</strong>
          <span>{p.situation}</span>
        </button>
      ))}
      {(items.length > 0 || error) && (
        <button
          type="button"
          onClick={() => {
            set([]);
            warn('');
            retry((n) => n + 1);
          }}
        >
          New suggestions
        </button>
      )}
    </div>
  );
}
