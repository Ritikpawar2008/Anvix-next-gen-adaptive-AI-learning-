import { applyPlan } from './scene.js';
import { sanitizeErrorMessage } from './status.js';

// Save only data coordinates. Audio handles and partial strokes stay local.
export function validatePlayback(messages, playback) {
  const { current = null, suspended = [] } = playback ?? {};
  const invalid = () => {
    throw Error('Invalid lesson checkpoint. Reopen from history.');
  };
  if (!Array.isArray(suspended) || suspended.length > 8) invalid();
  for (const c of [...suspended, ...(current ? [current] : [])]) {
    const m = messages[c?.message];
    if (
      !Number.isInteger(c?.message) ||
      m?.role !== 'teacher' ||
      !Array.isArray(m.segments) ||
      !Number.isInteger(c.segment) ||
      !m.segments[c.segment] ||
      m.segments.length > 14 ||
      !Number.isFinite(c.fraction) ||
      c.fraction < 0 ||
      c.fraction > 1 ||
      !Number.isInteger(c.revealed) ||
      c.revealed < 0 ||
      c.revealed > m.segments[c.segment].count
    )
      invalid();
    let offset = 0;
    for (const s of m.segments) {
      if (
        typeof s.narration !== 'string' ||
        !s.narration.trim() ||
        s.narration.length > 340 ||
        s.subtitle !== s.narration ||
        !Number.isFinite(s.expected_seconds) ||
        s.expected_seconds <= 0 ||
        s.expected_seconds > 340 ||
        s.start !== offset ||
        !Number.isInteger(s.count) ||
        s.count < 0 ||
        s.count > 24
      )
        invalid();
      offset += s.count;
    }
    if (offset !== m.commands.length || offset > 48) invalid();
  }
  return structuredClone({ current, suspended });
}

function validTimeline(timeline, count) {
  return (
    Array.isArray(timeline) &&
    timeline.length === count &&
    timeline.every(
      (slot) =>
        slot &&
        Number.isFinite(slot.start) &&
        Number.isFinite(slot.end) &&
        slot.start >= 0 &&
        slot.end >= slot.start,
    )
  );
}

export class LessonPlayer {
  constructor({ request, update, error, status }) {
    Object.assign(this, { request, update, error, status });
    this.position = { current: null, suspended: [] };
    this.rate = 1;
    this.voice = true;
    this.source = 'cloud';
    this.voiceNote = '';
    this.visualState = 'idle';
    this.failedMedia = new Set();
    this.cache = new Map();
    this.version = 0;
    this.timeline = null;
  }
  connect(board, changed) {
    Object.assign(this, { board, changed });
  }
  get cursor() {
    return this.position.current;
  }
  get lesson() {
    return this.messages?.[this.cursor?.message];
  }
  get step() {
    return this.lesson?.segments[this.cursor.segment];
  }
  get finished() {
    return (
      this.step && this.cursor.fraction === 1 && this.cursor.segment === this.lesson.segments.length - 1
    );
  }
  snapshot() {
    return structuredClone(this.position);
  }
  publish() {
    this.update({
      active: !!this.step,
      playing: this.playing,
      loading: this.loading,
      rate: this.rate,
      voice: this.voice,
      source: this.source,
      voiceNote: this.voiceNote,
      visualState: this.visualState,
      title: this.lesson?.lesson_title,
      message: this.cursor?.message,
      subtitle: this.step?.subtitle,
      number: (this.cursor?.segment ?? 0) + 1,
      total: this.lesson?.segments.length,
      finished: this.finished,
      canReturn: !!this.position.suspended.length,
    });
  }
  load(messages, playback) {
    const next = validatePlayback(messages, playback);
    this.dispose();
    this.messages = messages;
    this.position = next;
    this.voiceNote = '';
    const lesson = this.lesson;
    if (lesson?.diagram === 'unavailable') this.visualState = 'unavailable';
    else if (lesson?.diagram !== 'none' && lesson?.segments?.length >= 2 && (!lesson.commands || !lesson.commands.length)) {
      this.visualState = 'failed';
    } else if (lesson?.diagram === 'structured_fallback') {
      this.visualState = 'fallback';
    } else {
      this.visualState = 'idle';
    }
    this.publish();
  }
  stop() {
    this.version++;
    this.playing = this.loading = false;
    if (this.frame) cancelAnimationFrame(this.frame);
    this.frame = null;
    if (this.utterance) {
      clearTimeout(this.voiceTimeout);
      this.utterance = null;
      window.speechSynthesis?.cancel();
    }
    if (this.audio) {
      this.audio.onplaying = this.audio.onended = this.audio.onerror = this.audio.onloadedmetadata = this.audio.onpause = null;
      this.audio.pause();
      this.audio.removeAttribute('src');
      if (this.url) URL.revokeObjectURL(this.url);
      this.url = null;
      this.audio = null;
    }
    this.timeline = null;
    this.preview = null;
    this.board()?.cancelPreview();
    if (!this.cursor) this.board()?.highlight?.([]);
  }
  dispose() {
    this.cancelPrime();
    this.stop();
    this.board()?.highlight?.([]);
    for (const entry of this.cache.values()) entry.controller.abort();
    this.cache.clear();
  }
  _syncSpotlight() {
    const board = this.board();
    const step = this.step;
    if (!board?.highlight || !step || !this.lesson) return;
    if (step.count <= 0) {
      board.highlight([]);
      return;
    }
    const ids = this.lesson.commands
      .slice(step.start, step.start + Math.min(this.cursor.revealed, step.count))
      .filter((cmd) => cmd.op !== 'add_figure' && cmd.op !== 'add_image' && cmd.op !== 'focus_region')
      .map((cmd) => cmd.id);
    board.highlight(ids);
  }
  pause() {
    if (!this.playing) return;
    // Finish just the current mark so an interruption cannot erase a
    // half-written label. Future actions stay queued for the same segment.
    if (this.preview) {
      try {
        this.board()?.plan(this.preview.scene, this.preview.focus);
        this.cursor.revealed++;
        this._syncSpotlight();
      } catch {
        this.error('Could not save this mark. Resume to try again.');
      }
    }
    this.stop();
    this.publish();
    this.changed();
  }
  cancelPrime() {
    this.warm?.controller.abort();
    this.warm = null;
  }
  prime() {
    // Full-lesson continuous audio is requested once on lesson start, keeping narration seamless.
  }
  // Cache one continuous audio track per lesson so Pause, Resume, Replay, Next,
  // and Return-after-interruption seek instantly without re-synthesizing.
  fetchLessonAudio(lesson) {
    const segments = lesson.segments;
    const language = lesson.language || this.language || 'English';
    const key = language + ':' + segments.map((s) => (s.deliberate ? 'D:' : 'N:') + s.narration).join('\n');
    let entry = this.cache.get(key);
    if (!entry) {
      const controller = new AbortController();
      const promise = this.request(
        '/voice/speak-lesson',
        'POST',
        {
          language,
          segments: segments.map((s) => ({
            text: s.narration,
            deliberate: !!s.deliberate,
          })),
        },
        controller.signal,
      ).then(
        (res) => ({ res }),
        (error) => ({ error }),
      );
      entry = { controller, promise };
      this.cache.set(key, entry);
      promise.then(({error}) => {
        if (error && this.cache.get(key)===entry) this.cache.delete(key);
      });
      while (this.cache.size > 3) {
        const oldest = this.cache.keys().next().value;
        this.cache.get(oldest)?.controller.abort();
        this.cache.delete(oldest);
      }
    }
    return entry.promise;
  }
  advance(fraction) {
    const board = this.board(),
      c = this.cursor,
      step = this.step;
    if (!board || !step) return;
    c.fraction = Math.min(1, Math.max(c.fraction, fraction));
    const progress = step.count * Math.min(1, c.fraction / 0.9);
    let revealedAny = false;
    while (c.revealed < step.count && progress > c.revealed) {
      try {
        const command = this.lesson.commands[step.start + c.revealed];
        if (!this.preview) {
          this.preview = applyPlan(board.read(), [command], this.lesson.section);
          board.follow?.(command, this.lesson.section, this.lesson.diagram);
        }
        if (progress < c.revealed + 1) {
          const reduceMotion =
            window.matchMedia('(prefers-reduced-motion: reduce)').matches ||
            (typeof document !== 'undefined' && Boolean(document.querySelector?.('.workspace[data-motion="reduce"]')));
          if (!reduceMotion)
            board.animate(this.preview.scene, progress - c.revealed);
          return;
        }
        board.plan(this.preview.scene, this.preview.focus);
        // Only mark the visual action rendered once the board actually holds it (or fallback rendered).
        if (typeof board.hasObject === 'function' && !board.hasObject(command.id)) {
          this.visualState = 'failed';
          this.preview = null;
          this.error('A visual element could not render on the board. Reopen or retry to restore it.');
          break;
        }
        revealedAny = true;
        if (this.lesson.diagram === 'structured_fallback') {
          this.visualState = 'fallback';
        } else if (command.op === 'add_image' || command.op === 'add_figure') {
          this.visualState = 'rendered';
        } else if (this.visualState === 'rendered' || this.visualState === 'annotated') {
          this.visualState = 'annotated';
        } else {
          this.visualState = 'rendered';
        }
      } catch {
        board.cancelPreview();
        this.preview = null;
        this.visualState = 'failed';
        this.error(
          'A drawing instruction could not render on this board. Your other work is preserved.',
        );
        break;
      }
      this.preview = null;
      c.revealed++;
    }
    if (revealedAny || (step.count > 0 && c.revealed > 0)) {
      this._syncSpotlight();
    } else if (step.count === 0) {
      board.highlight?.([]);
    }
  }
  _syncTimeline(t) {
    const timeline = this.timeline;
    if (!timeline || !this.lesson) return;
    const lastIdx = timeline.length - 1;
    let targetIdx = this.cursor.segment;
    while (targetIdx < lastIdx && t >= timeline[targetIdx].end) {
      this.advance(1);
      targetIdx++;
      this.cursor.segment = targetIdx;
      this.cursor.revealed = 0;
      this.cursor.fraction = 0;
      this.publish();
      this.changed();
    }
    const slot = timeline[this.cursor.segment];
    const span = Math.max(0.05, slot.end - slot.start);
    const frac = Math.min(1, Math.max(0, (t - slot.start) / span));
    this.advance(frac);
  }
  async play() {
    if (!this.step || this.playing) return;
    if (this.finished) this.cursor.fraction = 0;
    const version = ++this.version;
    const lesson = this.lesson;
    this.loading = this.voice;
    this.playing = true;
    this.voiceNote = '';
    if (lesson.diagram==='unavailable') {
      this.visualState='unavailable';
    } else if (lesson.diagram !== 'none' && lesson.segments?.length >= 2 && (!lesson.commands || !lesson.commands.length)) {
      this.visualState = 'failed';
      this.error('No diagram was saved for this lesson. Ask ANVIX to explain this topic again to generate a visual.');
    } else if (lesson.diagram === 'structured_fallback') {
      this.visualState = 'fallback';
    } else {
      this.visualState = 'preparing';
    }
    this.publish();
    const startFrac = this.cursor.fraction;
    const clipPromise = this.voice ? this.fetchLessonAudio(lesson) : null;

    // Preload current segment artwork immediately, and remaining figures/images in the background.
    const currentMarks = lesson.commands.slice(this.step.start, this.step.start + this.step.count);
    if (currentMarks.some((c) => c.op === 'add_figure' || c.op === 'add_image')) {
      this.visualState = 'loading';
      this.publish();
      try {
        await this.board()?.prepare?.(currentMarks);
      } catch {
        if (version === this.version) {
          this.visualState = 'failed';
          this.pause();
          this.error('Illustration unavailable. Press Play to retry.');
        }
        return;
      }
      if (version !== this.version) return;
    }
    const allFigures = lesson.commands.filter((c) => c.op === 'add_figure' || c.op === 'add_image');
    if (allFigures.length) {
      this.board()?.prepare?.(allFigures)?.catch(() => {
        if (version === this.version) {
          this.error('An upcoming illustration failed to load; a fallback card will be shown if it stays unavailable.');
        }
      });
    }

    const tickCaptions = () => {
      if (this.version !== version) return;
      const fraction =
        startFrac + ((performance.now() - this.started) * this.rate) / (1000 * this.step.expected_seconds);
      if (Number.isFinite(fraction)) this.advance(fraction);
      if (fraction >= 1) this._advanceCaptionStep();
      else this.frame = requestAnimationFrame(tickCaptions);
    };

    if (!this.voice) {
      this.status?.('ready');
      this.started = performance.now();
      tickCaptions();
      return;
    }

    this.status?.('narrating');
    const { res, error } = await clipPromise;
    if (version !== this.version) return;

    const continueWithCaptions = (notice) => {
      if (version !== this.version) return;
      this.loading = false;
      this.publish();
      this.status?.('ready');
      if (notice) this.error(notice);
      this.started = performance.now();
      tickCaptions();
    };

    if (error) {
      this.source = 'captions';
      const reason = sanitizeErrorMessage(error?.message);
      return continueWithCaptions(
        reason && !reason.startsWith('Unable to connect')
          ? reason + ' Audio is muted; captions and board drawing continue.'
          : 'Narration audio failed to load. Captions and board drawing continue; press Play to retry.',
      );
    }

    const blob = res?.clip ?? res;
    const timeline = validTimeline(res?.timeline, lesson.segments.length) ? res.timeline : null;
    if (!blob || typeof blob.size !== 'number' || !blob.size) {
      this.source = 'captions';
      return continueWithCaptions(
        'Narration returned empty audio. Captions and board drawing continue; press Play to retry.',
      );
    }

    try {
      const voiceId = res?.voice || 'cloud';
      this.source = voiceId === 'windows-en-IN' ? 'local-fallback' : 'cloud';
      this.voiceNote = sanitizeErrorMessage(res?.voiceNote) === 'Unable to connect; your question is saved.'
        ? ''
        : (res?.voiceNote || '');
      this.timeline = timeline;
      this.url = URL.createObjectURL(blob);
      const audio = (this.audio = new Audio(this.url));
      audio.muted = false;
      audio.volume = 1;
      audio.preload = 'auto';
      audio.playbackRate = this.rate;

      const seekTarget = timeline
        ? timeline[this.cursor.segment].start +
          startFrac * Math.max(0.05, timeline[this.cursor.segment].end - timeline[this.cursor.segment].start)
        : 0;

      audio.onloadedmetadata = () => {
        if (version !== this.version) return;
        if (timeline && seekTarget > 0.05 && Number.isFinite(audio.duration)) {
          audio.currentTime = Math.min(seekTarget, Math.max(0, audio.duration - 0.05));
        } else if (!timeline && startFrac > 0 && Number.isFinite(audio.duration)) {
          audio.currentTime = startFrac * audio.duration;
        }
      };

      const tickAudio = () => {
        if (this.version !== version || !this.audio) return;
        if (this.timeline) {
          this._syncTimeline(this.audio.currentTime);
        } else if (Number.isFinite(this.audio.duration) && this.audio.duration > 0) {
          this.advance(this.audio.currentTime / this.audio.duration);
        }
        this.frame = requestAnimationFrame(tickAudio);
      };

      audio.onplaying = () => {
        if (version !== this.version) return;
        if (this.loading) {
          this.loading = false;
          this.publish();
          this.status?.('ready');
        }
        if (!this.frame) tickAudio();
      };
      audio.onpause = () => {
        if (version === this.version && !audio.ended) this.pause();
      };
      audio.onended = () => {
        if (version !== this.version) return;
        const lastIdx = this.lesson.segments.length - 1;
        while (this.cursor.segment < lastIdx) {
          this.advance(1);
          this.cursor.segment++;
          this.cursor.revealed = 0;
          this.cursor.fraction = 0;
        }
        this.advance(1);
        this.stop();
        this.board()?.highlight?.([]);
        this.publish();
        this.changed();
      };
      audio.onerror = () => {
        this.source = 'captions';
        continueWithCaptions(
          'Narration audio could not be decoded or played in this browser. Press Play to retry.',
        );
      };
      await audio.play();
    } catch (e) {
      if (e?.name === 'NotAllowedError') {
        this.pause();
        this.status?.('ready');
        this.error('Audio autoplay was blocked by your browser. Press Play to hear narration.');
      } else {
        this.source = 'captions';
        continueWithCaptions(
          'Narration audio could not play in this browser. Press Play to retry.',
        );
      }
    }
  }
  _advanceCaptionStep() {
    if (!this.step) return;
    this.advance(1);
    this.stop();
    if (!this.finished) {
      this.cursor.segment++;
      Object.assign(this.cursor, { revealed: 0, fraction: 0 });
      this.play();
    } else this.publish();
    this.changed();
  }
  next() {
    if (!this.step) return;
    this.advance(1);
    if (!this.finished) {
      this.cursor.segment++;
      Object.assign(this.cursor, { revealed: 0, fraction: 0 });
      if (this.audio && this.timeline && this.playing) {
        const target = this.timeline[this.cursor.segment].start;
        this.audio.currentTime = target;
        this._syncSpotlight();
        this.publish();
        this.changed();
        return;
      }
      this.stop();
      this.play();
    } else {
      this.stop();
      this.board()?.highlight?.([]);
      this.publish();
    }
    this.changed();
  }
  replay() {
    if (!this.step) return;
    this.cursor.fraction = 0;
    if (this.audio && this.timeline && this.playing) {
      this.audio.currentTime = this.timeline[this.cursor.segment].start;
      this.publish();
      this.changed();
      return;
    }
    this.stop();
    this.changed();
    this.play();
  }
  resumeParent() {
    if (!this.position.suspended.length) return;
    this.stop();
    this.position.current = this.position.suspended.pop();
    this.changed();
    this.play();
  }
  setVoice(value, language = this.language) {
    this.language = language;
    const playing = this.playing;
    this.pause();
    this.voice = value;
    this.publish();
    if (playing) this.play();
  }
  setSpeed(rate) {
    const restart = this.playing && !this.voice;
    if (restart) this.pause();
    this.rate = rate;
    if (this.audio) this.audio.playbackRate = rate;
    this.publish();
    if (restart) this.play();
  }
}
