import { useState } from 'react';
import { Link } from 'react-router';
import { useAuth } from '../../auth/AuthContext';
import AnvixLogo from '../../components/AnvixLogo';
import { authErrorMessage, validateNewPassword } from '../../auth/validation';
import { useLearning } from '../practice/profile';

function NewPassword() {
  return (
    <>
      <label>
        New password
        <input
          type="password"
          name="password"
          required
          minLength={8}
          maxLength={128}
          autoComplete="new-password"
        />
      </label>
      <label>
        Confirm new password
        <input
          type="password"
          name="confirmPassword"
          required
          maxLength={128}
          autoComplete="new-password"
        />
      </label>
      <p>Use at least 8 characters with uppercase and lowercase letters and a number or symbol.</p>
    </>
  );
}
const current = (
  <label>
    Current password
    <input
      type="password"
      name="current"
      autoComplete="current-password"
      required
      maxLength={128}
    />
  </label>
);
function validate(values) {
  const errors = validateNewPassword(values);
  if (errors.password || errors.confirmPassword)
    throw new Error(errors.password || errors.confirmPassword);
}
function failure(e) {
  if (e.code === 'same_password') return 'Choose a new password.';
  if (e.code === 'reauthentication_needed')
    return 'Please sign in again before changing your password.';
  if (e.status === 429 || e.code === 'over_email_send_rate_limit')
    return 'Too many requests. Wait before trying again.';
  if (e.code === 'email_exists' || e.code === 'user_already_exists' || e.code === 'email_address_invalid')
    return authErrorMessage(e);
  if (e.code === 'validation_failed')
    return 'Check the email address entered. Supabase could not accept this change.';
  if (e.status === 422)
    return 'Check the information entered. Supabase could not accept this change.';
  return e instanceof TypeError || e.code
    ? authErrorMessage(e)
    : e.message || 'Could not complete your request.';
}
async function verify(auth, password) {
  const { user } = auth.session;
  const data = await auth.signIn(user.email, password);
  if (data.user?.id !== user.id) throw Error('Your account has changed. Sign in again.');
}
function Action({ label, children, perform, danger = false, confirmText }) {
  const [busy, wait] = useState(false),
    [message, tell] = useState(''),
    [error, fail] = useState('');
  async function submit(e) {
    e.preventDefault();
    if (busy || (confirmText && !confirm(confirmText))) return;
    const form = e.currentTarget;
    wait(true);
    tell('');
    fail('');
    try {
      const result = await perform(Object.fromEntries(new FormData(form)));
      form.reset();
      tell(result || '');
    } catch (err) {
      fail(failure(err));
    } finally {
      wait(false);
    }
  }
  return (
    <form onSubmit={submit}>
      <fieldset disabled={busy}>
        {children}
        <div className="ps-options">
          <button className={danger ? 'ps-danger' : 'ps-primary'}>
            {busy ? 'Please wait…' : label}
          </button>
          {children && (
            <button
              type="reset"
              onClick={() => {
                tell('');
                fail('');
              }}
            >
              Cancel
            </button>
          )}
        </div>
        {message && <p role="status">{message}</p>}
        {error && <p role="alert">{error}</p>}
      </fieldset>
    </form>
  );
}
const resetMessage = 'If this address is eligible, check your email for the reset link.';
export function ResetPassword() {
  const auth = useAuth();
  const [done, set] = useState(false);
  return (
    <main className="ps ps-reset">
      <div className="ps-sheet">
        <Link to="/" aria-label="ANVIX home">
          <AnvixLogo variant="dark" className="anvix-reset-logo" decorative />
        </Link>
        <h1>Reset password</h1>
        {auth.loading ? (
          <p>Checking your link…</p>
        ) : done ? (
          <p role="status">Password updated. You can now use your new password.</p>
        ) : auth.recovery && auth.session ? (
          <Action
            key="update"
            label="Save new password"
            perform={async (v) => {
              validate(v);
              await auth.changePassword(v.password);
              set(true);
            }}
          >
            <p>Updating {auth.session.user.email}</p>
            <NewPassword />
          </Action>
        ) : (
          <Action
            key="send"
            label="Send reset link"
            perform={async (v) => {
              await auth.resetPassword(v.email);
              return resetMessage;
            }}
          >
            <p>Enter the email you use for ANVIX. If your link expired, request another one.</p>
            <label>
              Email address
              <input type="email" name="email" autoComplete="email" required maxLength={254} />
            </label>
          </Action>
        )}
        <Link to={auth.session ? '/profile' : '/login'}>
          ← Back to {auth.session ? 'profile' : 'sign in'}
        </Link>
      </div>
    </main>
  );
}
export function Security({ go }) {
  const auth = useAuth();
  const { user } = auth.session;
  return (
    <>
      <p>
        Signed in as <strong>{user.email}</strong>
      </p>
      {user.last_sign_in_at && (
        <p>Last sign-in · {new Date(user.last_sign_in_at).toLocaleString()}</p>
      )}
      {user.new_email && <p>Waiting for confirmation of {user.new_email}</p>}
      <details>
        <summary>Change email address</summary>
        <Action
          label="Request email change"
          perform={async (v) => {
            if (v.email.trim().toLowerCase() === user.email.toLowerCase())
              throw Error('Enter a different email address.');
            await verify(auth, v.current);
            const result = await auth.changeEmail(v.email);
            return result.user?.email?.toLowerCase() === v.email.trim().toLowerCase()
              ? 'Email updated.'
              : 'Check both inboxes and follow the confirmation instructions. Sign in again after confirming.';
          }}
        >
          <label>
            New email address
            <input type="email" name="email" required maxLength={254} autoComplete="email" />
          </label>
          {current}
        </Action>
      </details>
      <details>
        <summary>Change password</summary>
        <Action
          label="Update password"
          perform={async (v) => {
            validate(v);
            await verify(auth, v.current);
            await auth.changePassword(v.password, v.current);
            return 'Password updated.';
          }}
        >
          {current}
          <NewPassword />
        </Action>
      </details>
      <details>
        <summary>Reset by email</summary>
        <Action
          label="Send reset link"
          perform={async () => {
            await auth.resetPassword(user.email);
            return resetMessage;
          }}
        />
      </details>
      <h3>Signed-in devices</h3>
      <p>
        Sign out here or revoke all sessions. Already issued access tokens may remain valid until
        they expire.
      </p>
      <div className="ps-options">
        <Action label="Sign out here" perform={auth.signOut} />
        <Action
          label="Sign out everywhere"
          confirmText="Sign out on every device, including this one?"
          perform={auth.signOutAll}
        />
      </div>
      <h3>Account removal</h3>
      <button type="button" onClick={() => go(6)}>
        Review data &amp; deletion options →
      </button>
    </>
  );
}
export function Privacy() {
  const auth = useAuth();
  const { api } = useLearning();
  return (
    <>
      <p>
        ANVIX stores your profile, preferences and learning activity in your account. Mentor saves
        conversations and whiteboards. Notes &amp; Study stores documents and notes. Practice Lab
        saves decisions and feedback. Learning Twin uses assessed answers to track progress.
      </p>
      <p>
        Gemini receives relevant questions, study material and teaching preferences when you use AI
        features. Your private contact details are excluded from teaching preferences.
      </p>
      <p><Link to="/notes">Manage uploaded documents →</Link></p>
      <p>Browser notifications are managed in Notifications and your browser’s site permissions. Device registration and delivery history are removed on account deletion.</p>
      <h3>Download your data</h3>
      <p>
        Get a JSON copy of your profile and learning records. This excludes the photo and original
        uploads. Download original documents separately from Notes &amp; Study.
      </p>
      <Action
        label="Download my data"
        perform={async () => {
          const data = await api('/auth/export', 'GET', undefined, { blob: true });
          const url = URL.createObjectURL(data);
          const a = document.createElement('a');
          a.href = url;
          a.download = 'anvix-data.json';
          a.click();
          setTimeout(() => URL.revokeObjectURL(url), 30000);
          return 'Download requested.';
        }}
      />
      <h3>Delete account</h3>
      <p>
        Deletion permanently removes your ANVIX account, private uploads, profile photo, notes,
        Mentor history, whiteboards, practice and learning records. Save any copies you need first.
        Files are removed before your account, so a failed request can still remove files.
      </p>
      <details>
        <summary>Delete my account…</summary>
        <Action
          label="Permanently delete account"
          danger
          confirmText="Permanently delete this ANVIX account and its private data? This cannot be undone."
          perform={async (v) => {
            if (v.confirmation !== 'DELETE') throw Error('Type DELETE exactly to proceed.');
            const uid = auth.session.user.id;
            await verify(auth, v.current);
            await api('/auth/account', 'DELETE', { confirmation: v.confirmation });
            try {
              for (const key of Object.keys(sessionStorage))
                if (
                  key.startsWith('lab:' + uid + ':') ||
                  key.startsWith('anvix:study:' + uid + '/')
                )
                  sessionStorage.removeItem(key);
            } catch {
              /* storage unavailable */
            }
            await auth.signOut().catch(() => {});
            location.replace('/login');
          }}
        >
          {current}
          <label>
            Type DELETE to confirm
            <input name="confirmation" required autoComplete="off" pattern="DELETE" />
          </label>
        </Action>
      </details>
    </>
  );
}
