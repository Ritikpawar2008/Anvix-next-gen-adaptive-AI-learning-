import { useState } from 'react';
import { date } from './api';
export default function Deck({ saved, after, call, update }) {
  const [now] = useState(() => Date.now());
  const cards = saved.metadata.cards;
  const [index, pick] = useState(() =>
    Math.max(
      0,
      cards.findIndex((c) => Date.parse(c.next) <= now),
    ),
  );
  const [flipped, flip] = useState(false),
    [edit, set] = useState(null);
  const card = cards[index];
  function go(i) {
    pick(i);
    flip(false);
    set(null);
  }
  function save(path, method, body, next) {
    after(async (r) => {
      const result = await call('/' + r.id + '/cards' + path, method, { ...body, version: r.version });
      update(result);
      go(next);
    });
  }
  function review(known) {
    save('/' + card.id + '/review', 'POST', { known }, index + 1);
  }
  return (
    <div className="study-panel study-deck">
      <div className="study-row">
        <strong>
          {cards.length} cards · {cards.filter((c) => Date.parse(c.next) <= now).length} due
        </strong>
        <button onClick={() => set({ question: '', answer: '' })}>+ Add card</button>
        {cards.length > 0 && (
          <select aria-label="Select card" value={index} onChange={(e) => go(Number(e.target.value))}>
            {cards.map((c, i) => (
              <option value={i} key={c.id}>
                {i + 1}. {c.question.slice(0, 40)}
              </option>
            ))}
            {!card && <option value={index}>Finished</option>}
          </select>
        )}
      </div>
      {edit ? (
        <form
          onSubmit={(e) => {
            e.preventDefault();
            save(
              '',
              'POST',
              { id: edit.id, card: { question: edit.question, answer: edit.answer } },
              edit.id ? index : cards.length,
            );
          }}
        >
          <label>
            Question
            <textarea
              required
              maxLength={700}
              value={edit.question}
              onChange={(e) => set({ ...edit, question: e.target.value })}
            />
          </label>
          <label>
            Answer
            <textarea
              required
              maxLength={2000}
              value={edit.answer}
              onChange={(e) => set({ ...edit, answer: e.target.value })}
            />
          </label>
          <button className="ink">Save card</button>
          <button type="button" onClick={() => set(null)}>
            Cancel
          </button>
        </form>
      ) : card ? (
        <div>
          <small>
            Card {index + 1} of {cards.length} · Next review {date(card.next)}
          </small>
          <h2>{card.question}</h2>
          {flipped ? (
            <>
              <p>{card.answer}</p>
              <div className="study-row">
                <button onClick={() => review(false)}>Need revision</button>
                <button className="ink" onClick={() => review(true)}>
                  Known
                </button>
              </div>
            </>
          ) : (
            <button className="ink" onClick={() => flip(true)}>
              Reveal answer
            </button>
          )}
          <div className="study-row">
            <button onClick={() => set(card)}>Edit card</button>
            <button
              onClick={() => {
                if (confirm('Remove this card and its review history?'))
                  save('/' + card.id, 'DELETE', {}, Math.max(0, index - 1));
              }}
            >
              Delete card
            </button>
          </div>
          <details>
            <summary>Reviews ({card.reviews.length})</summary>
            {card.reviews.map((v) => (
              <p key={v.at}>
                {new Date(v.at).toLocaleString()} · {v.known ? 'Known' : 'Need revision'}
              </p>
            ))}
          </details>
        </div>
      ) : cards.length ? (
        <>
          <p>End of deck</p>
          <button onClick={() => go(0)}>Study again</button>
        </>
      ) : (
        <p>Add a question and answer to begin.</p>
      )}
    </div>
  );
}
