// 蘑菇音乐移动端 REST 客户端
// 仅负责网络请求、令牌持久化与 401 统一处理，不包含任何业务规则。

const TOKEN_KEY = 'mm_token';
const USER_KEY = 'mm_user';

// 默认与页面同源；如需调试可通过 localStorage 的 mm_api_base 覆盖
export const API_BASE = (
  window.MUSHROOM_API ||
  localStorage.getItem('mm_api_base') ||
  ''
).replace(/\/+$/, '');

let token = localStorage.getItem(TOKEN_KEY) || '';

export function getToken() {
  return token;
}

// 登录成功后持久化令牌与用户信息
export function saveSession(nextToken, user) {
  token = nextToken || '';
  localStorage.setItem(TOKEN_KEY, token);
  if (user) {
    localStorage.setItem(USER_KEY, JSON.stringify(user));
  }
}

// 读取上次缓存的用户信息，供离线启动时占位显示
export function cachedUser() {
  try {
    return JSON.parse(localStorage.getItem(USER_KEY) || 'null');
  } catch {
    return null;
  }
}

export function clearSession() {
  token = '';
  localStorage.removeItem(TOKEN_KEY);
  localStorage.removeItem(USER_KEY);
}

// 把服务端返回的 detail 统一转为可读文案
function errorMessage(data, fallback) {
  if (data && typeof data === 'object') {
    if (typeof data.detail === 'string' && data.detail.trim()) return data.detail;
    if (Array.isArray(data.detail) && data.detail[0] && data.detail[0].msg) {
      return data.detail[0].msg;
    }
    if (typeof data.message === 'string' && data.message.trim()) return data.message;
  }
  if (typeof data === 'string' && data.trim()) return data.trim().slice(0, 140);
  return fallback;
}

/**
 * 统一请求入口。
 * @param {string} path 以 / 开头的接口路径
 * @param {{method?: string, body?: any, auth?: boolean, signal?: AbortSignal}} options
 */
export async function api(path, options = {}) {
  const { method = 'GET', body = null, auth = true, signal = null } = options;
  const headers = { Accept: 'application/json' };

  if (body !== null) headers['Content-Type'] = 'application/json';
  if (auth && token) headers.Authorization = `Bearer ${token}`;

  let response;
  try {
    response = await fetch(API_BASE + path, {
      method,
      headers,
      signal: signal || undefined,
      body: body === null ? undefined : JSON.stringify(body),
      cache: 'no-store',
    });
  } catch (error) {
    if (error && error.name === 'AbortError') throw error;
    const offlineError = new Error('网络连接失败，请检查网络后重试');
    offlineError.offline = true;
    throw offlineError;
  }

  const contentType = response.headers.get('content-type') || '';
  let data = null;
  try {
    data = contentType.includes('application/json')
      ? await response.json()
      : await response.text();
  } catch {
    data = null;
  }

  if (!response.ok) {
    if (response.status === 401 && auth) {
      clearSession();
      window.dispatchEvent(new CustomEvent('mm:unauthorized'));
    }
    const error = new Error(errorMessage(data, `请求失败（${response.status}）`));
    error.status = response.status;
    error.data = data;
    throw error;
  }

  return data;
}

// 服务端返回的封面、音频地址均为同源相对路径；这里拒绝外部地址
export function mediaUrl(path) {
  if (!path || typeof path !== 'string') return '';
  if (/^(?:https?:)?\/\//i.test(path)) return '';
  return API_BASE + (path.startsWith('/') ? path : `/${path}`);
}
