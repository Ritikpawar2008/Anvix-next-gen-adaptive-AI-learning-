import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { Highlighter, ZoomIn, ZoomOut, Maximize, Download, Save, WandSparkles } from 'lucide-react';
import { mountBoard } from './board';

const actions = {
  'Undo AI': WandSparkles,
  'Zoom out': ZoomOut,
  'Zoom in': ZoomIn,
  Fit: Maximize,
  'Export PNG': Download,
  Save,
};

export default function Whiteboard({
  boardRef,
  initial,
  onChange,
  onSave,
  locked,
  saving,
  welcome,
  preparing,
  failed,
  visualState,
  statusText,
  messages,
  messageIndex,
  accessToken,
}) {
  const host = useRef(null);
  const tokenRef = useRef(accessToken);
  useEffect(() => {
    tokenRef.current = accessToken;
  }, [accessToken]);
  const getToken = useCallback((stale) => tokenRef.current?.(stale), []);
  const [status, setStatus] = useState({});
  useLayoutEffect(() => {
    const api = mountBoard(host.current, initial, onChange, setStatus, getToken);
    boardRef.current = api;
    return () => {
      boardRef.current = null;
      api.dispose();
    };
  }, [boardRef, initial, onChange, getToken]);
  useLayoutEffect(() => {
    boardRef.current?.sections(messages, messageIndex);
  }, [boardRef, messages, messageIndex, initial]);
  const disabled = { 'Undo AI': !status.ai, Save: saving };
  return (
    <section className="mentor-board" aria-label="Interactive teaching board">
      {status.total > 0 && (
        <div className="mentor-section-nav" role="group" aria-label="Board sections">
          <button
            aria-label="Previous section"
            disabled={status.section <= 1}
            onClick={() => boardRef.current.jump(-1)}
          >
            ↑
          </button>
          <span title={status.heading}>
            Section {status.section} / {status.total} · {status.heading}
          </span>
          <button
            aria-label="Next section"
            disabled={status.section >= status.total}
            onClick={() => boardRef.current.jump(1)}
          >
            ↓
          </button>
        </div>
      )}
      <div className="mentor-board-header">
        <strong>Teaching Board</strong>
        <span>{status.zoom || 100}%</span>
        {Object.entries(actions).map(([name, Icon]) => (
          <button
            key={name}
            title={name}
            aria-label={name}
            disabled={(locked && !['Zoom in', 'Zoom out', 'Fit'].includes(name)) || disabled[name]}
            onClick={() => (name === 'Save' ? onSave() : boardRef.current.action(name))}
          >
            <Icon size={17} />
          </button>
        ))}
      </div>
      <div className="mentor-paper" inert={locked}>
        <div ref={host} className="mentor-canvas" />
        {preparing && status.empty && (
          <div className="mentor-welcome" role="status" aria-live="polite">
            <p className="mentor-board-status">{statusText || 'Preparing lesson...'}</p>
          </div>
        )}
        {!preparing && failed && status.empty && (
          <div className="mentor-welcome" role="status">
            <p>Unable to connect; your question is saved. Press Retry to try again.</p>
          </div>
        )}
        {!preparing && !failed && !welcome && status.empty && visualState === 'failed' && (
          <div className="mentor-welcome mentor-visual-empty" role="status">
            <p className="mentor-board-status">
              No visual diagram was saved for this turn. Ask ANVIX to explain this topic again to generate a labeled illustration.
            </p>
          </div>
        )}
        {welcome && status.empty && !locked && !preparing && !failed && (
          <div className="mentor-welcome">
            <svg
              className="mentor-sketch"
              viewBox="0 0 210 102"
              fill="none"
              stroke="currentColor"
              strokeLinecap="round"
              strokeLinejoin="round"
              strokeWidth="2.6"
              aria-hidden="true"
            >
              <path strokeDasharray="5 6" d="M10 79Q63 100 74 68C86 32 42 57 74 78Q99 92 126 56" />
              <path fill="var(--accent-cyan-subtle)" d="M101 36L183 9L154 78L136 53L119 67L122 46Z" />
              <path fill="var(--accent-cyan)" d="M122 46L183 9L132 50L119 67Z" />
              <path
                stroke="var(--accent-cyan)"
                d="M79 15v15M72 22h14M186 66v19M177 75h18M164 89v7M160 93h8"
              />
            </svg>
            <h2>
              What shall we{' '}
              <em>
                explore?
                <svg viewBox="0 0 190 15" aria-hidden="true">
                  <path
                    d="M4 12Q71 -1 185 7Q111 6 57 12"
                    stroke="currentColor"
                    strokeWidth="4"
                    strokeLinecap="round"
                    fill="none"
                  />
                </svg>
              </em>
            </h2>
            <p>Ask any topic by text or voice to begin your visual lesson.</p>
          </div>
        )}
      </div>
      {!locked && status.note && (
        <aside className="mentor-inspect" aria-label="Illustration detail">
          <span>{status.note}</span>
          {status.sourceUrl && status.sourceUrl.startsWith('https://') && (
            <a href={status.sourceUrl} target="_blank" rel="noopener noreferrer">
              View original source ↗
            </a>
          )}
          {status.licenseUrl && status.licenseUrl.startsWith('https://') && (
            <a href={status.licenseUrl} target="_blank" rel="noopener noreferrer">
              View license ↗
            </a>
          )}
          <button onClick={() => boardRef.current.action('Mark')} aria-pressed={!!status.marked}>
            <Highlighter size={16} /> {status.marked ? 'Unmark' : 'Highlight'}
          </button>
        </aside>
      )}
      <div className="mentor-board-foot" role="status">
        {status.msg ||
          (locked
            ? ''
            : status.note
              ? 'Click another label or empty space to close'
              : status.total > 0
                ? 'Scroll for sections · Click any label for details'
                : '')}
      </div>
    </section>
  );
}
