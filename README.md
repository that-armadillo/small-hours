# Small Hours

Little moments, extraordinary worlds. Small Hours is a calm, session-based focus app: pick an activity, start a session, and the time you spend becomes progress in a small world. No streaks, no penalties, no guilt.

**Live:** https://smallhours-focus.vercel.app

## Worlds

- **Wanderer** — every minute is a step. Pick a place on a generated map, start a session, and a small traveler walks there while you work. Arriving writes a journal entry, unlocks keepsakes and achievements, and reveals more of the region. Once a region is half explored, or every place in it is reached, you can move on to a new one.
- Little Worlds and Observatory are planned.

## Features

- Flexible or open-ended timer with pause, and recovery if a tab was closed or a device slept mid-session
- Session history and statistics by category
- A sky that follows your real sunrise, sunset and moon, with weather and optional soft sound
- Everything is stored in your browser. Export or import a save from Settings > Your progress

## Develop

Requires Node 22.

```bash
npm install
npm run dev      # http://localhost:5173
npm test         # vitest
npm run build    # type-check and production build
```

React 19, Zustand, PixiJS 8, TypeScript and Vite. See [ARCHITECTURE.md](ARCHITECTURE.md) for the file map and the decisions behind it.
