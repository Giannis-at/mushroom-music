﻿﻿﻿﻿﻿import { api, mediaUrl, saveSession, clearSession, getToken } from './api.js';

const $ = (sel, root = document) => root.querySelector(sel);
const $$ = (sel, root = document) => Array.from(root.querySelectorAll(sel));

const ICONS = {
  play: '<svg viewBox="0 0 24 24"><path d="M8 5l11 7-11 7z" fill="currentColor" stroke="none"/></svg>',
  pause: '<svg viewBox="0 0 24 24"><path d="M9 5v14M15 5v14" stroke="currentColor" stroke-width="3"/></svg>',
  prev: '<svg viewBox="0 0 24 24"><path d="M7 5v14M19 6l-9 6 9 6z" fill="currentColor" stroke="none"/></svg>',
  next: '<svg viewBox="0 0 24 24"><path d="M17 5v14M5 6l9 6-9 6z" fill="currentColor" stroke="none"/></svg>',
  heart: '<svg viewBox="0 0 24 24"><path d="M12 20s-7-4.3-7-9.3A4 4 0 0 1 12 8a4 4 0 0 1 7 2.7C19 15.7 12 20 12 20z"/></svg>',
  plus: '<svg viewBox="0 0 24 24"><path d="M12 5v14M5 12h14"/></svg>',
  minus: '<svg viewBox="0 0 24 24"><path d="M5 12h14"/></svg>',
  comment:
    '<svg viewBox="0 0 24 24"><path d="M21 11.5a7.5 7.5 0 0 1-7.5 7.5H8l-4 3v-6.2A7.5 7.5 0 0 1 8.5 4h5A7.5 7.5 0 0 1 21 11.5z"/></svg>',
};

const RATES = [1, 1.25, 1.5, 1.75, 2];
const PLAY_MODES = ['order', 'repeat', 'shuffle'];
const MODE_LABEL = { order: '顺序', repeat: '循环', shuffle: '随机' };
const LYRIC_LEAD = 0.08;
const FALLBACK_COVER =
  'data:image/svg+xml;charset=utf-8,' +
  encodeURIComponent(
    '<svg xmlns="http://www.w3.org/2000/svg" width="160" height="160">' +
      '<rect width="160" height="160" fill="#241b3d"/>' +
      '<text x="80" y="100" font-size="56" text-anchor="middle" fill="#7c5cff">♪</text></svg>'
  );

const state = {
  user: null,
  sections: [],
  view: 'home',
  options: {},
  section: 'foryou',
  favorites: new Set(),
  onlineFavorites: new Map(),
  follows: new Set(),
  viewSongs: [],
  groups: {},
  queue: [],
  index: -1,
  song: null,
  lyrics: [],
  lyricProgress: -1,
  activeLyric: -1,
  playlists: [],
  registerMode: false,
  playMode: localStorage.getItem('mm_play_mode') || 'order',
  rate: Number(localStorage.getItem('mm_rate')) || 1,
  avatarDraft: '',
  playlistId: 0,
  mvItems: [],
  suggestSongs: [],
  sectionsDay: '',
};
if (!PLAY_MODES.includes(state.playMode)) state.playMode = 'order';
if (!RATES.includes(state.rate)) state.rate = 1;

const audio = $('#audio');
const mvVideo = $('#mv-video');
let listenAccum = 0;
let toastTimer = null;
let suggestTimer = null;
let suggestSeq = 0;
let barLyricLit = -1;

/* ---------------- 歌曲工具 ---------------- */
const isLocalSong = (song) => !!song && !song.online && typeof song.id === 'number';

function songKey(song) {
  if (!song) return '';
  return isLocalSong(song) ? `local:${song.id}` : `online:${song.source || 'x'}:${song.id}`;
}

function isFavored(song) {
  if (!song) return false;
  return isLocalSong(song) ? state.favorites.has(song.id) : state.onlineFavorites.has(songKey(song));
}

function coverSrc(song) {
  return mediaUrl(song && song.cover_url) || FALLBACK_COVER;
}

function songFromRow(row) {
  if (!row) return null;
  const list = state.groups[row.dataset.group] || state.viewSongs;
  return (list || [])[Number(row.dataset.index)] || null;
}

function listFromRow(row) {
  return state.groups[row.dataset.group] || state.viewSongs;
}

/* ---------------- 启动 ---------------- */
async function init() {
  bindStaticEvents();
  applyRate(state.rate, false);
  updateModeUI();
  updateNowPlaying();
  startVisualLoop();
  if (getToken()) {
    try {
      const me = await api('/api/auth/me');
      await enterApp(me);
      return;
    } catch {
      clearSession();
    }
  }
  showLogin();
}

function bindStaticEvents() {
  $('#login-form').addEventListener('submit', submitLogin);
  $('#toggle-password').addEventListener('click', () => {
    const input = $('#login-password');
    const show = input.type === 'password';
    input.type = show ? 'text' : 'password';
    const btn = $('#toggle-password');
    btn.classList.toggle('on', show);
    btn.title = show ? '隐藏密码' : '显示密码';
    btn.setAttribute('aria-label', btn.title);
    input.focus();
  });
  $('#toggle-register').addEventListener('click', () => {
    state.registerMode = !state.registerMode;
    $('#nickname-row').classList.toggle('hidden', !state.registerMode);
    $('#login-submit').textContent = state.registerMode ? '注册并登录' : '登录';
    $('#toggle-register').textContent = state.registerMode ? '返回登录' : '没有账号？立即注册';
  });
  $('#fill-demo').addEventListener('click', () => {
    $('#login-account').value = 'mushroom_studio_2026';
    $('#login-password').value = 'Mush!Forest2026';
  });
  $('#reviews-btn').addEventListener('click', openReviews);

  $$('.nav-item').forEach((btn) =>
    btn.addEventListener('click', () => {
      if (btn.dataset.view === 'more') openMorePanel();
      else navigate(btn.dataset.view);
    })
  );
  $('#more-btn').addEventListener('click', openMorePanel);
  $('#logout-btn').addEventListener('click', logout);
  $('#user-chip').addEventListener('click', () => navigate('profile'));
  $('#content').addEventListener('click', onContentClick);
  $('#playlist-list').addEventListener('click', onPlaylistClick);
  $('#create-playlist').addEventListener('click', createPlaylistFlow);

  $('#prev-btn').innerHTML = ICONS.prev;
  $('#next-btn').innerHTML = ICONS.next;
  $('#np-fav').innerHTML = `${ICONS.heart}<span>收藏</span>`;
  $('#np-add').innerHTML = `${ICONS.plus}<span>加入歌单</span>`;
  $('#play-btn').innerHTML = ICONS.play;
  $('#player-fav').innerHTML = ICONS.heart;
  $('#player-add').innerHTML = ICONS.plus;
  $('#player-comments').innerHTML = ICONS.comment;
  $('#np-comments').innerHTML = `${ICONS.comment}<span>评论</span>`;
  $('#np-prev').innerHTML = ICONS.prev;
  $('#np-next').innerHTML = ICONS.next;
  $('#np-play').innerHTML = ICONS.play;
  $('#mv-play').innerHTML = ICONS.play;

  $('#play-btn').addEventListener('click', togglePlay);
  $('#np-play').addEventListener('click', togglePlay);
  $('#prev-btn').addEventListener('click', () => step(-1));
  $('#np-prev').addEventListener('click', () => step(-1));
  $('#next-btn').addEventListener('click', () => step(1));
  $('#np-next').addEventListener('click', () => step(1));
  $('#mode-btn').addEventListener('click', cycleMode);
  $('#np-mode').addEventListener('click', cycleMode);
  $('#rate-select').addEventListener('change', (event) => applyRate(Number(event.target.value)));
  $('#np-rate').addEventListener('change', (event) => applyRate(Number(event.target.value)));
  $('#player-fav').addEventListener('click', () => toggleFavorite(state.song));
  $('#player-add').addEventListener('click', () => addToPlaylistFlow(state.song));
  $('#player-comments').addEventListener('click', openComments);
  $('#np-comments').addEventListener('click', openComments);
  $('#np-fav').addEventListener('click', () => toggleFavorite(state.song));
  $('#np-add').addEventListener('click', () => addToPlaylistFlow(state.song));

  $('#now-open').addEventListener('click', openNowPlaying);
  $('#np-close').addEventListener('click', closeNowPlaying);
  $('#np-back').addEventListener('click', closeNowPlaying);
  $('#lyrics-btn').addEventListener('click', () => $('#lyrics-panel').classList.toggle('open'));
  $('#mv-btn').addEventListener('click', openMvForCurrent);
  $('#np-mv').addEventListener('click', openMvForCurrent);
  $('#close-lyrics').addEventListener('click', () => $('#lyrics-panel').classList.remove('open'));
  $('#lyrics-body').addEventListener('click', seekLyric);
  $('#np-lyrics').addEventListener('click', seekLyric);

  $('#progress').addEventListener('input', (event) => {
    if (audio.duration) audio.currentTime = (Number(event.target.value) / 100) * audio.duration;
  });
  $('#np-progress').addEventListener('input', (event) => {
    if (audio.duration) audio.currentTime = (Number(event.target.value) / 100) * audio.duration;
  });
  $('#volume').addEventListener('input', (event) => {
    audio.volume = Number(event.target.value);
  });
  audio.volume = 0.8;

  audio.addEventListener('timeupdate', onTimeUpdate);
  audio.addEventListener('loadedmetadata', () => {
    audio.playbackRate = state.rate;
    $('#time-total').textContent = formatTime(audio.duration);
    $('#np-total').textContent = formatTime(audio.duration);
  });
  audio.addEventListener('play', () => {
    updatePlayButtons();
    updateMediaSession();
  });
  audio.addEventListener('pause', updatePlayButtons);
  audio.addEventListener('ended', onEnded);
  audio.addEventListener('error', () => {
    if (state.song) toast('音源加载失败，请切换歌曲或稍后重试');
  });

  const searchInput = $('#global-search');
  const submitSearch = () => {
    const q = searchInput.value.trim();
    hideSearchSuggest();
    navigate('search', q ? { query: q } : {});
  };
  $('#search-submit').addEventListener('click', submitSearch);
  $('#search-box').addEventListener('click', (event) => {
    if (event.target.closest('#search-suggest') || event.target.closest('#search-submit')) return;
    if (state.view !== 'search') navigate('search');
  });
  searchInput.addEventListener('focus', () => {
    if (state.view !== 'search') navigate('search');
  });
  searchInput.addEventListener('input', scheduleSearchSuggest);
  searchInput.addEventListener('keydown', (event) => {
    if (event.key === 'Enter') submitSearch();
    if (event.key === 'Escape') hideSearchSuggest();
  });
  $('#search-suggest').addEventListener('click', onSuggestClick);
  document.addEventListener('click', (event) => {
    if (!event.target.closest('.search-box')) hideSearchSuggest();
  });
  document.addEventListener(
    'pointerdown',
    () => {
      if (!pendingGesturePlay) return;
      pendingGesturePlay = false;
      if (audio.src) audio.play().catch(() => {});
    },
    true
  );

  mvVideo.volume = 0.8;
  mvVideo.addEventListener('play', () => {
    $('#mv-play').innerHTML = ICONS.pause;
  });
  mvVideo.addEventListener('pause', () => {
    $('#mv-play').innerHTML = ICONS.play;
  });
  mvVideo.addEventListener('timeupdate', () => {
    const duration = mvVideo.duration || 0;
    $('#mv-current').textContent = formatTime(mvVideo.currentTime);
    $('#mv-total').textContent = formatTime(duration);
    if (duration) $('#mv-progress').value = String((mvVideo.currentTime / duration) * 100);
  });
  mvVideo.addEventListener('loadedmetadata', () => {
    $('#mv-total').textContent = formatTime(mvVideo.duration);
  });
  mvVideo.addEventListener('error', () => {
    if (!$('#mv-layer').classList.contains('hidden')) toast('MV 加载失败，可能暂无可用片源');
  });
  $('#mv-play').addEventListener('click', () => {
    if (mvVideo.paused) mvVideo.play().catch(() => toast('MV 播放失败'));
    else mvVideo.pause();
  });
  $('#mv-progress').addEventListener('input', (event) => {
    if (mvVideo.duration) mvVideo.currentTime = (Number(event.target.value) / 100) * mvVideo.duration;
  });
  $('#mv-volume').addEventListener('input', (event) => {
    mvVideo.volume = Number(event.target.value);
  });
  $('#mv-full').addEventListener('click', toggleMvFullscreen);
  $('#mv-close').addEventListener('click', closeMv);

  document.addEventListener('keydown', (event) => {
    if (event.key !== 'Escape') return;
    if (!$('#mv-layer').classList.contains('hidden')) closeMv();
    else if (!$('#now-playing').classList.contains('hidden')) closeNowPlaying();
    else closeModal();
  });

  window.addEventListener('mm:unauthorized', () => {
    showLogin();
    toast('登录已失效，请重新登录');
  });

  // 每累计播放 30 秒上报一次（仅本地歌曲）
  setInterval(() => {
    if (!isLocalSong(state.song) || audio.paused) return;
    listenAccum += 1;
    if (listenAccum >= 30) {
      const song = state.song;
      listenAccum = 0;
      api('/api/me/listen', { method: 'POST', body: { song_id: song.id, seconds: 30 } }).catch(() => {});
    }
  }, 1000);
}

/* ---------------- 登录 ---------------- */
function showLogin() {
  audio.pause();
  hideSearchSuggest();
  closeNowPlaying();
  closeMv();
  closeModal();
  $('#login-view').classList.remove('hidden');
  $('#app-view').classList.add('hidden');
  $('#login-password').value = '';
}

async function submitLogin(event) {
  event.preventDefault();
  const account = $('#login-account').value.trim();
  const password = $('#login-password').value;
  const nickname = $('#login-nickname').value.trim();
  const err = $('#login-error');
  err.classList.add('hidden');
  try {
    const payload = state.registerMode
      ? await api('/api/auth/register', { method: 'POST', auth: false, body: { account, password, nickname } })
      : await api('/api/auth/login', { method: 'POST', auth: false, body: { account, password } });
    saveSession(payload.token, payload.user);
    $('#login-view').classList.add('hidden');
    $('#app-view').classList.remove('hidden');
    await enterApp(payload.user);
  } catch (e) {
    err.textContent = e.message;
    err.classList.remove('hidden');
  }
}

async function enterApp(user) {
  state.user = user;
  state.song = null;
  state.queue = [];
  state.index = -1;
  $('#login-view').classList.add('hidden');
  $('#app-view').classList.remove('hidden');
  refreshUserChip();
  updateNowPlaying();
  $('#global-search').value = '';
  await Promise.all([loadSections(), loadFavorites(), loadPlaylists(), loadFollows()]);
  await navigate('home');
}

function refreshUserChip() {
  const user = state.user || {};
  const node = $('#user-avatar');
  if (user.avatar) node.innerHTML = `<img src="${escapeHtml(user.avatar)}" alt="">`;
  else node.textContent = (user.nickname || 'M').slice(0, 1);
  $('#user-name').textContent = user.nickname || '未登录';
}

/* ---------------- 路由 ---------------- */
async function navigate(view, options = {}) {
  state.view = view;
  state.options = options;
  if (view === 'library' && options.section) state.section = options.section;
  closeMv();
  updateNav(view);
  setContent('<div class="empty">加载中…</div>');
  try {
    if (view === 'home') await renderHome();
    else if (view === 'library') await renderLibrary();
    else if (view === 'search') await renderSearch(options.query || '');
    else if (view === 'online') await renderOnline(options);
    else if (view === 'mv') await renderMv(options.query || '');
    else if (view === 'favorites') await renderFavorites();
    else if (view === 'recents') await renderRecents();
    else if (view === 'import') await renderImport();
    else if (view === 'profile') await renderProfile();
    else if (view === 'playlist') await renderPlaylist(Number(options.id));
    else if (view === 'artist') await renderArtist(options.name || '', Number(options.id || 0));
    else if (view === 'more') openMorePanel();
    else setContent('<div class="empty">页面不存在</div>');
  } catch (e) {
    setContent(`<div class="empty">加载失败：${escapeHtml(e.message)}</div>`);
  }
}

function updateNav(view) {
  const current = view === 'artist' ? 'online' : view;
  $$('.nav-item').forEach((btn) => btn.classList.toggle('active', btn.dataset.view === current));
}

function setContent(html) {
  $('#content').innerHTML = html;
}

/* ---------------- 首页 / 曲库 ---------------- */
async function loadSections() {
  const data = await api('/api/sections', { auth: false });
  state.sections = data.sections;
}

async function loadFavorites() {
  try {
    const data = await api('/api/favorites');
    state.favorites = new Set(data.items.filter((song) => !song.online).map((song) => song.id));
    state.onlineFavorites = new Map(
      data.items.filter((song) => song.online).map((song) => [songKey(song), song])
    );
  } catch {
    state.favorites = new Set();
    state.onlineFavorites = new Map();
  }
}

async function loadFollows() {
  try {
    const data = await api('/api/me/follows');
    state.follows = new Set(data.items.map((item) => item.artist));
  } catch {
    state.follows = new Set();
  }
}

async function renderHome() {
  const todayKey = new Date().toDateString();
  if (state.sectionsDay !== todayKey) {
    try {
      const fresh = await api('/api/sections', { auth: false });
      state.sections = fresh.sections;
      state.sectionsDay = todayKey;
    } catch {
      /* 沿用已有的板块数据 */
    }
  }
  const [data, hot] = await Promise.all([
    api('/api/songs?limit=8', { auth: false }),
    api('/api/songs?section=hot&limit=10', { auth: false }).catch(() => ({ items: [] })),
  ]);
  const hotList = hot.items && hot.items.length ? hot.items : data.items;
  const now = new Date();
  const dayLabel = `${now.getMonth() + 1}.${now.getDate()}`;
  const cards = state.sections
    .map(
      (item) => `
      <article class="section-card" data-view="library" data-section="${item.key}"
        style="background: linear-gradient(135deg, ${item.gradient[0]}66, ${item.gradient[1]}22 58%, #171126 100%)">
        <div class="card-head">
          <span class="card-count">${item.count} 首</span>
          <span class="card-day">${dayLabel} 今日更新</span>
        </div>
        <div class="card-body">
          <div class="name">${escapeHtml(item.name)}</div>
          <div class="sub">${escapeHtml(item.subtitle)}</div>
        </div>
        ${item.cover_url ? `<img class="card-cover" src="${mediaUrl(item.cover_url)}" alt="">` : ''}
      </article>`
    )
    .join('');

  setContent(`
    <section class="hero">
      <span class="eyebrow">MUSHROOM RADIO</span>
      <h2>蘑菇电台</h2>
      <div class="hero-actions">
        <button class="pill-btn solid" data-action="play-radio">立即播放</button>
        <button class="pill-btn" data-view="online">在线乐馆</button>
        <button class="pill-btn" data-view="library" data-section="station">查看曲库</button>
      </div>
      <img class="hero-mushroom" src="assets/mushroom-mark.svg" alt="">
      <span class="hero-spores" aria-hidden="true"><i></i><i></i><i></i><i></i><i></i></span>
    </section>
    <div class="section-title"><h3>为你推荐</h3><button class="link" data-view="library">全部曲库 →</button></div>
    <div class="section-grid">${cards}</div>
    <div class="section-title"><h3>今日热门单曲</h3><span class="link">每日更新 · 在线推荐</span></div>
    ${songListHtml(hotList, { group: 'home-hot' })}
  `);
}

async function renderLibrary() {
  const tabs = state.sections
    .map(
      (item) => `<button class="tab ${item.key === state.section ? 'active' : ''}"
        data-tab-section="${item.key}">${escapeHtml(item.name)}</button>`
    )
    .join('');
  const data = await api(`/api/songs?section=${encodeURIComponent(state.section)}&limit=100`, { auth: false });
  const title =
    state.sections.find((item) => item.key === state.section)?.name ||
    (state.section === 'station' ? '蘑菇电台' : '曲库');
  setContent(`
    <div class="page-head">
      <button class="back-btn" type="button" data-view="home">← 返回发现音乐</button>
    </div>
    <div class="section-title"><h3>${escapeHtml(title)}</h3><span class="link">${data.total} 首</span></div>
    <div class="tabs">${tabs}</div>
    ${songListHtml(data.items)}
  `);
  $$('[data-tab-section]').forEach((btn) =>
    btn.addEventListener('click', () => {
      state.section = btn.dataset.tabSection;
      navigate('library');
    })
  );
}

/* ---------------- 搜索 ---------------- */
async function renderSearch(query) {
  $('#global-search').value = query || '';
  if (!query) return renderSearchLanding();

  const data = await api(`/api/search?q=${encodeURIComponent(query)}`);
  setContent(`
    <div class="section-title">
      <h3>“${escapeHtml(query)}” 的搜索结果</h3>
      <button class="link" data-action="online-search" data-q="${escapeHtml(query)}">在在线乐馆搜索 →</button>
    </div>
    <div class="sub-title">本地曲库 · ${data.items.length} 首</div>
    ${songListHtml(data.items)}
    <div class="section-title"><h3>在线曲库结果</h3><span class="link">在线来源</span></div>
    <div id="online-results"><div class="empty">正在获取在线结果…</div></div>
  `);

  try {
    const online = await api(`/api/online/search?q=${encodeURIComponent(query)}&type=song&limit=20`);
    const box = $('#online-results');
    if (!box) return;
    if (!online.items.length) {
      box.innerHTML = '<div class="empty">在线曲库没有找到相关歌曲</div>';
      return;
    }
    const label = online.items.some((item) => item.source === 'itunes')
      ? '来源：在线曲库（含 30 秒试听）'
      : '来源：在线曲库';
    box.innerHTML = `<div class="online-label">${label}</div>${songListHtml(online.items, { group: 'online' })}`;
  } catch (e) {
    const box = $('#online-results');
    if (box) box.innerHTML = `<div class="empty">在线曲库暂不可用：${escapeHtml(e.message)}</div>`;
  }
}

async function renderSearchLanding() {
  const overview = await api('/api/search/overview');
  const history = overview.history || [];
  const historyHtml = history.length
    ? `<div class="search-block-head"><h4>搜索历史</h4><button class="link" data-action="clear-history">清空</button></div>
       <div class="chips">${history
         .map(
           (word) => `<span class="hist-item">
             <button class="chip" data-history="${escapeHtml(word)}">${escapeHtml(word)}</button>
             <button class="hist-del" data-del-history="${escapeHtml(word)}" title="删除">×</button>
           </span>`
         )
         .join('')}</div>`
    : '';

  setContent(`
    <div class="section-title"><h3>搜索发现</h3><span class="link">输入关键词同时搜索本地与在线曲库</span></div>
    ${historyHtml}
    <div class="search-block-head"><h4>热门搜索</h4></div>
    <div class="chips">${(overview.hot_keywords || [])
      .map((word) => `<button class="chip" data-history="${escapeHtml(word)}">${escapeHtml(word)}</button>`)
      .join('')}</div>
    <div class="search-block-head"><h4>热门歌手</h4></div>
    <div class="artist-grid">${(overview.hot_artists || []).map(artistCard).join('')}</div>
    <div class="section-title"><h3>今日热门单曲 Top10</h3><span class="link">每日更新 · 点击可直接播放</span></div>
    ${songListHtml(overview.hot_songs || [], { rank: true })}
    <div class="online-entry">
      <div>
        <div class="name">在线乐馆</div>
        <div class="muted">在线热歌、热门歌手与 iTunes 试听</div>
      </div>
      <button class="pill-btn solid" data-view="online">进入在线乐馆 →</button>
    </div>
  `);
}

function artistCard(artist) {
  const songs = artist.songs ?? artist.album_size ?? 0;
  const sub = [songs ? `${songs} 首` : '', artist.plays ? `${artist.plays} 次播放` : '']
    .filter(Boolean)
    .join(' · ') || '在线歌手';
  return `<button class="artist-card" data-artist-name="${escapeHtml(artist.name)}" data-artist-id="${artist.id || 0}">
    ${artist.cover_url
      ? `<img src="${escapeHtml(mediaUrl(artist.cover_url))}" alt="" loading="lazy">`
      : `<span class="artist-ph">${escapeHtml((artist.name || '?').slice(0, 1))}</span>`}
    <span class="artist-card-meta">
      <span class="n">${escapeHtml(artist.name)}</span>
      <span class="s">${escapeHtml(sub)}</span>
    </span>
  </button>`;
}

async function deleteHistory(keyword) {
  try {
    await api(`/api/search/history/${encodeURIComponent(keyword)}`, { method: 'DELETE' });
    await navigate('search');
  } catch (e) {
    toast(e.message);
  }
}

/* ---------------- 搜索联想 ---------------- */
function hideSearchSuggest() {
  clearTimeout(suggestTimer);
  const box = $('#search-suggest');
  if (!box) return;
  box.classList.add('hidden');
  box.innerHTML = '';
}

function scheduleSearchSuggest() {
  clearTimeout(suggestTimer);
  const q = $('#global-search').value.trim();
  if (!q) {
    hideSearchSuggest();
    return;
  }
  suggestTimer = setTimeout(() => loadSearchSuggest(q), 200);
}

async function loadSearchSuggest(q) {
  const seq = ++suggestSeq;
  try {
    const data = await api(`/api/search/suggest?q=${encodeURIComponent(q)}&limit=6`);
    if (seq !== suggestSeq) return;
    renderSearchSuggest(q, data);
  } catch {
    if (seq === suggestSeq) hideSearchSuggest();
  }
}

function renderSearchSuggest(q, data) {
  const box = $('#search-suggest');
  if (!box) return;
  const songs = data.songs || [];
  const artists = (data.artists || []).slice(0, 3);
  state.suggestSongs = songs;
  const artistHtml = artists
    .map(
      (name) => `<button class="suggest-item" type="button" data-artist-name="${escapeHtml(
        name
      )}" data-artist-id="0">
        <span class="si-main"><span class="t">${escapeHtml(name)}</span><span class="s">歌手</span></span>
        <span class="si-tag">歌手</span>
      </button>`
    )
    .join('');
  const songHtml = songs
    .map(
      (song) => `<button class="suggest-item" type="button" data-suggest-song="${song.id}">
        <img src="${escapeHtml(coverSrc(song))}" alt="">
        <span class="si-main"><span class="t">${escapeHtml(song.title)}</span><span class="s">${escapeHtml(
        song.artist || ''
      )}</span></span>
        <span class="si-tag">歌曲</span>
      </button>`
    )
    .join('');
  box.innerHTML = `
    <button class="suggest-item suggest-more" type="button" data-suggest-query="${escapeHtml(q)}">
      <span class="si-main"><span class="t">搜索 “${escapeHtml(q)}”</span></span>
    </button>
    ${artistHtml ? `<div class="suggest-sep"></div>${artistHtml}` : ''}
    ${songHtml ? `<div class="suggest-sep"></div>${songHtml}` : ''}
    ${!artistHtml && !songHtml ? '<div class="suggest-sep"></div><div class="empty" style="padding:14px 8px">没有匹配结果，按回车搜索在线曲库</div>' : ''}
  `;
  box.classList.remove('hidden');
}

function onSuggestClick(event) {
  const more = event.target.closest('[data-suggest-query]');
  if (more) {
    const q = more.dataset.suggestQuery;
    $('#global-search').value = q;
    hideSearchSuggest();
    navigate('search', { query: q });
    return;
  }
  const songBtn = event.target.closest('[data-suggest-song]');
  if (songBtn) {
    const song = state.suggestSongs.find((item) => String(item.id) === songBtn.dataset.suggestSong);
    if (song) {
      playSong(song, state.suggestSongs);
      hideSearchSuggest();
    }
    return;
  }
  const artistBtn = event.target.closest('[data-artist-name]');
  if (artistBtn) {
    hideSearchSuggest();
    navigate('artist', { name: artistBtn.dataset.artistName, id: 0 });
  }
}

/* ---------------- 在线乐馆 ---------------- */
async function renderOnline(options) {
  const tab = options.tab || 'hot';
  const tabs = [
    ['hot', '在线热歌'],
    ['artists', '热门歌手'],
    ['search', '在线搜索'],
    ['itunes', 'iTunes 乐馆'],
  ];
  setContent(`
    <div class="page-head">
      <button class="back-btn" type="button" data-view="home">← 返回发现音乐</button>
    </div>
    <div class="section-title"><h3>在线乐馆</h3><span class="link">数据来自在线曲库与 iTunes 试听</span></div>
    <div class="tabs">${tabs
      .map(([key, label]) => `<button class="tab ${key === tab ? 'active' : ''}" data-online-tab="${key}">${label}</button>`)
      .join('')}</div>
    <div id="online-body"><div class="empty">加载中…</div></div>
  `);
  await loadOnlineTab(tab, options.query || '');
}

async function loadOnlineTab(tab, query) {
  const box = $('#online-body');
  if (!box) return;

  if (tab === 'artists') {
    box.innerHTML = '<div class="empty">歌手加载中…</div>';
    try {
      const data = await api('/api/online/artists?limit=10');
      box.innerHTML = `<div class="artist-grid">${(data.items || []).map(artistCard).join('')}</div>`;
    } catch (e) {
      box.innerHTML = `<div class="empty">在线歌手暂不可用：${escapeHtml(e.message)}</div>`;
    }
    return;
  }

  if (tab === 'search') {
    box.innerHTML = `
      <form id="online-search-form" class="inline-form">
        <input id="online-search-input" value="${escapeHtml(query || '')}" placeholder="搜索在线歌曲 / 歌手名">
        <button class="primary-btn compact" type="submit">搜索</button>
      </form>
      <div id="online-song-results"></div>`;
    $('#online-search-form').addEventListener('submit', (event) => {
      event.preventDefault();
      const q = $('#online-search-input').value.trim();
      if (!q) return toast('请输入关键词');
      runOnlineSearch(q);
    });
    if (query) await runOnlineSearch(query);
    else $('#online-song-results').innerHTML = '<div class="empty">输入关键词，搜索在线歌曲</div>';
    return;
  }

  if (tab === 'itunes') {
    box.innerHTML = `
      <form id="itunes-form" class="inline-form">
        <input id="itunes-input" value="${escapeHtml(query || '')}" placeholder="搜索 iTunes 歌曲">
        <button class="primary-btn compact" type="submit">搜索</button>
      </form>
      <div class="chips">
        ${['Taylor Swift', 'Adele', '周杰伦', '林俊杰']
          .map((word) => `<button class="chip" data-itunes-keyword="${escapeHtml(word)}">${escapeHtml(word)}</button>`)
          .join('')}
      </div>
      <div id="itunes-results"><div class="empty">选择上方关键词，或输入歌手 / 歌曲名搜索 iTunes 试听</div></div>`;
    $('#itunes-form').addEventListener('submit', (event) => {
      event.preventDefault();
      const q = $('#itunes-input').value.trim();
      if (!q) return toast('请输入关键词');
      runItunesSearch(q);
    });
    return;
  }

  box.innerHTML = '<div class="empty">热歌加载中…</div>';
  try {
    let shown = 60;
    const renderHot = async () => {
      const data = await api(`/api/online/hot?limit=${shown}`);
      if (!data.items.length) {
        box.innerHTML = '<div class="empty">暂时没有取到热歌，请稍后重试</div>';
        return;
      }
      const total = data.total || data.items.length;
      box.innerHTML = `
        <div class="online-label">来源：在线热歌榜 · 已展示 ${data.items.length} / ${total} 首</div>
        ${songListHtml(data.items, { group: 'online-hot', rank: true })}
        ${data.items.length < total ? '<div class="load-more-wrap"><button id="hot-more" class="ghost-btn" type="button">加载更多</button></div>' : ''}`;
      const more = $('#hot-more');
      if (more) {
        more.addEventListener('click', async () => {
          shown = Math.min(shown + 60, total);
          more.disabled = true;
          more.textContent = '加载中…';
          await renderHot();
        });
      }
    };
    await renderHot();
  } catch (e) {
    box.innerHTML = `<div class="empty">在线热歌暂不可用：${escapeHtml(e.message)}</div>`;
  }
}

async function runOnlineSearch(query) {
  const box = $('#online-song-results');
  if (!box) return;
  box.innerHTML = '<div class="empty">正在搜索…</div>';
  try {
    const data = await api(`/api/online/search?q=${encodeURIComponent(query)}&type=song&limit=20`);
    if (!data.items.length) {
      box.innerHTML = '<div class="empty">没有找到相关在线歌曲</div>';
      return;
    }
    box.innerHTML = `<div class="online-label">来源：在线曲库 · “${escapeHtml(query)}”</div>${songListHtml(data.items, {
      group: 'online-search',
    })}`;
  } catch (e) {
    box.innerHTML = `<div class="empty">在线搜索失败：${escapeHtml(e.message)}</div>`;
  }
}

async function runItunesSearch(query) {
  const input = $('#itunes-input');
  if (input) input.value = query;
  const box = $('#itunes-results');
  if (!box) return;
  box.innerHTML = '<div class="empty">正在搜索 iTunes…</div>';
  try {
    const data = await api(`/api/online/itunes?q=${encodeURIComponent(query)}&limit=24`);
    if (!data.items.length) {
      box.innerHTML = '<div class="empty">iTunes 没有找到相关歌曲</div>';
      return;
    }
    box.innerHTML = `<div class="online-label">来源：iTunes 试听 · “${escapeHtml(query)}”</div>${songListHtml(data.items, {
      group: 'itunes',
    })}`;
  } catch (e) {
    box.innerHTML = `<div class="empty">iTunes 搜索失败：${escapeHtml(e.message)}</div>`;
  }
}

/* ---------------- 歌手详情 ---------------- */
async function renderArtist(name, id) {
  if (!name && !id) {
    setContent('<div class="empty">缺少歌手信息</div>');
    return;
  }
  const params = new URLSearchParams();
  if (name) params.set('name', name);
  const data = await api(`/api/online/artist/${id || 0}?${params.toString()}`);
  try {
    const follows = await api('/api/me/follows');
    state.follows = new Set(follows.items.map((item) => item.artist));
  } catch {
    /* 保留已有状态 */
  }
  const artistName = data.name || name;
  const followed = state.follows.has(artistName);
  setContent(`
    <section class="artist-hero">
      ${data.cover_url
        ? `<img src="${escapeHtml(mediaUrl(data.cover_url))}" alt="">`
        : `<div class="artist-ph">${escapeHtml((artistName || '?').slice(0, 1))}</div>`}
      <div class="artist-hero-main">
        <h2>${escapeHtml(artistName)}</h2>
        <div class="brief">${escapeHtml(data.brief || '暂无简介，先听听热门歌曲吧。')}</div>
        <button class="pill-btn ${followed ? '' : 'solid'}" data-action="toggle-follow" data-artist="${escapeHtml(artistName)}">
          ${followed ? '取消关注' : '关注歌手'}
        </button>
      </div>
    </section>
    <div class="section-title"><h3>热门歌曲</h3><span class="link">${(data.items || []).length} 首 · 在线来源</span></div>
    ${songListHtml(data.items || [], { group: 'artist' })}
  `);
}

async function toggleFollow(artist) {
  if (!artist) return;
  const followed = state.follows.has(artist);
  try {
    if (followed) {
      await api(`/api/me/follows/${encodeURIComponent(artist)}`, { method: 'DELETE' });
      state.follows.delete(artist);
    } else {
      await api('/api/me/follows', { method: 'POST', body: { artist } });
      state.follows.add(artist);
    }
    toast(followed ? `已取消关注 ${artist}` : `已关注 ${artist}`);
    if (state.view === 'profile') await renderProfile();
    else if (state.view === 'artist') await renderArtist(state.options.name, Number(state.options.id || 0));
    else updateFollowButtons();
  } catch (e) {
    toast(e.message);
  }
}

function updateFollowButtons() {
  $$('[data-action="toggle-follow"]').forEach((btn) => {
    const followed = state.follows.has(btn.dataset.artist);
    btn.textContent = followed ? '取消关注' : '关注歌手';
    btn.classList.toggle('solid', !followed);
  });
}

/* ---------------- MV 放映厅 ---------------- */
async function renderMv(query) {
  const keyword = query || '周杰伦';
  setContent(`
    <div class="section-title"><h3>MV 放映厅</h3><span class="link">MV 来自在线曲库</span></div>
    <form id="mv-form" class="inline-form">
      <input id="mv-query" value="${escapeHtml(keyword)}" placeholder="输入 MV 名称或歌手">
      <button class="primary-btn compact" type="submit">搜索</button>
    </form>
    <div class="chips">
      ${['周杰伦', '林俊杰', '陈奕迅', 'Taylor Swift', 'Adele']
        .map((word) => `<button class="chip" data-mv-keyword="${escapeHtml(word)}">${escapeHtml(word)}</button>`)
        .join('')}
    </div>
    <div id="mv-results" class="mv-grid"><div class="empty">加载中…</div></div>
  `);
  $('#mv-form').addEventListener('submit', (event) => {
    event.preventDefault();
    const q = $('#mv-query').value.trim();
    if (!q) return toast('请输入关键词');
    loadMvResults(q);
  });
  await loadMvResults(keyword);
}

async function loadMvResults(query) {
  const input = $('#mv-query');
  if (input) input.value = query;
  const box = $('#mv-results');
  if (!box) return;
  box.innerHTML = '<div class="empty">正在搜索 MV…</div>';
  try {
    const data = await api(`/api/online/mv/search?q=${encodeURIComponent(query)}&limit=20`);
    state.mvItems = data.items || [];
    if (!state.mvItems.length) {
      box.innerHTML = '<div class="empty">没有找到相关 MV</div>';
      return;
    }
    box.innerHTML = state.mvItems
      .map(
        (mv) => `<button class="mv-card" data-mv-id="${mv.id}">
          <span class="mv-cover">
            <img src="${escapeHtml(mv.cover_url ? mediaUrl(mv.cover_url) : FALLBACK_COVER)}" alt="" loading="lazy">
            <span class="mv-play">▶</span>
          </span>
          <span class="mv-name">${escapeHtml(mv.name)}</span>
          <span class="mv-sub">${escapeHtml(mv.artist)} · ${formatCount(mv.play_count)} 播放</span>
        </button>`
      )
      .join('');
  } catch (e) {
    box.innerHTML = `<div class="empty">MV 搜索失败：${escapeHtml(e.message)}</div>`;
  }
}

async function openMv(id) {
  try {
    const data = await api(`/api/online/mv/${id}`);
    audio.pause();
    $('#mv-title').textContent = data.title || 'MV';
    $('#mv-layer').classList.remove('hidden');
    mvVideo.src = mediaUrl(data.url);
    mvVideo.currentTime = 0;
    mvVideo.play().catch(() => toast('MV 播放失败，请手动点击播放'));
  } catch (e) {
    toast(e.message);
  }
}

function closeMv() {
  if ($('#mv-layer').classList.contains('hidden')) return;
  $('#mv-layer').classList.add('hidden');
  mvVideo.pause();
  mvVideo.removeAttribute('src');
  mvVideo.load();
  $('#mv-progress').value = '0';
  $('#mv-current').textContent = '0:00';
  $('#mv-total').textContent = '0:00';
}

function toggleMvFullscreen() {
  const box = $('.mv-box');
  if (document.fullscreenElement) {
    document.exitFullscreen();
    return;
  }
  if (box && box.requestFullscreen) box.requestFullscreen().catch(() => toast('当前环境不支持全屏'));
  else toast('当前环境不支持全屏');
}

/* ---------------- 收藏 / 最近 ---------------- */
async function renderFavorites() {
  const data = await api('/api/favorites');
  state.favorites = new Set(data.items.map((song) => song.id));
  setContent(`
    <div class="section-title"><h3>我的收藏</h3><span class="link">${data.items.length} 首</span></div>
    ${songListHtml(data.items, { group: 'favorites' })}
  `);
}

async function renderRecents() {
  const data = await api('/api/recents?limit=50');
  setContent(`
    <div class="section-title"><h3>最近播放</h3><span class="link">${data.items.length} 首</span></div>
    ${songListHtml(data.items, { group: 'recents' })}
  `);
}

/* ---------------- 本地导入 ---------------- */
async function renderImport() {
  const data = await api('/api/import/songs');
  const count = data.items.length;
  setContent(`
    <div class="section-title"><h3>本地导入</h3><span class="link">${count} 首</span></div>
    <div id="import-zone" class="import-zone">
      <span class="import-plus">+</span>
      <div class="import-title">拖入音乐文件，或点击选择</div>
      <div class="import-sub">支持 MP3 / FLAC / WAV / M4A / AAC / OGG，单文件不超过 120MB</div>
      <input id="import-input" type="file" accept="audio/*,.flac,.m4a,.opus" multiple hidden>
    </div>
    <div class="section-title"><h3>已导入</h3><span class="link">${count} 首</span></div>
    ${
      count
        ? songListHtml(data.items, { group: 'imported', removable: true })
        : '<div class="empty">还没有导入歌曲，上传你自己拥有的音频文件即可在 app 内播放</div>'
    }
  `);
  bindImportZone();
}

function bindImportZone() {
  const zone = $('#import-zone');
  const input = $('#import-input');
  if (!zone || !input) return;
  zone.addEventListener('click', (event) => {
    if (event.target === input) return;
    input.click();
  });
  input.addEventListener('change', () => {
    uploadImportFiles(input.files);
    input.value = '';
  });
  ['dragenter', 'dragover'].forEach((name) =>
    zone.addEventListener(name, (event) => {
      event.preventDefault();
      zone.classList.add('drag');
    })
  );
  zone.addEventListener('dragleave', () => zone.classList.remove('drag'));
  zone.addEventListener('drop', (event) => {
    event.preventDefault();
    zone.classList.remove('drag');
    uploadImportFiles(event.dataTransfer.files);
  });
}

async function uploadImportFiles(fileList) {
  const files = Array.from(fileList || []);
  if (!files.length) return;
  const form = new FormData();
  files.forEach((file) => form.append('files', file));
  toast(`正在导入 ${files.length} 个文件…`);
  try {
    const result = await api('/api/import/songs', { method: 'POST', form });
    const added = result.added.length;
    const skipped = result.skipped.length;
    toast(
      added
        ? `成功导入 ${added} 首${skipped ? `，跳过 ${skipped} 个` : ''}`
        : result.skipped[0]?.reason || '没有可导入的文件'
    );
    await navigate('import');
  } catch (error) {
    toast(`导入失败：${error.message}`);
  }
}

async function deleteImportedSong(song) {
  if (!window.confirm(`确定删除《${song.title}》吗？音频文件也会一并删除。`)) return;
  try {
    await api(`/api/import/songs/${song.id}`, { method: 'DELETE' });
    toast('已删除');
    navigate('import');
  } catch (error) {
    toast(error.message);
  }
}

/* ---------------- 个人中心 ---------------- */
async function renderProfile() {
  const [profile, ranking, follows] = await Promise.all([
    api('/api/me/profile'),
    api('/api/me/ranking?limit=20').catch(() => ({ total_plays: 0, items: [] })),
    api('/api/me/follows').catch(() => ({ items: [] })),
  ]);
  state.user = profile;
  state.avatarDraft = profile.avatar || '';
  state.follows = new Set((follows.items || []).map((item) => item.artist));
  refreshUserChip();

  const stats = profile.stats || {};
  const checkin = profile.checkin || {};
  const statItems = [
    [stats.favorites, '收藏歌曲'],
    [stats.recents, '听过'],
    [stats.playlists, '自建歌单'],
    [stats.followed_artists, '关注歌手'],
    [stats.listen_days, '听歌天数'],
    [stats.plays, '听歌次数'],
    [stats.listen_minutes, '听歌分钟'],
  ];
  const dayNames = ['日', '一', '二', '三', '四', '五', '六'];
  const daysHtml = (checkin.days || [])
    .map((item) => {
      const date = new Date(`${item.date}T00:00:00`);
      const label = item.today ? '今天' : `周${dayNames[date.getDay()]}`;
      return `<div class="checkin-day ${item.checked ? 'checked' : ''} ${item.today ? 'today' : ''}">
        <span>${label}</span>
        <span class="dot">${item.checked ? '✓' : '·'}</span>
        <span class="dnum">${date.getMonth() + 1}/${date.getDate()}</span>
      </div>`;
    })
    .join('');

  const avatarHtml = profile.avatar
    ? `<img src="${escapeHtml(profile.avatar)}" alt="">`
    : escapeHtml((profile.nickname || 'M').slice(0, 1));

  const followsHtml = (follows.items || []).length
    ? `<div class="follow-list">${follows.items
        .map(
          (item) => `<div class="follow-row">
            <button class="follow-name" data-artist-name="${escapeHtml(item.artist)}" data-artist-id="0">${escapeHtml(
            item.artist
          )}</button>
            <span class="muted tiny">关注于 ${escapeHtml((item.created_at || '').slice(0, 10))}</span>
            <button class="ghost-btn small" data-action="unfollow" data-artist="${escapeHtml(item.artist)}">取消关注</button>
          </div>`
        )
        .join('')}</div>`
    : '<div class="empty" style="padding:20px 0">还没有关注歌手，点击右侧 + 添加</div>';

  setContent(`
    <section class="profile-hero">
      <span class="avatar avatar-lg" data-action="pick-avatar" title="点击更换头像">${avatarHtml}</span>
      <div class="who">
        <div class="nick">${escapeHtml(profile.nickname)}</div>
        <div class="sig">${escapeHtml(profile.signature || '这个人很懒，还没有写签名')}</div>
        <div class="meta">账号 ${escapeHtml(profile.account)} · 注册于 ${escapeHtml(profile.created_at)}</div>
      </div>
      <div class="coin-box">
        <div class="coins">${profile.coins ?? 0}</div>
        <div class="lbl">蘑菇币</div>
      </div>
    </section>

    <form id="profile-form" class="profile-form card">
      <div class="avatar-edit">
        <span id="pf-avatar-preview" class="avatar avatar-lg" data-action="pick-avatar" title="点击更换头像">${avatarHtml}</span>
        <div>
          <button type="button" class="ghost-btn small" data-action="pick-avatar">更换头像</button>
        </div>
        <input id="avatar-file" class="hidden-input" type="file" accept="image/*">
      </div>
      <div class="form-grid">
        <label>昵称<input id="pf-nickname" maxlength="24" value="${escapeHtml(profile.nickname || '')}" required></label>
        <label>签名<input id="pf-signature" maxlength="80" value="${escapeHtml(profile.signature || '')}" placeholder="写点什么"></label>
        <label>城市<input id="pf-city" maxlength="24" value="${escapeHtml(profile.city || '')}" placeholder="所在城市"></label>
        <label>生日<input id="pf-birthday" type="date" value="${escapeHtml(profile.birthday || '')}"></label>
      </div>
      <div class="modal-actions" style="justify-content:flex-start">
        <button class="primary-btn compact" type="submit">保存资料</button>
      </div>
    </form>

    <section class="checkin-card card">
      <div class="checkin-head">
        <span>连续签到 <b>${checkin.streak ?? 0}</b> 天</span>
        <span>蘑菇币 <b>${profile.coins ?? 0}</b></span>
        <span>签到奖励 +${checkin.reward ?? 20} / 补签 -${checkin.makeup_cost ?? 50}</span>
      </div>
      <div class="checkin-days">${daysHtml}</div>
      <div class="checkin-actions">
        <button class="pill-btn solid" data-action="checkin" ${checkin.checked_today ? 'disabled' : ''}>
          ${checkin.checked_today ? '今日已签到' : `签到 +${checkin.reward ?? 20}`}
        </button>
        <button class="pill-btn" data-action="makeup"
          ${!checkin.makeup_available || (profile.coins ?? 0) < (checkin.makeup_cost ?? 50) ? 'disabled' : ''}>
          补签 -${checkin.makeup_cost ?? 50}
        </button>
      </div>
    </section>

    <div class="profile-sec">
      <h3>听歌统计</h3>
      <div class="profile-grid">
        ${statItems
          .map(([num, label]) => `<div class="stat-card"><div class="num">${num ?? 0}</div><div class="lbl">${label}</div></div>`)
          .join('')}
      </div>
    </div>

    <div class="profile-sec">
      <div class="section-title"><h3>听歌排行 Top20</h3><span class="link">共播放 ${ranking.total_plays || 0} 次</span></div>
      ${ranking.items && ranking.items.length
        ? songListHtml(ranking.items, { group: 'ranking', showPlays: true })
        : '<div class="empty">还没有播放记录</div>'}
    </div>

    <div class="profile-sec">
      <div class="follow-sec-head">
        <h3>关注的歌手</h3>
        <button class="add-btn" type="button" data-action="add-follow" title="添加关注歌手">+</button>
      </div>
      ${followsHtml}
    </div>

    <div style="margin-top:26px">
      <button class="ghost-btn danger" data-action="logout">退出登录</button>
    </div>
  `);

  bindProfileEvents();
}

function bindProfileEvents() {
  $('#avatar-file').addEventListener('change', (event) => {
    const file = event.target.files && event.target.files[0];
    if (!file) return;
    if (!file.type.startsWith('image/')) {
      toast('请选择图片文件');
      event.target.value = '';
      return;
    }
    if (file.size > 1.5 * 1024 * 1024) {
      toast('头像图片不能超过 1.5MB');
      event.target.value = '';
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      const dataUrl = String(reader.result || '');
      if (dataUrl.length > 1900000) {
        toast('头像图片过大，请选择小于 1.5MB 的图片');
        return;
      }
      state.avatarDraft = dataUrl;
      const preview = $('#pf-avatar-preview');
      if (preview) preview.innerHTML = `<img src="${state.avatarDraft}" alt="">`;
      toast('头像已选择，保存后生效');
    };
    reader.onerror = () => toast('图片读取失败，请重试');
    reader.readAsDataURL(file);
  });

  $('#profile-form').addEventListener('submit', async (event) => {
    event.preventDefault();
    const nickname = $('#pf-nickname').value.trim();
    if (!nickname) return toast('昵称不能为空');
    const payload = {
      nickname,
      signature: $('#pf-signature').value.trim(),
      city: $('#pf-city').value.trim(),
      birthday: $('#pf-birthday').value,
      avatar: state.avatarDraft || '',
    };
    try {
      const updated = await api('/api/me/profile', { method: 'PUT', body: payload });
      state.user = updated;
      refreshUserChip();
      toast('资料已保存');
      await renderProfile();
    } catch (e) {
      toast(e.message);
    }
  });
}

async function doCheckin() {
  try {
    const res = await api('/api/me/checkin', { method: 'POST' });
    if (res.already) toast('今天已经签到啦');
    else toast(`签到成功，+${res.reward ?? 20} 蘑菇币`);
    await renderProfile();
  } catch (e) {
    toast(e.message);
  }
}

async function doMakeup() {
  try {
    const res = await api('/api/me/checkin/makeup', { method: 'POST' });
    toast(`补签成功，-${res.cost ?? 50} 蘑菇币`);
    await renderProfile();
  } catch (e) {
    toast(e.message);
  }
}

async function unfollow(artist) {
  try {
    await api(`/api/me/follows/${encodeURIComponent(artist)}`, { method: 'DELETE' });
    state.follows.delete(artist);
    toast('已取消关注');
    if (state.view === 'profile') await renderProfile();
    else if (state.view === 'artist') await renderArtist(state.options.name, Number(state.options.id || 0));
    else updateFollowButtons();
  } catch (e) {
    toast(e.message);
  }
}

async function openFollowPicker() {
  const root = openModal(
    `
    <h4>添加关注歌手</h4>
    <div class="follow-picker">
      <input id="follow-manual" placeholder="输入歌手名，回车直接关注" maxlength="40">
      <button id="follow-manual-btn" class="primary-btn compact" type="button">关注</button>
    </div>
    <div id="follow-picker-list" class="follow-picker-list"><div class="empty">正在加载热门歌手…</div></div>
    <div class="modal-actions"><button class="ghost-btn" data-close type="button">关闭</button></div>`,
    { wide: true }
  );
  const list = $('#follow-picker-list', root);
  let artists = [];
  const rerender = () => {
    list.innerHTML =
      artists
        .map((item) => {
          const followed = state.follows.has(item.name);
          return `<div class="follow-pick-row">
            ${item.cover_url
              ? `<img src="${escapeHtml(mediaUrl(item.cover_url))}" alt="">`
              : `<span class="avatar">${escapeHtml((item.name || '?').slice(0, 1))}</span>`}
            <span class="fp-name">${escapeHtml(item.name)}</span>
            <button class="pill-btn ${followed ? '' : 'solid'} compact" type="button"
              data-follow-pick="${escapeHtml(item.name)}">${followed ? '已关注' : '关注'}</button>
          </div>`;
        })
        .join('') || '<div class="empty">没有找到歌手</div>';
  };
  try {
    const data = await api('/api/online/artists?limit=30');
    artists = data.items || [];
  } catch {
    artists = [];
  }
  try {
    const overview = await api('/api/search/overview');
    (overview.hot_artists || []).forEach((item) => {
      if (!artists.some((artist) => artist.name === item.name)) artists.push(item);
    });
  } catch {
    /* 在线歌手加载失败时使用本地热门歌手 */
  }
  rerender();
  list.addEventListener('click', async (event) => {
    const btn = event.target.closest('[data-follow-pick]');
    if (!btn) return;
    const name = btn.dataset.followPick;
    const followed = state.follows.has(name);
    try {
      if (followed) {
        await api(`/api/me/follows/${encodeURIComponent(name)}`, { method: 'DELETE' });
        state.follows.delete(name);
      } else {
        await api('/api/me/follows', { method: 'POST', body: { artist: name } });
        state.follows.add(name);
      }
      toast(followed ? `已取消关注 ${name}` : `已关注 ${name}`);
      rerender();
      if (state.view === 'profile') await renderProfile();
    } catch (e) {
      toast(e.message);
    }
  });
  const followManual = async () => {
    const name = $('#follow-manual', root).value.trim();
    if (!name) return toast('请输入歌手名');
    if (!state.follows.has(name)) {
      try {
        await api('/api/me/follows', { method: 'POST', body: { artist: name } });
        state.follows.add(name);
        toast(`已关注 ${name}`);
      } catch (e) {
        toast(e.message);
        return;
      }
    } else {
      toast('已经关注过该歌手');
    }
    if (!artists.some((artist) => artist.name === name)) artists.unshift({ name });
    $('#follow-manual', root).value = '';
    rerender();
    if (state.view === 'profile') await renderProfile();
  };
  $('#follow-manual-btn', root).addEventListener('click', followManual);
  $('#follow-manual', root).addEventListener('keydown', (event) => {
    if (event.key === 'Enter') {
      event.preventDefault();
      followManual();
    }
  });
  $('[data-close]', root).addEventListener('click', closeModal);
}

/* ---------------- 歌单 ---------------- */
async function renderPlaylist(id) {  const data = await api(`/api/playlists/${id}`);
  state.playlistId = id;
  setContent(`
    <div class="section-title"><h3>${escapeHtml(data.name)}</h3><span class="link">${data.items.length} 首</span></div>
    <div class="list-toolbar">
      <button class="ghost-btn" data-action="playlist-add">添加歌曲</button>
      <button class="ghost-btn" data-action="playlist-sync">同步收藏</button>
      <button class="ghost-btn" data-action="playlist-rename">重命名</button>
      <button class="ghost-btn danger" data-action="playlist-delete">删除歌单</button>
    </div>
    ${songListHtml(data.items, { group: 'playlist', playlistId: id })}
  `);
}

async function loadPlaylists() {
  const data = await api('/api/playlists').catch(() => ({ items: [] }));
  state.playlists = data.items;
  $('#playlist-list').innerHTML = data.items.length
    ? data.items
        .map(
          (pl) => `<div class="playlist-item" data-playlist-id="${pl.id}" data-name="${escapeHtml(pl.name)}">
            <button class="pl-open" data-pl-open="${pl.id}">${escapeHtml(pl.name)}</button>
            <span class="count">${pl.count}</span>
            <span class="pl-tools">
              <button data-pl-rename title="重命名">✎</button>
              <button data-pl-delete title="删除">×</button>
            </span>
          </div>`
        )
        .join('')
    : '<div class="muted" style="padding:6px 10px;font-size:12px">还没有歌单</div>';
}

function onPlaylistClick(event) {
  const item = event.target.closest('[data-playlist-id]');
  if (!item) return;
  const id = Number(item.dataset.playlistId);
  if (event.target.closest('[data-pl-rename]')) {
    renamePlaylistFlow(id, item.dataset.name);
    return;
  }
  if (event.target.closest('[data-pl-delete]')) {
    deletePlaylistFlow(id);
    return;
  }
  navigate('playlist', { id });
}

function openModal(html, { wide = false } = {}) {
  const root = $('#modal-root');
  root.innerHTML = `<div class="modal-mask"><div class="modal ${wide ? 'modal-wide' : ''}">${html}</div></div>`;
  const mask = $('.modal-mask', root);
  mask.addEventListener('click', (event) => {
    if (event.target === mask) closeModal();
  });
  return root;
}

function closeModal() {
  $('#modal-root').innerHTML = '';
}

async function createPlaylistFlow() {
  const root = openModal(`
    <h4>新建歌单</h4>
    <input id="playlist-name" placeholder="歌单名称" maxlength="40">
    <div class="modal-actions">
      <button class="ghost-btn" data-close>取消</button>
      <button class="primary-btn compact" id="playlist-create">创建</button>
    </div>`);
  $('[data-close]', root).addEventListener('click', closeModal);
  $('#playlist-create', root).addEventListener('click', async () => {
    const name = $('#playlist-name', root).value.trim();
    if (!name) return toast('请输入歌单名称');
    try {
      await api('/api/playlists', { method: 'POST', body: { name } });
      closeModal();
      await loadPlaylists();
      toast('歌单已创建');
    } catch (e) {
      toast(e.message);
    }
  });
}

function renamePlaylistFlow(id, currentName) {
  const root = openModal(`
    <h4>重命名歌单</h4>
    <input id="playlist-rename" maxlength="40" value="${escapeHtml(currentName || '')}">
    <div class="modal-actions">
      <button class="ghost-btn" data-close>取消</button>
      <button class="primary-btn compact" id="playlist-rename-save">保存</button>
    </div>`);
  $('[data-close]', root).addEventListener('click', closeModal);
  $('#playlist-rename-save', root).addEventListener('click', async () => {
    const name = $('#playlist-rename', root).value.trim();
    if (!name) return toast('请输入歌单名称');
    try {
      await api(`/api/playlists/${id}`, { method: 'PUT', body: { name } });
      closeModal();
      await loadPlaylists();
      if (state.view === 'playlist' && state.playlistId === id) await renderPlaylist(id);
      toast('歌单已重命名');
    } catch (e) {
      toast(e.message);
    }
  });
}

async function deletePlaylistFlow(id) {
  if (!window.confirm('确定删除该歌单？此操作不可恢复。')) return;
  try {
    await api(`/api/playlists/${id}`, { method: 'DELETE' });
    await loadPlaylists();
    toast('歌单已删除');
    if (state.view === 'playlist' && state.playlistId === id) await navigate('home');
  } catch (e) {
    toast(e.message);
  }
}

async function addToPlaylistFlow(song) {
  if (!song) return toast('还没有播放歌曲');
  await loadPlaylists();
  const list = state.playlists.length
    ? state.playlists
        .map((pl) => `<button class="modal-item" data-pl="${pl.id}">${escapeHtml(pl.name)} · ${pl.count} 首</button>`)
        .join('')
    : '<div class="muted" style="font-size:12px;padding:6px">还没有歌单，先新建一个</div>';
  const root = openModal(`
    <h4>将「${escapeHtml(song.title)}」加入歌单</h4>
    <div class="modal-list">${list}</div>
    <input id="new-playlist-inline" placeholder="新建歌单并添加" maxlength="40">
    <div class="modal-actions">
      <button class="ghost-btn" data-close>关闭</button>
      <button class="primary-btn compact" id="new-add">新建并添加</button>
    </div>`);
  $('[data-close]', root).addEventListener('click', closeModal);
  $$('[data-pl]', root).forEach((btn) =>
    btn.addEventListener('click', async () => {
      try {
        if (isLocalSong(song)) {
          await api(`/api/playlists/${btn.dataset.pl}/songs`, {
            method: 'POST',
            body: { song_id: song.id },
          });
        } else {
          await api(`/api/playlists/${btn.dataset.pl}/online-songs`, {
            method: 'POST',
            body: { song },
          });
        }
        closeModal();
        await loadPlaylists();
        toast('已加入歌单');
      } catch (e) {
        toast(e.message);
      }
    })
  );
  $('#new-add', root).addEventListener('click', async () => {
    const name = $('#new-playlist-inline', root).value.trim();
    if (!name) return toast('请输入歌单名称');
    try {
      const created = await api('/api/playlists', { method: 'POST', body: { name } });
      if (isLocalSong(song)) {
        await api(`/api/playlists/${created.id}/songs`, { method: 'POST', body: { song_id: song.id } });
      } else {
        await api(`/api/playlists/${created.id}/online-songs`, { method: 'POST', body: { song } });
      }
      closeModal();
      await loadPlaylists();
      toast('已新建歌单并添加');
    } catch (e) {
      toast(e.message);
    }
  });
}

function openAddSongsModal(playlistId) {
  const root = openModal(
    `
    <h4>添加歌曲到歌单</h4>
    <div class="search-box pick-search">
      <button class="search-go" type="button" id="pick-search-go" title="搜索" aria-label="搜索"></button>
      <input id="pick-search" placeholder="搜索本地与在线曲库：歌名 / 歌手 / 专辑" autocomplete="off">
    </div>
    <div id="pick-list" class="modal-list pick-list"><div class="empty">加载中…</div></div>
    <div class="modal-actions">
      <span class="muted" id="pick-count">已选 0 首</span>
      <button class="ghost-btn" data-close>取消</button>
      <button class="primary-btn compact" id="pick-add">添加</button>
    </div>`,
    { wide: true }
  );
  $('#pick-search-go', root).innerHTML = $('#search-submit').innerHTML;
  const selected = new Map();
  const pool = new Map();
  let timer = null;
  const listBox = $('#pick-list', root);
  const pickKey = (song) => (isLocalSong(song) ? `local:${song.id}` : songKey(song));

  const pickRow = (song) => {
    const key = pickKey(song);
    pool.set(key, song);
    return `<label class="pick-item">
      <input type="checkbox" value="${key}" ${selected.has(key) ? 'checked' : ''}>
      <img src="${coverSrc(song)}" alt="">
      <span class="pick-meta">
        <span class="t">${escapeHtml(song.title)}</span>
        <span class="s">${escapeHtml([song.artist, song.album].filter(Boolean).join(' · '))}</span>
      </span>
    </label>`;
  };

  async function load(keyword = '') {
    try {
      const [local, online] = await Promise.all([
        api(`/api/songs?q=${encodeURIComponent(keyword)}&limit=30`, { auth: false }),
        keyword
          ? api(`/api/online/search?q=${encodeURIComponent(keyword)}&limit=20`, { auth: false }).catch(
              () => ({ items: [] })
            )
          : Promise.resolve({ items: [] }),
      ]);
      const localItems = local.items || [];
      const onlineItems = keyword ? online.items || [] : [];
      pool.clear();
      if (!localItems.length && !onlineItems.length) {
        listBox.innerHTML = '<div class="empty">没有找到歌曲</div>';
        return;
      }
      listBox.innerHTML = `
        ${localItems.length ? `<div class="pick-group">本地曲库</div>${localItems.map(pickRow).join('')}` : ''}
        ${onlineItems.length ? `<div class="pick-group">在线曲库</div>${onlineItems.map(pickRow).join('')}` : ''}`;
    } catch (e) {
      listBox.innerHTML = `<div class="empty">${escapeHtml(e.message)}</div>`;
    }
  }

  listBox.addEventListener('change', (event) => {
    const cb = event.target.closest('input[type="checkbox"]');
    if (!cb) return;
    const key = cb.value;
    if (cb.checked) {
      const song = pool.get(key);
      if (song) selected.set(key, song);
    } else {
      selected.delete(key);
    }
    $('#pick-count', root).textContent = `已选 ${selected.size} 首`;
  });
  const search = () => {
    const keyword = $('#pick-search', root).value.trim();
    load(keyword);
  };
  $('#pick-search-go', root).addEventListener('click', search);
  $('#pick-search', root).addEventListener('keydown', (event) => {
    if (event.key === 'Enter') {
      event.preventDefault();
      search();
    }
  });
  $('#pick-search', root).addEventListener('input', (event) => {
    clearTimeout(timer);
    const keyword = event.target.value.trim();
    timer = setTimeout(() => load(keyword), 320);
  });
  $('[data-close]', root).addEventListener('click', closeModal);
  $('#pick-add', root).addEventListener('click', async () => {
    if (!selected.size) return toast('请先选择歌曲');
    const songs = [...selected.values()];
    const localIds = songs.filter(isLocalSong).map((song) => song.id);
    const onlineSongs = songs.filter((song) => !isLocalSong(song));
    try {
      let added = 0;
      if (localIds.length) {
        const res = await api(`/api/playlists/${playlistId}/songs/batch`, {
          method: 'POST',
          body: { song_ids: localIds },
        });
        added += res.added ?? localIds.length;
      }
      for (const song of onlineSongs) {
        await api(`/api/playlists/${playlistId}/online-songs`, {
          method: 'POST',
          body: { song },
        });
        added += 1;
      }
      closeModal();
      await loadPlaylists();
      await renderPlaylist(playlistId);
      toast(`已添加 ${added} 首`);
    } catch (e) {
      toast(e.message);
    }
  });
  load('');
}

function openComments() {
  const song = state.song;
  if (!song) return toast('还没有播放歌曲');
  if (!state.user) return toast('请先登录再评论');
  const key = songKey(song);
  const root = openModal(
    `
    <div class="cmt-head">
      <h4>评论 · ${escapeHtml(song.title || '未知歌曲')}</h4>
      <button class="icon-btn" type="button" data-close title="关闭">✕</button>
    </div>
    <div id="cmt-list" class="cmt-list"><div class="empty">加载中…</div></div>
    <div class="cmt-editor">
      <div class="cmt-tools">
        <button class="cmt-tool" id="cmt-emoji-btn" type="button">😊 表情</button>
        <button class="cmt-tool" id="cmt-image-btn" type="button">🖼 图片</button>
        <input id="cmt-file" type="file" accept="image/png,image/jpeg,image/gif,image/webp" hidden>
        <span class="muted" id="cmt-upload">支持 PNG/JPG/GIF，最大 2MB</span>
      </div>
      <div id="cmt-emoji" class="cmt-emoji hidden"></div>
      <div id="cmt-preview" class="cmt-preview hidden">
        <img id="cmt-preview-img" alt="评论配图">
        <button type="button" id="cmt-preview-del" title="移除图片">×</button>
      </div>
      <textarea id="cmt-input" maxlength="500" placeholder="写下你的评论…"></textarea>
      <div class="cmt-editor-row">
        <span class="muted" id="cmt-hint">0 / 500</span>
        <div class="cmt-editor-btns">
          <button class="ghost-btn" id="cmt-cancel" type="button" hidden>取消编辑</button>
          <button class="ghost-btn" id="cmt-draft" type="button">存草稿</button>
          <button class="primary-btn compact" id="cmt-publish" type="button">发表</button>
        </div>
      </div>
    </div>`,
    { wide: true }
  );
  const listBox = $('#cmt-list', root);
  const input = $('#cmt-input', root);
  const hint = $('#cmt-hint', root);
  const publishBtn = $('#cmt-publish', root);
  const cancelBtn = $('#cmt-cancel', root);
  const items = new Map();
  let editingId = 0;
  let pendingImage = '';
  const emojiBox = $('#cmt-emoji', root);
  const preview = $('#cmt-preview', root);
  const previewImg = $('#cmt-preview-img', root);
  const fileInput = $('#cmt-file', root);
  const uploadState = $('#cmt-upload', root);

  const setPreview = (url) => {
    pendingImage = url || '';
    preview.classList.toggle('hidden', !pendingImage);
    if (pendingImage) previewImg.src = pendingImage;
  };

  const EMOJIS = [
    '😀','😄','😁','😊','🥰','😍','😘','😎','🤔','😴',
    '😭','😅','😂','🤣','😇','🙃','😜','🤩','🥳','😤',
    '😡','🥺','👍','👏','🙏','💪','🎵','🎶','🎧','🌙',
    '🍄','✨','❤️','💜','🔥','🎉',
  ];
  emojiBox.innerHTML = EMOJIS.map(
    (emoji) => `<button class="emoji-btn" type="button">${emoji}</button>`
  ).join('');

  const resetEditor = () => {
    editingId = 0;
    input.value = '';
    hint.textContent = '0 / 500';
    publishBtn.textContent = '发表';
    cancelBtn.hidden = true;
    setPreview('');
    uploadState.textContent = '支持 PNG/JPG/GIF，最大 2MB';
  };

  const renderList = (data) => {
    items.clear();
    const list = data.items || [];
    if (!list.length) {
      listBox.innerHTML = '<div class="empty">还没有评论，来写第一条吧</div>';
      return;
    }
    list.forEach((item) => items.set(item.id, item));
    listBox.innerHTML = list
      .map(
        (item) => `<div class="cmt-item ${item.published ? '' : 'is-draft'}">
          <div class="cmt-top">
            <span class="cmt-author">${escapeHtml(item.author)}</span>
            ${item.published ? '' : '<span class="cmt-badge">未发布</span>'}
            <span class="cmt-time">${escapeHtml(item.updated_at)}</span>
          </div>
          <div class="cmt-text">${escapeHtml(item.content)}</div>
          ${
            item.image_url
              ? `<a class="cmt-img-link" href="${item.image_url}" target="_blank" rel="noopener"><img class="cmt-img" src="${item.image_url}" alt="评论图片" loading="lazy"></a>`
              : ''
          }
          ${
            item.mine
              ? `<div class="cmt-ops">
                  <button class="cmt-op" type="button" data-act="edit" data-id="${item.id}">编辑</button>
                  <button class="cmt-op" type="button" data-act="toggle" data-id="${item.id}">${
                    item.published ? '撤回' : '发布'
                  }</button>
                  <button class="cmt-op danger" type="button" data-act="delete" data-id="${item.id}">删除</button>
                </div>`
              : ''
          }
        </div>`
      )
      .join('');
  };

  const reload = async () => {
    try {
      const data = await api(`/api/comments?song_key=${encodeURIComponent(key)}`);
      renderList(data);
    } catch (e) {
      listBox.innerHTML = `<div class="empty">${escapeHtml(e.message)}</div>`;
    }
  };

  const save = async (published) => {
    const content = input.value.trim();
    if (!content && !pendingImage) return toast('写点文字或添加图片吧');
    try {
      if (editingId) {
        await api(`/api/comments/${editingId}`, {
          method: 'PATCH',
          body: { content, image_url: pendingImage, published },
        });
        toast(published ? '已更新并发布' : '已保存为草稿');
      } else {
        await api('/api/comments', {
          method: 'POST',
          body: { song_key: key, content, image_url: pendingImage, published },
        });
        toast(published ? '发表成功' : '已保存为草稿');
      }
      resetEditor();
      await reload();
    } catch (e) {
      toast(e.message);
    }
  };

  listBox.addEventListener('click', async (event) => {
    const btn = event.target.closest('.cmt-op');
    if (!btn) return;
    const id = Number(btn.dataset.id);
    const item = items.get(id);
    if (!item) return;
    const act = btn.dataset.act;
    if (act === 'edit') {
      editingId = id;
      input.value = item.content;
      hint.textContent = `${item.content.length} / 500`;
      publishBtn.textContent = '保存修改';
      cancelBtn.hidden = false;
      setPreview(item.image_url || '');
      emojiBox.classList.add('hidden');
      input.focus();
      return;
    }
    try {
      if (act === 'toggle') {
        await api(`/api/comments/${id}`, {
          method: 'PATCH',
          body: { published: !item.published },
        });
        toast(item.published ? '已撤回为草稿' : '已发布');
      } else if (act === 'delete') {
        if (!window.confirm('确定删除这条评论吗？')) return;
        await api(`/api/comments/${id}`, { method: 'DELETE' });
        toast('已删除');
      }
      if (editingId === id) resetEditor();
      await reload();
    } catch (e) {
      toast(e.message);
    }
  });

  input.addEventListener('input', () => {
    hint.textContent = `${input.value.length} / 500`;
  });
  publishBtn.addEventListener('click', () => save(true));
  $('#cmt-draft', root).addEventListener('click', () => save(false));
  $('#cmt-emoji-btn', root).addEventListener('click', () => {
    emojiBox.classList.toggle('hidden');
  });
  emojiBox.addEventListener('click', (event) => {
    const btn = event.target.closest('.emoji-btn');
    if (!btn) return;
    const emoji = btn.textContent;
    const start = input.selectionStart ?? input.value.length;
    const end = input.selectionEnd ?? start;
    input.setRangeText(emoji, start, end, 'end');
    input.dispatchEvent(new Event('input'));
    input.focus();
  });
  $('#cmt-image-btn', root).addEventListener('click', () => fileInput.click());
  $('#cmt-preview-del', root).addEventListener('click', () => setPreview(''));
  fileInput.addEventListener('change', async () => {
    const file = fileInput.files && fileInput.files[0];
    if (!file) return;
    if (file.size > 2 * 1024 * 1024) return toast('图片不能超过 2MB');
    uploadState.textContent = '上传中…';
    try {
      const form = new FormData();
      form.append('file', file);
      const token = getToken();
      const res = await fetch('/api/comments/upload', {
        method: 'POST',
        headers: token ? { Authorization: `Bearer ${token}` } : {},
        body: form,
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.detail || '上传失败');
      setPreview(data.url);
      uploadState.textContent = '图片已添加，可继续发表';
    } catch (e) {
      uploadState.textContent = '支持 PNG/JPG/GIF，最大 2MB';
      toast(e.message);
    } finally {
      fileInput.value = '';
    }
  });
  cancelBtn.addEventListener('click', resetEditor);
  $('[data-close]', root).addEventListener('click', closeModal);
  reload();
}

function openReviews() {
  const signed = !!state.user;
  const root = openModal(
    `
    <div class="cmt-head">
      <h4>软件评价</h4>
      <button class="icon-btn" type="button" data-close title="关闭">✕</button>
    </div>
    <p class="review-tip">${signed ? '写下你的使用感受，支持先存草稿再发布' : '看看大家的评价，登录后即可发表'}</p>
    <div id="rv-list" class="cmt-list"><div class="empty">加载中…</div></div>
    ${
      signed
        ? `<div class="cmt-editor">
            <textarea id="rv-input" maxlength="500" placeholder="说说你对蘑菇音乐的看法…"></textarea>
            <div class="cmt-editor-row">
              <span class="muted" id="rv-hint">0 / 500</span>
              <div class="cmt-editor-btns">
                <button class="ghost-btn" id="rv-cancel" type="button" hidden>取消编辑</button>
                <button class="ghost-btn" id="rv-draft" type="button">存草稿</button>
                <button class="primary-btn compact" id="rv-publish" type="button">发表</button>
              </div>
            </div>
          </div>`
        : `<div class="review-login-tip">
            <span>登录后可以发表、修改和删除自己的评价</span>
            <button class="ghost-btn" id="rv-login" type="button">去登录</button>
          </div>`
    }`,
    { wide: true }
  );
  const listBox = $('#rv-list', root);
  const items = new Map();
  let editingId = 0;
  let input = null;
  let hint = null;
  let publishBtn = null;
  let cancelBtn = null;

  const resetEditor = () => {
    editingId = 0;
    if (!input) return;
    input.value = '';
    hint.textContent = '0 / 500';
    publishBtn.textContent = '发表';
    cancelBtn.hidden = true;
  };

  const renderList = (data) => {
    items.clear();
    const list = data.items || [];
    if (!list.length) {
      listBox.innerHTML = '<div class="empty">还没有评价，来写第一条吧</div>';
      return;
    }
    list.forEach((item) => items.set(item.id, item));
    listBox.innerHTML = list
      .map(
        (item) => `<div class="cmt-item ${item.published ? '' : 'is-draft'}">
          <div class="cmt-top">
            <span class="cmt-author">${escapeHtml(item.author)}</span>
            ${item.published ? '' : '<span class="cmt-badge">未发布</span>'}
            <span class="cmt-time">${escapeHtml(item.updated_at)}</span>
          </div>
          <div class="cmt-text">${escapeHtml(item.content)}</div>
          ${
            item.image_url
              ? `<a class="cmt-img-link" href="${item.image_url}" target="_blank" rel="noopener"><img class="cmt-img" src="${item.image_url}" alt="评论图片" loading="lazy"></a>`
              : ''
          }
          ${
            item.mine
              ? `<div class="cmt-ops">
                  <button class="cmt-op" type="button" data-act="edit" data-id="${item.id}">编辑</button>
                  <button class="cmt-op" type="button" data-act="toggle" data-id="${item.id}">${
                    item.published ? '撤回' : '发布'
                  }</button>
                  <button class="cmt-op danger" type="button" data-act="delete" data-id="${item.id}">删除</button>
                </div>`
              : ''
          }
        </div>`
      )
      .join('');
  };

  const reload = async () => {
    try {
      const data = await api('/api/reviews');
      renderList(data);
    } catch (e) {
      listBox.innerHTML = `<div class="empty">${escapeHtml(e.message)}</div>`;
    }
  };

  if (signed) {
    input = $('#rv-input', root);
    hint = $('#rv-hint', root);
    publishBtn = $('#rv-publish', root);
    cancelBtn = $('#rv-cancel', root);

    const save = async (published) => {
      const content = input.value.trim();
      if (!content) return toast('评价内容不能为空');
      try {
        if (editingId) {
          await api(`/api/reviews/${editingId}`, {
            method: 'PATCH',
            body: { content, published },
          });
          toast(published ? '已更新并发布' : '已保存为草稿');
        } else {
          await api('/api/reviews', {
            method: 'POST',
            body: { content, published },
          });
          toast(published ? '发表成功' : '已保存为草稿');
        }
        resetEditor();
        await reload();
      } catch (e) {
        toast(e.message);
      }
    };

    input.addEventListener('input', () => {
      hint.textContent = `${input.value.length} / 500`;
    });
    publishBtn.addEventListener('click', () => save(true));
    $('#rv-draft', root).addEventListener('click', () => save(false));
    cancelBtn.addEventListener('click', resetEditor);
  } else {
    $('#rv-login', root).addEventListener('click', () => {
      closeModal();
      setTimeout(() => $('#login-account')?.focus(), 120);
    });
  }

  listBox.addEventListener('click', async (event) => {
    const btn = event.target.closest('.cmt-op');
    if (!btn) return;
    const id = Number(btn.dataset.id);
    const item = items.get(id);
    if (!item) return;
    const act = btn.dataset.act;
    if (act === 'edit') {
      editingId = id;
      input.value = item.content;
      hint.textContent = `${item.content.length} / 500`;
      publishBtn.textContent = '保存修改';
      cancelBtn.hidden = false;
      input.focus();
      return;
    }
    try {
      if (act === 'toggle') {
        await api(`/api/reviews/${id}`, {
          method: 'PATCH',
          body: { published: !item.published },
        });
        toast(item.published ? '已撤回为草稿' : '已发布');
      } else if (act === 'delete') {
        if (!window.confirm('确定删除这条评价吗？')) return;
        await api(`/api/reviews/${id}`, { method: 'DELETE' });
        toast('已删除');
      }
      if (editingId === id) resetEditor();
      await reload();
    } catch (e) {
      toast(e.message);
    }
  });

  $('[data-close]', root).addEventListener('click', closeModal);
  reload();
}

/* ---------------- 歌曲列表 ---------------- */
function songListHtml(list, opts = {}) {
  const group = opts.group || 'main';
  state.groups[group] = list;
  if (group === 'main') state.viewSongs = list;
  if (!list || !list.length) {
    return `<div class="empty">${escapeHtml(opts.empty || '这里还没有歌曲')}</div>`;
  }
  return `<div class="song-list">${list.map((song, index) => songRow(song, index, { ...opts, group })).join('')}</div>`;
}

function songRow(song, index, opts = {}) {
  const { group = 'main', playlistId = 0, rank = false, showPlays = false } = opts;
  const local = isLocalSong(song);
  const faved = isFavored(song);
  const key = songKey(song);
  const subParts = [song.artist, song.album].filter(Boolean).map((part) => escapeHtml(part));
  if (showPlays && song.plays) subParts.push(`播放 ${song.plays} 次`);

  const actions = `<button class="icon-btn ${faved ? 'on' : ''}" data-act="fav" data-index="${index}" data-group="${group}" title="收藏">${
    ICONS.heart
  }</button>
    <button class="add-btn" data-act="add" data-index="${index}" data-group="${group}" title="加入歌单">${ICONS.plus}</button>`;

  const remove = playlistId
    ? `<button class="icon-btn" data-act="remove" data-index="${index}" data-group="${group}" data-playlist="${playlistId}" title="移出歌单">${ICONS.minus}</button>`
    : opts.removable
      ? `<button class="icon-btn" data-act="delete-import" data-index="${index}" data-group="${group}" title="删除导入歌曲">${ICONS.minus}</button>`
      : '';

  const sourceBadge =
    !local && song.source === 'itunes' ? '<span class="badge">iTunes</span>' : '';
  const number = rank && song.rank ? song.rank : String(index + 1).padStart(2, '0');

  return `<div class="song-row ${key === songKey(state.song) ? 'playing' : ''}" data-key="${key}"
    data-index="${index}" data-group="${group}">
    <span class="index">${number}</span>
    <img src="${escapeHtml(coverSrc(song))}" alt="" loading="lazy">
    <div class="meta">
      <div class="t">${escapeHtml(song.title)}${sourceBadge}</div>
      <div class="a">${subParts.join(' · ')}</div>
    </div>
    <div class="row-actions">${actions}${remove}</div>
  </div>`;
}

/* ---------------- 内容交互 ---------------- */
function onContentClick(event) {
  const actionEl = event.target.closest('[data-action]');
  if (actionEl) {
    handleContentAction(actionEl);
    return;
  }

  const nav = event.target.closest('[data-view]');
  if (nav) {
    navigate(nav.dataset.view, { section: nav.dataset.section });
    return;
  }

  const tab = event.target.closest('[data-online-tab]');
  if (tab) {
    navigate('online', { tab: tab.dataset.onlineTab });
    return;
  }

  const itunesBtn = event.target.closest('[data-itunes-keyword]');
  if (itunesBtn) {
    runItunesSearch(itunesBtn.dataset.itunesKeyword);
    return;
  }

  const mvKeyword = event.target.closest('[data-mv-keyword]');
  if (mvKeyword) {
    loadMvResults(mvKeyword.dataset.mvKeyword);
    return;
  }

  const mvCard = event.target.closest('[data-mv-id]');
  if (mvCard) {
    openMv(Number(mvCard.dataset.mvId));
    return;
  }

  const artistEl = event.target.closest('[data-artist-name]');
  if (artistEl) {
    navigate('artist', { name: artistEl.dataset.artistName, id: Number(artistEl.dataset.artistId || 0) });
    return;
  }

  const delHistoryBtn = event.target.closest('[data-del-history]');
  if (delHistoryBtn) {
    deleteHistory(delHistoryBtn.dataset.delHistory);
    return;
  }

  const historyBtn = event.target.closest('[data-history]');
  if (historyBtn) {
    navigate('search', { query: historyBtn.dataset.history });
    return;
  }

  const act = event.target.closest('[data-act]');
  if (act) {
    const row = act.closest('.song-row');
    const song = songFromRow(row);
    if (!song) return;
    if (act.dataset.act === 'fav') toggleFavorite(song);
    else if (act.dataset.act === 'add') addToPlaylistFlow(song);
    else if (act.dataset.act === 'remove') removePlaylistSong(Number(act.dataset.playlist), song);
    else if (act.dataset.act === 'delete-import') deleteImportedSong(song);
    return;
  }

  const row = event.target.closest('.song-row');
  if (row) {
    const song = songFromRow(row);
    if (song) playSong(song, listFromRow(row));
  }
}

function handleContentAction(el) {
  const action = el.dataset.action;
  if (action === 'play-radio') {
    api('/api/songs?section=station&limit=100', { auth: false })
      .then((data) => {
        if (data.items.length) playSong(data.items[0], data.items);
        else toast('电台暂时没有歌曲');
      })
      .catch((e) => toast(e.message));
  } else if (action === 'clear-history') {
    api('/api/search/history', { method: 'DELETE' })
      .then(() => navigate('search'))
      .catch((e) => toast(e.message));
  } else if (action === 'online-search') {
    navigate('online', { tab: 'search', query: el.dataset.q || '' });
  } else if (action === 'goto-online') {
    navigate('online');
  } else if (action === 'logout') {
    logout();
  } else if (action === 'checkin') {
    doCheckin();
  } else if (action === 'makeup') {
    doMakeup();
  } else if (action === 'pick-avatar') {
    $('#avatar-file')?.click();
  } else if (action === 'unfollow') {
    unfollow(el.dataset.artist || '');
  } else if (action === 'add-follow') {
    openFollowPicker();
  } else if (action === 'toggle-follow') {
    toggleFollow(el.dataset.artist || '');
  } else if (action === 'playlist-add') {
    openAddSongsModal(state.playlistId);
  } else if (action === 'playlist-sync') {
    syncPlaylistFavorites(state.playlistId);
  } else if (action === 'playlist-rename') {
    const playlist = state.playlists.find((item) => item.id === state.playlistId);
    renamePlaylistFlow(state.playlistId, playlist ? playlist.name : '');
  } else if (action === 'playlist-delete') {
    deletePlaylistFlow(state.playlistId);
  }
}

async function syncPlaylistFavorites(playlistId) {
  try {
    const res = await api(`/api/playlists/${playlistId}/sync-favorites`, { method: 'POST' });
    await loadPlaylists();
    await renderPlaylist(playlistId);
    toast(`已同步 ${res.added ?? 0} 首收藏歌曲`);
  } catch (e) {
    toast(e.message);
  }
}

async function removePlaylistSong(playlistId, song) {
  try {
    if (isLocalSong(song)) {
      await api(`/api/playlists/${playlistId}/songs/${song.id}`, { method: 'DELETE' });
    } else {
      await api(
        `/api/playlists/${playlistId}/online-songs?song_key=${encodeURIComponent(songKey(song))}`,
        { method: 'DELETE' }
      );
    }
    await loadPlaylists();
    await renderPlaylist(playlistId);
    toast('已移出歌单');
  } catch (e) {
    toast(e.message);
  }
}

/* ---------------- 收藏 ---------------- */
async function toggleFavorite(song) {
  if (!song) return toast('还没有播放歌曲');
  try {
    if (!isLocalSong(song)) {
      const key = songKey(song);
      if (state.onlineFavorites.has(key)) {
        await api(`/api/favorites/online?song_key=${encodeURIComponent(key)}`, { method: 'DELETE' });
        state.onlineFavorites.delete(key);
        toast('已取消收藏');
      } else {
        await api('/api/favorites/online', { method: 'POST', body: { song } });
        state.onlineFavorites.set(key, song);
        toast('已收藏');
      }
    } else if (state.favorites.has(song.id)) {
      await api(`/api/favorites/${song.id}`, { method: 'DELETE' });
      state.favorites.delete(song.id);
      toast('已取消收藏');
    } else {
      await api('/api/favorites', { method: 'POST', body: { song_id: song.id } });
      state.favorites.add(song.id);
      toast('已收藏');
    }
    refreshFavoriteIcons();
    updatePlayerFavorite();
    updateNowPlayingFavorite();
    if (state.view === 'favorites') await navigate('favorites');
  } catch (e) {
    toast(e.message);
  }
}

function refreshFavoriteIcons() {
  $$('[data-act="fav"]').forEach((btn) => {
    const row = btn.closest('.song-row');
    const song = songFromRow(row);
    if (song) btn.classList.toggle('on', isFavored(song));
  });
}

function updatePlayerFavorite() {
  const btn = $('#player-fav');
  if (!btn) return;
  btn.disabled = !state.song;
  btn.title = state.song ? '收藏 / 取消收藏' : '收藏';
  btn.innerHTML = ICONS.heart;
  btn.style.color = isFavored(state.song) ? 'var(--danger)' : '';
  const add = $('#player-add');
  if (add) add.disabled = !state.song;
}

function updateNowPlayingFavorite() {
  const btn = $('#np-fav');
  if (!btn) return;
  btn.disabled = !state.song;
  btn.classList.toggle('on', isFavored(state.song));
  btn.title = isFavored(state.song) ? '取消收藏' : '收藏';
  const label = btn.querySelector('span');
  if (label) label.textContent = isFavored(state.song) ? '已收藏' : '收藏';
}

/* ---------------- 播放器 ---------------- */
let pendingGesturePlay = false;

function startPlayback(src, song, retried = false) {
  audio.src = src;
  audio.playbackRate = state.rate;
  audio.play().catch((err) => {
    if (err && err.name === 'NotAllowedError') {
      pendingGesturePlay = true;
      toast('浏览器限制了自动播放，点击播放按钮即可继续');
      updatePlayButtons();
      return;
    }
    if (!retried && !isLocalSong(song)) {
      /* 在线音源偶发解析失败，自动重试一次以绕过失效缓存 */
      const retrySrc = `${src}${src.includes('?') ? '&' : '?'}_r=${Date.now()}`;
      window.setTimeout(() => startPlayback(retrySrc, song, true), 320);
      return;
    }
    toast('音源加载失败，请稍后重试或切换歌曲');
    updatePlayButtons();
  });
}

function playSong(song, list = null) {
  if (!song) return;
  if (Array.isArray(list) && list.length) {
    state.queue = list.slice();
    const idx = list.findIndex((item) => songKey(item) === songKey(song));
    state.index = idx >= 0 ? idx : 0;
  } else {
    const idx = state.queue.findIndex((item) => songKey(item) === songKey(song));
    if (idx >= 0) state.index = idx;
    else {
      state.queue = [song];
      state.index = 0;
    }
  }
  state.song = song;
  listenAccum = 0;

  const src = mediaUrl(song.stream_url || song.audio_url);
  if (src) {
    startPlayback(src, song);
  } else {
    toast('这首歌暂时没有可播放的音源');
  }

  document.title = `${song.title} - 蘑菇音乐`;
  updateNowPlaying();
  highlightRows();
  loadLyrics(song);

  if (isLocalSong(song)) {
    api('/api/recents', { method: 'POST', body: { song_id: song.id } }).catch(() => {});
  }

  if (navigator.mediaSession) {
    try {
      navigator.mediaSession.metadata = new MediaMetadata({
        title: song.title,
        artist: song.artist || '',
        album: song.album || '',
        artwork: song.cover_url
          ? [{ src: mediaUrl(song.cover_url), sizes: '300x300', type: 'image/jpeg' }]
          : [],
      });
    } catch {
      /* 忽略媒体会话失败 */
    }
  }
}

function togglePlay() {
  if (!state.song) {
    if (state.viewSongs.length) playSong(state.viewSongs[0], state.viewSongs);
    return;
  }
  if (!audio.paused) {
    audio.pause();
    return;
  }
  if (!audio.src || audio.error) {
    playSong(state.song, state.queue);
    return;
  }
  audio.play().catch(() => {
    if (!isLocalSong(state.song)) {
      /* 在线音源失效时重新解析地址再播放 */
      toast('正在重新连接音源…');
      playSong(state.song, state.queue);
    } else {
      toast('播放失败，请稍后重试');
    }
  });
}

function step(direction) {
  const queue = state.queue;
  if (!queue.length) {
    toast('播放队列是空的');
    return;
  }
  if (state.playMode === 'shuffle' && queue.length > 1) {
    let next = state.index;
    while (next === state.index) next = Math.floor(Math.random() * queue.length);
    playSong(queue[next], queue);
    return;
  }
  let next = state.index + direction;
  if (next < 0) next = queue.length - 1;
  if (next >= queue.length) next = 0;
  playSong(queue[next], queue);
}

function onEnded() {
  if (state.playMode === 'repeat') {
    audio.currentTime = 0;
    audio.play().catch(() => {});
    return;
  }
  step(1);
}

function cycleMode() {
  const idx = PLAY_MODES.indexOf(state.playMode);
  state.playMode = PLAY_MODES[(idx + 1) % PLAY_MODES.length];
  localStorage.setItem('mm_play_mode', state.playMode);
  updateModeUI();
  toast(`播放模式：${MODE_LABEL[state.playMode]}`);
}

function updateModeUI() {
  const label = MODE_LABEL[state.playMode];
  const title = `播放模式：${label}（点击切换）`;
  ['#mode-btn', '#np-mode'].forEach((sel) => {
    const node = $(sel);
    if (!node) return;
    node.textContent = label;
    node.title = title;
  });
}

function applyRate(rate, persist = true) {
  const value = RATES.includes(Number(rate)) ? Number(rate) : 1;
  state.rate = value;
  audio.playbackRate = value;
  const text = value.toFixed(2).replace(/0+$/, '').replace(/\.$/, '.0');
  ['#rate-select', '#np-rate'].forEach((sel) => {
    const node = $(sel);
    if (node) node.value = String(value);
  });
  if (persist) {
    localStorage.setItem('mm_rate', String(value));
    toast(`播放倍速：${text}x`);
  }
}

function updatePlayButtons() {
  const icon = audio.paused ? ICONS.play : ICONS.pause;
  $('#play-btn').innerHTML = icon;
  $('#np-play').innerHTML = icon;
}

function updateNowPlaying() {
  const song = state.song;
  $('#player-cover').src = song ? coverSrc(song) : FALLBACK_COVER;
  $('#player-title').textContent = song ? song.title : '未在播放';
  $('#player-artist').textContent = song
    ? [song.artist, song.album].filter(Boolean).join(' · ')
    : '选择一首歌开始';

  $('#np-cover').src = song ? coverSrc(song) : FALLBACK_COVER;
  $('#np-title').textContent = song ? song.title : '未在播放';
  $('#np-artist').textContent = song
    ? [song.artist, song.album].filter(Boolean).join(' · ')
    : '选择一首歌开始';
  const bg = $('#np-bg');
  bg.style.backgroundImage = `url("${song ? coverSrc(song) : FALLBACK_COVER}")`;

  updatePlayerFavorite();
  updateNowPlayingFavorite();
  updatePlayButtons();
}

function highlightRows() {
  const key = songKey(state.song);
  $$('.song-row').forEach((row) => row.classList.toggle('playing', row.dataset.key === key));
}

function updateMediaSession() {
  if (!('mediaSession' in navigator)) return;
  try {
    navigator.mediaSession.setActionHandler('play', () => audio.play());
    navigator.mediaSession.setActionHandler('pause', () => audio.pause());
    navigator.mediaSession.setActionHandler('previoustrack', () => step(-1));
    navigator.mediaSession.setActionHandler('nexttrack', () => step(1));
  } catch {
    /* 忽略不支持的动作 */
  }
}

function onTimeUpdate() {
  const duration = audio.duration || 0;
  const current = audio.currentTime || 0;
  $('#time-current').textContent = formatTime(current);
  $('#time-total').textContent = formatTime(duration);
  $('#np-current').textContent = formatTime(current);
  $('#np-total').textContent = formatTime(duration);
  if (duration) {
    $('#progress').value = String((current / duration) * 100);
    $('#np-progress').value = String((current / duration) * 100);
  }
}

function openNowPlaying() {
  if (!state.song) return toast('还没有播放歌曲');
  updateNowPlaying();
  $('#now-playing').classList.remove('hidden');
}

function closeNowPlaying() {
  $('#now-playing').classList.add('hidden');
}

async function openMvForCurrent() {
  if (!state.song) return toast('还没有播放歌曲');
  const artist = (state.song.artist || '').split(/[/,]/)[0].trim();
  const title = state.song.title || '';
  const query = [title, artist].filter(Boolean).join(' ');
  if (!query) return toast('当前歌曲缺少 MV 搜索信息');
  closeNowPlaying();
  toast('正在匹配对应 MV…');
  try {
    const data = await api(`/api/online/mv/search?q=${encodeURIComponent(query)}&limit=10`);
    const items = data.items || [];
    if (!items.length) {
      toast('没有找到对应 MV，已打开 MV 放映厅');
      navigate('mv', { query });
      return;
    }
    const lowerTitle = title.toLowerCase();
    const best =
      items.find((mv) => {
        const name = (mv.name || '').toLowerCase();
        return lowerTitle && name.includes(lowerTitle);
      }) || items[0];
    await openMv(best.id);
  } catch (e) {
    toast(e.message);
    navigate('mv', { query });
  }
}

/* ---------------- 歌词 ---------------- */
function seekLyric(event) {
  const line = event.target.closest('.lyric-line');
  if (!line) return;
  const time = Number(line.dataset.time);
  if (Number.isFinite(time)) audio.currentTime = time;
}

async function loadLyrics(song) {
  state.lyrics = [];
  state.activeLyric = -1;
  setPlayerLyric('');
  const key = songKey(song);
  $('#lyrics-title').textContent = song.title;
  $('#lyrics-artist').textContent = song.artist || '';
  setLyricsHtml('<div class="empty">歌词加载中…</div>');
  try {
    let lines = [];
    if (isLocalSong(song)) {
      const data = await api(`/api/songs/${song.id}/lyrics`, { auth: false });
      lines = data.lines || [];
    } else if (song.source === 'netease') {
      const data = await api(`/api/online/lyrics/${song.id}`);
      lines = data.lines || [];
    } else {
      if (key === songKey(state.song)) setLyricsHtml('<div class="empty">暂无歌词</div>');
      return;
    }
    if (key !== songKey(state.song)) return;
    state.lyrics = lines;
    renderLyrics();
  } catch {
    if (key === songKey(state.song)) setLyricsHtml('<div class="empty">暂无歌词</div>');
  }
}

function setLyricsHtml(html) {
  $('#lyrics-body').innerHTML = html;
  $('#np-lyrics').innerHTML = html;
}

function renderLyrics() {
  state.activeLyric = -1;
  state.lyricProgress = -1;
  if (!state.lyrics.length) {
    setPlayerLyric('');
    setLyricsHtml('<div class="empty">暂无歌词</div>');
    return;
  }
  const html = state.lyrics
    .map(
      (line, i) => `<div class="lyric-line" data-time="${line.time}" data-index="${i}">
        <span class="lyric-text">${escapeHtml(line.text || '')}</span>
        ${line.trans ? `<span class="trans">${escapeHtml(line.trans)}</span>` : ''}
      </div>`
    )
    .join('');
  setLyricsHtml(html);
}

/* 视觉循环：唱片顺时针旋转 + 圆形进度 + 歌词平滑跟随 */
function startVisualLoop() {
  let lastAngle = -1;
  let lastProgress = -1;
  const tick = () => {
    if (state.song) {
      const angle = Math.round((audio.currentTime || 0) * 45) % 360;
      if (angle !== lastAngle) {
        lastAngle = angle;
        const cover = $('#player-cover');
        if (cover) cover.style.transform = `rotate(${angle}deg)`;
      }
      const duration = audio.duration;
      const ratio =
        duration && Number.isFinite(duration)
          ? Math.min(1, Math.max(0, (audio.currentTime || 0) / duration))
          : 0;
      if (Math.abs(ratio - lastProgress) > 0.001) {
        lastProgress = ratio;
        const ring = $('#vinyl-progress');
        if (ring) ring.style.strokeDashoffset = String(100 - ratio * 100);
      }
    }
    if (state.lyrics.length) syncLyrics((audio.currentTime || 0) + LYRIC_LEAD);
    requestAnimationFrame(tick);
  };
  requestAnimationFrame(tick);
}

const LYRIC_SELECTORS = ['#lyrics-body', '#np-lyrics'];

function lyricRows(sel) {
  return $$(`${sel} .lyric-line`);
}

function setActiveLyricRow(index) {
  LYRIC_SELECTORS.forEach((sel) => {
    lyricRows(sel).forEach((row, i) => {
      row.classList.toggle('active', i === index);
      row.classList.toggle('past', index >= 0 && i < index);
      if (i !== index) row.style.setProperty('--p', i < index ? '100%' : '0%');
    });
  });
}

function scrollLyricTo(index) {
  const panels = [
    { open: $('#lyrics-panel').classList.contains('open'), sel: '#lyrics-body' },
    { open: !$('#now-playing').classList.contains('hidden'), sel: '#np-lyrics' },
  ];
  panels.forEach(({ open, sel }) => {
    if (!open) return;
    const row = lyricRows(sel)[index];
    if (row) row.scrollIntoView({ block: 'center', behavior: 'smooth' });
  });
}

function setPlayerLyric(text) {
  const el = $('#player-lyric');
  if (!el) return;
  barLyricLit = -1;
  if (!text) {
    el.classList.remove('show');
    el.textContent = '';
    el.dataset.text = '';
    return;
  }
  el.dataset.text = text;
  el.innerHTML = Array.from(text)
    .map((ch) => `<span class="nl-char">${escapeHtml(ch)}</span>`)
    .join('');
  el.classList.add('show');
}

/* 播放条歌词逐字点亮：按当前行的时间进度依次给字符上色 */
function paintPlayerLyric(lit) {
  const el = $('#player-lyric');
  if (!el) return;
  const chars = el.children;
  const count = chars.length;
  if (!count) return;
  const target = Math.min(count, Math.max(0, lit));
  if (target === barLyricLit) return;
  if (target > barLyricLit) {
    for (let i = Math.max(barLyricLit, 0); i < target; i += 1) chars[i].classList.add('lit');
  } else {
    for (let i = target; i < count; i += 1) chars[i].classList.remove('lit');
  }
  barLyricLit = target;
}

function syncLyrics(time) {
  const lines = state.lyrics;
  if (!lines.length) return;
  let index = -1;
  for (let i = 0; i < lines.length; i += 1) {
    if (time >= lines[i].time) index = i;
    else break;
  }
  if (index !== state.activeLyric) {
    state.activeLyric = index;
    state.lyricProgress = -1;
    setActiveLyricRow(index);
    setPlayerLyric(index >= 0 ? lines[index].text || '♪' : '');
    if (index >= 0) scrollLyricTo(index);
  }
  if (index < 0) return;
  const start = lines[index].time;
  const nextTime = index + 1 < lines.length ? lines[index + 1].time : start + 3;
  const span = Math.max(nextTime - start, 0.35);
  const p = Math.min(1, Math.max(0, (time - start) / span));
  const barEl = $('#player-lyric');
  const barCount = barEl ? barEl.children.length : 0;
  if (barCount) {
    /* 逐字节奏：每字约 0.26 秒，最短 1.4 秒走完；长间奏不拖到下一句 */
    const barSpan = Math.min(span, Math.max(1.4, barCount * 0.26));
    const barP = Math.min(1, Math.max(0, (time - start) / barSpan));
    const eased = barP * barP * (3 - 2 * barP);
    paintPlayerLyric(Math.ceil(eased * barCount));
  }
  if (Math.abs(p - state.lyricProgress) < 0.004) return;
  state.lyricProgress = p;
  const value = `${(p * 100).toFixed(2)}%`;
  LYRIC_SELECTORS.forEach((sel) => {
    const row = lyricRows(sel)[index];
    if (row) row.style.setProperty('--p', value);
  });
}

/* ---------------- 更多 / 设置 ---------------- */
function openMorePanel() {
  const root = openModal(
    `
    <h4>更多</h4>
    <div class="more-list">
      <button class="more-item" data-more="reviews"><span>软件评价</span><span class="muted">查看与发表评价</span></button>
      <button class="more-item" data-more="settings"><span>设置</span><span class="muted">播放音质 / 主题</span></button>
      <button class="more-item" data-more="about"><span>关于</span><span class="muted">版本与说明</span></button>
      <button class="more-item" data-more="vip"><span>VIP 中心</span><span class="muted">即将上线</span></button>
      <button class="more-item" data-more="ai"><span>AI 作歌</span><span class="muted">即将上线</span></button>
    </div>
    <div class="modal-actions"><button class="ghost-btn" data-close>关闭</button></div>`,
    { wide: true }
  );
  $('[data-close]', root).addEventListener('click', closeModal);
  $$('[data-more]', root).forEach((btn) =>
    btn.addEventListener('click', () => {
      if (btn.dataset.more === 'reviews') {
        closeModal();
        setTimeout(openReviews, 120);
        return;
      }
      renderMoreDetail(btn.dataset.more);
    })
  );
}

function renderMoreDetail(key) {
  let body = '';
  if (key === 'settings') {
    body = `
      <h4>设置</h4>
      <div class="setting-row">
        <div><div>播放音质</div><div class="muted tiny">网页端统一使用后端代理的音频流，暂不可切换</div></div>
        <select class="mini-select" disabled>
          <option>标准 (128kbps)</option>
          <option>高品质</option>
          <option>无损</option>
        </select>
      </div>
      <div class="setting-row">
        <div><div>播放主题</div><div class="muted tiny">深紫渐变主题，与桌面端保持一致的视觉风格</div></div>
        <span class="muted tiny">默认</span>
      </div>
      <div class="setting-row">
        <div><div>在线音源</div><div class="muted tiny">在线曲库 / iTunes 由服务器代理，自动解析可用地址</div></div>
        <span class="muted tiny">自动</span>
      </div>
      <div class="modal-actions">
        <button class="ghost-btn" data-more-back>返回</button>
        <button class="ghost-btn" data-close>关闭</button>
      </div>`;
  } else if (key === 'about') {
    body = `
      <h4>关于蘑菇音乐</h4>
      <p class="about-text">
        蘑菇音乐 Web 端 · 版本 1.0.0<br>
        由原生 HTML / CSS / ES Modules 构建，无框架、无构建步骤。<br>
        与桌面端、移动端共用统一 FastAPI 后端：曲库、收藏、歌单、签到与在线乐馆数据完全互通。
      </p>
      <div class="modal-actions">
        <button class="ghost-btn" data-more-back>返回</button>
        <button class="ghost-btn" data-close>关闭</button>
      </div>`;
  } else if (key === 'vip') {
    body = `
      <h4>VIP 中心</h4>
      <p class="about-text">VIP 功能正在规划中，当前所有曲库、歌单与在线试听功能均免费开放。</p>
      <div class="modal-actions">
        <button class="ghost-btn" data-more-back>返回</button>
        <button class="ghost-btn" data-close>关闭</button>
      </div>`;
  } else {
    toast('AI 作歌即将上线');
    body = `
      <h4>AI 作歌</h4>
      <p class="about-text">AI 作歌即将上线，敬请期待。</p>
      <div class="modal-actions">
        <button class="ghost-btn" data-more-back>返回</button>
        <button class="ghost-btn" data-close>关闭</button>
      </div>`;
  }

  const root = openModal(body, { wide: true });
  $('[data-close]', root).addEventListener('click', closeModal);
  $('[data-more-back]', root)?.addEventListener('click', openMorePanel);
}

async function logout() {
  api('/api/auth/logout', { method: 'POST' }).catch(() => {});
  clearSession();
  state.user = null;
  state.song = null;
  state.queue = [];
  state.index = -1;
  audio.pause();
  audio.removeAttribute('src');
  showLogin();
}

/* ---------------- 工具 ---------------- */
function formatTime(seconds) {
  if (!Number.isFinite(seconds) || seconds < 0) return '0:00';
  const m = Math.floor(seconds / 60);
  const s = Math.floor(seconds % 60);
  return `${m}:${String(s).padStart(2, '0')}`;
}

function formatCount(value) {
  const num = Number(value) || 0;
  if (num >= 100000000) return `${(num / 100000000).toFixed(1)}亿`;
  if (num >= 10000) return `${(num / 10000).toFixed(1)}万`;
  return String(num);
}

function escapeHtml(value) {
  return String(value ?? '')
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;');
}

function toast(message) {
  const node = $('#toast');
  node.textContent = message;
  node.classList.remove('hidden');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => node.classList.add('hidden'), 2400);
}

init();
