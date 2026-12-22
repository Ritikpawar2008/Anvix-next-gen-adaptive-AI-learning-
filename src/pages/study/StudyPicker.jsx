import { useRef, useState } from 'react';
import { Library } from 'lucide-react';
import { client } from './api';

export default function StudyPicker({ accessToken, documents, onPick, disabled }) {
  const dialog = useRef(null);
  const [list, set] = useState([]),
    [status, report] = useState('');
  async function load() {
    dialog.current.showModal();
    report('Loading…');
    try {
      const rows = await client(accessToken)();
      set(rows.filter((r) => r.source_type !== 'deck' && !documents.some((d) => d.id === r.id)));
      report('');
    } catch (e) {
      report(e.message);
    }
  }
  function pick(id, remove) {
    dialog.current.close();
    onPick(id, remove);
  }
  return (
    <>
      <button
        disabled={disabled}
        aria-label="Attach from Notes & Study"
        title="Attach from Notes & Study"
        onClick={load}
      >
        <Library size={18} />
      </button>
      <dialog
        ref={dialog}
        aria-label="Study material"
        style={{
          margin: 'auto',
          padding: 22,
          borderRadius: 18,
          width: 'min(90vw,460px)',
          maxHeight: '70vh',
          background: 'var(--bg-card)',
        }}
      >
        <h2>Notes & Study</h2>
        {documents.map((d) => (
          <p key={d.id}>
            {d.name} <button onClick={() => pick(d.id, true)}>Detach</button>
          </p>
        ))}
        <p role="status">
          {status ||
            (list.length ? 'Attach saved text as lesson context' : 'No further material available.')}
        </p>
        {!status &&
          list.map((r) => (
            <p key={r.id}>
              <button onClick={() => pick(r.id, false)}>{r.title}</button>
            </p>
          ))}
        <button onClick={() => dialog.current.close()}>Close</button>
      </dialog>
    </>
  );
}
