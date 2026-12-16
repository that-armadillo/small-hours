# Small Hours — Architecture

Product spec: `small-hours-project-brief.md` (kept outside the repo). This file records the decisions behind the code.

## Layout

```
src/
  session/engine.ts   Session engine: pure, timestamp-based time accounting (+ engine.test.ts)
  store.ts            App state + persistence (Zustand `persist` → localStorage, schema version 3, `migrate.ts`; `prefs.ts` holds the settings shape)
  worlds.tsx          World registry (name, art, optional Panel). Shared code only knows worlds through this list
  wanderer/           Wanderer: generate.ts (seeded region, pure + tested), save.ts (progress), Panel.tsx (interactive map), mapRender.ts (canvas art), viewport.ts (pan/zoom maths), travel.ts (credit + live journey preview), Scene.tsx + pixiScene.ts (session scene)
  components.tsx      Shared UI bits (format.ts holds the pure time formatters, so world code can use them)
  history.ts          Pure day maths for History: last 7 days, sessions grouped by day
  views/              Home (world hub), WorldHome, StartSession, ActiveSession (+ recovery), Summary, History, Settings
  App.tsx             Application shell and navigation (route.ts: views live in the URL hash, so refresh and Back work)
```

## Decisions

- **Time is segments of timestamps.** A session is a list of `{start, end?}` segments. Credited time is the sum of those segments, never a count of frames or intervals. Pausing closes a segment and resuming opens a new one, so background tabs, throttling and sleep can't skew it.
- **Unattended gaps are confirmed, not assumed.** While a session is open, a 15 s heartbeat (also sent on `pagehide`) records `lastSeenAt`. If a running session hasn't been seen for over 5 minutes (after a browser close, discarded tab or device sleep), the app asks how much time to count. The default is the time up to `lastSeenAt`, capped at what actually elapsed. A plain refresh is never stale.
- **Idempotent finish.** A completed session is keyed by the active session's id, so finishing twice can't double-credit. A `storage` listener rehydrates state from other tabs, so a stale tab can't resurrect a finished session.
- **Persistence.** For now everything lives in one localStorage blob with a schema version (see `migrate.ts`; v3 added `prefs`). Terrain is regenerated from its seed, so world saves stay small (~4 KB). Move to IndexedDB (Dexie) only if regions multiply or saves grow.
- **Worlds are pluggable.** Sessions record a `worldId`. The Phase 2 world contract will be `onCredit(worldState, creditedMs) → { worldState, events }`, called once per finished session. Each world handles its own progress, and the session engine never imports world code.
- **Worlds own their saves.** The store keeps an opaque `worldSaves[worldId]`; each world validates its own shape (`isSave`) and never gets overwritten when unreadable.
- **Wanderer terrain is never stored.** `generateRegion(seed)` rebuilds a 64×64 region deterministically (value noise → water/grass/forest/hills; start in the largest landmass; 10 reachable, spaced places of 15 kinds). Only seed, version, position and the explored mask are saved. Before the v1.0 launch generation output may change freely (no saves exist to protect); from launch on, changing it requires a new `GEN_VERSION`.
- **Travel pace:** 1 tile = 1 credited minute, 4-directional, uniform cost (no terrain penalties, per brief).
- **The map is the destination picker.** Full-width viewport with pan/zoom (CSS transform over two 1024px canvases: terrain, and route + traveler). Places are real `<button>`s over the canvas, so keyboard, screen readers and touch work; hover/focus shows the ETA and previews the route (`routeFrom`, the same path `travel` walks). Terrain generation is unchanged, so no `GEN_VERSION` bump.
- **Journey scene is PixiJS, lazy-loaded.** `Scene.tsx` computes a live `previewJourney` (same maths as `travel`, nothing saved) and tells `pixiScene.ts` the biome and mode (walk/stroll/rest); the save is only written once, at finish. Art is drawn in code; sprites come later in Phase 3. To avoid waiting, the Start screen and Home's Continue card call `warmScene` (the world's optional `preloadScene`), which starts the same memoized import early. Until the canvas fades in (instantly under reduced motion) the CSS backdrop stands in, its ground tinted by the biome underfoot (`data-biome`). Don't name two files differing only by case (`scene.ts`/`Scene.tsx`): macOS tooling collides.

- **Sky is wall-clock, not credited time.** `atmosphere.ts` derives light (20 min day) and weather (7 min slots, seeded) purely from `Date.now()`; the weather odds depend on the biome underfoot (`WEATHER_ODDS`: rain common in forest, snow on hills, storms rare everywhere, lightning strikes from `strikeAt` shared by the flash and the thunder), so it is deterministic, never pauses, and has no effect on travel. A rest in the scene turns into a camp after 60 s (tracked inside `pixiScene.ts`, presentation only).

- **Arrival alert is opt-in.** `prefs.arrivalAlert` (Settings › Sound). Sessions started as "Until I arrive" carry `untilArrival: true` (optional, so old sessions need nothing). When such a session's traveler arrives, `Scene.tsx` plays `chime()` from `audio.ts` straight to the speakers (so it sounds even at volume 0) and, via `src/notify.ts`, shows a system notification only if the tab is hidden. Permission is asked from the Settings click, never at arrival. Hidden tabs throttle timers, so the alert can come up to about a minute late.
- **Same as last time.** Home's Continue card can start a session straight away (`quickStart.ts`, pure and tested): the world's latest session's activity (None if archived) and length; an "Until I arrive" session becomes the trip left now (`goalMinutes`, shared with the Start screen). Hidden when the world has no session yet or can't start (no destination). Nothing stored.
- **Prefs are normalized on every load.** `persist` merges shallowly, so the store's `merge` runs `normalizePrefs` on the saved prefs; a new pref field only needs a fallback there, not a migration.
- **Store migrations.** `migrate.ts` holds `STORE_VERSION` (5; v4 lets categories carry `archived: true`, a no-op step; v5 moves `sound` into `prefs.volume`) and a `migrate(persisted, version)` chain with one step per version. v1 → v2 is a no-op that keeps all data. Add a step there, with a test, whenever the stored shape changes. World saves are migrated by their own world, not here.
- **Journal lives in the Wanderer save.** `journal.ts` appends one entry (place id/name/type/biome, session end date, credited time, session id) when `travel` arrives somewhere. It skips a place or session already recorded, on top of the `lastSessionId` guard, so re-finishing never duplicates. The field is optional, so older saves stay valid with no migration; a malformed journal makes `isSave` fail and the save is left untouched.
- **Cosmetics are derived, never earned by speed.** `cosmetics.ts`: each land biome unlocks one cloak palette once the journal has an arrival in it. Only the chosen id is saved (`palette`); an unlocked-ness check falls back to the default. The cloak picker is a modal on the world page; its preview draws the same `sprite.ts` frames as the scene. Palettes touch colours only (`pixiScene.ts` traveler frames, map dot), never travel, rewards or progress.
- **A session needs a destination.** Worlds may expose `canStart(save)` / `startBlockedHint` (`worlds.tsx`); `StartSession` and the World page's Start button honour it via `startAllowed`. Wanderer allows a start only while a not-yet-reached destination is saved (`travel.canStart`): picking a place on the map sets it, arriving clears it, and a first-ever session has none, so the map comes first. 'Until I arrive' is the default length.
- **Audio is presentation-only and off by default.** `wanderer/audio.ts` synthesizes wind (per biome, duller at night), rain, a creek near open water, birdsong by day, crickets at night, thunder, footsteps and an arrival chime with WebAudio, no assets. What is audible comes from the pure `mixFor(biome, nearWater, weather, light)`. Levels live in `prefs.volume` (`master`, `ambience`, `footsteps`, each 0–1; master 0 is off): Settings › Sound has a slider for each, ambience and footsteps are their own gain buses under the master, and the session's ♪ button mutes or restores `SOUND_ON`. Store v5 replaced the old `sound` boolean (on → `SOUND_ON`, off → 0), and save files go through the same step. The context is created only after a user gesture, footsteps stop on pause (wind continues), and every call is try/caught so missing WebAudio is silence. It never touches time accounting.

## Phases

- [x] Phase 1: Foundation (categories, flexible/open-ended timer, pause, recovery, history, stats, persistence)
- [x] Phase 2: First playable Wanderer (generation, map, fog, destinations, travel, journey scene, destination-based session length via `suggestedMs` and the "Until I arrive" option)
- [x] Phase 3: Atmosphere and identity (day/night, weather, camp on rests over 60 s; pixel-art traveler, richer biomes and a drawn landmark per place type; map transitions)
- [x] Phase 4: Exploration rewards (deliverables: landmark discoveries, simple collectibles, journal, achievements, expedition summaries, character cosmetics, map and exploration statistics. Acceptance: completing an expedition can unlock a landmark, update the map, create a journal entry and award an achievement without duplicating rewards)
  - [x] Landmark discoveries
  - [x] Simple collectibles
  - [x] Journal
  - [x] Achievements (no streaks or penalties)
  - [x] Expedition summaries
  - [x] Character cosmetics
  - [x] Map and exploration statistics
- [ ] Phase 5: Quality and longevity (deliverables: additional generated regions, expanded content templates, more varied points of interest, save migrations, background-session recovery, performance, accessibility, optional YouTube integration, save import/export, more complete settings (done: motion override, Start defaults and volume levels in `prefs`). Acceptance: reliable across long sessions, refreshes, world expansion and repeated use)
  - [ ] Additional generated regions (done: move on once a region is half explored; `region` index and `past` summaries on the Wanderer save, both optional so no schema bump; first region's seed and ids unchanged; achievements read cumulative stats so nothing un-earns), richer content templates and points of interest
  - [ ] Save migrations (done: store `migrate` scaffold; next: real steps as shapes change)
  - [ ] Background-session recovery, performance, accessibility pass (done: screen wake lock during sessions; scene preloaded before a session starts)
  - [ ] Save import/export (done: Settings > Data, replace-on-import via `src/saveFile.ts`, excludes the session in progress), more complete settings (done: Reduce motion follow/reduce/full via `src/motion.ts` and `<html data-reduce-motion>`; default activity and duration for the Start screen; all in `prefs`, exported with the save), optional YouTube integration
- **Categories are archived, never deleted.** Archived ones are hidden from the pickers but keep their names for History; they sit at the end of the list so the active ones reorder by plain index.
- **Installable.** `public/manifest.webmanifest` and pixel-art icons drawn by `scripts/make-icons.py` (no dependencies; rerun it to change the icon). No service worker yet, so there is no offline mode.
- **Rewards are derived, never stored.** `rewards.ts` computes spotted places (explored mask), keepsakes (one per place kind, from the journal), achievements and stats from the save, so nothing needs a migration and nothing can be granted twice. `travel` appends `rewardEvents(before, after)` to its events, which the session summary already shows. Achievements are milestones only: no streaks, no penalties.
- **Region character.** `generateRegion` derives a name ("The Quiet Meadows") and one of four characters from the seed, on its own random stream. A character's favoured place kinds are weighted 3x. Shown in the map status line and the Journal header; about a third of place tales are a line about the country instead (`tale(type, id, character)`). Nothing stored.
- **Place names and lore.** `generate.ts` names places in two shapes ("The Hollow Watchtower", "Watchtower of the Reeds"). `lore.ts` gives each place one line (`tale(type, poiId)`), chosen from the place id and never stored, shown in the map tooltip and the Journal. Adding or editing lines needs no migration.
- Audio (Phase 3 leftover) is done: see Decisions.
- **End session can be taken back.** The Summary offers "Keep going" while nothing has moved on since: `undoFinish` restores the session (`engine.reopen`, so the gap after ending isn't credited), drops its record and puts the world save back, only if the save is still exactly what the credit left (reference check). Not persisted; a reload ends the chance.
- **Past sessions can be corrected, not re-credited.** History edits activity, note and length (never above the wall-clock span) or removes a session. Worlds are left alone: the journey a session walked stays, so totals and world progress may differ after an edit.
- **Screen stays awake while a session runs.** `src/wakeLock.ts` (`useWakeLock(!paused)` in ActiveSession) holds a screen Wake Lock, releases it on pause and finish, and asks again on `visibilitychange` because browsers drop it when the page hides. No API or a refusal means it quietly does nothing. Kept out of the engine.
- **Fog lifts on return.** The map keeps the explored mask it last showed per region seed (in memory only) and, when it grows, lays the old map over the new on a veil canvas and fades it out. Skipped in the read-only session map and under reduced motion.
