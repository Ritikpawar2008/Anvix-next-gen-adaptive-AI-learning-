import Deck from './Deck';
import Assistant from './Assistant';
import { Original } from './Files';
import { useState, useRef, useEffect, lazy, Suspense } from 'react';
import { ArrowLeft, Pin, Trash2, Copy, Download } from 'lucide-react';
import { fields, kind, paragraphs } from './api';
const Editor = lazy(() => import('./Editor'));
export default function Resource({ initial, call, uid, exit, open, report, busy, run }) {
  const id = '/' + initial.id,
    type = kind(initial);
  const key = 'anvix:study:' + uid + id;
  const base = () => ({
    ...fields(initial),
    ...(['manual', 'guide'].includes(type)
      ? { editor: initial.metadata?.editor || paragraphs(initial.content) }
      : {}),
  });
  const [draft] = useState(() => {
    try {
      return JSON.parse(sessionStorage.getItem(key));
    } catch {
      return null;
    }
  });
  const [restore, setRestore] = useState(!!draft);
  const [values, setValues] = useState(base);
  const [processing, processingNow] = useState(false);
  const [selection, select] = useState('');
  const [status, setStatus] = useState('Saved');
  const row = useRef(initial),
    latest = useRef(null),
    timer = useRef(null),
    pending = useRef(null);
  const [saved, setSaved] = useState(initial);
  function remember(data) {
    try {
      sessionStorage.setItem(key, JSON.stringify({ version: row.current.version, data }));
    } catch {
      report('Browser draft storage is full. Save before leaving this page.');
    }
  }
  function commit() {
    clearTimeout(timer.current);
    if (pending.current) return pending.current;
    if (!latest.current) return Promise.resolve(row.current);
    setStatus('Saving…');
    pending.current = (async () => {
      try {
        while (latest.current) {
          const data = latest.current;
          if (!data.title.trim()) throw Error('A title is required.');
          const result = await call(id, 'PUT', { ...data, version: row.current.version });
          row.current = result;
          setSaved(result);
          if (latest.current === data) {
            latest.current = null;
            try {
              sessionStorage.removeItem(key);
            } catch {
              /* optional browser recovery */
            }
          } else remember(latest.current);
        }
        setStatus('Saved');
        return row.current;
      } catch (e) {
        setStatus('Not saved');
        report(e.message);
        return null;
      }
    })().finally(() => {
      pending.current = null;
    });
    return pending.current;
  }
  function change(delta) {
    const next = { ...(latest.current || values), ...delta };
    latest.current = next;
    setValues(next);
    setStatus('Unsaved');
    remember(next);
    clearTimeout(timer.current);
    timer.current = setTimeout(commit, 900);
  }
  useEffect(() => {
    function prevent(e) {
      if (latest.current) {
        e.preventDefault();
        e.returnValue = true;
      }
    }
    window.addEventListener('beforeunload', prevent);
    return () => {
      clearTimeout(timer.current);
      window.removeEventListener('beforeunload', prevent);
    };
  }, []);
  const after = (fn) =>
    run(async () => {
      const current = await commit();
      if (current) await fn(current);
    });
  function extract() {
    if (
      saved.extracted_text &&
      !confirm('Replace reviewed text with a fresh extraction? The original file stays unchanged.')
    )
      return;
    after(async (r) => {
      processingNow(true);
      try {
        const next = await call(id + '/extract', 'POST', { version: r.version });
        row.current = next;
        setSaved(next);
        setValues((old) => ({ ...old, pages: undefined }));
      } finally {
        processingNow(false);
      }
    });
  }
  const discard = () => {
    try {
      sessionStorage.removeItem(key);
    } catch {
      /* unavailable */
    }
    setRestore(false);
  };
  if (restore)
    return (
      <article>
        <h2>Unsaved changes to {initial.title}</h2>
        <p>
          {draft.version === initial.version
            ? 'Restore this tab’s draft?'
            : 'The saved version changed. Review the draft before deciding which version to keep.'}
        </p>
        <pre>{JSON.stringify(draft.data, null, 2).slice(0, 4000)}</pre>
        <button
          onClick={() => {
            setRestore(false);
            change(draft.data);
          }}
        >
          Restore and save draft
        </button>
        <button onClick={discard}>Discard draft</button>
        <button onClick={exit}>Keep both and go back</button>
      </article>
    );
  return (
    <article>
      <div className="study-row">
        <button onClick={() => after(exit)} disabled={busy}>
          <ArrowLeft size={16} /> Library
        </button>
        <span role="status">{status}</span>
        <button className="ink" onClick={commit} disabled={busy || status === 'Saving…'}>
          Save
        </button>
        <button
          title="Pin"
          aria-pressed={values.pinned}
          onClick={() => change({ pinned: !values.pinned })}
        >
          <Pin size={17} />
        </button>
        {['manual', 'guide'].includes(type) && (
          <>
            <button
              disabled={busy}
              title="Duplicate"
              onClick={() => after(async () => open(await call(id + '/duplicate', 'POST')))}
            >
              <Copy size={17} />
            </button>
            <button
              title="Export text"
              onClick={() =>
                after((r) => {
                  const a = document.createElement('a');
                  a.href = URL.createObjectURL(new Blob([r.content], { type: 'text/plain' }));
                  a.download = r.title + '.txt';
                  a.click();
                  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
                })
              }
            >
              <Download size={17} />
            </button>
          </>
        )}
        <button
          disabled={busy}
          title="Delete"
          onClick={() => {
            if (confirm('Delete “' + values.title + '” permanently?'))
              run(async () => {
                clearTimeout(timer.current);
                if (pending.current) await pending.current;
                await call(id, 'DELETE', { version: row.current.version });
                discard();
                exit();
              });
          }}
        >
          <Trash2 size={17} />
        </button>
      </div>
      <fieldset disabled={busy}>
        <input
          className="study-title"
          value={values.title}
          maxLength={150}
          aria-label="Title"
          onChange={(e) => change({ title: e.target.value })}
        />
        <div className="study-row">
          {['subject', 'folder'].map((k) => (
            <input
              key={k}
              aria-label={k}
              maxLength={80}
              placeholder={'Add ' + k}
              value={values[k]}
              onChange={(e) => change({ [k]: e.target.value })}
            />
          ))}
          <input
            aria-label="Tags"
            placeholder="Tags, separated by commas"
            defaultValue={values.tags.join(', ')}
            onChange={(e) =>
              change({
                tags: e.target.value
                  .split(',')
                  .map((s) => s.trim())
                  .filter(Boolean),
              })
            }
          />
        </div>
      </fieldset>
      <div id={type === 'document' ? undefined : 'page-1'} className="study-body" inert={busy}>
        {type === 'deck' && (
          <Deck
            {...{ saved, after, call }}
            update={(next) => {
              row.current = next;
              setSaved(next);
            }}
          />
        )}
        {type === 'document' && (
          <>
            <div className="study-row">
              <button className="ink" onClick={extract}>
                {saved.metadata.pages ? 'Extract again' : 'Extract text'}
              </button>
              <span role="status">
                {processing ? 'Processing · extracting text…' : saved.metadata.status}
              </span>
              {saved.metadata.status !== 'ready' && saved.metadata.error}
            </div>
            <div className="study-columns">
              <Original row={saved} call={call} report={report} />
              <section>
                <h2>Review extracted text</h2>
                <p>Check names, formulas and [unclear] passages before using AI.</p>
                {saved.metadata.pages?.map((p, i) => {
                  const pages = values.pages || saved.extracted_text?.split('\f') || [''];
                  return (
                    <label key={i} id={'page-' + (i + 1)}>
                      {saved.metadata.ext === 'pptx'
                        ? 'Slide'
                        : saved.metadata.ext === 'pdf'
                          ? 'Page'
                          : 'Section'}{' '}
                      {i + 1} · {p}
                      <textarea
                        rows={9}
                        value={pages[i] || ''}
                        onSelect={(e) =>
                          select(e.target.value.slice(e.target.selectionStart, e.target.selectionEnd))
                        }
                        onChange={(e) =>
                          change({ pages: pages.map((text, n) => (n === i ? e.target.value : text)) })
                        }
                      />
                    </label>
                  );
                })}
              </section>
            </div>
          </>
        )}
        {values.editor && (
          <Suspense fallback={<p>Opening editor…</p>}>
            <Editor initial={values.editor} change={change} select={select} report={report} />
          </Suspense>
        )}
      </div>
      {type === 'guide' && saved.metadata.source && (
        <details>
          <summary>Original sources · {saved.metadata.source_name}</summary>
          {saved.metadata.references.map((ref, i) => (
            <p key={i}>
              {ref.heading}{' '}
              {ref.sections.map((n) => {
                const src = saved.metadata.source_map?.[n - 1];
                return src ? (
                  <button
                    key={n}
                    onClick={() => after(async () => open(await call('/' + src.id + '/open', 'POST')))}
                  >
                    {src.name} · {src.section}
                  </button>
                ) : (
                  n
                );
              })}
            </p>
          ))}
          <button
            disabled={busy}
            onClick={() =>
              after(async () => open(await call('/' + saved.metadata.source + '/open', 'POST')))
            }
          >
            Open source
          </button>
          <button
            disabled={busy}
            onClick={() =>
              after(async () => {
                const path = '/' + saved.metadata.source;
                const src = await call(path);
                open(
                  await call(path + '/guide', 'POST', {
                    ...saved.metadata.action,
                    version: src.version,
                  }),
                );
              })
            }
          >
            Regenerate from full source as new guide
          </button>
        </details>
      )}
      {type !== 'deck' && <Assistant {...{ after, call, id, busy, selection, select, open }} />}
      {status === 'Not saved' && (
        <button
          onClick={() => {
            if (confirm('Leave with a local draft? Unsaved changes will only be available in this tab.'))
              exit();
          }}
        >
          Leave with draft
        </button>
      )}
    </article>
  );
}
