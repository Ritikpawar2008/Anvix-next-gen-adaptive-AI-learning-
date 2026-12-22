import { useEffect, useState } from 'react';
import { Link } from 'react-router';
import { useLearning } from '../practice/profile';

export default function AcademicProgress() {
  const { api } = useLearning() || {};
  const [items, set] = useState([]);
  useEffect(() => {
    if (!api) return;
    const controller = new AbortController();
    const t = setTimeout(
      () =>
        api('/notes/academic/progress', 'GET', undefined, { signal: controller.signal })
          .then(set)
          .catch(() => {
            if (!controller.signal.aborted) set(null);
          }),
      0,
    );
    return () => {
      clearTimeout(t);
      controller.abort();
    };
  }, [api]);
  if (!items)
    return (
      <p className="dashboard-notice">
        Syllabus progress is unavailable. <Link to="/profile">Review profile</Link>
      </p>
    );
  if (!items.length) return null;
  return (
    <details className="academic-week">
      <summary>
        Reviewed syllabus · {items.length} {items.length === 1 ? 'outline' : 'outlines'}
      </summary>
      <p>
        Matches use exact topic names from completed lessons and assessed work. Missing matches may
        use different wording.
      </p>
      {items.map((i) => (
        <div key={i.id}>
          <span>
            {i.name}
            <small>
              {i.taught} of {i.count} entries matched a lesson · {i.assessed} matched assessed work
            </small>
          </span>
          {i.next && (
            <Link to={'/mentor?topic=' + encodeURIComponent(i.next)}>Study {i.next} →</Link>
          )}
        </div>
      ))}
    </details>
  );
}
