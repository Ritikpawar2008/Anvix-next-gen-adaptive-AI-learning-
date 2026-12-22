export function validateConfig(url, key) {
  const message = 'Authentication setup required. Configure VITE_SUPABASE_URL and VITE_SUPABASE_ANON_KEY to enable sign in.';
  if (!url || !key || /your-project|your-supabase/.test(`${url} ${key}`)) return message;
  try {
    const parsed = new URL(url);
    if (parsed.protocol !== 'https:' && !(parsed.protocol === 'http:' && ['localhost', '127.0.0.1'].includes(parsed.hostname))) return message;
    if (parsed.username || parsed.password || parsed.search || parsed.hash) return message;
    if (key.startsWith('sb_secret_')) return message;
    if (key.split('.').length === 3) {
      const payload = JSON.parse(atob(key.split('.')[1].replace(/-/g, '+').replace(/_/g, '/')));
      if (payload.role !== 'anon') return message;
    } else if (!key.startsWith('sb_publishable_')) return message;
  } catch { return message; }
  return '';
}
export function passwordScore(password) {
  return [password.length >= 8, /[a-z]/.test(password) && /[A-Z]/.test(password), /\d/.test(password), /[^a-zA-Z0-9]/.test(password)].filter(Boolean).length;
}
export function validateForm(mode, values) {
  const errors = {};
  if (mode === 'signup' && (values.fullName.trim().length < 2 || values.fullName.trim().length > 100)) errors.fullName = 'Enter your full name (2–100 characters).';
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(values.email.trim())) errors.email = 'Enter a valid email address.';
  if (mode === 'signup') Object.assign(errors,validateNewPassword(values));
  else if (!values.password) errors.password = 'Enter your password.';
  else if (values.password.length > 128) errors.password = 'Use no more than 128 characters.';
  return errors;
}
export function validateNewPassword({password,confirmPassword}) {
  const errors={};
  if (password.length < 8 || !/[a-z]/.test(password) || !/[A-Z]/.test(password) || !/[\d\W_]/.test(password)) errors.password = 'Use at least 8 characters, with mixed case and a number or symbol.';
  if (password.length > 128) errors.password = 'Use no more than 128 characters.';
  if (confirmPassword !== password) errors.confirmPassword = 'Passwords do not match.';
  return errors;
}
export function authErrorMessage(error) {
  const messages = {
    invalid_credentials: 'Email or password is incorrect. Please check your credentials and make sure the account was created.',
    email_address_invalid: 'Please enter a valid email address.',
    signup_disabled: 'New accounts are currently disabled. Please contact your administrator.',
    email_provider_disabled: 'Email sign-in is currently disabled. Please contact your administrator.',
    over_email_send_rate_limit: 'Supabase email rate limit exceeded because Email Confirmation is still enabled. Disable Confirm email in Supabase Auth settings or wait for the limit to reset.',
    email_not_confirmed: 'This account exists, but its email is not confirmed yet. Confirm the email or disable Email Confirmation in Supabase Auth settings.',
    user_already_exists: 'An account with this email already exists. Please sign in instead.',
    email_exists: 'An account with this email already exists. Please sign in instead.',
    user_banned: 'This account is currently disabled. Please contact your administrator.',
    weak_password: 'Choose a stronger password with mixed case, numbers, and symbols.',
    over_request_rate_limit: 'Too many authentication requests right now. Please wait a minute and try again.',
    session_not_found: 'Your session has expired. Please sign in again.',
  };
  if (error?.code === 'configuration_required') return error.message;
  if (messages[error?.code]) return messages[error.code];
  const raw = typeof error?.message === 'string' ? error.message : '';
  if (/email rate limit/i.test(raw)) return messages.over_email_send_rate_limit;
  if (error?.status === 429 || /rate limit/i.test(raw)) return messages.over_request_rate_limit;
  if (/email not confirmed/i.test(raw)) return messages.email_not_confirmed;
  if (/invalid login credentials/i.test(raw)) return messages.invalid_credentials;
  if (/user already registered|already exists/i.test(raw)) return messages.user_already_exists;
  if (/database error saving new user/i.test(raw)) return 'Your account could not be saved because the database profile trigger failed. Check Supabase Postgres logs.';
  if (error?.name === 'AuthRetryableFetchError' || error instanceof TypeError) return 'Unable to connect. Check your connection and try again.';
  return 'Authentication could not be completed. Please try again shortly.';
}
export function safeReturnPath(path) {
  return typeof path === 'string' && /^\/(?:dashboard|mentor|notes|practice|profile)(?:[/?#]|$)/.test(path) ? path : '/dashboard';
}
