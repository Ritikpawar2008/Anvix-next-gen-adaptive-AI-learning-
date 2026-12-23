import { useState, useRef, useEffect, useMemo } from 'react';
import { Outlet, useLocation } from 'react-router';
import { useAuth } from '../../auth/AuthContext';
import { client } from '../../lib/api';
import { LearningContext, useLearning, domains, goals, levels, detailLabel } from './profile';
import './practice.css';
const path = '/auth/settings';
export default function Learning() {
  const { accessToken } = useAuth();
  const api = useMemo(() => client(accessToken), [accessToken]);
  const [settings, set] = useState(null),
    [error, report] = useState(''),
    [attempt, retry] = useState(0);
  const { pathname } = useLocation();
  const profile = settings?.learning;
  const [picture, setPicture] = useState(null);
  const [pictureAttempt, reloadPhoto] = useState(0);
  const photoKey = settings?.photo;
  useEffect(() => {
    if (!photoKey) return;
    let url,
      cancelled = false;
    api('/auth/photo', 'GET', undefined, { blob: true })
      .then((blob) => {
        if (cancelled) return;
        url = URL.createObjectURL(blob);
        setPicture({ key: photoKey, url });
      })
      .catch(() => {
        if (!cancelled) setPicture({ key: photoKey, error: true });
      });
    return () => {
      cancelled = true;
      if (url) URL.revokeObjectURL(url);
    };
  }, [api, photoKey, pictureAttempt]);
  const dialog = useRef(null);
  useEffect(() => {
    const controller = new AbortController();
    const timer = setTimeout(
      () =>
        api(path, 'GET', undefined, { signal: controller.signal })
          .then((data) => {
            if (!controller.signal.aborted) set(data);
          })
          .catch((e) => {
            if (!controller.signal.aborted) report(e.message);
          }),
      0,
    );
    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [api, attempt]);
  const prompt =
    profile &&
    !profile.deferred &&
    (!profile.domains.length || !profile.goals.length) &&
    pathname !== '/profile';
  useEffect(() => {
    if (prompt) dialog.current?.showModal();
  }, [prompt]);
  return (
    <LearningContext.Provider
      value={{
        profile,
        onboarding: Boolean(prompt),
        api,
        settings,
        complete: async (id, day) => {
          const result = await api('/twin/plan/complete', 'POST', {
            id,
            day,
            version: settings.version,
          });
          set(result.settings);
          return result;
        },
        photo: photoKey && picture?.key === photoKey ? picture.url : null,
        photoError: photoKey && picture?.key === photoKey && picture.error,
        retryPhoto: () => reloadPhoto((x) => x + 1),
        save: async (data) => {
          const personal = data instanceof FormData;
          if (personal) data.set('version', settings.version || '');
          const updated = await api(
            personal ? '/auth/personal' : path,
            'PUT',
            personal ? data : { ...data, version: settings.version },
          );
          set(updated);
          return updated;
        },
        error,
        retry: () => {
          report('');
          retry((x) => x + 1);
        },
      }}
    >
      <Outlet />
      {prompt && (
        <dialog
          ref={dialog}
          aria-label="Learning preferences"
          onCancel={(e) => e.preventDefault()}
          className="lab lab-dialog"
        >
          <LearningForm onboarding />
        </dialog>
      )}
    </LearningContext.Provider>
  );
}
function Choices({ title, options, values, set }) {
  const [custom, type] = useState('');
  const toggle = (v) => set(values.includes(v) ? values.filter((x) => x !== v) : [...values, v]);
  function add() {
    const v = custom.trim();
    if (v && !values.some((x) => x.toLowerCase() === v.toLowerCase())) toggle(v);
    type('');
  }
  return (
    <fieldset>
      <legend>{title}</legend>
      <div className="lab-row">
        {[...new Set([...options, ...values])].map((v) => (
          <button key={v} type="button" aria-pressed={values.includes(v)} onClick={() => toggle(v)}>
            {v}
          </button>
        ))}
      </div>
      <div className="lab-row">
        <input
          maxLength={90}
          placeholder="Add your own"
          aria-label={'Custom ' + title}
          value={custom}
          onChange={(e) => type(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter') {
              e.preventDefault();
              add();
            }
          }}
        />
        <button type="button" disabled={!custom.trim()} onClick={add}>
          Add
        </button>
      </div>
    </fieldset>
  );
}
export function LearningForm({ onboarding, onDirty }) {
  const { profile, settings, save } = useLearning();
  const [defaults, setDefaults] = useState(settings.teaching);
  const [stage, setStage] = useState(settings.personal.education_level);
  const [education, setEducation] = useState(settings.education);
  function changeEducation(domain, key, value) {
    onDirty?.(true);
    tell('');
    setEducation({
      ...education,
      [domain]: {
        ...(Object.hasOwn(education, domain) ? education[domain] : {}),
        [key]: value || (['level', 'target'].includes(key) ? null : ''),
      },
    });
  }
  const [fields, set] = useState(profile),
    [busy, wait] = useState(false),
    [message, tell] = useState('');
  function update(delta) {
    onDirty?.(true);
    set({ ...fields, ...delta });
    tell('');
  }
  async function submit(deferred) {
    wait(true);
    tell('');
    try {
      const { domains, goals, level, details } = fields;
      await save({
        ...(onboarding ? { teaching: defaults, education_level: stage } : {}),
        learning: {
          domains,
          goals,
          level,
          details: Object.fromEntries(
            domains.map((d) => [d, Object.hasOwn(details, d) ? details[d] : '']),
          ),
          deferred,
        },
        education: Object.fromEntries(
          domains.filter((d) => Object.hasOwn(education, d)).map((d) => [d, education[d]]),
        ),
      });
      onDirty?.(false);
      tell('Preferences saved.');
    } catch (e) {
      tell(e.message);
    } finally {
      wait(false);
    }
  }
  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        submit(false);
      }}
    >
      {onboarding && (
        <>
          <small>ANVIX / LEARNING PROFILE</small>
          <h1>What are you preparing for?</h1>
        </>
      )}
      <p>
        Choose any number of interests. You can change these anytime. Your level is a preference,
        not a qualification.
      </p>
      {profile.legacy && <p>Previous goal · {profile.legacy}</p>}
      <fieldset disabled={busy}>
        <Choices
          title="Learning interests"
          options={domains}
          values={fields.domains}
          set={(domains) => update({ domains })}
        />
        <Choices
          title="Goals"
          options={goals}
          values={fields.goals}
          set={(goals) => update({ goals })}
        />
        <label>
          Current level
          <select value={fields.level} onChange={(e) => update({ level: e.target.value })}>
            {levels.map((l) => (
              <option key={l}>{l}</option>
            ))}
          </select>
        </label>
        {onboarding && (
          <div className="lab-grid">
            <label>
              Education level
              <input maxLength={100} value={stage} onChange={(e) => setStage(e.target.value)} />
            </label>
            <label>
              Daily study minutes
              <input
                type="number"
                min={10}
                max={360}
                value={defaults.daily_minutes}
                onChange={(e) =>
                  setDefaults({ ...defaults, daily_minutes: Number(e.target.value) })
                }
              />
            </label>
            {Object.entries({
              language: ['English', 'Hindi', 'Hinglish', 'Marathi'],
              style: [
                'Simple',
                'Beginner friendly',
                'Step by step',
                'Practical',
                'Exam focused',
                'Detailed',
                'Advanced',
              ],
            }).map(([field, choices]) => (
              <label key={field}>
                {field === 'style' ? 'Explanation style' : 'Teaching language'}
                <select
                  value={defaults[field]}
                  onChange={(e) => setDefaults({ ...defaults, [field]: e.target.value })}
                >
                  {choices.map((x) => (
                    <option key={x}>{x}</option>
                  ))}
                </select>
              </label>
            ))}
          </div>
        )}
        {!onboarding && fields.domains.length > 1 && (
          <label>
            Main learning domain
            <select
              value={fields.domains[0]}
              onChange={(e) =>
                update({
                  domains: [e.target.value, ...fields.domains.filter((d) => d !== e.target.value)],
                })
              }
            >
              {fields.domains.map((d) => (
                <option key={d}>{d}</option>
              ))}
            </select>
          </label>
        )}
        {fields.domains.map((d) => (
          <div key={d}>
            <label>
              {d} · {detailLabel(d)} (optional)
              <input
                maxLength={240}
                value={Object.hasOwn(fields.details, d) ? fields.details[d] : ''}
                onChange={(e) => update({ details: { ...fields.details, [d]: e.target.value } })}
              />
            </label>
            {
              <details open={onboarding || undefined}>
                <summary>Education &amp; preparation · {d}</summary>
                <div className="ps-grid">
                  <label>
                    Skill level
                    <select
                      value={education[d]?.level || ''}
                      onChange={(e) => changeEducation(d, 'level', e.target.value)}
                    >
                      <option value="">Use {fields.level}</option>
                      {levels.map((l) => (
                        <option key={l}>{l}</option>
                      ))}
                    </select>
                  </label>
                  {Object.entries({
                    ...(!/exam/i.test(d)
                      ? {
                          course: ['Course or degree', 100],
                          institution: ['School or college', 140],
                          specialization: ['Branch or specialization', 120],
                          year: ['Semester or year', 50],
                        }
                      : {}),
                    exam: ['Target exam', 100],
                    target: ['Target date', 10],
                    subjects: ['Subjects', 240],
                    skills: ['Skills', 240],
                  }).map(([k, [title, max]]) => (
                    <label key={k}>
                      {title}
                      <input
                        type={k === 'target' ? 'date' : 'text'}
                        maxLength={max}
                        value={education[d]?.[k] || ''}
                        onChange={(e) => changeEducation(d, k, e.target.value)}
                      />
                    </label>
                  ))}
                </div>
              </details>
            }
          </div>
        ))}
        <div className="lab-row">
          {!onboarding && (
            <button
              type="button"
              onClick={() => {
                set(profile);
                setEducation(settings.education);
                tell('');
                onDirty(false);
              }}
            >
              Cancel
            </button>
          )}
          <button className="lab-primary" disabled={!fields.domains.length || !fields.goals.length}>
            {busy ? 'Saving…' : 'Save preferences'}
          </button>
          {onboarding && (
            <button type="button" onClick={() => submit(true)}>
              Set up later
            </button>
          )}
        </div>
      </fieldset>
      <div role="status">{message}</div>
    </form>
  );
}
