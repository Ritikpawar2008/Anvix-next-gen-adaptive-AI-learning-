import { useEffect, useRef, useState } from 'react';
import { UploadCloud, X } from 'lucide-react';
import { getApiBase } from '../../lib/apiBase';

const getUploadUrl = () => {
  const base = getApiBase();
  if (base === null) throw Error('Configure the ANVIX API address to continue.');
  return `${base}/api/v1/notes/upload`;
};

export function Upload({ hand, accessToken, open, close }) {
  const [file, choose] = useState(null),
    [progress, set] = useState(null),
    [error, report] = useState('');
  const uploadId = useRef(null);
  const active = useRef(null);
  useEffect(
    () => () => {
      active.current?.abort();
      active.current = null;
    },
    [],
  );
  async function send(f) {
    if (!f || active.current) return;
    if (f !== file) uploadId.current = crypto.randomUUID();
    choose(f);
    report('');
    if (f.size > (location.hostname.endsWith('.vercel.app')?4194304:10485760) || !f.size || !/\.(pdf|docx|pptx|txt|md|jpe?g|png|webp)$/i.test(f.name)) {
      report('Choose a supported, nonempty file within the upload limit.');
      return;
    }
    const xhr = new XMLHttpRequest();
    active.current = xhr;
    set(0);
    function fail(message) {
      active.current = null;
      set(null);
      report(message);
    }
    try {
      const token = await accessToken();
      if (active.current !== xhr) return;
      xhr.open('POST', getUploadUrl());
      xhr.setRequestHeader('Authorization', 'Bearer ' + token);
      xhr.setRequestHeader('X-Upload-Id', uploadId.current);
      xhr.setRequestHeader('X-File-Name', encodeURIComponent(f.name));
      xhr.setRequestHeader('Content-Type', 'application/octet-stream');
      xhr.timeout = 90000;
      xhr.responseType = 'json';
      xhr.upload.onprogress = (e) => {
        if (e.lengthComputable) set(Math.floor((100 * e.loaded) / e.total));
      };
      xhr.onload = () => {
        if (xhr.status === 201) {
          active.current = null;
          open(xhr.response);
        } else
          fail(
            typeof xhr.response?.detail === 'string'
              ? xhr.response.detail
              : 'Upload failed. Please retry.',
          );
      };
      xhr.onerror = xhr.ontimeout = () =>
        fail('Connection interrupted. Check the library before retrying.');
      xhr.onabort = () => fail('Upload cancelled.');
      xhr.send(f);
    } catch (e) {
      fail(e.message);
    }
  }
  return (
    <div
      className="study-panel"
      onDragOver={(e) => e.preventDefault()}
      onDrop={(e) => {
        e.preventDefault();
        send(e.dataTransfer.files[0]);
      }}
    >
      <div className="study-row">
        <h2>{hand ? 'Scan handwritten notes' : 'Upload a document'}</h2>
        <button aria-label="Close upload" disabled={progress !== null} onClick={close}>
          <X size={18} />
        </button>
      </div>
      <p>Drop a PDF, DOCX, PPTX, TXT, Markdown, JPG, PNG or WebP here. Up to {location.hostname.endsWith('.vercel.app')?4:10} MB.</p>
      <p>Originals stay private. Image and scanned page transcription sends the pages to Gemini.</p>
      <label className="study-file">
        <UploadCloud size={19} />
        Choose file
        <input
          disabled={progress !== null}
          type="file"
          accept=".pdf,.docx,.pptx,.txt,.md,image/png,image/jpeg,image/webp"
          onChange={(e) => {
            send(e.target.files[0]);
            e.target.value = '';
          }}
        />
      </label>
      {hand && (
        <label className="study-file">
          Use camera
          <input
            type="file"
            disabled={progress !== null}
            accept="image/*"
            capture="environment"
            onChange={(e) => send(e.target.files[0])}
          />
        </label>
      )}
      {progress !== null && (
        <div role="status">
          {progress < 100 ? 'Uploading ' + progress + '%' : 'Checking and storing original…'}{' '}
          <progress max={100} value={progress} />
          {progress < 100 && <button onClick={() => active.current?.abort()}>Cancel</button>}
        </div>
      )}
      {error && (
        <div role="alert">
          {error}
          <button onClick={() => send(file)}>Retry</button>
        </div>
      )}
    </div>
  );
}

export function Original({ row, call, report }) {
  const [url, set] = useState(null);
  const ext = row.metadata.ext;
  useEffect(() => {
    let current = true,
      href;
    const c = new AbortController();
    call('/' + row.id + '/file', 'GET', undefined, { blob: true, signal: c.signal })
      .then((blob) => {
        if (current) {
          href = URL.createObjectURL(blob);
          set(href);
        }
      })
      .catch((e) => {
        if (current) report(e.message);
      });
    return () => {
      current = false;
      c.abort();
      if (href) URL.revokeObjectURL(href);
    };
  }, [row.id, call, report]);
  if (!url) return <p>Original preview unavailable or loading…</p>;
  return (
    <div>
      <a className="study-link" href={url} download={row.metadata.filename}>
        Download original · {ext.toUpperCase()}
      </a>
      {ext === 'pdf' ? (
        <iframe title="PDF preview" src={url} width="100%" height="440" />
      ) : ['jpg', 'jpeg', 'png', 'webp'].includes(ext) ? (
        <img src={url} alt="Original study document" />
      ) : (
        <p>Review the extracted text below or download the original to view its formatting.</p>
      )}
    </div>
  );
}
