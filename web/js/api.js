// 统一的 REST 客户端：网页端只通过 API 取数，不包含业务逻辑。
export const API_BASE = (window.MUSHROOM_API || localStorage.getItem('mm_api_base') || '').replace(/\/+$/, '');

let token = localStorage.getItem('mm_token') || '';

export function getToken() {
  return token;
}

export function saveSession(nextToken, user) {
  token = nextToken;
  localStorage.setItem('mm_token', nextToken);
  if (user) localStorage.setItem('mm_user', JSON.stringify(user));
}

export function cachedUser() {
  try {
    return JSON.parse(localStorage.getItem('mm_user') || 'null');
  } catch {
    return null;
  }
}

export function clearSession() {
  token = '';
  localStorage.removeItem('mm_token');
  localStorage.removeItem('mm_user');
}

export async function api(path, { method = 'GET', body = null, auth = true, form = null } = {}) {
  const headers = {};
  if (!form && body !== null) headers['Content-Type'] = 'application/json';
  if (auth && token) headers.Authorization = `Bearer ${token}`;

  const res = await fetch(API_BASE + path, {
    method,
    headers,
    body: form ? form : body === null ? undefined : JSON.stringify(body),
  });

  const type = res.headers.get('content-type') || '';
  const data = type.includes('application/json') ? await res.json() : await res.text();

  if (!res.ok) {
    if (res.status === 401) {
      clearSession();
      window.dispatchEvent(new Event('mm:unauthorized'));
    }
    throw new Error(typeof data === 'object' && data && data.detail ? data.detail : '请求失败');
  }
  return data;
}

export function mediaUrl(path) {
  if (!path) return '';
  if (/^(https?:|data:|blob:)/i.test(path)) return path;
  return API_BASE + path;
}
