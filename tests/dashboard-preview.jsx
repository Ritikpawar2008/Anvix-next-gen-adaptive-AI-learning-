// Keep existing bookmarks working. All destinations use the real BrowserRouter
// and Supabase provider, including sign-in and return-path handling.
const [path, query] = window.location.hash.slice(1).split('?');
const routes = ['/dashboard', '/mentor', '/notes', '/practice', '/profile'];
const destination = routes.includes(path) ? path : '/dashboard';
const params = new URLSearchParams(query);
const safe = new URLSearchParams();
if (destination === '/mentor') {
  for (const key of ['session', 'topic']) {
    if (params.has(key)) safe.set(key, params.get(key));
  }
}
window.location.replace(destination + (safe.size ? '?' + safe : ''));
