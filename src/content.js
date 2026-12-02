// Tubelog content script.
// Runs on every youtube.com page (YouTube is a single-page app, so we can't
// only match /watch). Once a second it checks whether a video is actually
// playing in a visible tab, and adds that time to the current session.
// Each session is stored under its own key ("session:<id>"), so tabs never
// overwrite each other's data.

(() => {
  const TICK_MS = 1000;
  const SAVE_EVERY_MS = 5000;
  const MAX_DELTA_MS = 2500; // ignore big gaps (sleeping laptop, throttled tab)

  let session = null;
  let prevTitle = '';
  let lastTick = performance.now();
  let lastSave = 0;
  let dirty = false;

  // After the extension is reloaded/updated, old content scripts lose access
  // to chrome.* APIs. Detect that and shut down quietly.
  function extensionAlive() {
    try {
      return Boolean(chrome.runtime && chrome.runtime.id);
    } catch {
      return false;
    }
  }

  function currentVideo() {
    const url = new URL(location.href);
    if (url.pathname === '/watch') {
      const id = url.searchParams.get('v');
      return id ? { id, kind: 'video' } : null;
    }
    const m = url.pathname.match(/^\/shorts\/([\w-]+)/);
    return m ? { id: m[1], kind: 'short' } : null;
  }

  // The <video> that is really playing (not paused, not buffering).
  function playingVideoEl() {
    for (const v of document.querySelectorAll('video')) {
      if (!v.paused && !v.ended && v.readyState > 2) return v;
    }
    return null;
  }

  function adShowing() {
    return Boolean(document.querySelector('.html5-video-player.ad-showing'));
  }

  function text(selector) {
    const el = document.querySelector(selector);
    return el ? el.textContent.trim() : '';
  }

  function firstText(selectors) {
    for (const s of selectors) {
      const t = text(s);
      if (t) return t;
    }
    return '';
  }

  // Best-effort title/channel. YouTube's DOM changes often, so we try a few
  // selectors and fall back to the tab title.
  function readMeta(cur) {
    let title = '';
    let channel = '';
    if (cur.kind === 'video') {
      const flexy = document.querySelector('ytd-watch-flexy');
      // Only trust the page DOM once it has switched to this video.
      if (flexy && flexy.getAttribute('video-id') === cur.id) {
        title = firstText(['ytd-watch-metadata h1', 'h1.title']);
        channel = firstText([
          'ytd-watch-metadata ytd-channel-name a',
          '#owner #channel-name a',
        ]);
      }
    } else {
      const active = 'ytd-reel-video-renderer[is-active] ';
      title = firstText([
        active + 'h2',
        active + '.ytShortsVideoTitleViewModelShortsVideoTitle',
      ]);
      channel = firstText([
        active + 'ytd-channel-name a',
        active + '.ytReelChannelBarViewModelChannelName a',
      ]);
    }
    if (!title) {
      const t = document.title
        .replace(/^\(\d+\)\s*/, '') // notification count, e.g. "(3) "
        .replace(/\s*-\s*YouTube$/, '')
        .trim();
      // Right after navigating, the tab title may still be the previous video's.
      if (t && t !== 'YouTube' && t !== prevTitle) title = t;
    }
    return { title, channel };
  }

  function startSession(cur, videoEl) {
    const now = new Date().toISOString();
    session = {
      id: `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
      videoId: cur.id,
      kind: cur.kind,
      url:
        cur.kind === 'video'
          ? `https://www.youtube.com/watch?v=${cur.id}`
          : `https://www.youtube.com/shorts/${cur.id}`,
      title: '',
      channel: '',
      startedAt: now,
      lastWatchedAt: now,
      watchedSeconds: 0,
      videoDuration: finiteOrNull(videoEl.duration),
    };
  }

  function finiteOrNull(n) {
    return Number.isFinite(n) ? Math.round(n) : null;
  }

  function save() {
    if (!session || !dirty || !extensionAlive()) return;
    dirty = false;
    lastSave = Date.now();
    const record = {
      ...session,
      watchedSeconds: Math.round(session.watchedSeconds),
    };
    chrome.storage.local
      .set({ [`session:${session.id}`]: record })
      .catch(() => {});
  }

  function endSession() {
    if (!session) return;
    save();
    prevTitle = session.title;
    session = null;
  }

  function tick() {
    if (!extensionAlive()) {
      clearInterval(timer);
      return;
    }
    const now = performance.now();
    const delta = Math.min(now - lastTick, MAX_DELTA_MS);
    lastTick = now;

    const cur = currentVideo();
    if (!cur || (session && session.videoId !== cur.id)) endSession();
    if (!cur) return;

    const videoEl = playingVideoEl();
    const watching =
      videoEl && document.visibilityState === 'visible' && !adShowing();
    if (!watching) return;

    if (!session) startSession(cur, videoEl);
    session.watchedSeconds += delta / 1000;
    session.lastWatchedAt = new Date().toISOString();
    session.videoDuration =
      finiteOrNull(videoEl.duration) ?? session.videoDuration;

    // Keep refreshing metadata; YouTube fills it in after navigation.
    const meta = readMeta(cur);
    if (meta.title) session.title = meta.title;
    if (meta.channel) session.channel = meta.channel;

    dirty = true;
    if (Date.now() - lastSave >= SAVE_EVERY_MS) save();
  }

  const timer = setInterval(tick, TICK_MS);
  document.addEventListener('visibilitychange', save);
  window.addEventListener('pagehide', endSession);
})();
