import { useEffect, useRef, useState } from 'react';
import { Mic, Square, AudioLines } from 'lucide-react';
import { recording } from './recording';

function release(job) {
  clearTimeout(job.timer);
  job.stream?.getTracks().forEach((track) => track.stop());
}
export default function Voice({ request, disabled, onStart, onBusy, onText, onError }) {
  const current = useRef(null);
  const [status, setStatus] = useState('');
  useEffect(
    () => () => {
      const job = current.current;
      if (job) {
        current.current = null;
        job.controller.abort();
        release(job);
      }
    },
    [],
  );
  async function listen() {
    if (current.current) {
      if (current.current.recorder?.state === 'recording') current.current.recorder.stop();
      else {
        current.current.controller.abort();
        release(current.current);
        current.current = null;
        setStatus('');
        onBusy(false);
      }
      return;
    }
    onStart();
    if (!navigator.mediaDevices?.getUserMedia || !window.MediaRecorder) {
      onError('Voice recording needs a compatible browser on HTTPS or localhost. You can still type.');
      return;
    }
    const job = { controller: new AbortController() };
    current.current = job;
    const finish = () => {
      release(job);
      if (current.current === job) {
        current.current = null;
        setStatus('');
        onBusy(false);
      }
    };
    setStatus('Requesting microphone');
    onBusy(true);
    try {
      job.stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      if (current.current !== job) return release(job);
      const mimeType = ['audio/webm;codecs=opus', 'audio/mp4', 'audio/ogg;codecs=opus'].find((m) =>
        MediaRecorder.isTypeSupported(m),
      );
      if (!mimeType) throw Error();
      const recorder = (job.recorder = new MediaRecorder(job.stream, {
        mimeType,
        audioBitsPerSecond: 64000,
      }));
      const parts = [];
      recorder.ondataavailable = (e) => parts.push(e.data);
      recorder.onerror = () => {
        if (current.current === job) onError('Recording failed. Retry or type your question.');
        finish();
      };
      recorder.onstop = async () => {
        release(job);
        if (current.current !== job) return;
        setStatus('Transcribing');
        try {
          const blob = await recording(new Blob(parts, { type: mimeType }));
          if (current.current !== job) return;
          const result = await request('/voice/transcribe', 'POST', blob, job.controller.signal);
          if (current.current === job) onText(result.text);
        } catch (e) {
          if (current.current === job) onError(e.message);
        } finally {
          finish();
        }
      };
      recorder.start();
      setStatus('Listening');
      job.timer = setTimeout(() => {
        if (recorder.state === 'recording') recorder.stop();
      }, 60000);
    } catch (e) {
      if (current.current === job)
        onError(
          e.name === 'NotAllowedError'
            ? 'Microphone blocked. Allow it in browser settings or type your question.'
            : 'No compatible microphone available. You can still type.',
        );
      finish();
    }
  }
  const label = status === 'Listening' ? 'Stop recording' : status ? 'Cancel recording' : 'Ask by voice';
  return (
    <>
      {status && (
        <span className="mentor-listening" role="status">
          {status}…
        </span>
      )}
      <button
        title={label}
        aria-label={label}
        className="mentor-mic"
        disabled={disabled && !status}
        onClick={listen}
      >
        {status === 'Listening' ? (
          <Square size={15} />
        ) : status ? (
          <AudioLines size={18} />
        ) : (
          <Mic size={18} />
        )}
      </button>
    </>
  );
}
