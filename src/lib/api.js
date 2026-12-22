const root = import.meta.env?.VITE_API_BASE_URL?.trim().replace(/\/$/, '') + '/api/v1';

function problem(status, data) {
  const message =
    typeof data?.detail === 'string'
      ? data.detail
      : status === 422
        ? 'Please check the title, fields and size limits.'
        : 'Could not complete this request. Please retry.';
  return Object.assign(new Error(message), { status });
}
export function client(accessToken, prefix = '') {
  return async function call(path = '', method = 'GET', body, options = {}) {
    if (!import.meta.env?.VITE_API_BASE_URL?.trim())
      throw Error('Configure the ANVIX API address to continue.');
    async function send(token) {
      const multipart = body instanceof FormData;
      const r = await fetch(root + prefix + path, {
        method,
        headers: {
          Authorization: 'Bearer ' + token,
          ...(multipart ? {} : { 'Content-Type': 'application/json' }),
        },
        redirect: 'error',
        cache: 'no-store',
        body: multipart ? body : JSON.stringify(body),
        signal: options.signal || AbortSignal.timeout(150000),
      });
      if (!r.ok) throw problem(r.status, await r.json().catch(() => null));
      return options.blob ? r.blob() : r.json();
    }
    const token = await accessToken();
    try {
      return await send(token);
    } catch (e) {
      if (e.status === 401) return send(await accessToken(token));
      throw e;
    }
  };
}
