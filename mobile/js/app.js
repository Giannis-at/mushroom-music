// 蘑菇音乐 · 移动端应用
// 所有业务数据均来自 REST API；本文件只负责视图渲染与交互。
// 渲染文本一律经过 escapeHtml，事件统一委托到 document。

import { api, mediaUrl, getToken, saveSession, cachedUser, clearSession } from './api.js';

const $ = (selector, root = document) => root.querySelector(selector);
const $$ = (selector, root = document) => Array.from(root.querySelectorAll(selector));

const els = {
  loginView: $('#login-view'),
  appView: $('#app-view'),
  viewRoot: $('#view-root'),
  offlineBar: $('#offline-bar'),
  miniPlayer: $('#mini-player'),
  miniCover: $('#mini-cover'),
  miniTitle: $('#mini-title'),
  miniArtist: $('#mini-artist'),
  miniPlay: $('#mini-play'),
  miniFill: $('#mini-progress-fill'),
  player: $('#player'),
  playerCover: $('#player-cover'),
  playerTitle: $('#player-title'),
  playerArtist: $('#player-artist'),
  playerFav: $('#player-fav'),
  playMain: $('#play-main'),
  progress: $('#progress'),
  timeCurrent: $('#time-current'),
  timeTotal: $('#time-total'),
  lyricsScroller: $('#lyrics-scroller'),
  lyricsLines: $('#lyrics-lines'),
  sheet: $('#sheet'),
  sheetTitle: $('#sheet-title'),
  sheetBody: $('#sheet-body'),
  toast: $('#toast'),
  audio: $('#audio'),
  modeBtn: $('#mode-btn'),
  modeIcon: $('#mode-icon'),
  modeLabel: $('#mode-label'),
  speedBtn: $('#speed-btn'),
  mvPlayer: $('#mv-player'),
  mvVideo: $('#mv-video'),
  mvTitle: $('#mv-title'),
  mvNote: $('#mv-note'),
  loginForm: $('#login-form'),
  loginAccount: $('#login-account'),
  loginPassword: $('#login-password'),
  loginNickname: $('#login-nickname'),
  nicknameField: $('#nickname-field'),
  loginSubmit: $('#login-submit'),
  loginError: $('#login-error'),
};

const ICONS = {
  play: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M8 5.5l10 6.5-10 6.5z" fill="currentColor" stroke="none"/></svg>',
  pause: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M9 5v14M15 5v14"/></svg>',
  prev: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M7 5v14"/><path d="M19 6l-9 6 9 6z" fill="currentColor" stroke="none"/></svg>',
  next: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M17 5v14"/><path d="M5 6l9 6-9 6z" fill="currentColor" stroke="none"/></svg>',
  heart: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 20.2S4.4 15.7 4.4 10.2A4.2 4.2 0 0 1 12 7.3a4.2 4.2 0 0 1 7.6 2.9c0 5.5-7.6 10-7.6 10Z"/></svg>',
  playlist: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 7h10M4 12h9M4 17h7M17 14v7M13.5 17.5h7"/></svg>',
  music: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M9 18V6l10-2v12"/><circle cx="6.6" cy="18" r="2.4"/><circle cx="16.6" cy="16" r="2.4"/></svg>',
  search: '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="10.8" cy="10.8" r="6.6"/><path d="M15.6 15.6L20.5 20.5"/></svg>',
  close: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18"/></svg>',
  back: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M15 5l-7 7 7 7"/></svg>',
  chevron: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M9 6l6 6-6 6"/></svg>',
  install: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 4v10M8 10.5l4 4 4-4M4 17v2.5h16V17"/></svg>',
  logout: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M10 5H5v14h5M14 8l4 4-4 4M18 12H9"/></svg>',
  plus: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 5v14M5 12h14"/></svg>',
  refresh: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M20 11a8 8 0 1 0-2.3 5.7M20 5v6h-6"/></svg>',
  order: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 7h9M4 12h9M4 17h9M17 9l3 3-3 3"/></svg>',
  repeat: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M17 3l3 3-3 3M20 6H8a4 4 0 0 0-4 4v1M7 21l-3-3 3-3M4 18h12a4 4 0 0 0 4-4v-1"/></svg>',
  shuffle: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 6h3l10 12h3M4 18h3L17 6h3M17 4l3 2-3 2M17 16l3 2-3 2"/></svg>',
  video: '<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="3" y="5" width="18" height="14" rx="3"/><path d="M10 9.5l5 3-5 3z" fill="currentColor" stroke="none"/></svg>',
  check: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 12.5l4.5 4.5L19 7"/></svg>',
  calendar: '<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="4" y="5" width="16" height="15" rx="3"/><path d="M8 3v4M16 3v4M4 10h16"/></svg>',
  settings: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 7h8M16.5 7H20M4 17h3M11.5 17H20"/><circle cx="14.2" cy="7" r="2.2"/><circle cx="7.2" cy="17" r="2.2"/></svg>',
  info: '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="8.2"/><path d="M12 11v5M12 8.1v.2"/></svg>',
  crown: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 17l-1-9 5 4 4-6 4 6 5-4-1 9z"/><path d="M4 20h16"/></svg>',
  sparkle: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 4l1.8 4.2L18 10l-4.2 1.8L12 16l-1.8-4.2L6 10l4.2-1.8z"/><path d="M18 16l.8 1.9 2 0.9-2 .9L18 22l-.8-2.3-2-.9 2-.9z"/></svg>',
  edit: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 20h4l10-10-4-4L4 16z"/><path d="M13.5 5.5l4 4"/></svg>',
  trash: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 7h16M9 7V4.5h6V7M6.5 7l1 13h9l1-13"/></svg>',
  coin: '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="8.2"/><path d="M12 8.2v7.6M9.8 10h4.4M9.8 14h4.4"/></svg>',
};

const PLAY_MODES = ['order', 'loop', 'shuffle'];
const MODE_META = {
  order: { label: '顺序', icon: ICONS.order },
  loop: { label: '循环', icon: ICONS.repeat },
  shuffle: { label: '随机', icon: ICONS.shuffle },
};
const SPEEDS = [1, 1.25, 1.5, 1.75, 2];

function readPlayMode() {
  const saved = localStorage.getItem('mm_play_mode');
  return PLAY_MODES.includes(saved) ? saved : 'order';
}

function readSpeed() {
  const saved = Number(localStorage.getItem('mm_play_speed'));
  return SPEEDS.includes(saved) ? saved : 1;
}

const state = {
  user: null,
  tab: 'discover',
  sections: [],
  activeSection: 'foryou',
  lists: {
    discover: [], favorites: [], search: [], recents: [], playlist: [],
    hot: [], ranking: [], artist: [], itunes: [], library: [],
  },
  queue: [],
  index: -1,
  current: null,
  favorites: new Set(),
  playMode: readPlayMode(),
  speed: readSpeed(),
  searchQuery: '',
  searchResults: [],
  searchLocal: [],
  searchOnline: [],
  searchHistory: [],
  overview: null,
  playlists: [],
  recents: [],
  playlistDetail: null,
  artistDetail: null,
  mvView: false,
  mvResults: [],
  mvQuery: '',
  itunesQuery: '',
  itunesItems: [],
  localPool: null,
  profile: null,
  checkin: null,
  ranking: [],
  follows: new Set(),
  registerMode: false,
  installPrompt: null,
  lyrics: [],
  lyricIndex: -1,
  lyricRequest: 0,
  reportedSongId: null,
  sheetSongId: null,
  lyricsAutoScrollUntil: 0,
  toastTimer: null,
  lastTick: null,
  listenAccum: 0,
};

/* ---------------- 通用工具 ---------------- */
function escapeHtml(value) {
  return String(value ?? '').replace(/[&<>"']/g, (char) => {
    if (char === '&') return '&amp;';
    if (char === '<') return '&lt;';
    if (char === '>') return '&gt;';
    if (char === '"') return '&quot;';
    return '&#39;';
  });
}

// 服务端渐变颜色只接受十六进制，避免样式注入
function safeColor(value, fallback) {
  return typeof value === 'string' && /^#[0-9a-f]{3,8}$/i.test(value) ? value : fallback;
}

function formatTime(seconds) {
  const value = Number(seconds);
  if (!Number.isFinite(value) || value < 0) return '0:00';
  const total = Math.floor(value);
  const minutes = Math.floor(total / 60);
  const rest = total % 60;
  return `${minutes}:${String(rest).padStart(2, '0')}`;
}

function songSubtitle(song) {
  return [song && song.artist, song && song.album].filter(Boolean).join(' · ')
    || (song && song.section_name) || '未知歌手';
}

function isLocalSong(song) {
  if (!song || song.online) return false;
  const id = Number(song.id);
  return Number.isFinite(id) && id > 0;
}

// 本地曲库与在线曲库的 id 空间独立，用带前缀的 key 区分队列与选中状态
function songKey(song) {
  if (!song || song.id === undefined || song.id === null || song.id === '') return '';
  if (isLocalSong(song)) return `local:${Number(song.id)}`;
  return `online:${song.source || 'online'}:${song.id}`;
}

// 本地歌曲返回数字 id；在线歌曲不支持收藏/歌单，统一返回 0
function songIdOf(song) {
  return isLocalSong(song) ? Number(song.id) : 0;
}

// 封面与音频可能来自后端相对路径，也可能是在线曲库的绝对地址
function assetUrl(path) {
  if (!path || typeof path !== 'string') return '';
  if (/^(?:https?:|data:|blob:)/i.test(path)) return path;
  return mediaUrl(path);
}

function audioSrcOf(song) {
  if (!song) return '';
  return assetUrl(song.online ? song.stream_url : song.audio_url);
}

function normalizeItems(data) {
  return data && Array.isArray(data.items) ? data.items : [];
}

function findSong(songId) {
  const id = Number(songId);
  if (!id) return null;
  if (state.current && songIdOf(state.current) === id) return state.current;
  const pools = Object.values(state.lists);
  for (const pool of pools) {
    const found = pool.find((song) => songIdOf(song) === id);
    if (found) return found;
  }
  return null;
}

function avatarText(user) {
  const name = (user && (user.nickname || user.account)) || 'M';
  return Array.from(String(name))[0] || 'M';
}

function formatCount(value) {
  const count = Number(value) || 0;
  if (count >= 100000000) return `${(count / 100000000).toFixed(1).replace(/\.0$/, '')}亿`;
  if (count >= 10000) return `${(count / 10000).toFixed(1).replace(/\.0$/, '')}万`;
  return String(count);
}

function coverMarkup(song) {
  const url = assetUrl(song && song.cover_url);
  const image = url
    ? `<img src="${escapeHtml(url)}" alt="" loading="lazy" decoding="async">`
    : '';
  return `${image}<span class="cover-fallback" aria-hidden="true">${ICONS.music}</span>`;
}

function artistAvatarMarkup(artist) {
  const url = assetUrl(artist && artist.cover_url);
  const image = url
    ? `<img src="${escapeHtml(url)}" alt="" loading="lazy" decoding="async">`
    : '';
  return `<span class="artist-avatar">${image}<span class="cover-fallback" aria-hidden="true">${ICONS.music}</span></span>`;
}

function greeting() {
  const hour = new Date().getHours();
  if (hour < 6) return '夜深了';
  if (hour < 12) return '早上好';
  if (hour < 18) return '下午好';
  return '晚上好';
}

function setContent(html) {
  els.viewRoot.innerHTML = html;
}

function loadingView(text = '加载中…') {
  return `<div class="loading"><span class="spinner" aria-hidden="true"></span><span>${escapeHtml(text)}</span></div>`;
}

function errorView(message, action = 'retry') {
  return `<div class="error-box">
    <p>${escapeHtml(message || '加载失败，请稍后重试')}</p>
    <button type="button" class="btn btn-ghost btn-small" data-action="${escapeHtml(action)}">${ICONS.refresh}重试</button>
  </div>`;
}

function emptyView(icon, title, description, actionHtml = '') {
  return `<div class="empty">
    <span class="empty-icon" aria-hidden="true">${icon}</span>
    <h2>${escapeHtml(title)}</h2>
    <p>${escapeHtml(description)}</p>
    ${actionHtml}
  </div>`;
}

function toast(message) {
  if (!els.toast) return;
  els.toast.textContent = message;
  els.toast.classList.add('is-visible');
  window.clearTimeout(state.toastTimer);
  state.toastTimer = window.setTimeout(() => {
    els.toast.classList.remove('is-visible');
  }, 2400);
}

/* ---------------- 启动与登录 ---------------- */
async function boot() {
  bindEvents();
  registerServiceWorker();
  updateOnlineState();
  updateTabbar();

  if (!getToken()) {
    showLogin();
    return;
  }

  try {
    const me = await api('/api/auth/me');
    await enterApp(me);
  } catch (error) {
    if (error && error.status === 401) {
      showLogin('登录已失效，请重新登录');
      return;
    }
    const cached = cachedUser();
    if (cached) {
      await enterApp(cached);
      toast('离线模式：部分数据暂时不可用');
    } else {
      showLogin(error && error.message ? error.message : '无法连接服务器');
    }
  }
}

function showLogin(message = '') {
  if (state.registerMode) setRegisterMode(false);
  els.appView.hidden = true;
  els.loginView.hidden = false;
  els.loginError.textContent = message;
  document.title = '蘑菇音乐';
}

async function enterApp(user) {
  state.user = user;
  try {
    localStorage.setItem('mm_user', JSON.stringify(user));
  } catch {
    // 忽略隐私模式下的存储异常
  }
  els.loginView.hidden = true;
  els.appView.hidden = false;
  setupMediaSessionHandlers();
  updatePlaybackTools();
  await Promise.allSettled([loadFavorites(), loadPlaylists(), loadFollows()]);
  await renderTab(state.tab);
}

function setRegisterMode(enabled) {
  state.registerMode = enabled;
  els.nicknameField.hidden = !enabled;
  els.loginSubmit.textContent = enabled ? '注册并登录' : '登录';
  const toggle = $('[data-action="toggle-register"]');
  if (toggle) toggle.textContent = enabled ? '返回登录' : '没有账号？立即注册';
  els.loginError.textContent = '';
  if (enabled) els.loginNickname.focus();
}

async function submitLogin() {
  const account = els.loginAccount.value.trim();
  const password = els.loginPassword.value;
  const nickname = els.loginNickname.value.trim();
  els.loginError.textContent = '';

  if (!account || !password) {
    els.loginError.textContent = '请输入账号和密码';
    return;
  }
  if (password.length < 6) {
    els.loginError.textContent = '密码至少 6 位';
    return;
  }

  const originalText = els.loginSubmit.textContent;
  els.loginSubmit.disabled = true;
  els.loginSubmit.textContent = state.registerMode ? '注册中…' : '登录中…';

  try {
    const payload = state.registerMode
      ? await api('/api/auth/register', {
        method: 'POST',
        auth: false,
        body: { account, password, nickname },
      })
      : await api('/api/auth/login', {
        method: 'POST',
        auth: false,
        body: { account, password },
      });

    saveSession(payload.token, payload.user);
    els.loginPassword.value = '';
    await enterApp(payload.user);
  } catch (error) {
    els.loginError.textContent = error && error.message ? error.message : '登录失败';
  } finally {
    els.loginSubmit.disabled = false;
    els.loginSubmit.textContent = originalText;
  }
}

/* ---------------- Tab 与视图调度 ---------------- */
const TAB_TITLES = { discover: '发现', library: '乐馆', search: '搜索', favorites: '收藏', profile: '我的' };

function updateTabbar() {
  $$('.tab', els.appView).forEach((button) => {
    const active = button.dataset.tab === state.tab;
    button.classList.toggle('is-active', active);
    if (active) {
      button.setAttribute('aria-current', 'page');
    } else {
      button.removeAttribute('aria-current');
    }
  });
}

async function switchTab(tab) {
  const inDetail = Boolean(state.playlistDetail || state.artistDetail || state.mvView);
  if (!TAB_TITLES[tab] || (state.tab === tab && !inDetail)) {
    if (state.tab === tab) els.viewRoot.scrollTop = 0;
    return;
  }
  state.tab = tab;
  state.playlistDetail = null;
  state.artistDetail = null;
  state.mvView = false;
  state.mvResults = [];
  updateTabbar();
  els.viewRoot.scrollTop = 0;
  await renderTab(tab);
  document.title = `蘑菇音乐 · ${TAB_TITLES[tab]}`;
}

async function renderTab(tab) {
  state.tab = tab;
  updateTabbar();
  setContent(loadingView());
  try {
    if (tab === 'discover') await renderDiscover();
    else if (tab === 'library') await renderLibrary();
    else if (tab === 'search') await renderSearch();
    else if (tab === 'favorites') await renderFavorites();
    else await renderProfile();
  } catch (error) {
    if (error && (error.status === 401 || error.name === 'AbortError')) return;
    setContent(errorView(error && error.message ? error.message : '加载失败'));
  }
}

/* ---------------- 发现页 ---------------- */
async function loadSections() {
  const data = await api('/api/sections', { auth: false });
  state.sections = Array.isArray(data && data.sections) ? data.sections : [];
  if (!state.sections.some((section) => section.key === state.activeSection)) {
    state.activeSection = state.sections[0] ? state.sections[0].key : 'foryou';
  }
}

async function fetchSectionSongs(key) {
  const data = await api(`/api/songs?section=${encodeURIComponent(key)}&limit=100`, { auth: false });
  const items = normalizeItems(data);
  state.lists.discover = items;
  return items;
}

async function renderDiscover() {
  if (!state.sections.length) await loadSections();
  const items = await fetchSectionSongs(state.activeSection);
  const active = state.sections.find((section) => section.key === state.activeSection) || {};
  const radio = state.sections.find((section) => section.key === 'radio') || {};
  const nickname = (state.user && state.user.nickname) || '听友';

  const cards = state.sections.map((section) => {
    const c1 = safeColor(section.gradient && section.gradient[0], '#7c5cff');
    const c2 = safeColor(section.gradient && section.gradient[1], '#3ac7ff');
    const cover = mediaUrl(section.cover_url);
    return `<button type="button" class="section-card${section.key === state.activeSection ? ' is-active' : ''}"
        data-action="pick-section" data-section="${escapeHtml(section.key)}"
        style="--c1:${c1};--c2:${c2}">
      <span class="section-card-copy">
        <span class="count">${Number(section.count) || 0} 首</span>
        <span class="section-name">${escapeHtml(section.name)}</span>
        <span class="section-sub">${escapeHtml(section.subtitle)}</span>
      </span>
      <span class="section-cover">${cover
        ? `<img src="${escapeHtml(cover)}" alt="" loading="lazy" decoding="async">`
        : `<span class="cover-fallback" aria-hidden="true">${ICONS.music}</span>`}</span>
    </button>`;
  }).join('');

  setContent(`<section class="view">
    <header class="view-head">
      <p class="eyebrow">Mushroom Music</p>
      <h1>${greeting()}，<span class="accent">${escapeHtml(nickname)}</span></h1>
      <p class="view-sub">今天想听点什么？精选曲库已经准备好了</p>
    </header>

    <section class="hero-card">
      <p class="eyebrow">Mushroom Radio</p>
      <h2>${escapeHtml(radio.name || '蘑菇电台')}</h2>
      <p>${escapeHtml(radio.subtitle || '粤语 · 华语 · 欧美精选')}</p>
      <div class="hero-actions">
        <button type="button" class="btn btn-primary" data-action="play-section" data-section="radio">立即播放</button>
        <button type="button" class="btn btn-ghost" data-action="pick-section" data-section="radio">浏览电台</button>
      </div>
    </section>

    <div class="section-head"><h2>分类精选</h2><span>${state.sections.length} 个频道</span></div>
    <div class="section-grid">${cards || '<p class="panel-note">暂无分类</p>'}</div>

    <div class="section-head">
      <h2>${escapeHtml(active.name || '精选歌曲')}</h2>
      <button type="button" class="text-btn" data-action="play-all" data-list="discover">播放全部</button>
    </div>
    <div id="discover-list">${items.length
      ? songListHtml(items, 'discover')
      : emptyView(ICONS.music, '这个频道还没有歌曲', '换一个分类试试，或稍后再来看看。')}</div>
  </section>`);
}

async function pickSection(key) {
  state.activeSection = key;
  const items = await fetchSectionSongs(key);
  const active = state.sections.find((section) => section.key === key) || {};
  $$('.section-card', els.viewRoot).forEach((card) => {
    card.classList.toggle('is-active', card.dataset.section === key);
  });
  const heading = $$('.section-head h2', els.viewRoot).pop();
  const listHost = $('#discover-list');
  if (heading) heading.textContent = active.name || '精选歌曲';
  if (listHost) {
    listHost.innerHTML = items.length
      ? songListHtml(items, 'discover')
      : emptyView(ICONS.music, '这个频道还没有歌曲', '换一个分类试试，或稍后再来看看。');
  }
  els.viewRoot.scrollTop = Math.max(0, els.viewRoot.scrollTop + 1);
}

async function playSection(key) {
  if (key !== state.activeSection) {
    state.activeSection = key;
    await renderDiscover();
  }
  const items = state.lists.discover;
  if (!items.length) {
    toast('这个频道还没有歌曲');
    return;
  }
  playFromList('discover', songKey(items[0]));
}

/* ---------------- 搜索页 ---------------- */
async function loadOverview() {
  try {
    state.overview = await api('/api/search/overview');
  } catch (error) {
    if (error && error.status === 401) throw error;
    state.overview = null;
  }
  if (state.overview && Array.isArray(state.overview.history)) {
    state.searchHistory = state.overview.history;
  }
}

function historyHtml() {
  if (!state.searchHistory.length) return '';
  const chips = state.searchHistory.map((keyword) => `<span class="chip-wrap">
    <button type="button" class="chip" data-action="use-history" data-keyword="${escapeHtml(keyword)}">${escapeHtml(keyword)}</button>
    <button type="button" class="chip-del" data-action="delete-history" data-keyword="${escapeHtml(keyword)}"
      aria-label="删除搜索历史 ${escapeHtml(keyword)}">${ICONS.close}</button>
  </span>`).join('');

  return `<div class="history-head">
      <h2>搜索历史</h2>
      <button type="button" class="text-btn" data-action="clear-history">清空</button>
    </div>
    <div class="chips">${chips}</div>`;
}

function hotKeywordsHtml() {
  const keywords = state.overview && Array.isArray(state.overview.hot_keywords)
    ? state.overview.hot_keywords : [];
  if (!keywords.length) return '';
  return `<div class="section-head"><h2>热门搜索</h2></div>
    <div class="chips">${keywords.map((keyword) => `<button type="button" class="chip"
      data-action="use-keyword" data-keyword="${escapeHtml(keyword)}">${escapeHtml(keyword)}</button>`).join('')}</div>`;
}

function artistStripHtml(artists, from) {
  if (!artists.length) return '<p class="panel-note">暂无歌手数据</p>';
  return `<div class="artist-strip">${artists.map((artist) => `<button type="button" class="artist-mini"
      data-action="open-artist" data-artist-id="${Number(artist.id) || 0}"
      data-artist-name="${escapeHtml(artist.name || '')}" data-from="${escapeHtml(from)}">
      ${artistAvatarMarkup(artist)}
      <span class="artist-name">${escapeHtml(artist.name || '未知歌手')}</span>
      <span class="artist-count">${Number(artist.songs) ? `${Number(artist.songs)} 首` : (Number(artist.album_size) ? `${Number(artist.album_size)} 张专辑` : '歌手')}</span>
    </button>`).join('')}</div>`;
}

function overviewHtml() {
  if (!state.overview) {
    return '<p class="panel-note">推荐内容暂时不可用，仍可直接搜索歌曲。</p>';
  }
  const hotSongs = Array.isArray(state.overview.hot_songs) ? state.overview.hot_songs : [];
  const hotArtists = Array.isArray(state.overview.hot_artists) ? state.overview.hot_artists : [];
  state.lists.hot = hotSongs;

  return `${hotKeywordsHtml()}
    <div class="section-head"><h2>热门歌手</h2><span>点按进入歌手详情</span></div>
    ${artistStripHtml(hotArtists, 'search')}
    <div class="section-head">
      <h2>今日热门单曲 Top10</h2>
      ${hotSongs.length ? '<button type="button" class="text-btn" data-action="play-all" data-list="hot">播放全部</button>' : ''}
    </div>
    ${hotSongs.length
      ? songListHtml(hotSongs, 'hot', { showRank: true, showPlays: true })
      : '<p class="panel-note">暂无热歌数据</p>'}`;
}

function searchResultsHtml() {
  if (!state.searchQuery) return '';
  const local = state.searchLocal;
  const online = state.searchOnline;
  if (!local.length && !online.length) {
    return emptyView(ICONS.search, '没有找到结果', `没有与“${state.searchQuery}”匹配的歌曲，换个关键词试试。`,
      '<button type="button" class="btn btn-ghost btn-small" data-action="clear-search">返回搜索推荐</button>');
  }
  return `<div class="search-summary">“${escapeHtml(state.searchQuery)}” 共找到 ${local.length + online.length} 首</div>
    <div class="result-head"><h2>本地曲库</h2><span>${local.length} 首</span>
      <button type="button" class="text-btn" data-action="clear-search">清除搜索</button></div>
    ${local.length ? songListHtml(local, 'search') : '<p class="result-note">本地曲库没有匹配结果。</p>'}
    <div class="result-head"><h2>网易云在线</h2><span class="tag-online">在线</span><span>${online.length} 首</span></div>
    ${online.length ? songListHtml(online, 'search') : '<p class="result-note">在线曲库暂时没有匹配结果或不可用。</p>'}`;
}

function renderSearchHistory() {
  const host = $('#search-history');
  if (host) host.innerHTML = historyHtml();
}

async function renderSearch() {
  await loadOverview();
  const showResults = Boolean(state.searchQuery && (state.searchLocal.length || state.searchOnline.length));
  setContent(`<section class="view">
    <header class="view-head">
      <p class="eyebrow">Search</p>
      <h1>搜索</h1>
      <p class="view-sub">本地曲库与网易云在线同步搜索</p>
    </header>

    <form class="search-form" data-form="search" role="search">
      ${ICONS.search}
      <input id="search-input" name="q" type="search" enterkeyhint="search" autocomplete="off"
        placeholder="歌曲、歌手或专辑" maxlength="64" value="${escapeHtml(state.searchQuery)}">
      <button type="submit" class="search-submit">搜索</button>
    </form>

    <section id="search-history">${historyHtml()}</section>
    <section id="search-overview" ${showResults ? 'hidden' : ''}>${overviewHtml()}</section>
    <section id="search-results">${showResults ? searchResultsHtml() : ''}</section>
  </section>`);
}

async function performSearch(keyword) {
  const query = String(keyword || '').trim();
  if (!query) {
    const input = $('#search-input');
    if (input) input.focus();
    return;
  }

  state.searchQuery = query;
  state.searchLocal = [];
  state.searchOnline = [];
  state.searchResults = [];
  state.lists.search = [];
  const searchInput = $('#search-input');
  if (searchInput) searchInput.blur();

  const overviewHost = $('#search-overview');
  if (overviewHost) overviewHost.hidden = true;
  const resultsHost = $('#search-results');
  if (resultsHost) resultsHost.innerHTML = loadingView('正在搜索本地与在线曲库…');

  const [localResult, onlineResult] = await Promise.allSettled([
    api(`/api/search?q=${encodeURIComponent(query)}`),
    api(`/api/online/search?q=${encodeURIComponent(query)}&type=song&limit=20`),
  ]);

  const unauthorized = [localResult, onlineResult].find(
    (result) => result.status === 'rejected' && result.reason && result.reason.status === 401
  );
  if (unauthorized) throw unauthorized.reason;

  if (localResult.status === 'fulfilled') state.searchLocal = normalizeItems(localResult.value);
  if (onlineResult.status === 'fulfilled') state.searchOnline = normalizeItems(onlineResult.value);
  state.searchResults = state.searchLocal.concat(state.searchOnline);
  state.lists.search = state.searchResults;

  if (resultsHost && resultsHost.isConnected) {
    if (localResult.status === 'rejected' && onlineResult.status === 'rejected') {
      resultsHost.innerHTML = errorView(
        localResult.reason && localResult.reason.message ? localResult.reason.message : '搜索失败',
        'retry-search'
      );
    } else {
      resultsHost.innerHTML = searchResultsHtml();
    }
  }
}

async function deleteHistory(keyword) {
  await api(`/api/search/history/${encodeURIComponent(keyword)}`, { method: 'DELETE' });
  state.searchHistory = state.searchHistory.filter((item) => item !== keyword);
  if (state.overview && Array.isArray(state.overview.history)) {
    state.overview.history = state.searchHistory;
  }
  renderSearchHistory();
  toast('已删除这条搜索记录');
}

async function clearHistory() {
  await api('/api/search/history', { method: 'DELETE' });
  state.searchHistory = [];
  if (state.overview) state.overview.history = [];
  renderSearchHistory();
  toast('搜索历史已清空');
}

async function clearSearch() {
  state.searchQuery = '';
  state.searchLocal = [];
  state.searchOnline = [];
  state.searchResults = [];
  state.lists.search = [];
  await renderSearch();
}

/* ---------------- 乐馆 ---------------- */
async function loadItunes(query) {
  if (!query) {
    state.itunesItems = [];
    state.lists.itunes = [];
    return;
  }
  const data = await api(`/api/online/itunes?q=${encodeURIComponent(query)}&limit=24`);
  state.itunesItems = normalizeItems(data);
  state.lists.itunes = state.itunesItems;
}

const ITUNES_PRESETS = ['Taylor Swift', '周杰伦', 'Adele', 'Ed Sheeran', 'Coldplay', '邓紫棋'];

async function renderLibrary() {
  const [hotResult, artistResult, itunesResult] = await Promise.allSettled([
    api('/api/online/hot?limit=10'),
    api('/api/online/artists?limit=10'),
    loadItunes(state.itunesQuery),
  ]);

  const unauthorized = [hotResult, artistResult, itunesResult].find(
    (result) => result.status === 'rejected' && result.reason && result.reason.status === 401
  );
  if (unauthorized) throw unauthorized.reason;

  const hot = hotResult.status === 'fulfilled' ? normalizeItems(hotResult.value) : [];
  const artists = artistResult.status === 'fulfilled' ? normalizeItems(artistResult.value) : [];
  state.lists.library = hot;

  const itunesError = itunesResult.status === 'rejected';
  const iTunesHtml = state.itunesQuery
    ? `${itunesError
      ? '<p class="result-note">iTunes 乐馆暂时不可用，请稍后重试。</p>'
      : state.itunesItems.length
        ? songListHtml(state.itunesItems, 'itunes')
        : '<p class="result-note">没有找到试听曲目，换个关键词试试。</p>'}`
    : '<p class="panel-note">选择一个预设关键词，即可试听 iTunes 乐馆的 30 秒片段。</p>';

  setContent(`<section class="view">
    <header class="view-head">
      <p class="eyebrow">Online Hall</p>
      <h1>乐馆</h1>
      <p class="view-sub">网易云热歌、热门歌手、iTunes 试听与 MV 放映厅</p>
    </header>

    <button type="button" class="entry-card" data-action="open-mv">
      <span class="entry-icon" aria-hidden="true">${ICONS.video}</span>
      <span class="entry-copy">
        <span class="entry-title">MV 放映厅</span>
        <span class="entry-sub">搜索网易云 MV，全屏播放并支持进度控制</span>
      </span>
      ${ICONS.chevron}
    </button>

    <div class="section-head">
      <h2>网易云热歌榜</h2>
      ${hot.length ? '<button type="button" class="text-btn" data-action="play-all" data-list="library">播放全部</button>' : '<span>Top 10</span>'}
    </div>
    ${hot.length
      ? songListHtml(hot, 'library', { showRank: true })
      : `<p class="panel-note">${hotResult.status === 'rejected' ? '在线热歌暂时不可用，请稍后重试。' : '暂无热歌数据'}</p>`}

    <div class="section-head"><h2>热门歌手</h2><span>来自网易云热歌榜</span></div>
    ${artists.length
      ? artistStripHtml(artists, 'library')
      : `<p class="panel-note">${artistResult.status === 'rejected' ? '在线歌手暂时不可用。' : '暂无歌手数据'}</p>`}

    <section class="panel">
      <div class="panel-head"><h2>iTunes 乐馆</h2><span class="tag-online">在线</span></div>
      <form class="inline-form itunes-form" data-form="itunes-search">
        <input name="q" type="search" enterkeyhint="search" autocomplete="off" maxlength="64"
          placeholder="搜索 iTunes 歌曲" value="${escapeHtml(state.itunesQuery)}" aria-label="iTunes 搜索关键词">
        <button type="submit" class="btn btn-ghost btn-small">搜索</button>
      </form>
      <div class="chips itunes-chips">${ITUNES_PRESETS.map((keyword) => `<button type="button" class="chip"
        data-action="itunes-preset" data-keyword="${escapeHtml(keyword)}">${escapeHtml(keyword)}</button>`).join('')}</div>
      ${iTunesHtml}
    </section>
  </section>`);
}

async function setItunesQuery(keyword) {
  state.itunesQuery = keyword;
  try {
    await loadItunes(keyword);
  } catch (error) {
    if (error && error.status === 401) throw error;
    toast(error && error.message ? error.message : 'iTunes 搜索失败');
  }
  await renderLibrary();
}

/* ---------------- 歌手详情 ---------------- */
async function loadFollows() {
  try {
    const data = await api('/api/me/follows');
    state.follows = new Set(normalizeItems(data).map((item) => item.artist).filter(Boolean));
  } catch (error) {
    if (error && error.status === 401) throw error;
    state.follows = new Set();
  }
}

async function openArtist(artistId, name, from) {
  state.artistDetail = {
    id: Number(artistId) || 0,
    name: String(name || ''),
    from: from || state.tab,
  };
  state.playlistDetail = null;
  els.viewRoot.scrollTop = 0;
  setContent(loadingView('正在加载歌手…'));
  try {
    await renderArtistDetail();
  } catch (error) {
    if (error && error.status === 401) return;
    setContent(errorView(error && error.message ? error.message : '歌手信息加载失败', 'retry'));
  }
}

async function renderArtistDetail() {
  const detail = state.artistDetail;
  if (!detail) return;
  const path = `/api/online/artist/${detail.id}?name=${encodeURIComponent(detail.name || '')}`;
  const data = await api(path);
  const items = normalizeItems(data);
  state.lists.artist = items;
  state.artistDetail = { ...detail, id: Number(data.id) || detail.id, name: data.name || detail.name };
  const name = state.artistDetail.name || '未知歌手';
  const followed = state.follows.has(name);
  const brief = String(data.brief || '').trim();
  const meta = [Number(data.album_size) ? `${Number(data.album_size)} 张专辑` : '', `${items.length} 首热门歌曲`]
    .filter(Boolean).join(' · ');

  setContent(`<section class="view">
    <header class="view-head detail-head">
      <button type="button" class="icon-btn" data-action="leave-artist" aria-label="返回">${ICONS.back}</button>
      <div>
        <p class="eyebrow">Artist</p>
        <h1>${escapeHtml(name)}</h1>
        <p class="view-sub">${escapeHtml(meta)}</p>
      </div>
    </header>

    <section class="artist-hero">
      <span class="artist-cover">${assetUrl(data.cover_url)
        ? `<img src="${escapeHtml(assetUrl(data.cover_url))}" alt="" decoding="async">`
        : ''}<span class="cover-fallback" aria-hidden="true">${ICONS.music}</span></span>
      <div class="artist-info">
        <h1>${escapeHtml(name)}</h1>
        <p>${Number(data.album_size) ? `${Number(data.album_size)} 张专辑` : '网易云音乐人'}</p>
        <div class="checkin-actions" style="margin-top:10px">
          <button type="button" class="btn ${followed ? 'btn-ghost' : 'btn-primary'} btn-small"
            data-action="toggle-follow" data-artist-name="${escapeHtml(name)}" aria-pressed="${followed}">
            ${followed ? '已关注' : '关注歌手'}
          </button>
        </div>
      </div>
    </section>

    <section class="panel">
      <div class="panel-head"><h2>歌手简介</h2></div>
      <p class="artist-brief">${escapeHtml(brief || '这位歌手还没有填写简介。')}</p>
    </section>

    <div class="section-head">
      <h2>热门歌曲</h2>
      ${items.length ? '<button type="button" class="text-btn" data-action="play-all" data-list="artist">播放全部</button>' : ''}
    </div>
    ${items.length
      ? songListHtml(items, 'artist')
      : '<p class="panel-note">暂时没有可播放的歌曲。</p>'}
  </section>`);
}

async function leaveArtist() {
  const tab = (state.artistDetail && state.artistDetail.from) || state.tab;
  state.artistDetail = null;
  await renderTab(tab);
}

async function toggleFollow(name) {
  const artist = String(name || '').trim();
  if (!artist) return;
  const followed = state.follows.has(artist);
  if (followed) {
    await api(`/api/me/follows/${encodeURIComponent(artist)}`, { method: 'DELETE' });
    state.follows.delete(artist);
  } else {
    await api('/api/me/follows', { method: 'POST', body: { artist } });
    state.follows.add(artist);
  }
  $$('[data-action="toggle-follow"]').forEach((button) => {
    if (button.dataset.artistName !== artist) return;
    const active = state.follows.has(artist);
    button.textContent = active ? '已关注' : '关注歌手';
    button.classList.toggle('btn-primary', !active);
    button.classList.toggle('btn-ghost', active);
    button.setAttribute('aria-pressed', String(active));
  });
  toast(followed ? '已取消关注' : `已关注 ${artist}`);
}

/* ---------------- MV 放映厅 ---------------- */
async function renderMVSearch() {
  state.mvView = true;
  state.artistDetail = null;
  state.playlistDetail = null;
  const presets = ['周杰伦', 'Taylor Swift', '陈奕迅', '邓紫棋'];
  const results = state.mvResults;
  els.viewRoot.scrollTop = 0;
  setContent(`<section class="view">
    <header class="view-head detail-head">
      <button type="button" class="icon-btn" data-action="back-library" aria-label="返回乐馆">${ICONS.back}</button>
      <div>
        <p class="eyebrow">MV Hall</p>
        <h1>MV 放映厅</h1>
        <p class="view-sub">搜索并全屏观看网易云 MV</p>
      </div>
    </header>

    <form class="search-form" data-form="mv-search" role="search">
      ${ICONS.search}
      <input id="mv-search-input" name="q" type="search" enterkeyhint="search" autocomplete="off"
        placeholder="搜索 MV / 歌手" maxlength="64" value="${escapeHtml(state.mvQuery || '')}">
      <button type="submit" class="search-submit">搜索</button>
    </form>

    <div class="chips">${presets.map((keyword) => `<button type="button" class="chip"
      data-action="mv-preset" data-keyword="${escapeHtml(keyword)}">${escapeHtml(keyword)}</button>`).join('')}</div>

    <section id="mv-results">${mvResultsHtml(results)}</section>
  </section>`);
}

function mvResultsHtml(items) {
  if (!items.length) {
    return emptyView(ICONS.video, '搜索想看的 MV', '输入歌曲或歌手名，或点按上方关键词随机看看。');
  }
  return `<div class="result-head"><h2>搜索结果</h2><span>${items.length} 个</span></div>
    <div class="mv-list">${items.map((mv) => `<button type="button" class="mv-card"
      data-action="play-mv" data-mv-id="${Number(mv.id) || 0}" data-mv-title="${escapeHtml(mv.name || '')}">
      <span class="mv-cover">${coverMarkup(mv)}</span>
      <span class="mv-copy">
        <span class="mv-name">${escapeHtml(mv.name || '未命名 MV')}</span>
        <span class="mv-sub">${escapeHtml(mv.artist || '未知歌手')}</span>
        <span class="mv-sub">${Number(mv.play_count) ? `${formatCount(mv.play_count)} 次播放` : 'MV'}</span>
      </span>
    </button>`).join('')}</div>`;
}

async function performMVSearch(keyword) {
  const query = String(keyword || '').trim();
  if (!query) {
    const input = $('#mv-search-input');
    if (input) input.focus();
    return;
  }
  state.mvQuery = query;
  const mvInput = $('#mv-search-input');
  if (mvInput) mvInput.blur();
  const host = $('#mv-results');
  if (host) host.innerHTML = loadingView('正在搜索 MV…');
  try {
    const data = await api(`/api/online/mv/search?q=${encodeURIComponent(query)}&limit=20`);
    state.mvResults = normalizeItems(data);
    if (host && host.isConnected) host.innerHTML = mvResultsHtml(state.mvResults);
  } catch (error) {
    if (error && error.status === 401) throw error;
    if (host && host.isConnected) {
      host.innerHTML = errorView(error && error.message ? error.message : 'MV 搜索失败', 'retry-mv');
    }
  }
}

async function playMV(mvId, fallbackTitle) {
  const id = Number(mvId);
  if (!id) return;
  els.mvPlayer.hidden = false;
  els.mvTitle.textContent = fallbackTitle || 'MV';
  els.mvNote.textContent = '正在解析视频地址…';
  try {
    els.audio.pause();
    const data = await api(`/api/online/mv/${id}`);
    els.mvTitle.textContent = data.title || fallbackTitle || 'MV';
    els.mvVideo.src = data.url || '';
    els.mvVideo.poster = assetUrl(data.cover_url) || '';
    els.mvNote.textContent = data.url ? '使用系统控件调节音量与进度' : '该 MV 暂时无法播放';
    const promise = els.mvVideo.play();
    if (promise && typeof promise.catch === 'function') promise.catch(() => {});
  } catch (error) {
    if (error && error.status === 401) return;
    els.mvNote.textContent = error && error.message ? error.message : 'MV 加载失败';
  }
}

function closeMV() {
  try {
    els.mvVideo.pause();
  } catch {
    // 忽略
  }
  els.mvVideo.removeAttribute('src');
  els.mvVideo.removeAttribute('poster');
  els.mvVideo.load();
  els.mvPlayer.hidden = true;
  els.mvNote.textContent = '';
}

async function backToLibrary() {
  state.mvView = false;
  closeMV();
  await renderTab('library');
}

/* ---------------- 收藏页 ---------------- */
async function loadFavorites() {
  try {
    const data = await api('/api/favorites');
    const items = normalizeItems(data);
    state.favorites = new Set(items.map((song) => songIdOf(song)).filter(Boolean));
  } catch (error) {
    if (error && error.status === 401) throw error;
    state.favorites = new Set();
  }
}

async function renderFavorites() {
  const data = await api('/api/favorites');
  const items = normalizeItems(data);
  state.lists.favorites = items;
  state.favorites = new Set(items.map((song) => songIdOf(song)).filter(Boolean));

  setContent(`<section class="view">
    <header class="view-head">
      <p class="eyebrow">Collection</p>
      <h1>收藏</h1>
      <p class="view-sub">你喜欢的歌都在这里</p>
    </header>
    ${items.length ? `<div class="library-bar">
      <span>${items.length} 首</span>
      <button type="button" class="text-btn" data-action="play-all" data-list="favorites">播放全部</button>
    </div>${songListHtml(items, 'favorites')}`
      : emptyView(ICONS.heart, '还没有收藏', '在歌曲右侧点按心形按钮，或在播放页收藏喜欢的歌。',
        '<button type="button" class="btn btn-primary" data-action="tab" data-tab="discover">去发现音乐</button>')}
  </section>`);
}

/* ---------------- 我的 ---------------- */
async function loadPlaylists() {
  try {
    const data = await api('/api/playlists');
    state.playlists = normalizeItems(data);
  } catch (error) {
    if (error && error.status === 401) throw error;
    state.playlists = [];
  }
}

function profileStatsHtml(stats) {
  const values = stats || {};
  const cells = [
    ['favorites', '收藏'],
    ['recents', '听过'],
    ['playlists', '歌单'],
    ['followed_artists', '关注歌手'],
    ['listen_days', '听歌天数'],
    ['plays', '听歌次数'],
  ];
  return `<div class="stat-grid">${cells.map(([key, label]) => `
    <div class="stat"><span class="stat-num">${Number(values[key]) || 0}</span><span class="stat-label">${label}</span></div>`).join('')}
  </div>`;
}

function checkinPanelHtml(profile) {
  const checkin = (profile && profile.checkin) || {};
  const days = Array.isArray(checkin.days) ? checkin.days : [];
  const coins = Number(checkin.coins !== undefined ? checkin.coins : profile && profile.coins) || 0;
  const reward = Number(checkin.reward) || 20;
  const cost = Number(checkin.makeup_cost) || 50;
  const checked = Boolean(checkin.checked_today);
  const makeup = Boolean(checkin.makeup_available);
  const dayCells = days.map((day) => {
    const label = String(day && day.date ? day.date : '').slice(5);
    return `<span class="day-cell${day && day.checked ? ' is-checked' : ''}${day && day.today ? ' is-today' : ''}">
      <span class="day-dot" aria-hidden="true"></span><span>${escapeHtml(label)}</span></span>`;
  }).join('');

  return `<section class="panel">
    <div class="panel-head"><h2>每日签到</h2><span class="badge">${coins} 蘑菇币</span></div>
    <div class="checkin-summary">
      <div><strong>${Number(checkin.streak) || 0}</strong><span> 天连续签到</span></div>
      <div><strong>+${reward}</strong><span> 每日奖励</span></div>
    </div>
    <div class="checkin-days">${dayCells || '<span class="panel-note">暂无签到记录</span>'}</div>
    <div class="checkin-actions">
      <button type="button" class="btn btn-primary btn-small" data-action="checkin" ${checked ? 'disabled' : ''}>
        ${ICONS.check}${checked ? '今日已签到' : `签到 +${reward}`}
      </button>
      <button type="button" class="btn btn-ghost btn-small" data-action="makeup-checkin" ${makeup ? '' : 'disabled'}>
        ${ICONS.calendar}${makeup ? `补签昨天 -${cost}` : '昨天已签到'}
      </button>
    </div>
  </section>`;
}

function profileFormHtml(profile) {
  const field = (label, name, value, attrs = '') => `<label class="field">
    <span>${label}</span>
    <input name="${name}" type="text" autocomplete="off" value="${escapeHtml(value || '')}" ${attrs}>
  </label>`;
  return `<section class="panel">
    <div class="panel-head"><h2>编辑资料</h2><span class="badge">${escapeHtml(profile.account || '')}</span></div>
    <form class="form-grid" data-form="profile-edit">
      ${field('昵称', 'nickname', profile.nickname, 'maxlength="24"')}
      ${field('个性签名', 'signature', profile.signature, 'maxlength="80"')}
      ${field('城市', 'city', profile.city, 'maxlength="24"')}
      <label class="field">
        <span>生日</span>
        <input name="birthday" type="date" value="${escapeHtml(profile.birthday || '')}">
      </label>
      <div class="form-actions"><button type="submit" class="btn btn-primary btn-small">保存资料</button></div>
    </form>
  </section>`;
}

function installPanelHtml() {
  const standalone = window.matchMedia('(display-mode: standalone)').matches
    || window.navigator.standalone === true;
  const canInstall = Boolean(state.installPrompt);

  if (standalone) {
    return `<section class="panel">
      <div class="panel-head"><h2>安装到桌面</h2><span class="badge">已完成</span></div>
      <div class="install-row">
        <span class="install-icon" aria-hidden="true">${ICONS.install}</span>
        <div class="install-copy"><h3>已作为独立应用运行</h3><p>应用壳已缓存，断网时也能打开界面。</p></div>
      </div>
    </section>`;
  }

  return `<section class="panel">
    <div class="panel-head"><h2>安装到桌面</h2></div>
    <div class="install-row">
      <span class="install-icon" aria-hidden="true">${ICONS.install}</span>
      <div class="install-copy">
        <h3>像 App 一样使用</h3>
        <p>${canInstall ? '添加到主屏幕后可全屏打开，并支持离线壳缓存。' : '在浏览器菜单中选择“添加到主屏幕”即可安装。'}</p>
      </div>
      ${canInstall ? '<button type="button" class="btn btn-primary btn-small" data-action="install-app">安装</button>' : ''}
    </div>
  </section>`;
}

function playlistRowsHtml(playlists) {
  if (!playlists.length) return '<p class="panel-note">还没有自建歌单，输入名称即可创建。</p>';
  return `<ul class="playlist-list">${playlists.map((playlist) => {
    const id = Number(playlist.id) || 0;
    const name = escapeHtml(playlist.name || '未命名歌单');
    return `<li class="playlist-row-wrap">
      <button type="button" class="playlist-row" data-action="open-playlist" data-playlist-id="${id}">
        <span class="playlist-icon" aria-hidden="true">${ICONS.playlist}</span>
        <span class="playlist-copy">
          <span class="playlist-name">${name}</span>
          <span class="playlist-count">${Number(playlist.count) || 0} 首</span>
        </span>
        ${ICONS.chevron}
      </button>
      <button type="button" class="mini-icon-btn" data-action="open-rename-playlist"
        data-playlist-id="${id}" data-playlist-name="${name}" aria-label="重命名歌单">${ICONS.edit}</button>
      <button type="button" class="mini-icon-btn is-danger" data-action="delete-playlist"
        data-playlist-id="${id}" data-playlist-name="${name}" aria-label="删除歌单">${ICONS.trash}</button>
    </li>`;
  }).join('')}</ul>`;
}

async function renderProfile() {
  const results = await Promise.allSettled([
    api('/api/me/profile'),
    api('/api/playlists'),
    api('/api/recents?limit=30'),
    api('/api/me/ranking?limit=20'),
    api('/api/me/follows'),
  ]);

  const unauthorized = results.find(
    (result) => result.status === 'rejected' && result.reason && result.reason.status === 401
  );
  if (unauthorized) throw unauthorized.reason;

  const profileResult = results[0];
  const playlistResult = results[1];
  const recentResult = results[2];
  const rankingResult = results[3];
  const followResult = results[4];

  const me = profileResult.status === 'fulfilled' ? profileResult.value : state.user;
  if (!me) throw (profileResult.reason || new Error('无法读取用户信息'));

  state.user = me;
  state.profile = me;
  state.checkin = me.checkin || null;
  try {
    localStorage.setItem('mm_user', JSON.stringify(me));
  } catch {
    // 头像较大或隐私模式下可能写入失败，不影响本次展示
  }

  if (playlistResult.status === 'fulfilled') state.playlists = normalizeItems(playlistResult.value);
  if (recentResult.status === 'fulfilled') {
    state.recents = normalizeItems(recentResult.value);
    state.lists.recents = state.recents;
  }
  if (rankingResult.status === 'fulfilled') {
    state.ranking = normalizeItems(rankingResult.value);
    state.lists.ranking = state.ranking;
  } else {
    state.ranking = [];
    state.lists.ranking = [];
  }
  if (followResult.status === 'fulfilled') {
    state.follows = new Set(normalizeItems(followResult.value).map((item) => item.artist).filter(Boolean));
  }

  const recents = state.recents.slice(0, 8);
  const follows = Array.from(state.follows);
  const avatarUrl = assetUrl(me.avatar);
  const avatarInner = avatarUrl
    ? `<img src="${escapeHtml(avatarUrl)}" alt="" decoding="async">`
    : `<span aria-hidden="true">${escapeHtml(avatarText(me))}</span>`;

  setContent(`<section class="view">
    <header class="view-head">
      <p class="eyebrow">My Space</p>
      <h1>我的</h1>
    </header>

    <section class="profile-card">
      <label class="avatar avatar-upload" aria-label="更换头像">
        ${avatarInner}
        <span class="avatar-badge" aria-hidden="true">换</span>
        <input class="visually-hidden" type="file" accept="image/*" data-role="avatar-input" aria-label="选择头像图片">
      </label>
      <div class="profile-info">
        <div class="profile-name">${escapeHtml(me.nickname || '蘑菇用户')}</div>
        <div class="profile-signature">${escapeHtml(me.signature || '还没有个性签名')}</div>
        <div class="profile-account">${escapeHtml(me.account || '')} · ${Number(me.coins) || 0} 蘑菇币</div>
      </div>
      <button type="button" class="icon-btn" data-action="logout" aria-label="退出登录">${ICONS.logout}</button>
    </section>

    ${profileStatsHtml(me.stats)}
    ${checkinPanelHtml(me)}

    <section class="panel">
      <div class="panel-head"><h2>我的歌单</h2><span class="badge">${state.playlists.length}</span></div>
      <form class="inline-form" data-form="create-playlist">
        <input name="name" type="text" maxlength="40" placeholder="新建歌单名称" autocomplete="off" aria-label="新建歌单名称">
        <button type="submit" class="btn btn-ghost btn-small">新建</button>
      </form>
      ${playlistRowsHtml(state.playlists)}
    </section>

    ${profileFormHtml(me)}

    <section class="panel">
      <div class="panel-head"><h2>听歌排行</h2><span class="badge">Top 20</span></div>
      ${state.ranking.length
        ? songListHtml(state.ranking, 'ranking', { showRank: true, showPlays: true })
        : '<p class="panel-note">还没有播放记录，多听几首歌就会生成排行。</p>'}
    </section>

    <section class="panel">
      <div class="panel-head"><h2>关注歌手</h2><span class="badge">${follows.length}</span></div>
      ${follows.length
        ? `<div class="follow-list">${follows.map((artist) => `<button type="button" class="follow-chip"
            data-action="open-artist" data-artist-id="0" data-artist-name="${escapeHtml(artist)}" data-from="profile">
            ${escapeHtml(artist)}${ICONS.chevron}</button>`).join('')}</div>`
        : '<p class="panel-note">还没有关注歌手，在歌手详情页点按“关注歌手”即可。</p>'}
    </section>

    <section class="panel">
      <div class="panel-head"><h2>最近播放</h2><span class="badge">${state.recents.length}</span></div>
      ${recents.length
        ? `${songListHtml(recents, 'recents')}${state.recents.length > recents.length ? '<p class="panel-note">仅展示最近 8 首</p>' : ''}`
        : '<p class="panel-note">开始播放后，这里会记录你最近听过的歌曲。</p>'}
    </section>

    ${installPanelHtml()}

    <section class="panel">
      <button type="button" class="btn btn-ghost btn-block" data-action="logout">${ICONS.logout}退出登录</button>
    </section>
  </section>`);
}

async function openPlaylist(playlistId) {
  const id = Number(playlistId);
  if (!id) return;
  state.playlistDetail = { id };
  state.artistDetail = null;
  state.mvView = false;
  els.viewRoot.scrollTop = 0;
  setContent(loadingView('正在打开歌单…'));
  try {
    await renderPlaylistDetail(id);
  } catch (error) {
    if (error && error.status === 401) return;
    setContent(errorView(error && error.message ? error.message : '歌单打开失败', 'retry-playlist'));
  }
}

async function renderPlaylistDetail(playlistId) {
  const data = await api(`/api/playlists/${playlistId}`);
  const items = normalizeItems(data);
  state.playlistDetail = data;
  state.lists.playlist = items;
  const id = Number(data.id) || Number(playlistId) || 0;
  const name = data.name || '歌单';

  setContent(`<section class="view">
    <header class="view-head detail-head">
      <button type="button" class="icon-btn" data-action="back-profile" aria-label="返回我的">${ICONS.back}</button>
      <div>
        <p class="eyebrow">Playlist</p>
        <h1>${escapeHtml(name)}</h1>
        <p class="view-sub">${items.length} 首歌曲</p>
      </div>
    </header>

    <div class="playlist-actions">
      <button type="button" class="btn btn-primary btn-small" data-action="open-batch-add" data-playlist-id="${id}">批量添加</button>
      <button type="button" class="btn btn-ghost btn-small" data-action="sync-favorites" data-playlist-id="${id}">同步收藏</button>
      <button type="button" class="btn btn-ghost btn-small" data-action="open-rename-playlist"
        data-playlist-id="${id}" data-playlist-name="${escapeHtml(name)}">重命名</button>
      <button type="button" class="btn btn-ghost btn-small" data-action="delete-playlist"
        data-playlist-id="${id}" data-playlist-name="${escapeHtml(name)}">删除</button>
    </div>

    ${items.length
      ? `<div class="library-bar">
        <span>自建歌单</span>
        <button type="button" class="text-btn" data-action="play-all" data-list="playlist">播放全部</button>
      </div>${songListHtml(items, 'playlist', { remove: true })}`
      : emptyView(ICONS.playlist, '歌单还是空的', '点“批量添加”从本地曲库挑选歌曲，或同步收藏。')}
  </section>`);
}

async function syncPlaylistFavorites(playlistId) {
  const id = Number(playlistId);
  if (!id) return;
  const data = await api(`/api/playlists/${id}/sync-favorites`, { method: 'POST' });
  toast(`已同步收藏${Number(data && data.added) ? `，新增 ${Number(data.added)} 首` : ''}`);
  await renderPlaylistDetail(id);
}

async function deletePlaylist(playlistId, name) {
  const id = Number(playlistId);
  if (!id) return;
  const label = name || '这个歌单';
  if (!window.confirm(`确定删除「${label}」吗？歌单内歌曲不会从曲库删除。`)) return;
  await api(`/api/playlists/${id}`, { method: 'DELETE' });
  toast('歌单已删除');
  state.playlistDetail = null;
  await loadPlaylists();
  await renderTab('profile');
}

async function removePlaylistSong(playlistId, songId) {
  const pid = Number(playlistId);
  const sid = Number(songId);
  if (!pid || !sid) return;
  await api(`/api/playlists/${pid}/songs/${sid}`, { method: 'DELETE' });
  toast('已移出歌单');
  await renderPlaylistDetail(pid);
}

/* ---------------- 歌曲列表 ---------------- */
function favoriteButtonHtml(song) {
  const id = songIdOf(song);
  const active = state.favorites.has(id);
  return `<button type="button" class="icon-btn fav-btn${active ? ' is-active' : ''}"
    data-action="toggle-fav" data-song-id="${id}" aria-pressed="${active}"
    aria-label="${active ? '取消收藏' : '收藏'}">${ICONS.heart}</button>`;
}

function songActionsHtml(song) {
  const id = songIdOf(song);
  if (!id) {
    return `<button type="button" class="icon-btn is-disabled" disabled
        aria-label="在线歌曲暂不支持收藏" title="在线歌曲暂不支持收藏">${ICONS.heart}</button>
      <button type="button" class="icon-btn is-disabled" disabled
        aria-label="在线歌曲暂不支持加入歌单" title="在线歌曲暂不支持加入歌单">${ICONS.playlist}</button>`;
  }
  return `${favoriteButtonHtml(song)}
    <button type="button" class="icon-btn" data-action="add-to-playlist" data-song-id="${id}"
      aria-label="加入歌单">${ICONS.playlist}</button>`;
}

function songListHtml(items, listKey, options = {}) {
  const rows = items.map((song, index) => {
    const key = songKey(song);
    const id = songIdOf(song);
    const playing = state.current && songKey(state.current) === key;
    const rank = options.showRank ? index + 1 : 0;
    const plays = options.showPlays && Number(song.plays) ? `<span class="song-plays">${Number(song.plays)} 次</span>` : '';
    return `<li class="song-row${playing ? ' is-playing' : ''}" data-row-song-key="${escapeHtml(key)}">
      ${rank ? `<span class="song-rank${rank <= 3 ? ' is-top' : ''}">${rank}</span>` : ''}
      <button type="button" class="song-hit" data-action="play-song" data-song-key="${escapeHtml(key)}" data-list="${escapeHtml(listKey)}">
        <span class="song-cover">${coverMarkup(song)}</span>
        <span class="song-copy">
          <span class="song-title-row">
            <span class="song-title">${escapeHtml(song.title || '未知歌曲')}</span>
          </span>
          <span class="song-sub">${escapeHtml(songSubtitle(song))}${plays}</span>
        </span>
      </button>
      ${songActionsHtml(song)}
      ${options.remove ? `<button type="button" class="icon-btn" data-action="remove-playlist-song"
        data-playlist-id="${Number(state.playlistDetail && state.playlistDetail.id) || 0}" data-song-id="${id}"
        aria-label="移出歌单">${ICONS.close}</button>` : ''}
    </li>`;
  }).join('');
  return `<ul class="song-list">${rows}</ul>`;
}

function markPlayingRows() {
  const currentKey = songKey(state.current);
  $$('[data-row-song-key]', els.viewRoot).forEach((row) => {
    row.classList.toggle('is-playing', row.dataset.rowSongKey === currentKey);
  });
}

/* ---------------- 播放控制 ---------------- */
function setCoverImage(image, path) {
  if (!image) return;
  image.classList.remove('is-broken');
  const url = assetUrl(path);
  if (url) {
    image.src = url;
    image.hidden = false;
  } else {
    image.removeAttribute('src');
    image.hidden = true;
  }
}

function speedLabel(value) {
  const speed = Number(value) || 1;
  return `${Number.isInteger(speed) ? speed.toFixed(1) : speed}x`;
}

function updatePlaybackTools() {
  const meta = MODE_META[state.playMode] || MODE_META.order;
  if (els.modeIcon) els.modeIcon.innerHTML = meta.icon;
  if (els.modeLabel) els.modeLabel.textContent = meta.label;
  if (els.modeBtn) els.modeBtn.setAttribute('aria-label', `播放模式：${meta.label}，点按切换`);
  if (els.speedBtn) els.speedBtn.textContent = speedLabel(state.speed);
}

function cyclePlayMode() {
  const index = PLAY_MODES.indexOf(state.playMode);
  state.playMode = PLAY_MODES[(index + 1) % PLAY_MODES.length];
  localStorage.setItem('mm_play_mode', state.playMode);
  updatePlaybackTools();
  toast(`播放模式：${MODE_META[state.playMode].label}`);
}

function setPlayMode(mode) {
  if (!PLAY_MODES.includes(mode)) return;
  state.playMode = mode;
  localStorage.setItem('mm_play_mode', mode);
  updatePlaybackTools();
  toast(`播放模式：${MODE_META[mode].label}`);
}

function setPlaybackSpeed(value) {
  const speed = Number(value);
  if (!SPEEDS.includes(speed)) return;
  state.speed = speed;
  localStorage.setItem('mm_play_speed', String(speed));
  try {
    els.audio.playbackRate = speed;
  } catch {
    // 个别浏览器不支持倍速时忽略
  }
  updatePlaybackTools();
  toast(`播放速度：${speedLabel(speed)}`);
}

function syncPlayerUI() {
  const song = state.current;
  if (!song) {
    els.miniPlayer.hidden = true;
    return;
  }

  els.miniPlayer.hidden = false;
  setCoverImage(els.miniCover, song.cover_url);
  setCoverImage(els.playerCover, song.cover_url);
  els.miniTitle.textContent = song.title || '未知歌曲';
  els.miniArtist.textContent = songSubtitle(song);
  els.playerTitle.textContent = song.title || '未知歌曲';
  els.playerArtist.textContent = songSubtitle(song);
  updateFavoriteUI(songIdOf(song));
  updatePlayButtons();
  updatePlaybackTools();
  markPlayingRows();
  document.title = `${song.title || '正在播放'} · 蘑菇音乐`;
}

function updateFavoriteUI(songId) {
  const id = Number(songId) || 0;
  const active = Boolean(id) && state.favorites.has(id);
  if (id) {
    $$(`[data-action="toggle-fav"][data-song-id="${id}"]`).forEach((button) => {
      button.classList.toggle('is-active', active);
      button.setAttribute('aria-pressed', String(active));
      button.setAttribute('aria-label', active ? '取消收藏' : '收藏');
    });
  }
  if (state.current && songIdOf(state.current) === id) {
    const local = id > 0;
    els.playerFav.disabled = !local;
    els.playerFav.classList.toggle('is-disabled', !local);
    els.playerFav.classList.toggle('is-active', active);
    els.playerFav.setAttribute('aria-pressed', String(active));
    els.playerFav.setAttribute('aria-label', local
      ? (active ? '取消收藏' : '收藏')
      : '在线歌曲暂不支持收藏');
  }
}

function updatePlayButtons() {
  const playing = Boolean(state.current) && !els.audio.paused && !els.audio.ended;
  const icon = playing ? ICONS.pause : ICONS.play;
  els.miniPlay.innerHTML = icon;
  els.playMain.innerHTML = icon;
  els.miniPlay.setAttribute('aria-label', playing ? '暂停' : '播放');
  els.playMain.setAttribute('aria-label', playing ? '暂停' : '播放');
}

function playFromList(listKey, key) {
  const list = state.lists[listKey] || [];
  const index = list.findIndex((song) => songKey(song) === key);
  if (index < 0) {
    toast('歌曲暂时不可用');
    return;
  }
  state.queue = list.slice();
  state.index = index;
  loadTrack(list[index], true);
  openPlayer();
}

function playAll(listKey) {
  const list = state.lists[listKey] || [];
  if (!list.length) {
    toast('列表里还没有歌曲');
    return;
  }
  playFromList(listKey, songKey(list[0]));
}

function loadTrack(song, autoplay) {
  if (!song) return;
  const src = audioSrcOf(song);
  if (!src) {
    toast(song.online ? '该在线歌曲暂无可用音源' : '音频地址不可用');
    return;
  }

  state.current = song;
  state.reportedSongId = null;
  state.lyrics = [];
  state.lyricIndex = -1;
  state.lyricsAutoScrollUntil = 0;
  state.lastTick = null;
  state.listenAccum = 0;

  els.audio.src = src;
  els.audio.load();
  try {
    els.audio.playbackRate = state.speed;
  } catch {
    // 忽略不支持倍速的情况
  }
  setProgressPercent(0);
  els.timeCurrent.textContent = '0:00';
  els.timeTotal.textContent = '0:00';
  syncPlayerUI();
  renderLyricsPlaceholder('歌词加载中…');
  updateMediaMetadata(song);

  if (autoplay) {
    const promise = els.audio.play();
    if (promise && typeof promise.catch === 'function') {
      promise.catch((error) => {
        if (error && error.name !== 'AbortError') toast('轻触播放按钮开始播放');
      });
    }
  }
  loadLyrics(song);
}

function pickRandomIndex(length, current) {
  if (length <= 1) return 0;
  let next = current;
  while (next === current) next = Math.floor(Math.random() * length);
  return next;
}

function step(delta) {
  if (!state.queue.length) {
    if (state.current) toast('播放列表为空');
    return;
  }
  let index = state.index;
  if (index < 0 || !state.current) {
    index = 0;
  } else if (state.playMode === 'shuffle' && delta > 0) {
    index = pickRandomIndex(state.queue.length, index);
  } else {
    index = (index + delta + state.queue.length) % state.queue.length;
  }
  state.index = index;
  loadTrack(state.queue[index], true);
}

function handleTrackEnded() {
  updatePlayButtons();
  if (!state.queue.length || state.index < 0) return;
  const length = state.queue.length;

  if (state.playMode === 'shuffle') {
    state.index = pickRandomIndex(length, state.index);
    loadTrack(state.queue[state.index], true);
    return;
  }
  if (state.playMode === 'order' && state.index + 1 >= length) {
    toast('已播放到列表末尾');
    return;
  }
  state.index = (state.index + 1) % length;
  loadTrack(state.queue[state.index], true);
}

function togglePlay() {
  if (!state.current) {
    if (state.lists.discover.length) {
      playFromList('discover', songKey(state.lists.discover[0]));
    } else {
      toast('先选择一首歌');
    }
    return;
  }
  if (els.audio.paused) {
    const promise = els.audio.play();
    if (promise && typeof promise.catch === 'function') {
      promise.catch(() => toast('播放失败，请稍后重试'));
    }
  } else {
    els.audio.pause();
  }
}

async function toggleFavorite(songId) {
  const id = Number(songId);
  if (!id) {
    toast('在线歌曲暂不支持收藏');
    return;
  }
  const wasFavorite = state.favorites.has(id);
  try {
    if (wasFavorite) {
      await api(`/api/favorites/${id}`, { method: 'DELETE' });
      state.favorites.delete(id);
    } else {
      await api('/api/favorites', { method: 'POST', body: { song_id: id } });
      state.favorites.add(id);
    }
    updateFavoriteUI(id);
    toast(wasFavorite ? '已取消收藏' : '已收藏');
    if (state.tab === 'favorites' && !state.playlistDetail) await renderTab('favorites');
  } catch (error) {
    if (error && error.status !== 401) toast(error.message || '收藏操作失败');
  }
}

/* ---------------- 进度与音频事件 ---------------- */
function setProgressPercent(percent) {
  const value = Math.max(0, Math.min(100, Number(percent) || 0));
  els.progress.value = String(value);
  els.progress.style.setProperty('--value', `${value}%`);
  els.miniFill.style.width = `${value}%`;
}

function updateTimeLabels() {
  const duration = els.audio.duration;
  els.timeCurrent.textContent = formatTime(els.audio.currentTime);
  els.timeTotal.textContent = formatTime(Number.isFinite(duration) ? duration : 0);
}

// 本地歌曲每累计播放 30 秒上报一次；在线歌曲不计入听歌时长
function trackListenProgress(current) {
  const song = state.current;
  const last = state.lastTick;
  state.lastTick = current;
  if (!song || !isLocalSong(song) || els.audio.paused) return;
  if (last === null || last === undefined) return;
  const delta = current - last;
  if (delta <= 0 || delta > 2) return;

  state.listenAccum += delta;
  if (state.listenAccum < 30) return;
  state.listenAccum -= 30;
  const id = songIdOf(song);
  if (!id) return;
  api('/api/me/listen', { method: 'POST', body: { song_id: id, seconds: 30 } }).catch((error) => {
    if (error && error.status !== 401) {
      // 听歌统计失败不影响播放
    }
  });
}

function onTimeUpdate() {
  const duration = Number.isFinite(els.audio.duration) ? els.audio.duration : 0;
  const current = els.audio.currentTime || 0;
  setProgressPercent(duration > 0 ? (current / duration) * 100 : 0);
  els.timeCurrent.textContent = formatTime(current);
  if (duration > 0) els.timeTotal.textContent = formatTime(duration);
  syncLyrics(current);
  trackListenProgress(current);

  const now = Date.now();
  if (now - (state.lastPositionSync || 0) > 1000) {
    state.lastPositionSync = now;
    updatePositionState();
  }
}

function onAudioPlay() {
  updatePlayButtons();
  updatePlaybackState();
  state.lastTick = els.audio.currentTime || 0;
  const id = songIdOf(state.current);
  if (id && state.reportedSongId !== id) {
    state.reportedSongId = id;
    api('/api/recents', { method: 'POST', body: { song_id: id } }).catch((error) => {
      if (error && error.status !== 401) {
        // 播放记录失败不打断播放
      }
    });
  }
}

function onAudioPause() {
  updatePlayButtons();
  updatePlaybackState();
  state.lastTick = els.audio.currentTime || 0;
}

function onLoadedMetadata() {
  updateTimeLabels();
  const duration = els.audio.duration;
  setProgressPercent(duration > 0 ? (els.audio.currentTime / duration) * 100 : 0);
  updatePositionState();
}

/* ---------------- MediaSession ---------------- */
let mediaSessionReady = false;

function setupMediaSessionHandlers() {
  if (!('mediaSession' in navigator)) return;
  if (mediaSessionReady) return;
  mediaSessionReady = true;

  const handlers = {
    play: () => {
      if (state.current) {
        const promise = els.audio.play();
        if (promise && typeof promise.catch === 'function') promise.catch(() => {});
      }
    },
    pause: () => els.audio.pause(),
    previoustrack: () => step(-1),
    nexttrack: () => step(1),
  };

  Object.entries(handlers).forEach(([action, handler]) => {
    try {
      navigator.mediaSession.setActionHandler(action, handler);
    } catch {
      // 部分浏览器不支持某个动作时忽略
    }
  });
}

function updateMediaMetadata(song) {
  if (!('mediaSession' in navigator) || typeof window.MediaMetadata !== 'function') return;
  const artwork = [];
  const cover = assetUrl(song.cover_url);
  if (cover) {
    try {
      artwork.push({ src: new URL(cover, window.location.href).href, sizes: '512x512', type: 'image/jpeg' });
    } catch {
      // 地址异常时不带封面
    }
  }
  try {
    navigator.mediaSession.metadata = new MediaMetadata({
      title: song.title || '未知歌曲',
      artist: song.artist || '未知歌手',
      album: song.album || song.section_name || '蘑菇音乐',
      artwork,
    });
  } catch {
    // 忽略元数据设置异常
  }
}

function updatePlaybackState() {
  if (!('mediaSession' in navigator)) return;
  try {
    navigator.mediaSession.playbackState = els.audio.paused ? 'paused' : 'playing';
  } catch {
    // 忽略不支持的情况
  }
}

function updatePositionState() {
  if (!('mediaSession' in navigator) || typeof navigator.mediaSession.setPositionState !== 'function') return;
  const duration = els.audio.duration;
  if (!Number.isFinite(duration) || duration <= 0) return;
  try {
    navigator.mediaSession.setPositionState({
      duration,
      playbackRate: els.audio.playbackRate || 1,
      position: Math.min(Math.max(els.audio.currentTime, 0), duration),
    });
  } catch {
    // 忽略不支持的情况
  }
}

/* ---------------- 歌词 ---------------- */
function renderLyricsPlaceholder(text) {
  els.lyricsLines.innerHTML = `<p class="lyrics-placeholder">${escapeHtml(text)}</p>`;
}

async function loadLyrics(song) {
  const requestId = ++state.lyricRequest;
  state.lyrics = [];
  state.lyricIndex = -1;
  renderLyricsPlaceholder('歌词加载中…');

  let path = '';
  if (isLocalSong(song)) {
    const fallback = `/api/songs/${songIdOf(song)}/lyrics`;
    path = typeof song.lyrics_url === 'string'
      && song.lyrics_url.startsWith('/')
      && !song.lyrics_url.startsWith('//')
      ? song.lyrics_url
      : fallback;
  } else if (song.source === 'netease' && Number(song.id)) {
    path = `/api/online/lyrics/${Number(song.id)}`;
  } else {
    renderLyricsPlaceholder('在线试听暂无歌词');
    return;
  }

  try {
    const data = await api(path, { auth: false });
    if (requestId !== state.lyricRequest) return;

    const lines = (Array.isArray(data && data.lines) ? data.lines : [])
      .filter((line) => line && typeof line.text === 'string' && line.text.trim())
      .map((line) => ({
        time: Number(line.time) || 0,
        text: line.text,
        trans: typeof line.trans === 'string' ? line.trans : '',
      }))
      .sort((a, b) => a.time - b.time);

    state.lyrics = lines;
    if (!lines.length) {
      renderLyricsPlaceholder('暂无歌词');
      return;
    }
    renderLyricsLines();
    syncLyrics(els.audio.currentTime || 0, true);
  } catch (error) {
    if (requestId !== state.lyricRequest) return;
    renderLyricsPlaceholder(error && error.status === 404 ? '暂无歌词' : '歌词加载失败');
  }
}

function renderLyricsLines() {
  els.lyricsLines.innerHTML = state.lyrics.map((line, index) => `
    <button type="button" class="lyric-line" data-action="seek-lyric" data-line-index="${index}">
      <span class="lyric-text">${escapeHtml(line.text)}</span>
      ${line.trans ? `<span class="trans">${escapeHtml(line.trans)}</span>` : ''}
    </button>`).join('');
}

function scrollLyricTo(line) {
  if (!line || !els.player.classList.contains('is-open')) return;
  const scroller = els.lyricsScroller;
  const top = line.offsetTop - scroller.clientHeight / 2 + line.offsetHeight / 2;
  try {
    scroller.scrollTo({ top: Math.max(0, top), behavior: 'smooth' });
  } catch {
    scroller.scrollTop = Math.max(0, top);
  }
}

function syncLyrics(time, force = false) {
  if (!state.lyrics.length) return;

  let index = -1;
  for (let i = 0; i < state.lyrics.length; i += 1) {
    if (time + 0.08 >= state.lyrics[i].time) index = i;
    else break;
  }
  if (!force && index === state.lyricIndex) return;
  state.lyricIndex = index;

  const lines = $$('.lyric-line', els.lyricsLines);
  lines.forEach((line, i) => {
    const active = i === index;
    line.classList.toggle('is-active', active);
    if (active) line.setAttribute('aria-current', 'true');
    else line.removeAttribute('aria-current');
  });

  if (index >= 0 && (force || Date.now() >= state.lyricsAutoScrollUntil)) {
    scrollLyricTo(lines[index]);
  }
}

function seekLyric(index) {
  const line = state.lyrics[Number(index)];
  if (!line) return;
  try {
    els.audio.currentTime = Math.max(0, line.time);
  } catch {
    return;
  }
  syncLyrics(els.audio.currentTime, true);
}

/* ---------------- 播放页开关 ---------------- */
function openPlayer() {
  if (!state.current) {
    toast('先选择一首歌');
    return;
  }
  els.player.classList.add('is-open');
  els.player.setAttribute('aria-hidden', 'false');
  document.body.classList.add('player-open');
  syncPlayerUI();
  window.requestAnimationFrame(() => {
    syncLyrics(els.audio.currentTime || 0, true);
  });
}

function closePlayer() {
  els.player.classList.remove('is-open', 'is-dragging');
  els.player.style.transform = '';
  els.player.setAttribute('aria-hidden', 'true');
  document.body.classList.remove('player-open');
}

/* ---------------- 加入歌单 ---------------- */
async function openPlaylistSheet(songId) {
  const id = Number(songId);
  if (!id) return;
  state.sheetSongId = id;
  await loadPlaylists();

  const song = findSong(id);
  const options = state.playlists.length
    ? state.playlists.map((playlist) => `<button type="button" class="sheet-option"
        data-action="add-to-playlist-confirm" data-playlist-id="${Number(playlist.id) || 0}">
        <span class="playlist-icon" aria-hidden="true">${ICONS.playlist}</span>
        <span class="sheet-option-copy">
          <span>${escapeHtml(playlist.name)}</span>
          <span>${Number(playlist.count) || 0} 首</span>
        </span>
        ${ICONS.plus}
      </button>`).join('')
    : '<p class="panel-note">还没有自建歌单，先创建一个吧。</p>';

  els.sheetTitle.textContent = '加入歌单';
  els.sheetBody.innerHTML = `<p class="sheet-song">将 <strong>${escapeHtml(song ? song.title : '这首歌')}</strong> 加入：</p>
    ${options}
    <form class="sheet-form" data-form="create-playlist-sheet">
      <input name="name" type="text" maxlength="40" placeholder="新歌单名称" autocomplete="off" aria-label="新歌单名称">
      <button type="submit" class="btn btn-primary btn-small">新建并加入</button>
    </form>`;

  els.sheet.hidden = false;
  document.body.classList.add('sheet-open');
}

function closeSheet() {
  els.sheet.hidden = true;
  els.sheetBody.innerHTML = '';
  state.sheetSongId = null;
  document.body.classList.remove('sheet-open');
}

function openSheet(title, bodyHtml) {
  els.sheetTitle.textContent = title;
  els.sheetBody.innerHTML = bodyHtml;
  els.sheet.hidden = false;
  document.body.classList.add('sheet-open');
}

function modeOptionsHtml() {
  return `<div class="sheet-options">${PLAY_MODES.map((mode) => `<button type="button"
    class="sheet-option${state.playMode === mode ? ' is-active' : ''}" data-action="set-mode" data-mode="${mode}">
    ${MODE_META[mode].icon}
    <span class="sheet-option-copy"><span>${MODE_META[mode].label}</span>
      <span>${mode === 'order' ? '播完列表后停止' : mode === 'loop' ? '列表循环播放' : '随机挑选下一首'}</span></span>
    ${state.playMode === mode ? `<span class="sheet-option-check">${ICONS.check}</span>` : ''}
  </button>`).join('')}</div>`;
}

function speedOptionsHtml() {
  return `<div class="sheet-options">${SPEEDS.map((speed) => `<button type="button"
    class="sheet-option${state.speed === speed ? ' is-active' : ''}" data-action="set-speed" data-speed="${speed}">
    <span class="sheet-option-copy"><span>${speedLabel(speed)}</span>
      <span>${speed === 1 ? '正常速度' : '倍速播放'}</span></span>
    ${state.speed === speed ? `<span class="sheet-option-check">${ICONS.check}</span>` : ''}
  </button>`).join('')}</div>`;
}

function openSpeedSheet() {
  openSheet('播放速度', speedOptionsHtml());
}

function openMoreSheet() {
  openSheet('更多', `<div class="sheet-options">
    <button type="button" class="sheet-option" data-action="open-settings">
      ${ICONS.settings}
      <span class="sheet-option-copy"><span>播放设置</span><span>播放模式与倍速</span></span>
    </button>
    <button type="button" class="sheet-option" data-action="about-app">
      ${ICONS.info}
      <span class="sheet-option-copy"><span>关于蘑菇音乐</span><span>版本信息与说明</span></span>
    </button>
    <button type="button" class="sheet-option" data-action="vip-placeholder">
      ${ICONS.crown}
      <span class="sheet-option-copy"><span>VIP 会员</span><span>即将上线</span></span>
    </button>
    <button type="button" class="sheet-option" data-action="ai-song">
      ${ICONS.sparkle}
      <span class="sheet-option-copy"><span>AI 作歌</span><span>即将上线</span></span>
    </button>
  </div>`);
}

function openSettingsSheet() {
  openSheet('播放设置', `
    <p class="sheet-section-title">播放模式</p>
    ${modeOptionsHtml()}
    <p class="sheet-section-title">播放速度</p>
    ${speedOptionsHtml()}
  `);
}

function openAboutSheet() {
  openSheet('关于', `<div class="panel-note">
    <p><strong>蘑菇音乐 · 移动端</strong></p>
    <p>原生 HTML / CSS / ES Modules 构建的 PWA，支持离线应用壳与安装到主屏幕。</p>
    <p>在线曲库、歌词、MV 与 iTunes 试听均由蘑菇音乐服务端代理提供。</p>
    <p>版本 2.0</p>
  </div>`);
}

async function addSongToPlaylist(playlistId) {
  const id = Number(playlistId);
  const songId = state.sheetSongId;
  if (!id || !songId) return;
  const playlist = state.playlists.find((item) => Number(item.id) === id);
  await api(`/api/playlists/${id}/songs`, { method: 'POST', body: { song_id: songId } });
  closeSheet();
  toast(`已加入「${playlist ? playlist.name : '歌单'}」`);
}

async function createPlaylist(name, songId = null) {
  const data = await api('/api/playlists', { method: 'POST', body: { name } });
  const id = Number(data && data.id);
  if (songId && id) {
    await api(`/api/playlists/${id}/songs`, { method: 'POST', body: { song_id: Number(songId) } });
  }
  await loadPlaylists();
  return data;
}

async function createPlaylistFromProfile(form) {
  const input = form.querySelector('input[name="name"]');
  const name = input ? input.value.trim() : '';
  if (!name) {
    toast('请输入歌单名称');
    if (input) input.focus();
    return;
  }
  const data = await createPlaylist(name);
  form.reset();
  toast(`歌单「${(data && data.name) || name}」已创建`);
  await renderTab('profile');
}

async function createPlaylistFromSheet(form) {
  const input = form.querySelector('input[name="name"]');
  const name = input ? input.value.trim() : '';
  if (!name) {
    toast('请输入歌单名称');
    if (input) input.focus();
    return;
  }
  const data = await createPlaylist(name, state.sheetSongId);
  closeSheet();
  toast(`已加入「${(data && data.name) || name}」`);
  if (state.tab === 'profile' && !state.playlistDetail) await renderTab('profile');
}

/* ---------------- 资料 / 签到 ---------------- */
async function checkinToday() {
  const data = await api('/api/me/checkin', { method: 'POST' });
  toast(data && data.already ? '今天已经签到过了' : `签到成功，+${Number(data && data.reward) || 20} 蘑菇币`);
  await renderProfile();
}

async function makeupCheckin() {
  const data = await api('/api/me/checkin/makeup', { method: 'POST' });
  toast(`补签成功，-${Number(data && data.cost) || 50} 蘑菇币`);
  await renderProfile();
}

async function saveProfile(form) {
  const value = (name) => {
    const input = form.querySelector(`[name="${name}"]`);
    return input ? input.value.trim() : '';
  };
  const nickname = value('nickname');
  if (!nickname) {
    toast('昵称不能为空');
    const input = form.querySelector('[name="nickname"]');
    if (input) input.focus();
    return;
  }
  const profile = await api('/api/me/profile', {
    method: 'PUT',
    body: {
      nickname,
      signature: value('signature'),
      city: value('city'),
      birthday: value('birthday'),
    },
  });
  state.user = profile;
  state.profile = profile;
  try {
    localStorage.setItem('mm_user', JSON.stringify(profile));
  } catch {
    // 忽略存储异常
  }
  toast('资料已保存');
  await renderProfile();
}

function readFileAsDataURL(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result || ''));
    reader.onerror = () => reject(new Error('图片读取失败'));
    reader.readAsDataURL(file);
  });
}

// 通过 canvas 压缩头像，既满足 1.5MB 限制，也避免 localStorage 被大图占满
function shrinkAvatar(dataUrl, maxSize) {
  return new Promise((resolve) => {
    const image = new Image();
    image.onload = () => {
      const width = image.naturalWidth || image.width || maxSize;
      const height = image.naturalHeight || image.height || maxSize;
      const scale = Math.min(1, maxSize / Math.max(width, height));
      const canvas = document.createElement('canvas');
      canvas.width = Math.max(1, Math.round(width * scale));
      canvas.height = Math.max(1, Math.round(height * scale));
      const ctx = canvas.getContext('2d');
      if (!ctx) {
        resolve(dataUrl);
        return;
      }
      try {
        ctx.drawImage(image, 0, 0, canvas.width, canvas.height);
        resolve(canvas.toDataURL('image/jpeg', 0.86));
      } catch {
        resolve(dataUrl);
      }
    };
    image.onerror = () => resolve(dataUrl);
    image.src = dataUrl;
  });
}

async function handleAvatarUpload(input) {
  const file = input.files && input.files[0];
  input.value = '';
  if (!file) return;
  if (!/^image\//i.test(file.type)) {
    toast('请选择图片文件');
    return;
  }
  if (file.size > 1.5 * 1024 * 1024) {
    toast('请选择小于 1.5MB 的图片');
    return;
  }
  const raw = await readFileAsDataURL(file);
  if (!raw) {
    toast('图片读取失败');
    return;
  }
  let avatar = await shrinkAvatar(raw, 512);
  if (avatar.length > 1900000) {
    avatar = raw.length <= 1900000 ? raw : '';
  }
  if (!avatar) {
    toast('图片过大，请换一张');
    return;
  }
  const profile = await api('/api/me/profile', { method: 'PUT', body: { avatar } });
  state.user = profile;
  state.profile = profile;
  try {
    localStorage.setItem('mm_user', JSON.stringify(profile));
  } catch {
    // 忽略存储异常
  }
  toast('头像已更新');
  await renderProfile();
}

/* ---------------- 歌单扩展 ---------------- */
function openRenamePlaylistSheet(playlistId, name) {
  const id = Number(playlistId);
  if (!id) return;
  openSheet('重命名歌单', `<form class="sheet-form" data-form="rename-playlist" data-playlist-id="${id}">
    <input name="name" type="text" maxlength="40" required autocomplete="off"
      value="${escapeHtml(name || '')}" aria-label="歌单名称">
    <button type="submit" class="btn btn-primary btn-small">保存</button>
  </form>`);
}

async function renamePlaylist(playlistId, name) {
  const id = Number(playlistId);
  const next = String(name || '').trim();
  if (!id || !next) {
    toast('请输入歌单名称');
    return;
  }
  await api(`/api/playlists/${id}`, { method: 'PUT', body: { name: next } });
  closeSheet();
  await loadPlaylists();
  toast('歌单已重命名');
  if (state.playlistDetail && Number(state.playlistDetail.id) === id) {
    await renderPlaylistDetail(id);
  } else if (state.tab === 'profile') {
    await renderTab('profile');
  }
}

async function openBatchAddSheet(playlistId) {
  const id = Number(playlistId);
  if (!id) return;
  openSheet('批量添加歌曲', loadingView('正在读取本地曲库…'));
  try {
    if (!state.localPool) {
      const data = await api('/api/songs?limit=100', { auth: false });
      state.localPool = normalizeItems(data);
    }
    if (!state.localPool.length) {
      openSheet('批量添加歌曲', '<p class="panel-note">本地曲库暂无歌曲。</p>');
      return;
    }
    const rows = state.localPool.map((song) => `<label class="batch-row">
      <input type="checkbox" data-batch-song-id="${songIdOf(song)}" value="${songIdOf(song)}">
      <span class="song-cover">${coverMarkup(song)}</span>
      <span class="batch-copy">
        <span class="batch-title">${escapeHtml(song.title || '未知歌曲')}</span>
        <span class="batch-sub">${escapeHtml(songSubtitle(song))}</span>
      </span>
    </label>`).join('');
    openSheet('批量添加歌曲', `<div class="batch-list">${rows}</div>
      <div class="batch-actions">
        <button type="button" class="btn btn-primary" data-action="batch-add-confirm" data-playlist-id="${id}">加入歌单</button>
      </div>`);
  } catch (error) {
    if (error && error.status === 401) return;
    openSheet('批量添加歌曲', `<p class="panel-note">${escapeHtml(error && error.message ? error.message : '曲库加载失败')}</p>`);
  }
}

async function batchAddSongs(playlistId) {
  const id = Number(playlistId);
  const ids = $$('[data-batch-song-id]', els.sheetBody)
    .filter((input) => input.checked)
    .map((input) => Number(input.value))
    .filter(Boolean);
  if (!id || !ids.length) {
    toast('请先勾选要添加的歌曲');
    return;
  }
  const data = await api(`/api/playlists/${id}/songs/batch`, {
    method: 'POST',
    body: { song_ids: ids },
  });
  closeSheet();
  toast(`已添加 ${Number(data && data.added) || ids.length} 首歌曲`);
  await renderPlaylistDetail(id);
}

/* ---------------- 安装与账号 ---------------- */
async function installApp() {
  const promptEvent = state.installPrompt;
  if (!promptEvent) {
    toast('请在浏览器菜单中选择“添加到主屏幕”');
    return;
  }
  try {
    promptEvent.prompt();
    const choice = await promptEvent.userChoice;
    toast(choice && choice.outcome === 'accepted' ? '正在安装到桌面…' : '已取消安装');
  } catch {
    toast('安装未完成，请稍后重试');
  }
  state.installPrompt = null;
  if (state.tab === 'profile' && !state.playlistDetail && !state.artistDetail && !state.mvView) {
    await renderTab('profile');
  }
}

function resetAfterLogout() {
  closePlayer();
  closeSheet();
  closeMV();
  state.current = null;
  state.queue = [];
  state.index = -1;
  state.reportedSongId = null;
  state.lyrics = [];
  state.lyricIndex = -1;
  state.lyricRequest += 1;
  state.lastTick = null;
  state.listenAccum = 0;
  state.favorites = new Set();
  state.lists = {
    discover: [], favorites: [], search: [], recents: [], playlist: [],
    hot: [], ranking: [], artist: [], itunes: [], library: [],
  };
  state.searchQuery = '';
  state.searchResults = [];
  state.searchLocal = [];
  state.searchOnline = [];
  state.searchHistory = [];
  state.overview = null;
  state.playlists = [];
  state.recents = [];
  state.playlistDetail = null;
  state.artistDetail = null;
  state.mvView = false;
  state.mvResults = [];
  state.mvQuery = '';
  state.itunesQuery = '';
  state.itunesItems = [];
  state.localPool = null;
  state.profile = null;
  state.checkin = null;
  state.ranking = [];
  state.follows = new Set();
  state.sections = [];
  state.activeSection = 'foryou';
  state.tab = 'discover';
  state.user = null;
  state.installPrompt = null;

  els.audio.pause();
  els.audio.removeAttribute('src');
  els.audio.load();
  els.miniPlayer.hidden = true;
  renderLyricsPlaceholder('播放后显示歌词');
  setContent('');
  updateTabbar();
}

async function logout() {
  try {
    await api('/api/auth/logout', { method: 'POST' });
  } catch {
    // 即使网络异常也清理本地会话
  }
  clearSession();
  resetAfterLogout();
  showLogin();
  toast('已退出登录');
}

/* ---------------- 动作分发 ---------------- */
async function handleAction(action, element) {
  switch (action) {
    case 'toggle-register':
      setRegisterMode(!state.registerMode);
      break;
    case 'fill-demo':
      els.loginAccount.value = '13800000000';
      els.loginPassword.value = '123456';
      els.loginError.textContent = '';
      els.loginPassword.focus();
      break;
    case 'tab':
      await switchTab(element.dataset.tab);
      break;
    case 'pick-section':
      await pickSection(element.dataset.section);
      break;
    case 'play-section':
      await playSection(element.dataset.section);
      break;
    case 'play-song':
      playFromList(element.dataset.list || state.tab, element.dataset.songKey);
      break;
    case 'play-all':
      playAll(element.dataset.list);
      break;
    case 'toggle-fav':
      await toggleFavorite(element.dataset.songId);
      break;
    case 'toggle-fav-current':
      if (!state.current) toast('先选择一首歌');
      else if (!isLocalSong(state.current)) toast('在线歌曲暂不支持收藏');
      else await toggleFavorite(songIdOf(state.current));
      break;
    case 'add-to-playlist':
      await openPlaylistSheet(element.dataset.songId);
      break;
    case 'add-to-playlist-current':
      if (!state.current) toast('先选择一首歌');
      else if (!isLocalSong(state.current)) toast('在线歌曲暂不支持加入歌单');
      else await openPlaylistSheet(songIdOf(state.current));
      break;
    case 'add-to-playlist-confirm':
      await addSongToPlaylist(element.dataset.playlistId);
      break;
    case 'close-sheet':
      closeSheet();
      break;
    case 'open-player':
      openPlayer();
      break;
    case 'close-player':
      closePlayer();
      break;
    case 'toggle-play':
      togglePlay();
      break;
    case 'prev':
      step(-1);
      break;
    case 'next':
      step(1);
      break;
    case 'cycle-mode':
      cyclePlayMode();
      break;
    case 'open-speed':
      openSpeedSheet();
      break;
    case 'set-speed':
      setPlaybackSpeed(element.dataset.speed);
      closeSheet();
      break;
    case 'open-more':
      openMoreSheet();
      break;
    case 'open-settings':
      openSettingsSheet();
      break;
    case 'set-mode':
      setPlayMode(element.dataset.mode);
      closeSheet();
      break;
    case 'about-app':
      openAboutSheet();
      break;
    case 'vip-placeholder':
      toast('VIP 会员即将上线');
      break;
    case 'ai-song':
      toast('AI 作歌即将上线，敬请期待');
      break;
    case 'seek-lyric':
      seekLyric(element.dataset.lineIndex);
      break;
    case 'install-app':
      await installApp();
      break;
    case 'logout':
      await logout();
      break;
    case 'open-playlist':
      await openPlaylist(element.dataset.playlistId);
      break;
    case 'back-profile':
      state.playlistDetail = null;
      await renderTab('profile');
      break;
    case 'open-artist':
      await openArtist(element.dataset.artistId, element.dataset.artistName, element.dataset.from);
      break;
    case 'leave-artist':
      await leaveArtist();
      break;
    case 'toggle-follow':
      await toggleFollow(element.dataset.artistName);
      break;
    case 'retry':
      if (state.artistDetail) {
        setContent(loadingView('正在加载歌手…'));
        await renderArtistDetail();
      } else if (state.playlistDetail && state.playlistDetail.id) {
        await openPlaylist(state.playlistDetail.id);
      } else if (state.mvView) {
        await renderMVSearch();
      } else {
        await renderTab(state.tab);
      }
      break;
    case 'retry-playlist':
      if (state.playlistDetail && state.playlistDetail.id) await openPlaylist(state.playlistDetail.id);
      break;
    case 'retry-search':
      await performSearch(state.searchQuery);
      break;
    case 'retry-mv':
      await performMVSearch(state.mvQuery);
      break;
    case 'use-history':
    case 'use-keyword': {
      const keyword = element.dataset.keyword || '';
      const input = $('#search-input');
      if (input) input.value = keyword;
      await performSearch(keyword);
      break;
    }
    case 'clear-search':
      await clearSearch();
      break;
    case 'delete-history':
      await deleteHistory(element.dataset.keyword || '');
      break;
    case 'clear-history':
      await clearHistory();
      break;
    case 'itunes-preset':
      await setItunesQuery(element.dataset.keyword || '');
      break;
    case 'open-mv':
      await renderMVSearch();
      break;
    case 'back-library':
      await backToLibrary();
      break;
    case 'mv-preset':
      await performMVSearch(element.dataset.keyword || '');
      break;
    case 'play-mv':
      await playMV(element.dataset.mvId, element.dataset.mvTitle);
      break;
    case 'close-mv':
      closeMV();
      break;
    case 'checkin':
      await checkinToday();
      break;
    case 'makeup-checkin':
      await makeupCheckin();
      break;
    case 'open-rename-playlist':
      openRenamePlaylistSheet(element.dataset.playlistId, element.dataset.playlistName);
      break;
    case 'delete-playlist':
      await deletePlaylist(element.dataset.playlistId, element.dataset.playlistName);
      break;
    case 'open-batch-add':
      await openBatchAddSheet(element.dataset.playlistId);
      break;
    case 'batch-add-confirm':
      await batchAddSongs(element.dataset.playlistId);
      break;
    case 'sync-favorites':
      await syncPlaylistFavorites(element.dataset.playlistId);
      break;
    case 'remove-playlist-song':
      await removePlaylistSong(element.dataset.playlistId, element.dataset.songId);
      break;
    default:
      break;
  }
}

async function handleSubmit(form) {
  if (form.id === 'login-form') {
    await submitLogin();
    return;
  }
  const kind = form.dataset.form;
  if (kind === 'search') {
    const input = $('#search-input');
    await performSearch(input ? input.value : '');
  } else if (kind === 'create-playlist') {
    await createPlaylistFromProfile(form);
  } else if (kind === 'create-playlist-sheet') {
    await createPlaylistFromSheet(form);
  } else if (kind === 'itunes-search') {
    const input = form.querySelector('input[name="q"]');
    await setItunesQuery(input ? input.value.trim() : '');
  } else if (kind === 'mv-search') {
    const input = form.querySelector('input[name="q"]');
    await performMVSearch(input ? input.value : '');
  } else if (kind === 'profile-edit') {
    await saveProfile(form);
  } else if (kind === 'rename-playlist') {
    const input = form.querySelector('input[name="name"]');
    await renamePlaylist(form.dataset.playlistId, input ? input.value : '');
  }
}

/* ---------------- 事件绑定 ---------------- */
function bindEvents() {
  // 所有动态视图的点击统一委托到 document
  document.addEventListener('click', async (event) => {
    const target = event.target.closest('[data-action]');
    if (!target || target.disabled) return;
    try {
      await handleAction(target.dataset.action, target);
    } catch (error) {
      if (!error || error.name === 'AbortError' || error.status === 401) return;
      toast(error.message || '操作失败');
    }
  });

  document.addEventListener('submit', async (event) => {
    const form = event.target.closest('form');
    if (!form) return;
    const recognized = form.id === 'login-form' || Boolean(form.dataset.form);
    if (!recognized) return;
    event.preventDefault();
    try {
      await handleSubmit(form);
    } catch (error) {
      if (!error || error.name === 'AbortError' || error.status === 401) return;
      toast(error.message || '操作失败');
    }
  });

  // 头像选择：FileReader 读取后压缩上传
  document.addEventListener('change', async (event) => {
    const input = event.target.closest('input[data-role="avatar-input"]');
    if (!input) return;
    try {
      await handleAvatarUpload(input);
    } catch (error) {
      if (!error || error.status === 401) return;
      toast(error.message || '头像上传失败');
    }
  });

  // 封面加载失败时显示渐变占位
  document.addEventListener('error', (event) => {
    const image = event.target;
    if (image && image.tagName === 'IMG') image.classList.add('is-broken');
  }, true);

  // 拖动进度条
  els.progress.addEventListener('input', onSeekInput);
  els.progress.addEventListener('change', onSeekInput);

  // 音频事件
  els.audio.addEventListener('timeupdate', onTimeUpdate);
  els.audio.addEventListener('loadedmetadata', onLoadedMetadata);
  els.audio.addEventListener('durationchange', onLoadedMetadata);
  els.audio.addEventListener('play', onAudioPlay);
  els.audio.addEventListener('pause', onAudioPause);
  els.audio.addEventListener('ended', handleTrackEnded);
  els.audio.addEventListener('error', () => {
    if (state.current) toast('音频加载失败，请检查网络后重试');
  });

  // 用户主动滚动歌词时，短暂停止自动居中
  els.lyricsScroller.addEventListener('touchstart', () => {
    state.lyricsAutoScrollUntil = Date.now() + 3500;
  }, { passive: true });
  els.lyricsScroller.addEventListener('wheel', () => {
    state.lyricsAutoScrollUntil = Date.now() + 3500;
  }, { passive: true });

  bindPlayerSwipe();

  window.addEventListener('beforeinstallprompt', (event) => {
    event.preventDefault();
    state.installPrompt = event;
    if (state.tab === 'profile' && !els.appView.hidden
      && !state.playlistDetail && !state.artistDetail && !state.mvView) {
      renderTab('profile').catch(() => {});
    }
  });

  window.addEventListener('appinstalled', () => {
    state.installPrompt = null;
    toast('已安装到桌面');
    if (state.tab === 'profile' && !els.appView.hidden
      && !state.playlistDetail && !state.artistDetail && !state.mvView) {
      renderTab('profile').catch(() => {});
    }
  });

  window.addEventListener('online', updateOnlineState);
  window.addEventListener('offline', updateOnlineState);

  window.addEventListener('mm:unauthorized', () => {
    closePlayer();
    closeSheet();
    closeMV();
    showLogin('登录已失效，请重新登录');
    toast('登录已失效，请重新登录');
  });

  document.addEventListener('keydown', (event) => {
    if (event.key !== 'Escape') return;
    if (!els.sheet.hidden) closeSheet();
    else if (!els.mvPlayer.hidden) closeMV();
    else if (els.player.classList.contains('is-open')) closePlayer();
  });
}

// 播放页向下滑动关闭（歌词区、进度条与按钮不参与手势）
function bindPlayerSwipe() {
  let startY = 0;
  let startX = 0;
  let deltaY = 0;
  let deltaX = 0;
  let dragging = false;

  const blocked = (target) => Boolean(
    target.closest('.lyrics, .progress-block, button, input, .sheet')
  );

  els.player.addEventListener('touchstart', (event) => {
    if (event.touches.length !== 1 || blocked(event.target)) return;
    startY = event.touches[0].clientY;
    startX = event.touches[0].clientX;
    deltaY = 0;
    deltaX = 0;
    dragging = true;
    els.player.classList.add('is-dragging');
  }, { passive: true });

  els.player.addEventListener('touchmove', (event) => {
    if (!dragging || event.touches.length !== 1) return;
    deltaY = Math.max(0, event.touches[0].clientY - startY);
    deltaX = Math.abs(event.touches[0].clientX - startX);
    const offset = Math.min(deltaY, window.innerHeight * 0.8);
    els.player.style.transform = `translateY(${offset}px)`;
  }, { passive: true });

  const finish = () => {
    if (!dragging) return;
    dragging = false;
    els.player.classList.remove('is-dragging');
    if (deltaY > 92 && deltaY > deltaX) {
      closePlayer();
    } else {
      els.player.style.transform = '';
    }
    deltaY = 0;
    deltaX = 0;
  };

  els.player.addEventListener('touchend', finish, { passive: true });
  els.player.addEventListener('touchcancel', finish, { passive: true });
}

function onSeekInput() {
  const duration = els.audio.duration;
  if (!Number.isFinite(duration) || duration <= 0) return;
  const percent = Number(els.progress.value) || 0;
  const target = (duration * percent) / 100;
  try {
    els.audio.currentTime = target;
  } catch {
    return;
  }
  setProgressPercent(percent);
  els.timeCurrent.textContent = formatTime(target);
  syncLyrics(target);
}

function updateOnlineState() {
  els.offlineBar.hidden = navigator.onLine !== false;
}

/* ---------------- Service Worker ---------------- */
async function registerServiceWorker() {
  if (!('serviceWorker' in navigator)) return;
  const isLocal = ['127.0.0.1', 'localhost'].includes(window.location.hostname);
  if (window.location.protocol !== 'https:' && !isLocal) return;
  try {
    const scriptUrl = new URL('sw.js', window.location.href).pathname;
    const scope = new URL('./', window.location.href).pathname;
    await navigator.serviceWorker.register(scriptUrl, { scope });
  } catch {
    // 注册失败不影响在线使用
  }
}

boot();
