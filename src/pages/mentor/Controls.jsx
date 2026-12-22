import { Pause, Play, RotateCcw, SkipForward, Volume2, VolumeX, CornerUpLeft } from 'lucide-react';

export default function Controls({ state, player, busy, ask, phase, finish }) {
  const { playing, loading, active, finished, voice, voiceNote, number, total, canReturn, rate } = state;
  const play = playing ? 'Pause' : finished ? 'Play last step' : 'Play';
  const sound = voice ? 'Mute narration' : 'Unmute narration';
  return (
    <div className="mentor-player" role="group" aria-label="Lesson controls">
      {phase && <small role="status">{phase}</small>}
      {active && (
        <>
          <button
            className="mentor-play"
            disabled={busy}
            aria-label={play}
            title={play}
            onClick={() => (playing ? player.pause() : player.play())}
          >
            {playing ? <Pause size={17} /> : <Play size={17} />}
          </button>
          <small aria-label="Lesson step">
            {number} / {total}
          </small>
          <button
            title="Replay step"
            aria-label="Replay step"
            disabled={busy}
            onClick={() => player.replay()}
          >
            <RotateCcw size={17} />
          </button>
          <button
            title="Next step"
            aria-label="Next step"
            disabled={busy || finished}
            onClick={() => player.next()}
          >
            <SkipForward size={17} />
          </button>
        </>
      )}
      <button title={sound} aria-label={sound} disabled={busy} onClick={() => player.setVoice(!voice)}>
        {voice ? <Volume2 size={18} /> : <VolumeX size={18} />}
      </button>
      <select
        aria-label="Narration speed"
        value={rate}
        onChange={(e) => player.setSpeed(Number(e.target.value))}
      >
        {[0.6, 0.75, 1, 1.25, 1.5, 2].map((n) => (
          <option key={n} value={n}>
            {n}×
          </option>
        ))}
      </select>
      {active && (
        <select
          disabled={busy}
          aria-label="Ask a follow-up"
          value=""
          onChange={(e) => ask(e.target.value)}
        >
          <option value="" disabled>
            Ask…
          </option>
          <option value="Please explain that step again.">Explain again</option>
          <option value="Explain this step more simply.">Simplify</option>
          <option value="Give me a different example of this step.">Another example</option>
        </select>
      )}
      {active && !canReturn && finish && (
        <button disabled={busy} onClick={finish}>
          Finish &amp; recap
        </button>
      )}
      {canReturn && (
        <button disabled={busy} className="mentor-return" onClick={() => player.resumeParent()}>
          <CornerUpLeft size={16} />
          Continue lesson
        </button>
      )}
      {loading && <small role="status">Starting narration...</small>}
      {!loading && voiceNote && (
        <small role="status" className="mentor-voice-note" title={voiceNote}>
          Backup voice (en-IN)
        </small>
      )}
    </div>
  );
}
