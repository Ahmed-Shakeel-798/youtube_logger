const RECENT_LIMIT = 50;

function formatDuration(totalSeconds) {
  const s = Math.round(totalSeconds);
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  if (h > 0) return `${h}h ${m}m`;
  if (m > 0) return `${m}m ${s % 60}s`;
  return `${s}s`;
}

function formatWhen(iso) {
  const d = new Date(iso);
  const today = new Date();
  const time = d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
  if (d.toDateString() === today.toDateString()) return time;
  return `${d.toLocaleDateString([], { month: 'short', day: 'numeric' })}, ${time}`;
}

async function loadSessions() {
  const all = await chrome.storage.local.get(null);
  return Object.entries(all)
    .filter(([key]) => key.startsWith('session:'))
    .map(([, value]) => value)
    .sort((a, b) => b.startedAt.localeCompare(a.startedAt));
}

function renderTotals(sessions) {
  const startOfToday = new Date();
  startOfToday.setHours(0, 0, 0, 0);
  const startOfWeek = new Date(startOfToday);
  startOfWeek.setDate(startOfWeek.getDate() - 6);

  let today = 0;
  let week = 0;
  for (const s of sessions) {
    const t = new Date(s.startedAt);
    if (t >= startOfToday) today += s.watchedSeconds;
    if (t >= startOfWeek) week += s.watchedSeconds;
  }
  document.getElementById('today').textContent = formatDuration(today);
  document.getElementById('week').textContent = formatDuration(week);
}

function renderList(sessions) {
  const list = document.getElementById('list');
  list.replaceChildren();
  document.getElementById('empty').hidden = sessions.length > 0;

  for (const s of sessions.slice(0, RECENT_LIMIT)) {
    const li = document.createElement('li');

    const link = document.createElement('a');
    link.href = s.url;
    link.target = '_blank';
    link.rel = 'noopener';
    link.textContent = s.title || s.videoId;
    link.title = s.title || s.videoId;

    const dur = document.createElement('span');
    dur.className = 'dur';
    dur.textContent = formatDuration(s.watchedSeconds);

    const meta = document.createElement('span');
    meta.className = 'meta';
    meta.textContent = [s.channel, s.kind === 'short' ? 'Short' : '']
      .filter(Boolean)
      .join(' · ');

    const when = document.createElement('span');
    when.className = 'when';
    when.textContent = formatWhen(s.startedAt);

    li.append(link, dur, meta, when);
    list.append(li);
  }
}

async function exportJson() {
  const sessions = await loadSessions();
  const data = { exportedAt: new Date().toISOString(), sessions };
  const blob = new Blob([JSON.stringify(data, null, 2)], {
    type: 'application/json',
  });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `tubelog-${new Date().toISOString().slice(0, 10)}.json`;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

async function main() {
  const sessions = await loadSessions();
  renderTotals(sessions);
  renderList(sessions);
  document.getElementById('export').addEventListener('click', exportJson);
}

main();
