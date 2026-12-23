import { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router';
import { CalendarRange, Bell, ArrowUpRight, Check } from 'lucide-react';
import { useLearning } from '../practice/profile';
import { Schedule } from '../practice/Schedule';
import './plan.css';

const activity = (t) =>
  t.kind === 'Practice'
    ? '/practice?tab=assessment&' + new URLSearchParams({ topic: t.name, domain: t.subject })
    : '/mentor?' +
      new URLSearchParams({
        topic: t.name.slice(0, 95),
        ...(t.kind === 'Learn' ? { learn: t.name } : {}),
      });
export default function Plan({ stats = false }) {
  const { api, complete, settings, profile } = useLearning();
  const navigate = useNavigate();
  const [simulationError, showError] = useState('');
  async function launch() {
    wait('simulation');
    showError('');
    try {
      const row = await api('/simulation/scheduled', 'POST');
      navigate('/practice?run=' + row.id);
    } catch (e) {
      showError(e.message);
    } finally {
      wait('');
    }
  }
  const [p, set] = useState(),
    [error, warn] = useState(''),
    [busy, wait] = useState('');
  const ready = Boolean(settings);
  useEffect(() => {
    if (!ready) return;
    const ctrl = new AbortController();
    const refresh = () =>
      api('/twin/plan', 'GET', undefined, { signal: ctrl.signal })
        .then((r) => {
          if (!ctrl.signal.aborted) {
            set(r);
            warn('');
          }
        })
        .catch((e) => {
          if (!ctrl.signal.aborted) warn(e.message);
        });
    const timer = setTimeout(refresh, 10);
    const visible = () => {
      if (document.visibilityState === 'visible') refresh();
    };
    document.addEventListener('visibilitychange', visible);
    return () => {
      clearTimeout(timer);
      ctrl.abort();
      document.removeEventListener('visibilitychange', visible);
    };
  }, [api, ready]);
  async function mark(id) {
    wait(id);
    try {
      set(await complete(id, p.day));
    } catch (e) {
      warn(e.message);
    } finally {
      wait('');
    }
  }
  if (error)
    return (
      <p className="dashboard-notice" role="alert">
        {error}{' '}
        <button
          onClick={() => {
            window.location.reload();
          }}
        >
          Refresh plan
        </button>
      </p>
    );
  if (!p)
    return (
      <div className="plan-placeholder" role="status">
        Preparing your study plan…
      </div>
    );
  const total = p.tasks.length + p.done.length;
  return (
    <>
      <section className="day-plan">
        <header>
          <CalendarRange size={21} />
          <h2>{stats ? 'Study record' : 'Today’s plan'}</h2>
          <span>{p.day}</span>
          {!stats && (
            <Link to="/profile?section=4" aria-label="Notification centre">
              <Bell size={19} />
            </Link>
          )}
        </header>
        <div className="day-metrics">
          <span>
            {p.done.length} / {total} tasks
          </span>
          <span>{p.limit} min budget</span>
          <span>{p.streak} day streak</span>
          <Link to="/profile?section=7">
            {p.total
              ? p.coverage + ' / ' + p.total + ' syllabus topics covered'
              : 'Confirm a syllabus →'}
          </Link>
        </div>
        {stats ? (
          <>
            <h3>
              {p.assessments} assessments ·{' '}
              {p.average == null ? 'No scores yet' : p.average + '% average'}
            </h3>
            <p>
              Coverage includes checked tasks and matched lessons. Only assessed answers contribute
              to mastery.
            </p>
            {p.evidence.map((e) => (
              <Link className="day-item" key={e.subject + e.topic} to={activity({ name: e.topic })}>
                <strong>{e.topic}</strong>
                <span>
                  {e.correct} correct / {e.attempts} attempts · {Math.round(e.score * 100)}% mastery
                  estimate · {e.quality}
                </span>
              </Link>
            ))}
          </>
        ) : (
          <>
            {p.tasks.map((t) => (
              <div className="day-item" key={t.id}>
                <Link to={activity(t)}>
                  <small>
                    {t.kind} · {t.subject} · {t.minutes} min
                  </small>
                  <strong>
                    {t.name} <ArrowUpRight size={14} />
                  </strong>
                </Link>
                <button
                  aria-label={'Mark complete ' + t.name}
                  disabled={!!busy}
                  onClick={() => mark(t.id)}
                >
                  {busy === t.id ? (
                    'Saving…'
                  ) : (
                    <>
                      <Check size={15} /> Done
                    </>
                  )}
                </button>
              </div>
            ))}
            {!p.tasks.length && (
              <p>
                {p.done.length
                  ? 'Today’s targets are complete.'
                  : 'No scheduled targets today. Start a lesson or review your syllabus.'}
              </p>
            )}
            {!!p.done.length && (
              <details>
                <summary>Finished today</summary>
                {p.done.map((t) => (
                  <p key={t.id}>
                    {t.kind} · {t.name}
                  </p>
                ))}
              </details>
            )}
            {!!p.forecast.length && (
              <details>
                <summary>Upcoming study plan · {p.forecast.length} topics</summary>
                {p.forecast.map((t) => (
                  <Link className="day-item" key={t.id} to={activity(t)}>
                    {t.day} · {t.name} · {t.minutes} min{' '}
                    {t.exam && t.day > t.exam ? '· After exam, review availability' : ''}
                  </Link>
                ))}
              </details>
            )}
            {p.simulation <= p.day &&
            profile.domains.length > 0 &&
            !p.pending.some((r) => r.scenario_type === 'simulation') ? (
              <div className="day-item">
                <strong>Practical simulation · Due now</strong>
                <button type="button" onClick={launch} disabled={!!busy}>
                  {busy === 'simulation'
                    ? 'Preparing your scenario…'
                    : 'Start scheduled simulation →'}
                </button>
              </div>
            ) : (
              <Link
                className="day-item"
                to={
                  '/practice?' +
                  (p.pending.find((r) => r.scenario_type === 'simulation')
                    ? 'run=' + p.pending.find((r) => r.scenario_type === 'simulation').id
                    : 'tab=simulation')
                }
              >
                Practical simulation · {p.simulation <= p.day ? 'Due now' : p.simulation}{' '}
                <ArrowUpRight size={16} />
              </Link>
            )}
            {simulationError && <p role="alert">{simulationError}</p>}
            {!!p.weak.length && (
              <details>
                <summary>Review weak topics</summary>
                {p.weak.map((t) => (
                  <Link
                    key={t.topic + t.subject}
                    className="day-item"
                    to={activity({ name: t.topic })}
                  >
                    {t.topic}
                  </Link>
                ))}
              </details>
            )}
          </>
        )}
        {!!(p.pending.length + p.results.length) && (
          <details>
            <summary>Pending work and recent results</summary>
            {[...p.pending, ...p.results].map((r) => (
              <Link className="day-item" to={'/practice?run=' + r.id} key={r.id}>
                {r.title} · {r.score == null ? 'Resume' : r.score + '%'}
              </Link>
            ))}
          </details>
        )}
      </section>
      {!stats && <Schedule compact initial={p.weeks} />}
    </>
  );
}
