export class ApiError extends Error {
  constructor(status, message, details) {
    super(message);
    this.status = status;
    this.details = details;
  }
}

/**
 * Dois modos de autenticação:
 *  - Mesmo site (dev com proxy do Vite, ou API servindo o frontend): cookie httpOnly.
 *  - API em outro domínio (VITE_API_URL definido, ex.: GitHub Pages + Render): token Bearer,
 *    pois navegadores bloqueiam cookies de terceiros.
 */
const API_URL = (import.meta.env.VITE_API_URL || '/api').replace(/\/+$/, '');
const BEARER = Boolean(import.meta.env.VITE_API_URL);
const TOKEN_KEY = 'fc_token';

const getToken = () => (BEARER ? localStorage.getItem(TOKEN_KEY) : null);
export const clearToken = () => BEARER && localStorage.removeItem(TOKEN_KEY);

function authHeaders() {
  if (!BEARER) return {};
  const token = getToken();
  return { 'X-Auth-Mode': 'bearer', ...(token && { Authorization: `Bearer ${token}` }) };
}

let unauthorizedHandler = null;
/** Registrado pelo AuthProvider para encerrar a sessão quando a API responder 401. */
export const onUnauthorized = (fn) => { unauthorizedHandler = fn; };

/** Monta query string ignorando valores vazios. */
export function qs(params = {}) {
  const search = new URLSearchParams();
  Object.entries(params).forEach(([k, v]) => {
    if (v !== undefined && v !== null && v !== '') search.set(k, v);
  });
  const s = search.toString();
  return s ? `?${s}` : '';
}

async function request(method, path, body, { signal } = {}) {
  const res = await fetch(`${API_URL}${path}`, {
    method,
    credentials: BEARER ? 'omit' : 'include',
    headers: { ...authHeaders(), ...(body !== undefined && { 'Content-Type': 'application/json' }) },
    body: body !== undefined ? JSON.stringify(body) : undefined,
    signal,
  });
  if (res.status === 204) return null;
  const data = await res.json().catch(() => null);
  if (!res.ok) {
    if (res.status === 401) clearToken();
    if (res.status === 401 && !path.startsWith('/auth/')) unauthorizedHandler?.();
    throw new ApiError(res.status, data?.erro ?? 'Não foi possível concluir a operação.', data?.detalhes);
  }
  if (BEARER && data?.token) {
    // Login, cadastro e troca de senha devolvem um novo token no modo bearer.
    localStorage.setItem(TOKEN_KEY, data.token);
    const { token: _t, ...rest } = data;
    return rest;
  }
  return data;
}

export const api = {
  get: (path, opts) => request('GET', path, undefined, opts),
  post: (path, body) => request('POST', path, body ?? {}),
  put: (path, body) => request('PUT', path, body),
  patch: (path, body) => request('PATCH', path, body ?? {}),
  del: (path) => request('DELETE', path),
};

/** Faz download autenticado de um arquivo (ex.: CSV). */
export async function download(path, fallbackName) {
  const res = await fetch(`${API_URL}${path}`, { credentials: BEARER ? 'omit' : 'include', headers: authHeaders() });
  if (!res.ok) throw new ApiError(res.status, 'Não foi possível gerar o arquivo.');
  const name = res.headers.get('Content-Disposition')?.match(/filename="(.+)"/)?.[1] ?? fallbackName;
  const url = URL.createObjectURL(await res.blob());
  const a = Object.assign(document.createElement('a'), { href: url, download: name });
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
}
