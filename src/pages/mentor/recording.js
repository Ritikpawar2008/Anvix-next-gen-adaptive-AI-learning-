// Normalize browser-specific MediaRecorder containers to the same PCM WAV
// format used by the server's speech round-trip test. One minute is < 2 MiB.
export function wave(samples, sampleRate) {
  if (!samples.length || samples.length > 61 * sampleRate)
    throw Error('Record a question under one minute.');
  const data = new DataView(new ArrayBuffer(44 + samples.length * 2));
  function tag(offset, value) {
    for (let i = 0; i < value.length; i++) data.setUint8(offset + i, value.charCodeAt(i));
  }
  tag(0, 'RIFF');
  data.setUint32(4, data.byteLength - 8, true);
  tag(8, 'WAVEfmt ');
  data.setUint32(16, 16, true);
  data.setUint16(20, 1, true);
  data.setUint16(22, 1, true);
  data.setUint32(24, sampleRate, true);
  data.setUint32(28, sampleRate * 2, true);
  data.setUint16(32, 2, true);
  data.setUint16(34, 16, true);
  tag(36, 'data');
  data.setUint32(40, data.byteLength - 44, true);
  for (let i = 0; i < samples.length; i++)
    data.setInt16(44 + i * 2, Math.round(Math.max(-1, Math.min(1, samples[i])) * 32767), true);
  return new Blob([data], { type: 'audio/wav' });
}

export async function recording(blob) {
  if (blob.size > 3 * 1024 * 1024) throw Error('Recording exceeds 3 MB. Try a shorter question.');
  if (!window.OfflineAudioContext) return blob;
  const decoder = new OfflineAudioContext(1, 1, 16000);
  const audio = await decoder.decodeAudioData(await blob.arrayBuffer()).catch(() => null);
  return audio ? wave(audio.getChannelData(0), audio.sampleRate) : blob;
}
