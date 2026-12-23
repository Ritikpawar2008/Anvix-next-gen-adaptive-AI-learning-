import { Timeline } from './Scenario';
import { useState } from 'react';
import { Link } from 'react-router';
import { useAuth } from '../../auth/AuthContext';
export default function Report({ row, api, busy, run }) {
  const { session } = useAuth();
  const [note, saved] = useState(false);
  const mentor = (review) => {
    const context = row.kind === 'simulation'
      ? row.responses.map((t, i) => {
          const limit = Math.floor(1500 / row.responses.length);
          return [
            `Turn ${i + 1} · ${t.verb}: ${t.reasoning.slice(0, limit)}`,
            'Consequence: ' + t.consequence.slice(0, Math.floor(limit / 2)),
          ].join('\n');
        }).join('\n')
      : 'My response: ' + review.answer;
    return {
      practiceOwner: session.user.id,
      practiceQuestion: [
        'Help me understand this Practice Lab result. Explain my reasoning and give a similar exercise.',
        row.config.domain,
        row.title,
        review.question,
        context.slice(0, 2600),
        review.verdict,
        review.missing,
        review.improvement,
        review.model_answer,
      ]
        .filter(Boolean)
        .join('\n')
        .slice(0, 4000),
    };
  };
  const [missed, filter] = useState(false);
  const { report } = row;
  return (
    <>
      <div className="lab-feature">
        <small>LEARNING REPORT</small>
        <h2>
          {row.score}% · {report.weak.length ? 'Keep practising' : 'Demonstrated understanding'}
        </h2>
        {report.weak.length > 0 && <p>Revisit · {report.weak.join(' · ')}</p>}
        <p>{report.next}</p>
        <details><summary>How your score was calculated</summary>
          <p>Each criterion has the same weight. Unanswered items contribute zero marks and no mastery evidence.</p>
          {report.reviews.map((r,i)=><p key={i}>{r.concept} · {r.verdict==='correct'?1:r.verdict==='partial'?0.5:0} / 1 · {r.verdict}</p>)}
        </details>
      </div>
      {row.warning && <p role="alert">{row.warning}</p>}
      <div className="lab-row">
        {note ? (
          <Link className="lab-link" to="/notes">
            Saved · Open Notes
          </Link>
        ) : (
          <button
            disabled={!!busy}
            onClick={() =>
              run('Saving review…', async () => {
                await api('/simulation/runs/' + row.id + '/note', 'POST');
                saved(true);
              })
            }
          >
            Save review to Notes
          </button>
        )}
        <Link
          className="lab-link"
          to={
            '/practice?' +
            new URLSearchParams({
              tab: 'challenge',
              domain: row.config.domain,
              level: row.config.level,
              topic: report.weak[0] || row.config.topic,
            })
          }
        >
          Practise again →
        </Link>
      </div>
      {row.kind === 'simulation' && (
        <details className="lab-paper">
          <summary>Decision timeline</summary>
          <Timeline row={row} />
        </details>
      )}
      <div className="lab-row">
        <button aria-pressed={missed} onClick={() => filter(!missed)}>
          Needs review only
        </button>
      </div>
      {report.reviews
        .filter((r) => !missed || r.verdict !== 'correct')
        .map((r, i) => (
          <article className="lab-paper" key={i}>
            <small>
              {r.concept} / {r.verdict}
            </small>
            <h3>{r.question}</h3>
            <p>{r.answer || 'No answer submitted'}</p>
            {Object.entries({
              understood: 'What worked',
              missing: 'Missing concepts',
              misconception: 'Correction',
              improvement: 'How to improve',
              model_answer: 'Model response',
            }).map(
              ([key, label]) =>
                r[key] && (
                  <div key={key}>
                    <strong>{label}</strong>
                    <p>{r[key]}</p>
                  </div>
                ),
            )}
            {r.solution && (
              <div>
                <h3>Worked solution</h3>
                {r.solution.map((s, j) => (
                  <p key={j}>
                    {j + 1}. {s}
                  </p>
                ))}
              </div>
            )}
            <Link className="lab-link" to="/mentor" state={mentor(r)}>
              Ask Mentor about this
            </Link>
          </article>
        ))}
    </>
  );
}
