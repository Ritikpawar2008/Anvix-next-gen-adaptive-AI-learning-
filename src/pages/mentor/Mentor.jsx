import { useCallback, useEffect, useEffectEvent, useRef, useState, lazy, Suspense } from 'react';
import { useLocation, useNavigate } from 'react-router';
import Markdown from 'react-markdown';
import math from 'remark-math';
import katex from 'rehype-katex';
import 'katex/dist/katex.min.css';
import { ArrowUp, History, Plus, Paperclip, Box, PanelRight, Square, X, AudioLines, SlidersHorizontal } from 'lucide-react';
import ConversationHistory from './ConversationHistory';
import Whiteboard from './Whiteboard';
import { applyPlan, validateScene, validateSection } from './scene';
import { request as mentorRequest } from './api';
import { getApiBase } from '../../lib/apiBase';
import { MENTOR_STATUS, createSubmitGuard, resolveStatusLabel, sanitizeErrorMessage } from './status';
import { useAuth } from '../../auth/AuthContext';
import { useLearning } from '../practice/profile';
import StudyPicker from '../study/StudyPicker';
import { LessonPlayer } from './player';
import Controls from './Controls';
import Voice from './Voice';
import './mentor.css';
const Model = lazy(() => import('./Model'));
const InteractiveLab = lazy(() => import('./InteractiveLab'));
const modes = ['Learn', 'Quick Doubt', 'Practice', 'Revision'];
const empty = () => ({
  title: 'New lesson',
  topic: '',
  mode: 'Learn',
  messages: [],
  documents: [],
  canvas: [],
  revision: 0,
});
function unpack(row) {
  if (
    !modes.includes(row.mode) ||
    !Array.isArray(row.messages) ||
    !Array.isArray(row.documents) ||
    row.messages.some(
      (m) =>
        !['teacher', 'student'].includes(m.role) ||
        typeof m.text !== 'string' ||
        (m.role === 'teacher' && (!Array.isArray(m.commands) || !Array.isArray(m.sources))),
    )
  ) {
    throw Error('This lesson could not be restored. Check its saved data.');
  }
  row.messages.forEach((m) => {
    if (m.section) validateSection(m.section);
  });
  return { ...row, canvas: validateScene(row.canvas) };
}
export default function Mentor() {
  const { accessToken, session } = useAuth();
  const teaching = useLearning()?.settings?.teaching;
  const request = useCallback((...args) => mentorRequest(accessToken, ...args), [accessToken]);
  const { search, state } = useLocation();
  const navigate = useNavigate();
  const query = new URLSearchParams(search);
  const [lesson, setLesson] = useState(() => ({
    ...empty(),
    topic: query.get('topic') || '',
    mode: query.has('topic') && !query.has('learn') ? 'Revision' : 'Learn',
  }));
  const [epoch, setEpoch] = useState(0);
  const [history, setHistory] = useState(null);
  const [panel, setPanel] = useState(false);
  const [recording, setRecording] = useState(false);
  const [levelOverride, setLevel] = useState(null);
  const level = levelOverride ?? (teaching?.difficulty && teaching.difficulty !== 'Adaptive'
    ? teaching.difficulty.toLowerCase() : 'auto');
  const [pending, setPending] = useState('');
  const [statusText, setStatusText] = useState(MENTOR_STATUS.preparing);
  const [error, setError] = useState('');
  const [review,checkAnswer]=useState(null)
  const [draft, setDraft] = useState(() =>
    state?.practiceOwner === session?.user?.id && typeof state?.practiceQuestion === 'string'
      ? state.practiceQuestion.slice(0,4000) : query.get('learn')?.slice(0,180) || ''
  );
  const [failedQuestion, setFailedQuestion] = useState('');
  const [finishing, setFinishing] = useState(false);
  const retry = !!error && !!failedQuestion && failedQuestion === draft.trim();
  const [partial, setPartial] = useState('');
  const [edits, setEdits] = useState(0);
  const dirty = edits > 0;
  const [autoSaving, setAutoSaving] = useState(false);
  const [model, setModel] = useState('');
  const [lab, setLab] = useState(null);
  const [playback, showPlayer] = useState({ voice: true, rate: 1 });
  const board = useRef(null),
    stream = useRef(null),
    abort = useRef(null),
    submitGuard = useRef(createSubmitGuard());
  const revision = useRef(0),
    saving = useRef(null),
    savedGeneration = useRef(0),
    failedGeneration = useRef(-1),
    generation = useRef(0);
  const message = useRef(null);
  const submission = useRef(null);
  const changed = useCallback(() => {
    generation.current++;
    setEdits((n) => n + 1);
  }, []);
  const [player] = useState(
    () =>
      new LessonPlayer({
        request,
        update: showPlayer,
        error: setError,
        status: (stage) => setStatusText(resolveStatusLabel(stage)),
      }),
  );
  useEffect(() => {
    player.connect(() => board.current, changed);
    return () => player.dispose();
  }, [player, changed]);
  useEffect(() => {
    if (!teaching) return;
    player.setVoice(teaching.voice && teaching.language !== 'Marathi', teaching.language);
    player.setSpeed({Slow:0.75, Balanced:1, Fast:1.25}[teaching.pace]);
  }, [player, teaching]);
  const configured = getApiBase() !== null;
  const install = useCallback(
    (row) => {
      const restored = unpack(row);
      player.load(restored.messages, restored.playback);
      setLevel(row.messages.at(-1)?.requested_level ?? null);
      setRecording(false);
      revision.current = row.revision;
      savedGeneration.current = generation.current;
      setLesson(restored);
      setEdits(0);
      setDraft('');
      checkAnswer(null);
      setHistory(null);
      setModel('');
      setLab(null);
      setEpoch((n) => n + 1);
    },
    [player],
  );
  const currentId = useEffectEvent(() => lesson.id);
  useEffect(() => {
    const id = new URLSearchParams(search).get('session');
    if (!id || currentId() === id) return;
    const controller = new AbortController();
    const timer = setTimeout(() => {
      setPending('Loading lesson');
      request('/sessions/' + encodeURIComponent(id), 'GET', undefined, controller.signal)
        .then((row) => {
          if (!controller.signal.aborted) install(row);
        })
        .catch((e) => {
          if (!controller.signal.aborted) setError(e.message);
        })
        .finally(() => {
          if (!controller.signal.aborted) setPending('');
        });
    }, 0);
    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [search, install, request]);
  useEffect(() => () => abort.current?.abort(), []);
  useEffect(() => {
    if (stream.current) stream.current.scrollTop = stream.current.scrollHeight;
  }, [lesson.messages, pending, partial]);
  useEffect(() => {
    if (!dirty && pending !== 'Thinking') return;
    const warn = (e) => {
      e.preventDefault();
      e.returnValue = '';
    };
    const checkLink = (e) => {
      if (!e.target.closest('a[href]') || e.ctrlKey || e.metaKey || e.shiftKey) return;
      if (!window.confirm('Leave with unsaved lesson changes?')) {
        e.preventDefault();
        e.stopPropagation();
      }
    };
    window.addEventListener('beforeunload', warn);
    document.addEventListener('click', checkLink, true);
    return () => {
      window.removeEventListener('beforeunload', warn);
      document.removeEventListener('click', checkLink, true);
    };
  }, [dirty, pending]);
  const save = useCallback(async () => {
    while (saving.current) await saving.current;
    if (!lesson.id || savedGeneration.current === generation.current) return;
    const count = generation.current;
    const task = request('/sessions/' + lesson.id + '/canvas', 'PUT', {
      revision: revision.current,
      canvas: board.current.read(),
      playback: player.snapshot(),
    }).then((row) => {
      revision.current = row.revision;
      savedGeneration.current = count;
      if (count === generation.current) setEdits(0);
    });
    saving.current = task;
    try {
      await task;
    } finally {
      saving.current = null;
    }
  }, [lesson.id, request, player]);
  useEffect(() => {
    if (!edits || !lesson.id || pending || autoSaving || failedGeneration.current === generation.current)
      return;
    const timer = setTimeout(() => {
      const attempt = generation.current;
      setAutoSaving(true);
      save()
        .catch((e) => {
          failedGeneration.current = attempt;
          setError(e.message + ' Use Save to retry.');
        })
        .finally(() => setAutoSaving(false));
    }, 1100);
    return () => clearTimeout(timer);
  }, [edits, lesson.id, pending, save, autoSaving]);
  function selectLesson(row) {
    install(row);
    navigate({ search: row.id ? '?session=' + encodeURIComponent(row.id) : '' }, { replace: true });
  }
  async function ensureSession() {
    if (lesson.id) {
      if (saving.current) await saving.current;
      if (dirty || player.cursor) await save();
      return lesson.id;
    }
    const topic = lesson.topic.trim() || draft.trim().slice(0, 90) || 'Whiteboard lesson';
    const row = await request('/sessions', 'POST', {
      topic,
      infer_topic: !lesson.topic.trim(),
      mode: lesson.mode,
      canvas: board.current.read(),
    });
    revision.current = row.revision;
    savedGeneration.current = generation.current;
    setLesson((old) => ({ ...old, id: row.id, title: row.title, topic: row.topic }));
    navigate({ search: '?session=' + encodeURIComponent(row.id) }, { replace: true });
    setEdits(0);
    return row.id;
  }
  async function run(label, fn, submitted = draft) {
    if (!submitGuard.current.tryEnter()) return;
    player.pause();
    setFailedQuestion('');
    setError('');
    setStatusText(MENTOR_STATUS.thinking);
    setPending(label);
    try {
      await fn();
    } catch (e) {
      if (label === 'Thinking' && !abort.current?.signal.aborted) setFailedQuestion(submitted.trim());
      setError(sanitizeErrorMessage(e?.message));
    } finally {
      player.cancelPrime();
      submitGuard.current.exit();
      setPending('');
      setStatusText(MENTOR_STATUS.thinking);
      setPartial('');
    }
  }
  function send(question = draft, finish = retry && submission.current?.finish === true) {
    if (!question.trim() || submitGuard.current.isActive() || pending || recording) return;
    player.pause();
    setDraft(question);
    setFinishing(finish);
    run(
      'Thinking',
      async () => {
        const controller = new AbortController();
        abort.current = controller;
        const id = await ensureSession();
        if (controller.signal.aborted) return;
        const key = JSON.stringify([id, revision.current, question.trim(), lesson.mode, level, finish, review]);
        if (submission.current?.key !== key)
          submission.current = { key, id: crypto.randomUUID(), finish };
        const row = await request(
          '/chat',
          'POST',
          {
            session_id: id,
            review_index: review,
            request_id: submission.current.id,
            finish,
            revision: revision.current,
            question: question.trim(),
            mode: lesson.mode,
            stream: true,
            guided: true,
            level,
          },
          controller.signal,
          (delta) => {
            setStatusText(MENTOR_STATUS.generating);
            setPartial((text) => text + delta);
          },
          (stage) => setStatusText(resolveStatusLabel(stage)),
          () => {player.cancelPrime();setPartial('');},
          sentence=>player.prime(sentence,controller.signal),
        );
        if (controller.signal.aborted) return;
        setStatusText(MENTOR_STATUS.whiteboard);
        const answer = row.messages.at(-1);
        unpack(row);
        applyPlan(board.current.read(), answer.commands, answer.section);
        player.load(row.messages, row.playback,true);
        revision.current = row.revision;
        setLesson((old) => ({ ...row, canvas: old.canvas }));
        if (row.warning) setError(row.warning);
        setEdits(0);
        setDraft('');
        checkAnswer(null);
        setStatusText(MENTOR_STATUS.ready);
        if (teaching?.autoplay !== false) player.play();
      },
      question,
    );
  }
  async function leave() {
    if (saving.current) await saving.current;
    if ((dirty || player.cursor) && lesson.id) await save();
    else if (dirty && !window.confirm('Discard this unsaved board?')) return false;
    return true;
  }
  function saveBoard() {
    if (configured)
      return run('Saving', async () => {
        if (lesson.id) await save();
        else await ensureSession();
      });
    const url = URL.createObjectURL(
      new Blob([JSON.stringify(board.current.read())], { type: 'application/json' }),
    );
    const link = document.createElement('a');
    link.href = url;
    link.download = 'anvix-board.json';
    link.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
    setEdits(0);
  }
  function upload(file) {
    if (!file) return;
    run('Reading material', async () => {
      if (file.size > 4 * 1024 * 1024) throw Error('Choose a file under 4 MB.');
      const id = await ensureSession();
      const form = new FormData();
      form.append('file', file);
      form.append('revision', revision.current);
      const row = await request('/sessions/' + id + '/documents', 'POST', form);
      revision.current = row.revision;
      setLesson((old) => ({ ...old, documents: row.documents }));
    });
  }

  function newConversation() {
    run('Starting lesson', async () => {
      if (await leave()) selectLesson(empty());
    });
  }
  const answer = lesson.messages[playback.message] ?? lesson.messages.at(-1);
  const completed = playback.finished && answer?.completed;
  function lessonPhase() {
    if (pending === 'Thinking') {
      if (finishing) return 'Completing';
      return answer?.check || answer?.pending_check ? 'Reviewing your reply' : 'Preparing';
    }
    if (!playback.active) return '';
    if (completed) return 'Completed';
    if (playback.finished) return 'Waiting for you';
    if (!playback.playing) return 'Paused';
    if (lesson.mode === 'Revision') return 'Revising';
    if (answer?.completed && playback.number === playback.total) return 'Completing';
    return playback.message < lesson.messages.length - 1 ? 'Continuing' : 'Teaching';
  }
  return (
    <div className="mentor">
      <header className="mentor-head">
        <div className="mentor-identity">
          <AudioLines size={22} />
          <h1 id="workspace-title" tabIndex={-1}>
            AI Mentor
          </h1>
        </div>
        <div className="mentor-title">
          <strong title={playback.title || lesson.title}>{playback.title || lesson.title}</strong>
          <small>
            {pending === 'Thinking'
              ? statusText
              : pending ||
                (autoSaving ? 'Saving' : dirty ? 'Unsaved changes' : lesson.id ? 'Saved' : 'Ready')}
          </small>
        </div>
        <button
          title="Lesson history"
          aria-label="Lesson history"
          disabled={!!pending}
          aria-expanded={!!history}
          onClick={() =>
            history
              ? setHistory(null)
              : run('Loading history', async () => {
                  setPanel(false);
                  setHistory(await request('/sessions'));
                })
          }
        >
          <History size={18} />
          <span>History</span>
        </button>
        <button
          title="Transcript"
          aria-label="Transcript"
          aria-expanded={panel}
          onClick={() => {
            setHistory(null);
            setPanel(!panel);
          }}
        >
          <PanelRight size={18} />
          <span>Transcript</span>
        </button>
        <button
          className="mentor-dark"
          aria-label="New lesson"
          disabled={!!pending}
          onClick={newConversation}
        >
          <Plus size={18} />
          <span>New lesson</span>
        </button>
      </header>
      {(error || !configured) && (
        <div role="status" className="mentor-warning">
          {error ||
            'Local board only · Save downloads a board file. Set VITE_API_BASE_URL for teaching and history.'}
          {error && <button onClick={() => setError('')}>Dismiss</button>}
        </div>
      )}

      <div className="mentor-stage">
        {history && (
          <ConversationHistory
            items={history}
            current={lesson.id}
            busy={!!pending}
            close={() => setHistory(null)}
            create={newConversation}
            open={(item) =>
              run('Loading lesson', async () => {
                if (await leave()) selectLesson(await request('/sessions/' + item.id));
              })
            }
            rename={(item) =>
              run('Renaming', async () => {
                const title = prompt('Lesson title', item.title)?.trim();
                if (!title || title === item.title) return;
                const row = await request('/sessions/' + item.id, 'PATCH', { title });
                if (item.id === lesson.id) setLesson((old) => ({ ...old, title: row.title }));
                setHistory(await request('/sessions'));
              })
            }
            remove={(item) =>
              run('Deleting', async () => {
                if (!confirm('Delete “' + item.title + '” including its messages, documents and board?'))
                  return;
                await request('/sessions/' + item.id, 'DELETE');
                if (item.id === lesson.id) selectLesson(empty());
                setHistory(await request('/sessions'));
              })
            }
          />
        )}
        <Whiteboard
          key={epoch}
          boardRef={board}
          initial={lesson.canvas}
          messages={lesson.messages}
          messageIndex={playback.message}
          accessToken={accessToken}
          onChange={changed}
          locked={!!pending || !!playback.playing}
          welcome={!lesson.messages.length}
          preparing={pending === 'Thinking'}
          failed={retry && !lesson.messages.length}
          visualState={playback.visualState}
          statusText={statusText}
          saving={pending === 'Saving' || autoSaving}
          onSave={saveBoard}
        />
        {panel && (
          <aside className="mentor-drawer" aria-label="Transcript">
            <header>
              <strong>Lesson transcript</strong>
              <button aria-label="Close transcript" onClick={() => setPanel(false)}>
                <X size={18} />
              </button>
            </header>
            {answer?.objective && <p className="mentor-goal">{answer.objective}</p>}
            <div className="mentor-thread" ref={stream} role="log">
              {!lesson.messages.length && !pending && (
                <p>Your questions and lesson notes will appear here.</p>
              )}
              {lesson.messages.map((m, i) => (
                <article className={'mentor-' + m.role} key={i}>
                  <strong>{m.role === 'student' ? 'You' : 'ANVIX'}</strong>
                  {m.section && (
                    <h3>
                      {m.section.index} · {m.section.title}
                    </h3>
                  )}
                  {m.evaluation && m.evaluation !== 'none' && (
                    <p>
                      <b>
                        {m.evaluation === 'partial'
                          ? 'Partially correct'
                          : m.evaluation === 'correct'
                            ? 'Correct'
                            : 'Needs revision'}
                      </b>{' '}
                      · {m.feedback}
                    </p>
                  )}
                  {m.segments && (
                    <details>
                      <summary>Spoken lesson · {m.segments.length} steps</summary>
                      <ol>
                        {m.segments.map((step, n) => (
                          <li key={n}>{step.subtitle}</li>
                        ))}
                      </ol>
                    </details>
                  )}
                  {m.completed && <LessonSummary summary={m.summary} />}
                  <Markdown
                    skipHtml
                    disallowedElements={['img', 'a']}
                    unwrapDisallowed
                    remarkPlugins={[math]}
                    rehypePlugins={[[katex, { trust: false, maxExpand: 200, maxSize: 10 }]]}
                  >
                    {m.text}
                  </Markdown>
                  {m.role === 'teacher' && (
                    <small>
                      {m.comparison&&<span style={{display:'block'}}>Source check · {m.comparison.outcome} — {m.comparison.difference} {m.comparison.quote&&<q>{m.comparison.quote}</q>}</span>}
                      {m.sources.length
                        ? 'Source context · ' + m.sources.join(', ')
                        : 'General knowledge'}
                      {m.commands.length ? ' · ' + m.commands.length + ' board actions' : ''}
                      {m.level && ' · ' + m.level}
                      <button disabled={!!pending} onClick={()=>{player.pause();checkAnswer(i);setDraft('Check your earlier explanation against my attached material and explain any differences.');setPanel(false)}}>Report or check with source</button>
                      {m.model && <button onClick={() => setModel(m.model)}>Open 3D</button>}
                      {m.interactive && (
                        <button onClick={() => setLab(m.interactive)}>Open Interactive Lab</button>
                      )}
                    </small>
                  )}
                </article>
              ))}

              {pending === 'Thinking' && <article>{draft}</article>}
              {partial && <article style={{ whiteSpace: 'pre-wrap' }}>{partial}</article>}
            </div>
          </aside>
        )}
      </div>
      {!pending && answer?.diagram==='unavailable' && <div role="status" className="mentor-reference">
       {{Hindi:'इस विषय का सही चित्र उपलब्ध नहीं है।',Hinglish:'इस topic का accurate diagram अभी available नहीं है।',Marathi:'अचूक आकृती उपलब्ध नाही.'}[answer.language]||'An accurate diagram is unavailable for this explanation.'}{' '}
       <a target="_blank" rel="noreferrer" href={'https://www.google.com/search?q='+encodeURIComponent(answer.topic+' labelled diagram')}>Search Google for a reference ↗</a>
      </div>}
      {completed && !pending ? (
        <div className="mentor-recap" role="status">
          <LessonSummary summary={answer.summary} />
        </div>
      ) : (
        <div className="mentor-caption" aria-live="polite">
          {pending === 'Thinking'
            ? partial.trim().split(/\n/)[0]?.replace(/[*#`$]/g,'').slice(0,220)||statusText
            : pending ||
              (playback.loading ? 'Starting narration...' : '') ||
              (playback.finished && answer?.check) ||
              (teaching?.captions === false && playback.voice && playback.active ? 'Captions off · Open the transcript to read along.' : playback.subtitle) ||
              answer?.text?.slice(0, 170) ||
              'Ask a question to begin a guided lesson.'}
        </div>
      )}
      <Controls
        phase={lessonPhase()}
        finish={
          !answer?.completed && !draft.trim()
            ? () => send('Please recap and finish this lesson.', true)
            : null
        }
        state={playback}
        player={player}
        busy={!!pending || recording}
        ask={(question) => send(question)}
      />
      <footer className="mentor-dock">
        <div className="mentor-settings">
          <select
            aria-label="Teaching mode"
            value={lesson.mode}
            disabled={!!pending}
            onChange={(e) => setLesson((old) => ({ ...old, mode: e.target.value }))}
          >
            {modes.map((m) => (
              <option key={m}>{m}</option>
            ))}
          </select>
          <select aria-label="Learning level" value={level} onChange={(e) => setLevel(e.target.value)}>
            {['auto', 'beginner', 'intermediate', 'advanced'].map((l) => (
              <option value={l} key={l}>
                {l === 'auto' ? 'Auto level' : l[0].toUpperCase() + l.slice(1)}
              </option>
            ))}
          </select>
        </div>
        <div className="mentor-composer">
          <textarea
            ref={message}
            aria-label="Message Mentor"
            placeholder="Ask your mentor…"
            maxLength={4000}
            value={draft}
            disabled={!!pending}
            onFocus={() => player.pause()}
            onChange={(e) => {
              player.pause();
              setDraft(e.target.value);
            }}
            onKeyDown={(e) => {
              if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) {
                e.preventDefault();
                send();
              }
            }}
          />
          <div>
            <StudyPicker disabled={!!pending} accessToken={accessToken} documents={lesson.documents}
              onPick={(rid, remove) => run('Updating material', async () => {
                const id = await ensureSession();
                const row = await request('/sessions/' + id + '/study/' + rid, 'POST', {
                  revision: revision.current, remove,
                });
                revision.current = row.revision;
                setLesson((old) => ({ ...old, documents: row.documents }));
              })} />
            <label className="attach" title="Attach PDF, image or text">
              <Paperclip size={18} />
              <input
                aria-label="Attach material"
                type="file"
                disabled={!!pending}
                accept=".txt,.md,.pdf,.png,.jpg,.jpeg"
                onChange={(e) => {
                  upload(e.target.files[0]);
                  e.target.value = '';
                }}
              />
            </label>
            <button title="Explore 3D" aria-label="Explore 3D" onClick={() => setModel(answer?.model || 'cube')}>
              <Box size={18} />
            </button>
            {answer?.interactive && (
              <button
                title="Interactive lab"
                aria-label="Open interactive model"
                aria-pressed={!!lab}
                onClick={() => setLab((old) => (old?.id === answer.interactive.id ? null : answer.interactive))}
              >
                <SlidersHorizontal size={18} />
              </button>
            )}
            <Voice
              key={epoch + '-' + lesson.messages.length}
              onText={(text) => setDraft((d) => (d + ' ' + text).trim().slice(0, 4000))}
              request={request}
              disabled={!!pending}
              onStart={() => {
                player.pause();
                setError('');
              }}
              onBusy={setRecording}
              onError={setError}
            />
            {pending === 'Thinking' ? (
              <button title="Stop" aria-label="Stop" onClick={() => abort.current?.abort()}>
                <Square size={16} />
              </button>
            ) : (
              <button
                className="mentor-send"
                disabled={!!pending || recording || !draft.trim()}
                onClick={() => send()}
                aria-label={retry ? 'Retry' : 'Send message'}
              >
                {retry ? 'Retry' : <ArrowUp size={19} />}
              </button>
            )}
          </div>
        </div>
        {review!==null&&<small role="status">Checking answer {Math.ceil(review/2)}. Attach a textbook, teacher’s notes or reference image, then send. <button type="button" onClick={()=>{checkAnswer(null);setDraft('')}}>Cancel check</button></small>}
        {lesson.documents.length > 0 && <small>{lesson.documents.map((d) => d.name).join(', ')}</small>}
      </footer>
      {model && (
        <Suspense fallback={<p>Loading 3D…</p>}>
          <Model initial={model} close={() => setModel('')} />
        </Suspense>
      )}
      {lab && (
        <Suspense fallback={<p>Loading interactive lab…</p>}>
          <InteractiveLab key={lab.id} spec={lab} close={() => setLab(null)} />
        </Suspense>
      )}
    </div>
  );
}

function LessonSummary({ summary }) {
  if (!summary) return null;
  return (
    <div>
      <strong>Lesson complete</strong> · {summary.recap}
      <p>
        <b>Covered</b> {summary.concepts.join(', ')} · <b>Latest answer</b> {summary.understanding}
      </p>
      <p>
        <b>Revise</b> {summary.revise.join(' · ') || 'No specific gaps recorded'}
        {summary.next_topic && (
          <>
            {' '}
            · <b>Next</b> {summary.next_topic}
          </>
        )}
      </p>
    </div>
  );
}
