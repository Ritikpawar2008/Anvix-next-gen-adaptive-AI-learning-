import { useEffect, useState } from 'react';
import { Link } from 'react-router';
export default function History({ api }) {
  const [rows, set] = useState(null),
    [q, search] = useState(''),
    [kind, filter] = useState(''),
    [error, report] = useState(''),
    [attempt, retry] = useState(0);
  useEffect(() => {
    const controller = new AbortController();
    api('/simulation/runs', 'GET', undefined, { signal: controller.signal })
      .then((r) => {
        if (!controller.signal.aborted) set(r);
      })
      .catch((e) => {
        if (!controller.signal.aborted) report(e.message);
      });
    return () => controller.abort();
  }, [api, attempt]);
  if (error)
    return (
      <button
        onClick={() => {
          report('');
          retry(attempt + 1);
        }}
      >
        {error} · Retry
      </button>
    );
  if (!rows) return <p role="status">Loading history…</p>;
  const matches = rows.filter(
    (r) =>
      (!kind || kind === r.scenario_type) &&
      [r.title, r.subject, ...(r.weak || [])].join(' ').toLowerCase().includes(q.toLowerCase()),
  );
  const completed = matches.filter((r) => r.status === 'completed');
  const trend = completed.slice(0, 10).reverse();
  return (
    <section className="lab-paper">
      <h2>Practice history</h2>
      <div className="lab-row">
        <input
          aria-label="Search history"
          placeholder="Search topics or skills"
          value={q}
          onChange={(e) => search(e.target.value)}
        />
        <select value={kind} aria-label="Type" onChange={(e) => filter(e.target.value)}>
          <option value="">All types</option>
          {['assessment', 'simulation', 'challenge'].map((k) => (
            <option key={k}>{k}</option>
          ))}
        </select>
      </div>
      <p>
        {matches.length} started · {completed.length} completed ·{' '}
        {matches.filter((r) => r.status === 'paused').length} paused
      </p>
      {trend.length > 0 && (
        <div className="lab-trend">
          {trend.map((r) => (
            <Link
              key={r.id}
              to={'/practice?run=' + r.id}
              title={r.title}
              aria-label={r.title + ' ' + r.score + ' percent'}
            >
              <strong>{r.score}%</strong>
              <div style={{ height: Math.max(2, r.score * 0.7) + 'px' }} />
              <small>
                {new Date(r.completed_at).toLocaleDateString(undefined, {
                  month: 'short',
                  day: 'numeric',
                })}
              </small>
            </Link>
          ))}
        </div>
      )}
      {!matches.length && (
        <p>
          {rows.length
            ? 'No matching activities.'
            : 'Your saved activities and reports will appear here.'}
        </p>
      )}
      {matches.map((r) => (
        <Link className="dashboard-row" key={r.id} to={'/practice?run=' + r.id}>
          <div>
            <small>
              {r.subject} · {r.scenario_type} · {new Date(r.changed || r.started_at).toLocaleString()}
            </small>
            <strong>{r.title}</strong>
            <p>{r.weak?.join(' · ')}</p>
          </div>
          <span>
            {r.status === 'completed'
              ? r.score + '% · Review'
              : r.status === 'paused'
                ? 'Paused · Resume'
                : 'In progress →'}
          </span>
        </Link>
      ))}
    </section>
  );
}
