import { useState } from 'react';
import { Sparkles } from 'lucide-react';

const actions = [
  'Summarize',
  'Explain simply',
  'Detailed notes',
  'Important points',
  'Terminology',
  'Definitions',
  'Chapter-wise material',
  'Key questions',
  'Revision notes',
];
const focus = [
  'Explain this',
  'Simplify this',
  'Give an example',
  'Explain step by step',
  'Define this term',
];
const styles = [
  'Quick revision',
  'Detailed explanation',
  'Exam notes',
  'Chapter-wise',
  'Important definitions',
  'Key formulas',
  'Concept breakdown',
  'Questions and answers',
];
export default function Assistant({ selection, after, call, id, busy, select, open }) {
  const [result, show] = useState(null),
    [action, set] = useState(actions[0]),
    [style, format] = useState(styles[0]);
  const [topic, focusOn] = useState('');
  const [working, wait] = useState('');
  function ask(kind) {
    after(async (r) => {
      wait(kind);
      show(null);
      try {
        const body = { action: kind, style, selection, version: r.version };
        if (kind === 'Flashcards') {
          open(await call(id + '/deck', 'POST', { ...body, topic }));
          return;
        }
        if (kind === 'Study guide') {
          open(await call(id + '/guide', 'POST', body));
          return;
        }
        const data = await call(id + '/assist', 'POST', body);
        show(data);
      } finally {
        wait('');
      }
    });
  }
  return (
    <section className="study-assist">
      <h2>
        <Sparkles size={18} /> Study assistant
      </h2>
      <p>Selected material is sent to Gemini. Check the result against your source.</p>
      {selection && (
        <blockquote>
          {selection.slice(0, 180)}
          <button onClick={() => select('')}>Clear selection</button>
        </blockquote>
      )}
      <div className="study-row">
        <select aria-label="Study action" value={action} onChange={(e) => set(e.target.value)}>
          {[...actions, ...(selection ? focus : [])].map((a) => (
            <option key={a}>{a}</option>
          ))}
        </select>
        <select aria-label="Output style" value={style} onChange={(e) => format(e.target.value)}>
          {styles.map((a) => (
            <option key={a}>{a}</option>
          ))}
        </select>
        <button
          className="ink"
          disabled={busy}
          onClick={() => ask(!selection && focus.includes(action) ? 'Summarize' : action)}
        >
          Ask AI
        </button>
        <button disabled={busy} onClick={() => ask('Study guide')}>
          Generate study guide
        </button>
      </div>
      <div className="study-row">
        <input
          maxLength={120}
          placeholder="Optional topic from source"
          aria-label="Card topic"
          value={topic}
          onChange={(e) => focusOn(e.target.value)}
        />
        <button onClick={() => ask('Flashcards')} disabled={busy}>
          Generate flashcards
        </button>
      </div>
      {working && <p role="status">Preparing your study material…</p>}
      {result && (
        <div className="study-result">
          <small>AI preview · not saved</small>
          <h2>{result.name}</h2>
          {result.sections.map((s, i) => (
            <section key={i}>
              <strong>{s.heading}</strong>
              <p>{s.explanation}</p>
              <small>
                {s.extra
                  ? 'Additional explanation'
                  : s.sources.map((n) => (
                      <a key={n} href={'#page-' + n}>
                        Source {n}
                      </a>
                    ))}
              </small>
            </section>
          ))}
        </div>
      )}
    </section>
  );
}
