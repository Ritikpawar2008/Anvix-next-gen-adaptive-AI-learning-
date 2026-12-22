import { UNAVAILABLE_MESSAGE, sanitizeErrorMessage } from './status.js';
import { getApiBase } from '../../lib/apiBase.js';

export async function readNdjsonStream(result, signal, onDelta, onStatus, onReset,onPrime) {
  const reader = result.body.pipeThrough(new TextDecoderStream()).getReader();
  let rest = '';
  try {
    while (true) {
      const { value, done } = await reader.read();
      if (done) break;
      rest += value;
      const lines = rest.split('\n');
      rest = lines.pop();
      for (const line of lines) {
        if (!line) continue;
        const part = JSON.parse(line);
        if (part.error) throw Error(sanitizeErrorMessage(part.error));
        if (part.reset) onReset?.();
        if (part.status) onStatus?.(part.status);
        if (part.delta) onDelta?.(part.delta);
        if (typeof part.prime==='string'&&part.prime.length<=340)onPrime?.(part.prime);
        if (part.lesson) return part.lesson;
      }
    }
    throw Error(UNAVAILABLE_MESSAGE);
  } catch (e) {
    if (signal?.aborted) throw Error('Generation stopped.', { cause: e });
    if (e instanceof SyntaxError || e instanceof TypeError)
      throw Error(UNAVAILABLE_MESSAGE, { cause: e });
    throw Error(sanitizeErrorMessage(e?.message), { cause: e });
  } finally {
    reader.releaseLock();
  }
}

export async function request(accessToken, path, method = 'GET', body, signal, onDelta, onStatus, onReset,onPrime) {
  const base = getApiBase();
  if (base === null) throw Error('Set VITE_API_BASE_URL to connect Mentor. The whiteboard still works here.');
  const token = await accessToken();
  const upload = body instanceof FormData || body instanceof Blob;
  const timeout = AbortSignal.timeout(140000);
  async function send(bearer) {
    try {
      return await fetch(base + '/api/v1/mentor' + path, {
        method,
        headers: {
          Authorization: 'Bearer ' + bearer,
          ...(upload ? {} : { 'Content-Type': 'application/json' }),
        },
        body: upload ? body : JSON.stringify(body),
        signal: signal ? AbortSignal.any([signal, timeout]) : timeout,
        redirect: 'error',
      });
    } catch {
      throw Error(signal?.aborted ? 'Generation stopped.' : UNAVAILABLE_MESSAGE);
    }
  }
  let result = await send(token);
  if (result.status === 401 && !signal?.aborted) {
    result = await send(await accessToken(token));
  }
  if (result.ok && result.headers.get('Content-Type')?.includes('application/x-ndjson')) {
    return readNdjsonStream(result, signal, onDelta, onStatus, onReset,onPrime);
  }
  if (result.ok && result.headers.get('Content-Type')?.startsWith('audio/')) {
    const clip = await result.blob();
    let timeline = null;
    const rawTimeline = result.headers.get('X-Mentor-Timeline');
    if (rawTimeline) {
      try {
        const parsed = JSON.parse(rawTimeline);
        if (Array.isArray(parsed)) timeline = parsed;
      } catch {
        timeline = null;
      }
    }
    return {
      clip,
      voice: result.headers.get('X-Mentor-Voice'),
      voiceNote: result.headers.get('X-Mentor-Voice-Note') || '',
      timeline,
    };
  }
  const data = await result.json().catch(() => null);
  if (!result.ok || !data) throw Error(sanitizeErrorMessage(data?.detail));
  return data;
}
