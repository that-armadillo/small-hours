# Small Hours — Architecture

Product spec: `small-hours-project-brief.md` (kept outside the repo). This file records the decisions behind the code.

## Layout

```
src/
  session/engine.ts   Session engine: pure, timestamp-based time accounting (+ engine.test.ts)
  store.ts            App state + persistence (Zustand `persist` → localStorage, schema version 2, `migrate.ts`)
  worlds.tsx          World registry (name, art, optional Panel). Shared code only knows worlds through this list
  wanderer/           Wanderer: generate.ts (seeded region, pure + tested), save.ts (progress), Panel.tsx (interactive map), mapRender.ts (canvas art), viewport.ts (pan/zoom maths), travel.ts (credit + live journey preview), Scene.tsx + pixiScene.ts (session scene)
  components.tsx      Shared UI bits and formatting helpers
  views/              Home (world hub), WorldHome, StartSession, ActiveSession (+ recovery), Summary, History, Settings
  App.tsx             Application shell and navigation
```

## Decisions

- **Time is segments of timestamps.** A session is a list of `{start, end?}` segments. Credited time is the sum of those segments, never a count of frames or intervals. Pausing closes a segment and resuming opens a new one, so background tabs, throttling and sleep can't skew it.
- **Unattended gaps are confirmed, not assumed.** While a session is open, a 15 s heartbeat (also sent on `pagehide`) records `lastSeenAt`. If a running session hasn't been seen for over 5 minutes (after a browser close, discarded tab or device sleep), the app asks how much time to count. The default is the time up to `lastSeenAt`, capped at what actually elapsed. A plain refresh is never stale.
- **Idempotent finish.** A completed session is keyed by the active session's id, so finishing twice can't double-credit. A `storage` listener rehydrates state from other tabs, so a stale tab can't resurrect a finished session.
- **Persistence.** For now everything lives in one localStorage blob with `version: 1`. Add a `migrate` function when the schema changes. Terrain is regenerated from its seed, so world saves stay small (~4 KB). Move to IndexedDB (Dexie) only if regions multiply or saves grow.
- **Worlds are pluggable.** Sessions record a `worldId`. The Phase 2 world contract will be `onCredit(worldState, creditedMs) → { worldState, events }`, called once per finished session. Each world handles its own progress, and the session engine never imports world code.
- **Worlds own their saves.** The store keeps an opaque `worldSaves[worldId]`; each world validates its own shape (`isSave`) and never gets overwritten when unreadable.
- **Wanderer terrain is never stored.** `generateRegion(seed)` rebuilds a 64×64 region deterministically (value noise → water/grass/forest/hills; start in the largest landmass; 10 reachable, spaced places). Only seed, version, position and the explored mask are saved. Changing generation output requires a new `GEN_VERSION`.
- **Travel pace:** 1 tile = 1 credited minute, 4-directional, uniform cost (no terrain penalties, per brief).
- **The map is the destination picker.** Full-width viewport with pan/zoom (CSS transform over two 1024px canvases: terrain, and route + traveler). Places are real `<button>`s over the canvas, so keyboard, screen readers and touch work; hover/focus shows the ETA and previews the route (`routeFrom`, the same path `travel` walks). Terrain generation is unchanged, so no `GEN_VERSION` bump.
- **Journey scene is PixiJS, lazy-loaded.** `Scene.tsx` computes a live `previewJourney` (same maths as `travel`, nothing saved) and tells `pixiScene.ts` the biome and mode (walk/stroll/rest); the save is only written once, at finish. Art is drawn in code; sprites come later in Phase 3. Don't name two files differing only by case (`scene.ts`/`Scene.tsx`): macOS tooling collides.

- **Sky is wall-clock, not credited time.** `atmosphere.ts` derives light (20 min day) and weather (7 min slots, seeded) purely from `Date.now()`, so it is deterministic, never pauses, and has no effect on travel. A rest in the scene turns into a camp after 60 s (tracked inside `pixiScene.ts`, presentation only).

## Phases

- [x] Phase 1: Foundation (categories, flexible/open-ended timer, pause, recovery, history, stats, persistence)
- [ ] Phase 2: First playable Wanderer (done: generation, map, fog, destinations, travel, journey scene; next: destination-based session length)
- [ ] Phase 3: Atmosphere and identity (done: day/night, weather, camp on rests over 60 s; pixel-art traveler, richer biomes (bushes, flowers, rocks, snow caps) and a drawn landmark per place type shown on arrival; next: audio, map transitions)
- [ ] Phase 4: Exploration rewards
- [ ] Phase 5: Quality and longevity
