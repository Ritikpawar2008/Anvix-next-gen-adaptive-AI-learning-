import { useState, useEffect } from 'react';
import { Link } from 'react-router';
import { ArrowUpRight } from 'lucide-react';
export default function Recommend({ api }) {
  const [data, set] = useState(null),
    [attempt, retry] = useState(0);
  useEffect(() => {
    const controller = new AbortController();
    const timer = setTimeout(
      () =>
        api('/simulation/recommendations', 'GET', undefined, { signal: controller.signal })
          .then((r) => {
            if (!controller.signal.aborted) set(r);
          })
          .catch(() => {
            if (!controller.signal.aborted) set(false);
          }),
      50,
    );
    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [api, attempt]);
  if (data === false)
    return (
      <button
        onClick={() => {
          set(null);
          retry((n) => n + 1);
        }}
      >
        Retry recommendations
      </button>
    );
  if (!data) return <p>Checking practice suggestions…</p>;
  if (!data.length) return <p>Set interests or finish an activity for personalised suggestions.</p>;
  return (
    <section className="lab-recommend">
      <h3>Suggested for you</h3>
      {data.map(({ reason, ...config }, i) => (
        <Link className="dashboard-row" key={i} to={'/practice?' + new URLSearchParams(config)}>
          <div>
            <small>
              {reason} · {config.level}
            </small>
            <strong>{config.topic}</strong>
          </div>
          <ArrowUpRight size={16} />
        </Link>
      ))}
    </section>
  );
}
