"""Windows-only WinRT en-IN Female voice (Microsoft Heera) fallback for continuous narration.

PLATFORM LIMITATION:
This module relies on Windows WinRT SpeechSynthesizer and is NOT available on Linux or
macOS hosting environments (`local_clip` / `local_lesson_clips` return None when
`os.name != "nt"` or when no `en-IN` Female voice is installed). On Linux production hosts,
a supported cloud TTS provider with active quota is required.

Runs a single PowerShell session per lesson batch using escaped SSML prosody, then joins
segments with a short natural breath pause in Python to produce ONE continuous WAV stream
with exact millisecond-accurate segment timestamps. No external packages or registry edits.
"""
from __future__ import annotations

from array import array
import asyncio
import base64
import io
import os
import subprocess
import sys
import wave
from pathlib import Path
from xml.sax.saxutils import escape

_slots = asyncio.Semaphore(2)
_GAP_SECONDS = 0.22
_TARGET_PEAK = int(32767 * 0.84)

_BATCH_SCRIPT = r"""
$ErrorActionPreference='Stop'
Add-Type -AssemblyName System.Runtime.WindowsRuntime
$null=[Windows.Media.SpeechSynthesis.SpeechSynthesizer,Windows.Media.SpeechSynthesis,ContentType=WindowsRuntime]
$null=[Windows.Media.SpeechSynthesis.SpeechSynthesisStream,Windows.Media.SpeechSynthesis,ContentType=WindowsRuntime]
$voice=[Windows.Media.SpeechSynthesis.SpeechSynthesizer]::AllVoices | Where-Object { $_.Language -eq 'en-IN' -and $_.Gender -eq 'Female' } | Select-Object -First 1
if ($null -eq $voice) { exit 3 }
$synth=New-Object Windows.Media.SpeechSynthesis.SpeechSynthesizer
$bridge=[System.WindowsRuntimeSystemExtensions].GetMethods() | Where-Object { $_.Name -eq 'AsTask' -and $_.IsGenericMethod -and $_.GetParameters().Count -eq 1 -and $_.GetParameters()[0].ParameterType.Name -eq 'IAsyncOperation`1' } | Select-Object -First 1
$asTask=$bridge.MakeGenericMethod([Windows.Media.SpeechSynthesis.SpeechSynthesisStream])
try {
    $synth.Voice=$voice
    while ($null -ne ($line=[Console]::ReadLine())) {
        if ($line -eq 'END') { break }
        $ssml=[Text.Encoding]::UTF8.GetString([Convert]::FromBase64String($line))
        $op=$synth.SynthesizeSsmlToStreamAsync($ssml)
        $stream=[System.IO.WindowsRuntimeStreamExtensions]::AsStreamForRead($asTask.Invoke($null,@($op)).GetAwaiter().GetResult())
        $ms=New-Object IO.MemoryStream
        try {
            $stream.CopyTo($ms)
            $bytes=$ms.ToArray()
            [Console]::WriteLine([string]$bytes.Length)
            [Console]::OpenStandardOutput().Write($bytes,0,$bytes.Length)
            [Console]::OpenStandardOutput().Flush()
        } finally {
            $ms.Dispose()
            $stream.Dispose()
        }
    }
} finally { $synth.Dispose() }
"""


def _build_ssml(text: str, deliberate: bool = False) -> str:
    rate = "-6%" if deliberate else "+4%"
    safe_text = escape(text.strip())
    return (
        '<speak version="1.0" xmlns="http://www.w3.org/2001/10/synthesis" xml:lang="en-IN">'
        f'<prosody rate="{rate}" pitch="+0%">{safe_text}</prosody>'
        "</speak>"
    )


def _normalize_pcm16(raw: bytes) -> bytes:
    """Gently lift 16-bit PCM peak level up to -1.5 dBFS without clipping."""
    if len(raw) < 2 or len(raw) % 2:
        return raw
    samples = array("h")
    samples.frombytes(raw)
    if sys.byteorder != "little":
        samples.byteswap()
    peak = max((abs(s) for s in samples), default=0)
    if peak <= 0 or peak >= _TARGET_PEAK:
        return raw
    gain = min(2.4, _TARGET_PEAK / peak)
    if gain <= 1.05:
        return raw
    for i, s in enumerate(samples):
        val = int(round(s * gain))
        samples[i] = 32767 if val > 32767 else (-32768 if val < -32768 else val)
    if sys.byteorder != "little":
        samples.byteswap()
    return samples.tobytes()


def _join_wav_clips(clips: list[bytes], gap_seconds: float = _GAP_SECONDS) -> tuple[bytes, list[dict[str, float]]]:
    """Concatenate compatible PCM WAV clips into one seamless WAV with exact timelines."""
    out_frames = bytearray()
    params = None
    timeline: list[dict[str, float]] = []
    cursor_frames = 0
    for idx, wav_bytes in enumerate(clips):
        with wave.open(io.BytesIO(wav_bytes), "rb") as wf:
            clip_params = (wf.getnchannels(), wf.getsampwidth(), wf.getframerate())
            if params is None:
                params = clip_params
            elif clip_params != params:
                raise ValueError("Mismatched WAV format across segments")
            nframes = wf.getnframes()
            raw = wf.readframes(nframes)
        channels, sampwidth, rate = params
        start_s = cursor_frames / rate
        end_s = (cursor_frames + nframes) / rate
        timeline.append({"start": round(start_s, 3), "end": round(end_s, 3)})
        out_frames.extend(raw)
        cursor_frames += nframes
        if idx < len(clips) - 1 and gap_seconds > 0:
            gap_frames = int(round(rate * gap_seconds))
            out_frames.extend(b"\x00" * (gap_frames * channels * sampwidth))
            cursor_frames += gap_frames
    if params is None:
        raise ValueError("No audio clips produced")
    channels, sampwidth, rate = params
    pcm_bytes = _normalize_pcm16(bytes(out_frames)) if sampwidth == 2 else bytes(out_frames)
    buf = io.BytesIO()
    with wave.open(buf, "wb") as out:
        out.setparams((channels, sampwidth, rate, 0, "NONE", "NONE"))
        out.writeframes(pcm_bytes)
    return buf.getvalue(), timeline


def _speak_batch(segments: list[tuple[str, bool]]) -> tuple[bytes, list[dict[str, float]]] | None:
    exe = Path(os.environ["SystemRoot"]) / "System32" / "WindowsPowerShell" / "v1.0" / "powershell.exe"
    lines = [
        base64.b64encode(_build_ssml(text, deliberate).encode("utf-8"))
        for text, deliberate in segments
    ]
    payload = b"\n".join(lines) + b"\nEND\n"
    result = subprocess.run(
        [str(exe), "-NoLogo", "-NoProfile", "-NonInteractive", "-Command", _BATCH_SCRIPT],
        input=payload,
        stdout=subprocess.PIPE,
        stderr=subprocess.DEVNULL,
        timeout=max(15, 6 * len(segments)),
        creationflags=subprocess.CREATE_NO_WINDOW,
        check=False,
    )
    if result.returncode != 0 or not result.stdout:
        return None
    raw = result.stdout
    clips: list[bytes] = []
    pos = 0
    while len(clips) < len(segments) and pos < len(raw):
        nl = raw.find(b"\n", pos)
        if nl < 0:
            return None
        try:
            size = int(raw[pos:nl].decode("ascii").strip())
        except ValueError:
            return None
        end = nl + 1 + size
        if size <= 44 or end > len(raw):
            return None
        clip = raw[nl + 1:end]
        if clip[:4] != b"RIFF" or clip[8:12] != b"WAVE":
            return None
        clips.append(clip)
        pos = end
    if len(clips) != len(segments):
        return None
    wav_data, timeline = _join_wav_clips(clips)
    if len(wav_data) > 18 * 1024 * 1024:
        return None
    return wav_data, timeline


async def local_clip(text: str, deliberate: bool = False) -> bytes | None:
    result = await local_lesson_clips([(text, deliberate)])
    return result[0] if result else None


async def local_lesson_clips(segments: list[tuple[str, bool]]) -> tuple[bytes, list[dict[str, float]]] | None:
    """Synthesize one or more (text, deliberate) segments into one continuous en-IN Female WAV."""
    if os.name != "nt" or not segments:
        return None
    try:
        async with asyncio.timeout(max(18, 7 * len(segments))):
            async with _slots:
                return await asyncio.to_thread(_speak_batch, segments)
    except (TimeoutError, OSError, KeyError, ValueError, wave.Error, subprocess.SubprocessError):
        return None
