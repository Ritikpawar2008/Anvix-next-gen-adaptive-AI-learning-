import { useEffect, useState } from 'react';
import { Link } from 'react-router';
import { useLearning } from '../practice/profile';
function payload(sub) {
  const { endpoint, keys } = sub.toJSON();
  return { endpoint, keys };
}
export default function Reminders() {
  const { api, settings } = useLearning();
  const [data, set] = useState(),
    [busy, wait] = useState(false),
    [notice, tell] = useState(''),
    [device, change] = useState(null),
    [attempt, retry] = useState(0);
  const supported =
    'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window;
  useEffect(() => {
    const c = new AbortController();
    const timer = setTimeout(async () => {
      try {
        const inbox = await api('/reminders', 'GET', undefined, { signal: c.signal });
        if (c.signal.aborted) return;
        set(inbox);
        if (supported) {
          const sw = await navigator.serviceWorker.getRegistration();
          change(await sw?.pushManager.getSubscription());
        }
      } catch (e) {
        if (!c.signal.aborted) tell(e.message);
      }
    }, 0);
    return () => {
      clearTimeout(timer);
      c.abort();
    };
  }, [api, settings.version, supported, attempt]);
  async function toggle() {
    wait(true);
    tell('');
    try {
      if (device) {
        await api('/reminders/unsubscribe', 'POST', payload(device));
        await device.unsubscribe();
        change(null);
        tell('Browser reminders disabled.');
        return;
      }
      const permission = await Notification.requestPermission();
      if (permission !== 'granted') {
        tell('Allow notifications in your browser site settings to enable reminders.');
        return;
      }
      const sw = await navigator.serviceWorker.getRegistration();
      if (!sw?.active)
        throw Error('The service worker is unavailable. Reopen the installed app or refresh.');
      const sub = await sw.pushManager.subscribe({
        userVisibleOnly: true,
        applicationServerKey: data.key,
      });
      try {
        await api('/reminders/subscribe', 'POST', payload(sub));
      } catch (e) {
        await sub.unsubscribe();
        throw e;
      }
      change(sub);
      tell('Device registered. Save your reminder preferences below.');
    } catch (e) {
      tell(e.message);
    } finally {
      wait(false);
    }
  }
  return (
    <section className="day-plan">
      <h3>Notification centre</h3>
      {data ? (
        <>
          {data.today.map((r) => (
            <p key={r.summary}>
              <Link to={r.path}>{r.summary} →</Link>
            </p>
          ))}
          {!data.today.length && (
            <p>
              No active reminders today. <Link to="/dashboard">View your plan</Link>
            </p>
          )}
          {data.targets.map((t) => (
            <p key={t.id}>
              {t.kind} · {t.name}
            </p>
          ))}
          {data.history.length > 0 && (
            <details>
              <summary>Delivery history</summary>
              {data.history.map((r, i) => (
                <p key={i}>
                  <Link to={r.path}>
                    {r.local_day} · {r.summary} · {r.state}
                  </Link>
                </p>
              ))}
            </details>
          )}
          <p>
            Get one private reminder on this device, even with ANVIX closed. Open it to see your
            tasks.
          </p>
          {!supported ? (
            <p>Browser push unavailable here. Use this inbox instead.</p>
          ) : !data.key ? (
            <p>Scheduled browser delivery isn’t configured on this server.</p>
          ) : (
            <>
              <button className="ps-primary" type="button" disabled={busy} onClick={toggle}>
                {device ? 'Disable browser reminders' : 'Enable browser reminders'}
              </button>
              {Notification.permission === 'denied' && (
                <p>Allow notifications in your browser’s site settings to enable delivery.</p>
              )}
            </>
          )}
        </>
      ) : !notice ? (
        <p>Checking reminders…</p>
      ) : (
        <button
          type="button"
          onClick={() => {
            tell('');
            retry((a) => a + 1);
          }}
        >
          Retry
        </button>
      )}
      <p role="status">{notice}</p>
    </section>
  );
}
