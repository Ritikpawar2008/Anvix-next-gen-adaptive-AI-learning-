import { useEffect, useState } from 'react';
import { useAuth } from '../../auth/AuthContext';
import { useLearning } from '../practice/profile';
import { Upload } from '../study/Files';

const labels = {
  institution: 'Board or institution',
  course: 'Course',
  semester: 'Semester',
  subjects: 'Subjects',
  units: 'Units, chapters and topics · one per line',
  outcomes: 'Learning outcomes and assessment details',
  assessment: 'Marks and examination details',
  exam_date: 'Exam date · YYYY-MM-DD',
  prerequisites: 'Prerequisites · topic → prerequisite (one pair per line)',
  difficulty: 'Estimated difficulty · topic | easy, medium or hard',
  uncertainty: 'Uncertain text · check against the original',
};
const blank = Object.fromEntries(Object.keys(labels).map((k) => [k, '']));

export default function Syllabus({ onDirty }) {
  const { api } = useLearning(),
    { accessToken } = useAuth();
  const [docs, setDocs] = useState([]),
    [file, setFile] = useState(null),
    [form, set] = useState(blank),
    [busy, wait] = useState(''),
    [msg, tell] = useState(''),
    [upload, show] = useState(false);
  useEffect(() => {
    const c = new AbortController();
    api('/notes', 'GET', undefined, { signal: c.signal })
      .then((rows) => setDocs(rows.filter((x) => x.source_type === 'document')))
      .catch((e) => {
        if (!c.signal.aborted) tell(e.message);
      });
    return () => c.abort();
  }, [api]);
  async function run(label, fn) {
    wait(label);
    tell('');
    try {
      await fn();
    } catch (e) {
      tell(e.message);
    } finally {
      wait('');
    }
  }
  function display(row) {
    setFile(row);
    set({ ...blank, ...row.metadata.syllabus });
    onDirty(false);
  }
  async function propose(row) {
    const path = '/notes/' + row.id;
    if (!row.extracted_text) {
      row = await api(path + '/extract', 'POST', { version: row.version });
      display(row);
    }
    if (!row.extracted_text)
      throw Error('No readable text. Enter a corrected outline below or retry extraction.');
    set({ ...blank, ...(await api(path + '/syllabus', 'POST', { version: row.version })) });
    onDirty(true);
    tell(
      'Proposed outline only. Check every field and remove any uncertain topics before confirming.',
    );
  }
  async function save(outline) {
    if (
      outline?.uncertainty.trim() &&
      !confirm(
        'Have you checked the uncertain text against the original and corrected the outline?',
      )
    )
      return;
    await api('/notes/' + file.id + '/syllabus', 'PUT', { version: file.version, outline });
    setDocs((ds) => ds.map((d) => (d.id === file.id ? { ...d, verified: !!outline } : d)));
    onDirty(false);
    setFile(null);
    tell(
      outline
        ? 'Syllabus confirmed. You can add another semester.'
        : 'Removed from academic context. The original stays in Notes.',
    );
  }
  return (
    <>
      <p>
        Upload one syllabus per semester or review an existing Notes document. Only confirmed
        outlines inform lessons and practice. Extraction and outline suggestions use Gemini.
      </p>
      {!file && !upload && (
        <button className="ps-primary" onClick={() => show(true)}>
          Upload syllabus
        </button>
      )}
      {upload && (
        <Upload
          accessToken={accessToken}
          close={() => show(false)}
          open={(row) => {
            show(false);
            setDocs((d) => [row, ...d]);
            display(row);
            run('Reading syllabus…', () => propose(row));
          }}
        />
      )}
      {busy && (
        <p role="status" className="anvix-loader">
          {busy}
        </p>
      )}
      {msg && <p role="alert">{msg}</p>}
      {!file && !upload && (
        <>
          <h3>Private documents</h3>
          {docs.map((d) => (
            <button
              key={d.id}
              disabled={!!busy}
              onClick={() => run('Opening…', async () => display(await api('/notes/' + d.id)))}
            >
              {d.title} · {d.verified ? 'Confirmed' : 'Review'}
            </button>
          ))}
        </>
      )}
      {file && (
        <fieldset disabled={!!busy}>
          <h3>{file.title}</h3>
          <button
            onClick={() =>
              run('Downloading…', async () => {
                const a = document.createElement('a');
                a.href = URL.createObjectURL(
                  await api('/notes/' + file.id + '/file', 'GET', undefined, { blob: true }),
                );
                a.download = file.metadata.filename;
                a.click();
                setTimeout(() => URL.revokeObjectURL(a.href), 30000);
              })
            }
          >
            Download original
          </button>
          <button
            onClick={() => {
              if (confirm('Replace the draft with a new suggestion?'))
                run('Preparing outline…', () => propose(file));
            }}
          >
            Suggest outline
          </button>
          {file.metadata.error && <p role="alert">{file.metadata.error}</p>}
          <details>
            <summary>Check extracted text</summary>
            <p style={{ whiteSpace: 'pre-wrap', maxHeight: 300, overflow: 'auto' }}>
              {file.extracted_text || 'No extracted text'}
            </p>
          </details>
          {Object.entries(labels).map(([k, label]) => (
            <label key={k}>
              {label}
              <textarea
                rows={k === 'units' ? 6 : 2}
                value={form[k]}
                onChange={(e) => {
                  onDirty(true);
                  set({ ...form, [k]: e.target.value });
                }}
              />
            </label>
          ))}
          <div className="ps-actions">
            {file.metadata.syllabus && (
              <button
                onClick={() => {
                  if (confirm('Stop using this syllabus?')) run('Removing…', () => save(null));
                }}
              >
                Remove from context
              </button>
            )}
            <button
              onClick={() => {
                onDirty(false);
                setFile(null);
                tell('');
              }}
            >
              Cancel
            </button>
            <button
              className="ps-primary"
              disabled={!form.subjects.trim() || !form.units.trim()}
              onClick={() => run('Saving…', () => save(form))}
            >
              Confirm reviewed syllabus
            </button>
          </div>
        </fieldset>
      )}
    </>
  );
}
