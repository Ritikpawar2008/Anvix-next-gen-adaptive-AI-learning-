import { Upload } from './Files';
import { useMemo, useEffect, useCallback, useState, useRef } from 'react';
import {
  NotebookPen,
  FileText,
  BookMarked,
  Layers,
  Clock3,
  LayoutGrid,
  Plus,
  ArrowUpRight,
  Pin,
} from 'lucide-react';
import { useAuth } from '../../auth/AuthContext';
import { client, kind, date, organize } from './api';
import Resource from './Resource';
import './study.css';
const tabs = {
  all: ['Overview', LayoutGrid],
  manual: ['My Notes', NotebookPen],
  document: ['Uploaded Documents', FileText],
  guide: ['AI Study Guides', BookMarked],
  deck: ['Flashcards', Layers],
  recent: ['Recently Opened', Clock3],
};
export default function Study() {
  const { session, accessToken } = useAuth();
  const call = useMemo(() => client(accessToken), [accessToken]);
  const [additional, include] = useState([]);
  const [making, make] = useState(''),
    [source, pick] = useState('');
  const [upload, setUpload] = useState(null);
  const [rows, setRows] = useState(null),
    [active, open] = useState(null),
    [tab, setTab] = useState('all');
  const [error, report] = useState(''),
    [busy, setBusy] = useState(false),
    lock = useRef(false);
  const [q, search] = useState(''),
    [result, results] = useState(null),
    [filters, filter] = useState({}),
    [sort, order] = useState('updated_at');
  const [now] = useState(() => Date.now());
  const [reload, refresh] = useState(0);
  const exit = useCallback(() => {
    open(null);
    refresh((n) => n + 1);
  }, []);
  const run = useCallback(async (fn) => {
    if (lock.current) return;
    lock.current = true;
    setBusy(true);
    report('');
    try {
      await fn();
    } catch (e) {
      report(e.message);
    } finally {
      lock.current = false;
      setBusy(false);
    }
  }, []);
  useEffect(() => {
    if (active) return;
    const c = new AbortController();
    call('', 'GET', undefined, { signal: c.signal })
      .then((data) => {
        if (!c.signal.aborted) setRows(data);
      })
      .catch((e) => {
        if (!c.signal.aborted) report(e.message);
      });
    return () => c.abort();
  }, [call, reload, active]);
  useEffect(() => {
    if (active || !q.trim()) return;
    const c = new AbortController();
    const timer = setTimeout(
      () =>
        call('?q=' + encodeURIComponent(q.trim()), 'GET', undefined, { signal: c.signal })
          .then((data) => {
            if (!c.signal.aborted) results({ q, data, reload });
          })
          .catch((e) => {
            if (!c.signal.aborted) report(e.message);
          }),
      300,
    );
    return () => {
      clearTimeout(timer);
      c.abort();
    };
  }, [q, call, reload, active]);
  function create() {
    run(async () => open(await call('', 'POST', { title: 'Untitled note' })));
  }
  const list = rows || [],
    by = (k) => list.filter((r) => kind(r) === k);
  const filtered = organize(
    q.trim() ? (result?.q === q && result?.reload === reload ? result.data : []) : list,
    filters,
    sort,
    now,
  );
  const looking = q.trim() || Object.values(filters).some(Boolean) || sort !== 'updated_at';
  const due = by('deck').filter((d) => Date.parse(d.due) <= now);
  const recent = list.filter((r) => r.opened).sort((a, b) => b.opened.localeCompare(a.opened));
  function items(data, empty) {
    return data.length ? (
      data.map((r) => {
        const Icon = tabs[kind(r)][1];
        return (
          <button
            className="study-item"
            key={r.id}
            disabled={busy}
            onClick={() => run(async () => open(await call('/' + r.id + '/open', 'POST')))}
          >
            <i>
              <Icon size={20} />
            </i>
            <span>
              <strong>{r.title}</strong>
              <small>
                {[r.subject, r.folder, r.status, date(r.updated_at)].filter(Boolean).join(' · ')}
              </small>
            </span>
            {r.pinned && <Pin size={15} />}
            <ArrowUpRight size={17} />
          </button>
        );
      })
    ) : (
      <p className="study-empty">{empty}</p>
    );
  }
  return (
    <div className="study">
      {error && (
        <div className="study-alert" role="alert">
          {error}{' '}
          <button
            onClick={() => {
              report('');
              refresh((n) => n + 1);
            }}
          >
            {active ? 'Dismiss' : 'Retry'}
          </button>
        </div>
      )}
      {busy && <p role="status">Working…</p>}
      {active ? (
        <Resource
          key={active.id}
          initial={active}
          uid={session.user.id}
          {...{ call, exit, open, report, busy, run }}
        />
      ) : (
        <>
          <header>
            <div>
              <small>ANVIX / LIBRARY</small>
              <h1 id="workspace-title" tabIndex={-1}>
                Notes & Study
              </h1>
            </div>
            <button disabled={busy} className="ink" onClick={create}>
              <Plus size={18} />
              New note
            </button>
          </header>
          <nav aria-label="Library sections">
            {Object.entries(tabs).map(([k, [title, Icon]]) => (
              <button
                key={k}
                aria-current={tab === k ? 'page' : undefined}
                onClick={() => {
                  setTab(k);
                  search('');
                  filter({});
                  order('updated_at');
                }}
              >
                <Icon size={16} />
                {title}
              </button>
            ))}
          </nav>
          <div className="study-row">
            <input
              type="search"
              aria-label="Search library"
              className="study-search"
              placeholder="Search notes, documents, guides and tags"
              maxLength={120}
              value={q}
              onChange={(e) => {
                search(e.target.value);
                if (e.target.value) setTab('all');
              }}
            />
            <select aria-label="Sort" value={sort} onChange={(e) => order(e.target.value)}>
              <option value="updated_at">Last edited</option>
              <option value="created_at">Newest first</option>
              <option value="title">Title A–Z</option>
            </select>
            <button
              aria-pressed={!!filters.pinned}
              onClick={() => filter({ ...filters, pinned: !filters.pinned })}
            >
              <Pin size={15} />
              Favorites
            </button>
          </div>
          <details>
            <summary>Filters</summary>
            <div className="study-row">
              {Object.entries({
                subject: 'Subject',
                folder: 'Folder',
                tags: 'Tag',
                ext: 'File type',
                status: 'Processing status',
              }).map(([k, label]) => (
                <select
                  aria-label={label}
                  key={k}
                  value={filters[k] || ''}
                  onChange={(e) => filter({ ...filters, [k]: e.target.value })}
                >
                  <option value="">{label}</option>
                  {[...new Set(list.flatMap((r) => r[k] || []))].sort().map((val) => (
                    <option key={val}>{val}</option>
                  ))}
                </select>
              ))}
              <label>
                <input
                  type="checkbox"
                  checked={!!filters.week}
                  onChange={(e) => filter({ ...filters, week: e.target.checked })}
                />{' '}
                Last 7 days
              </label>
              <button
                onClick={() => {
                  search('');
                  filter({});
                  order('updated_at');
                }}
              >
                Clear filters
              </button>
            </div>
          </details>
          <div className="study-row study-actions">
            <button onClick={() => make('deck')}>Create flashcards</button>
            <button onClick={() => make('guide')}>Generate study guide</button>
            <button onClick={() => setUpload('file')}>Upload document</button>
            <button onClick={() => setUpload('scan')}>Scan handwriting</button>
          </div>
          {making && (
            <section className="study-panel">
              <h2>{making === 'guide' ? 'Generate a study guide' : 'Create flashcards'}</h2>
              <p>Choose a source to send to Gemini. Review extracted text first.</p>
              <div className="study-row">
                <select
                  aria-label="Source"
                  value={source}
                  onChange={(e) => {
                    pick(e.target.value);
                    include([]);
                  }}
                >
                  <option value="">Choose material</option>
                  {list
                    .filter(
                      (r) =>
                        kind(r) !== 'deck' &&
                        (kind(r) !== 'document' || ['ready', 'partial'].includes(r.status)),
                    )
                    .map((r) => (
                      <option key={r.id} value={r.id}>
                        {r.title}
                      </option>
                    ))}
                </select>
                {source && (
                  <details>
                    <summary>Combine with other material ({additional.length}/5)</summary>
                    {list
                      .filter(
                        (r) =>
                          r.id !== source &&
                          kind(r) !== 'deck' &&
                          (kind(r) !== 'document' || ['ready', 'partial'].includes(r.status)),
                      )
                      .map((r) => (
                        <label key={r.id} style={{ display: 'block' }}>
                          <input
                            type="checkbox"
                            disabled={additional.length >= 5 && !additional.includes(r.id)}
                            checked={additional.includes(r.id)}
                            onChange={(e) =>
                              include(
                                e.target.checked
                                  ? [...additional, r.id]
                                  : additional.filter((id) => id !== r.id),
                              )
                            }
                          />{' '}
                          {r.title}
                        </label>
                      ))}
                  </details>
                )}
                <button
                  disabled={busy || !source}
                  className="ink"
                  onClick={() =>
                    run(async () => {
                      const src = await call('/' + source);
                      const created = await call('/' + source + '/' + making, 'POST', {
                        version: src.version,
                        additional,
                        action: making === 'guide' ? 'Study guide' : 'Flashcards',
                        style: 'Detailed explanation',
                      });
                      make('');
                      pick('');
                      include([]);
                      open(created);
                    })
                  }
                >
                  Generate
                </button>
                {making === 'deck' && (
                  <button
                    onClick={() =>
                      run(async () => {
                        open(await call('/decks', 'POST', { title: 'Untitled deck' }));
                        make('');
                      })
                    }
                  >
                    Start an empty deck
                  </button>
                )}
                <button onClick={() => make('')}>Cancel</button>
              </div>
            </section>
          )}
          {upload && (
            <Upload
              hand={upload === 'scan'}
              accessToken={accessToken}
              close={() => setUpload(null)}
              open={(r) => {
                setUpload(null);
                open(r);
              }}
            />
          )}
          {!rows ? (
            !error && <p role="status">Loading your library…</p>
          ) : tab === 'all' && !looking ? (
            <>
              <section className="study-overview">
                {['manual', 'document', 'guide', 'deck'].map((k) => {
                  const Icon = tabs[k][1];
                  return (
                    <button key={k} onClick={() => setTab(k)}>
                      <Icon />
                      <strong>{by(k).length}</strong>
                      {tabs[k][0]}
                    </button>
                  );
                })}
              </section>
              <aside>
                {due.length ? (
                  <button onClick={() => setTab('deck')}>
                    Review {due.length} due {due.length === 1 ? 'deck' : 'decks'} →
                  </button>
                ) : by('document').some((d) => d.status !== 'ready') ? (
                  <button onClick={() => setTab('document')}>Finish reviewing your uploads →</button>
                ) : (
                  <p>
                    {by('manual').length
                      ? 'Try active recall. Create a deck from your latest note.'
                      : 'Capture a new idea or upload material to start studying.'}
                  </p>
                )}
              </aside>
              <div className="study-columns">
                <section>
                  <h2>Recently opened</h2>
                  {items(recent.slice(0, 5), 'Open a resource to find it here.')}
                </section>
                <section>
                  <h2>New notes</h2>
                  {items(by('manual').slice(0, 5), 'Start with a new note.')}
                </section>
              </div>
            </>
          ) : (
            <section>
              <h2>{tab === 'all' ? 'Library results' : tabs[tab][0]}</h2>
              {q.trim() && (result?.q !== q || result?.reload !== reload) ? (
                <p role="status">Searching…</p>
              ) : (
                items(
                  tab === 'recent'
                    ? recent.filter((r) => filtered.includes(r))
                    : filtered.filter((r) => tab === 'all' || kind(r) === tab),
                  looking ? 'No matching material.' : 'No resources here yet.',
                )
              )}
            </section>
          )}
        </>
      )}
    </div>
  );
}
