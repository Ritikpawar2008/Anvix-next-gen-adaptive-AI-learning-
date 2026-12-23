import { useEffect, useEffectEvent, useRef, useState } from 'react';
export default function Assessment({ row, api, run, show, busy, exit, report }) {
  const [answers, set] = useState(row.responses);
  const [index, pick] = useState(0);
  const [state, status] = useState('Saved');
  const saved = useRef(row),
    pending = useRef(null),
    latest = useRef(row.responses);
  const mission = row.kind === 'challenge';
  const url = '/evaluator/' + row.kind + '/' + row.id;
  const [offset] = useState(() => Date.now() - Date.parse(row.server_time));
  const [clock, tick] = useState(() => Date.parse(row.server_time));
  const remaining = row.deadline
    ? Math.max(0, Math.ceil((Date.parse(row.deadline) - clock) / 1000))
    : null;
  const expired = remaining === 0;
  const questions = row.environment.questions,
    q = questions[index];
  useEffect(() => {
    if (!row.deadline) return;
    const timer = setInterval(() => tick(Date.now() - offset), 500);
    return () => clearInterval(timer);
  }, [offset, row.deadline]);
  async function save() {
    if (pending.current) return pending.current;
    pending.current = (async () => {
      while (latest.current !== saved.current.responses) {
        const values = latest.current;
        status('Saving…');
        const next = await api(url, 'PUT', { answers: values, revision: saved.current.revision });
        saved.current = { ...next, responses: values };
        show(next);
      }
      status('Saved');
    })()
      .catch((e) => {
        status('Unsaved · retry');
        throw e;
      })
      .finally(() => {
        pending.current = null;
      });
    return pending.current;
  }
  function change(value) {
    const copy = answers.map((v, i) => (i === index ? value : v));
    latest.current = copy;
    set(copy);
    status('Unsaved');
  }
  const flush = useEffectEvent(() => save().catch((e) => report(e.message)));
  useEffect(() => {
    if (state !== 'Unsaved' || expired) return;
    const timer = setTimeout(() => flush(), 400);
    return () => clearTimeout(timer);
  }, [answers, state, expired]);
  useEffect(() => {
    function before(e) {
      if (latest.current !== saved.current.responses) {
        e.preventDefault();
        e.returnValue = true;
      }
    }
    window.addEventListener('beforeunload', before);
    return () => window.removeEventListener('beforeunload', before);
  }, []);
  function finish() {
    if (!expired && !answers.some((a) => a.trim()))
      return report('Answer at least one question before submission.');
    if (!expired && answers.some((a) => !a.trim()) && !confirm('Submit with unanswered questions?'))
      return;
    run('Evaluating your reasoning…', async () => {
      if (!expired) await save();
      else if (pending.current) await pending.current.catch(() => {});
      show(await api(url + '/submit', 'POST', { revision: saved.current.revision }));
    });
  }
  const attempted = useRef(false);
  const auto = useEffectEvent(finish);
  useEffect(() => {
    if (!expired || attempted.current || busy) return;
    attempted.current = true;
    if (saved.current.responses.some((a) => a.trim()) || pending.current) auto();
  }, [expired, busy]);
  return (
    <section className="lab-paper">
      {row.environment.week && (
        <p>
          Required weekly test · Each question counts equally. Partial credit earns half marks.
          Unanswered questions earn no marks. Save and return or confirm a partial submission.
        </p>
      )}
      <div className="lab-header">
        <strong>
          {mission ? 'Step' : 'Question'} {index + 1} / {questions.length}
        </strong>
        <span>
          {remaining === null
            ? 'Untimed'
            : Math.floor(remaining / 60) + ':' + String(remaining % 60).padStart(2, '0')}{' '}
          · {state}
        </span>
      </div>
      <div className="lab-row">
        {questions.map((_, i) => (
          <button
            key={i}
            aria-label={'Question ' + (i + 1)}
            aria-current={i === index ? 'step' : undefined}
            onClick={() => pick(i)}
          >
            {i + 1}
            {answers[i].trim() ? ' ✓' : ''}
          </button>
        ))}
      </div>
      {mission && (
        <>
          <div className="lab-feature">
            <small>MISSION BRIEF</small>
            <p>{row.environment.brief}</p>
          </div>
          {index > 0 && (
            <details>
              <summary>Previous decision</summary>
              <p>{answers[index - 1] || 'No response'}</p>
            </details>
          )}
          <details key={index}>
            <summary>Show a hint</summary>
            <p>{q.hint}</p>
          </details>
          {q.starter && (
            <>
              <pre>{q.starter}</pre>
              <button disabled={!!answers[index] || !!busy} onClick={() => change(q.starter)}>
                Use starter code
              </button>
            </>
          )}
        </>
      )}
      {expired && (
        <p role="status">Time is up. Only answers saved before the deadline can be marked.</p>
      )}
      <fieldset disabled={!!busy || expired}>
        <legend>
          {q.prompt}
          {q.numeric && ' · Enter just the number in the requested units (±' + q.tolerance + ')'}
          {q.multiple && ' · Select all that apply'}
        </legend>
        {q.options.length ? (
          q.options.map((option) => (
            <button
              key={option}
              className="lab-option"
              aria-pressed={
                q.multiple
                  ? JSON.parse(answers[index] || '[]').includes(option)
                  : answers[index] === option
              }
              onClick={() => {
                if (!q.multiple) return change(option);
                const selections = new Set(JSON.parse(answers[index] || '[]'));
                if (selections.has(option)) selections.delete(option);
                else selections.add(option);
                change(selections.size ? JSON.stringify([...selections]) : '');
              }}
            >
              {option}
            </button>
          ))
        ) : (
          <textarea
            className={q.starter ? 'lab-code' : ''}
            aria-label="Your reasoning"
            rows={6}
            maxLength={6000}
            value={answers[index]}
            onChange={(e) => change(e.target.value)}
            placeholder="Explain your reasoning…"
          />
        )}
      </fieldset>
      <div className="lab-row">
        <button
          disabled={!!busy}
          onClick={() =>
            run('Saving answers…', async () => {
              if (!expired) await save();
              exit();
            })
          }
        >
          {expired ? 'Exit' : 'Save & exit'}
        </button>
        {index < questions.length - 1 && !expired ? (
          <button className="lab-primary" onClick={() => pick(index + 1)}>
            Next {mission ? 'step' : 'question'} →
          </button>
        ) : (
          <button disabled={!!busy} className="lab-primary" onClick={finish}>
            Submit for feedback
          </button>
        )}
      </div>
      {row.deadline && (
        <small>
          Time continues after you leave. When the timer ends, ANVIX submits saved answers here or
          on reopening.
        </small>
      )}
    </section>
  );
}
