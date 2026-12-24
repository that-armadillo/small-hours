# Small Hours

Session-based app with worlds (e.g. Wanderer). React 19 + Zustand + PixiJS 8 + TypeScript + Vite. Read `ARCHITECTURE.md` first; it has the file map and the decisions behind it.

## Commands
- `npm run dev` (port 5173, strict). Start servers with `preview_start`, not Bash.
- `npm test` (vitest) and `npm run build` (`tsc && vite build`) before every commit.
- Tests run in node; a component test opts into jsdom with `// @vitest-environment jsdom` at the top (see `src/views/ActiveSession.test.tsx`).

## Gotchas
- State lives in `src/store.ts` (Zustand `persist`, schema version in `src/migrate.ts`). Changing saved shape means a migration in `src/migrate.ts` plus a test in `src/migrate.test.ts`.
- `src/session/engine.ts` is pure and timestamp-based; keep it free of React and timers.
- Shared code reaches worlds only through the registry in `src/worlds.tsx`.
- `src/wanderer/generate.ts` is seeded and pure; keep it deterministic.
- macOS: `sed -i ''`.

## Working style
- After opening a pull request, don't ask whether to watch it. Decide yourself, and only bring it up when there is a real reason to.
