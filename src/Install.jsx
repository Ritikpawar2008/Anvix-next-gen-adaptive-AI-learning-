import { useEffect, useState } from 'react';
import './install.css';
let promptEvent;
const installed = 'anvix.installed',
  dismissed = 'anvix.installAfter';
const standalone = () => navigator.standalone || matchMedia('(display-mode: standalone)').matches;
function get(key) {
  try {
    return localStorage.getItem(key);
  } catch {
    return null;
  }
}
function set(key, value) {
  try {
    localStorage.setItem(key, value);
  } catch {
    /* Private browsing */
  }
}
const changed = () => dispatchEvent(new Event('anvix-install'));
window.addEventListener('beforeinstallprompt', (e) => {
  e.preventDefault();
  promptEvent = e;
  changed();
});
window.addEventListener('appinstalled', () => {
  promptEvent = null;
  set(installed, 'yes');
  changed();
});
if (standalone()) set(installed, 'yes');
if (import.meta.env.PROD && 'serviceWorker' in navigator)
  navigator.serviceWorker.register('/sw.js').catch(() => {
    window.dispatchEvent(new Event('anvix-worker-error'));
  });
export default function Install({ manual = false }) {
  const [now] = useState(() => Date.now());
  const [, update] = useState(0),
    [message, tell] = useState('');
  useEffect(() => {
    const refresh = () => update((n) => n + 1);
    window.addEventListener('anvix-install', refresh);
    window.addEventListener('storage', refresh);
    return () => {
      window.removeEventListener('anvix-install', refresh);
      window.removeEventListener('storage', refresh);
    };
  }, []);
  if (standalone() || get(installed)) return null;
  function later() {
    set(dismissed, Date.now() + 14 * 86400000);
    changed();
  }
  async function request() {
    const ev = promptEvent;
    if (!ev) return;
    promptEvent = null;
    try {
      await ev.prompt();
      const choice = await ev.userChoice;
      if (choice.outcome === 'dismissed') later();
      else changed();
    } catch {
      tell('Installation was unavailable. Check your browser menu.');
      changed();
    }
  }
  if (!manual && (!promptEvent || Number(get(dismissed)) > now)) return null;
  return (
    <aside className={manual ? 'install-help' : 'install-invite'} aria-label="Install ANVIX">
      <img src="/anvix-192.png" alt="" width="48" height="48" />
      <strong>Install ANVIX</strong>
      <p>Your personal learning companion, always within reach.</p>
      {promptEvent ? (
        <>
          <button type="button" onClick={request}>
            Install ANVIX
          </button>
          {!manual && (
            <button type="button" onClick={later}>
              Not now
            </button>
          )}
        </>
      ) : (
        <p>
          On iPhone or iPad, open ANVIX in Safari, tap Share, then Add to Home Screen. On other
          devices, look for Install app in your browser menu. Availability depends on the browser.
        </p>
      )}
      {message && <p role="alert">{message}</p>}
    </aside>
  );
}
