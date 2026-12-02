# Tubelog

A small Chrome extension that logs the YouTube videos you watch and how long you
actually watched each one, so you can look back at your viewing habits.

Everything is stored locally in your browser. The extension makes no network
requests and only asks for the `storage` permission.

## What it records

For every viewing session (one continuous watch of a video in a tab):

```json
{
  "videoId": "abc123",
  "kind": "video",
  "url": "https://www.youtube.com/watch?v=abc123",
  "title": "How CPUs Work",
  "channel": "Some Channel",
  "startedAt": "2026-12-02T21:14:03.000Z",
  "lastWatchedAt": "2026-12-02T21:26:25.000Z",
  "watchedSeconds": 742,
  "videoDuration": 1210
}
```

`watchedSeconds` only counts time when the video is **actually playing in a
visible tab**. Paused videos, buffering, ads and background tabs are not counted.
Shorts are logged too (`"kind": "short"`).

## Install (developer mode)

1. Clone this repo.
2. Open `chrome://extensions` and turn on **Developer mode**.
3. Click **Load unpacked** and select the repo folder.
4. Pin Tubelog to the toolbar and watch something on YouTube.

Click the icon to see today's total, the last 7 days, and recently watched
videos. **Export JSON** downloads everything for analysis.

## Project layout

```
manifest.json          Extension manifest (MV3)
src/content.js         Runs on youtube.com, tracks playback, saves sessions
src/popup/             Toolbar popup (totals, recent list, export)
```

## Known limits

- Title/channel are read from YouTube's page, which changes often; if they're
  missing, the video ID is still recorded.
- Only tracks the browser it's installed in (not phone/TV apps).
- Data lives in this browser profile; removing the extension deletes it, so
  export first.
