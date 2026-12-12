# Charadas Navideñas Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** A static, Spanish-only, gamified Christmas charades web game with tilt control on phones, buttons on desktop, AI-generated background music, and synthesized sound effects, deployed to GitHub Pages.

**Architecture:** Plain HTML/CSS/JS ES modules, no build. Pure logic (tilt detector, word deck, round timer) lives in DOM-free modules with `node --test` unit tests. `js/main.js` wires screens, device APIs, and audio; it is verified end to end with Playwright (MCP tool) against a local static server. Music is made offline with the owner's local ACE-Step 1.5 pipeline; only the final MP3 files ship.

**Tech Stack:** HTML, CSS, JavaScript ES modules, Web Audio API; Node 24 built-in test runner; Playwright MCP for browser checks; `python3 -m http.server` for local serving; ACE-Step 1.5 + ffmpeg + librosa + mlx-whisper (offline, from `hagale-pues/experiments/music`); GitHub Pages.

**Spec:** `docs/superpowers/specs/2026-12-11-charadas-navidad-design.md`

## Global Constraints

- No runtime dependencies, no build step, no `node_modules`. `package.json` exists only for `"type": "module"` and `"test": "node --test tests/"`.
- All player-facing text in Spanish; `tú` form; Colombian Spanish only where a word needs a region.
- Tilt: `TRIGGER_DEG = 35`, `REARM_DEG = 15`, `CALIBRATION_MS = 300`, `CALIBRATION_CLAMP_DEG = 30`, `FLASH_MS = 700`, motion fallback after `1500` ms.
- Round lengths 30 / 60 / 90 / 120 s, default 60. Last 10 s: red timer + tick.
- localStorage keys: `charadas.v1.used.<categoryId>`, `charadas.v1.duration`, `charadas.v1.muted`.
- Palette: pine `#0b3d2c`, candy red `#e3263b`, cranberry `#a3122a`, holly `#1fa463`, gold `#ffc93c`, snow `#fffaf0`, frost `#9fdcff`; correct flash `#2fd27a` + "✓ ¡Correcto!", pass flash `#e3263b` + "↷ ¡Paso!". Font: Lilita One (OFL), self-hosted.
- More localStorage keys: `charadas.v1.music`, `charadas.v1.sfx` (both default on).
- Machine limits for music generation (from `hagale-pues/docs/HANDOFF.md`): free disk must stay ≥ 4 GB; one model process at a time under `/tmp/hagale-gpu.lock`; 10 GB per-process memory watchdog (`scripts/run_jobs.sh` does both).
- Words per category ≥ 40 (villancicos ≥ 30), no duplicates within a category after `normalize()`.
- Dev-only URL override `?segundos=N` sets the round length (for browser tests). Not shown in UI.

## Review Focus

1. **Music loop seam:** an audible gap or click each loop is the most noticeable audio fault. Checks in Task 5 (seam step) and Task 6 (decoded length).
2. **iPhone audio:** first sound must work after the "Jugar" tap (context resumed inside the tap handler); music must stop while the page is hidden. Checks in Task 6 and Task 7.
3. **Long words on a short landscape screen** (`Faltan cinco pa' las doce` at 844×390): the word must fit without overflow. Check in Task 7.
4. **Player holds the tilt through the flash:** exactly one point, no double count. Test in Task 2.
5. **Phone locked or app switched mid-round:** the timer and music pause; the round does not end while hidden. Tests in Task 4 and Task 7.
Also covered (not in the top five): null `deviceorientation` events → button fallback (Tasks 2, 7); bad localStorage (Task 3).

---

### Task 1: Project scaffold and word data

**Files:**
- Create: `package.json`, `.gitignore` (`.DS_Store`, `node_modules/`, `.playwright-mcp/`), `js/words.js`, `js/text.js`
- Test: `tests/words.test.js`

**Interfaces:**
- Produces: `js/text.js` → `export function normalize(s: string): string` (lowercase, NFD + strip combining marks, strip punctuation `¡!¿?.,'"`, collapse whitespace, trim).
- Produces: `js/words.js` → `export const CATEGORIES: { id: string, name: string, emoji: string, description: string, words: string[] }[]` in this order: `nacimiento`, `tradiciones`, `comida`, `villancicos`, `personajes`, `acciones`; and `export const MIX = { id: 'mezcla', name: 'Mezcla', emoji: '🎁', description: 'Un poco de todo' }`.

- [ ] **Step 1: Write failing tests** in `tests/words.test.js`:
  - `normalize('¡Los Peces en el Río!') === 'los peces en el rio'`; `normalize("pa' las  doce") === 'pa las doce'`.
  - Category ids equal `['nacimiento','tradiciones','comida','villancicos','personajes','acciones']`.
  - Each category: `words.length >= 40` (`villancicos >= 30`); every word is a non-empty trimmed string; `new Set(words.map(normalize)).size === words.length`.
  - Every category has non-empty `name`, `emoji`, `description`; `MIX.id === 'mezcla'`.
- [ ] **Step 2: Run** `npm test` → FAIL (modules missing).
- [ ] **Step 3: Write `js/text.js` and `js/words.js`.** Word rules: names, descriptions, and samples from the spec's Categories section; guessable by a 9-year-old or actable by an adult; natural Spanish articles ("el pesebre"); `nacimiento` only from Luke 1–2 and Matthew 1–2 (plus universally known Nativity scene items such as the burro and the buey); `villancicos` only real, widely known titles — leave a title out when not sure it is exact; `acciones` are verb phrases that can be acted out.
- [ ] **Step 4: Run** `npm test` → all PASS.
- [ ] **Step 5: Commit** `feat: scaffold project and Christmas word lists`.

### Task 2: Tilt detector

**Files:**
- Create: `js/tilt.js`
- Test: `tests/tilt.test.js`

**Interfaces:**
- Produces:
  - `export const TILT = { TRIGGER_DEG: 35, REARM_DEG: 15, CALIBRATION_MS: 300, CALIBRATION_CLAMP_DEG: 30 }`
  - `export function elevationDeg(beta: number|null, gamma: number|null): number|null` — `asin(cos β · cos γ)` in degrees; `null` if either input is null/NaN.
  - `export function calibrationAngle(samples: {t: number, elev: number}[], nowMs: number): number` — mean of samples with `t >= nowMs - 300`, clamped to [−30, 30]; `0` if none.
  - `export function createTiltDetector(a0: number): { update(elev: number, locked?: boolean): 'correct'|'pass'|null }` — `delta = elev - a0`; `|delta| < 15` sets armed; when armed and not locked, `delta <= -35` → disarm, return `'correct'`; `delta >= 35` → disarm, return `'pass'`. Starts armed.

- [ ] **Step 1: Write failing tests** in `tests/tilt.test.js` (use tolerance 1e-6 for floats):
  - `elevationDeg(0, 0) ≈ 90`; `elevationDeg(90, 0) ≈ 0`; `elevationDeg(0, 90) ≈ 0`; `elevationDeg(0, -90) ≈ 0`; `elevationDeg(180, 0) ≈ -90`; `elevationDeg(130, 0) ≈ -40`; `elevationDeg(50, 0) ≈ 40`.
  - Wrap continuity: `elevationDeg(160, -88) ≈ elevationDeg(20, 92)`.
  - `elevationDeg(null, null) === null`; `elevationDeg(10, NaN) === null`.
  - `calibrationAngle([{t:0,elev:50},{t:800,elev:4},{t:900,elev:6}], 1000) === 5`; all samples 50 in window → `30`; `[]` → `0`.
  - Detector `a0 = 0`: `update(-10)` null; `update(-34.9)` null; `update(-35)` `'correct'`; `update(-40)` null; `update(-20)` null; `update(-10)` null (re-arms); `update(-36)` `'correct'`; then `update(0)`, `update(35)` `'pass'`.
  - Detector `a0 = 20`: `update(-15)` `'correct'`.
  - Hold through flash: after `'correct'`, `update(-40, true)` null ×5, `update(-40)` null (still disarmed).
  - Tilt during lock after neutral: after `'correct'`, `update(0, true)` null, `update(-40, true)` null, `update(-40, false)` `'correct'`.
- [ ] **Step 2: Run** `node --test tests/tilt.test.js` → FAIL.
- [ ] **Step 3: Implement `js/tilt.js`** per Interfaces.
- [ ] **Step 4: Run** `npm test` → all PASS.
- [ ] **Step 5: Commit** `feat: add tilt detector`.

### Task 3: Word deck

**Files:**
- Create: `js/deck.js`
- Test: `tests/deck.test.js`

**Interfaces:**
- Consumes: `CATEGORIES`, `MIX` shape from Task 1; `normalize` not needed.
- Produces: `export function createDeck({ categories, storage, random = Math.random }): { draw(categoryId: string): { categoryId: string, word: string } }`
  - `storage` is localStorage-shaped (`getItem`, `setItem`, `removeItem`). Wrap every call in try/catch; on any failure keep state in an in-memory map. Bad JSON → empty list.
  - Used list key `charadas.v1.used.<id>`, a JSON array of words. A draw marks the word used at once.
  - `draw('mezcla')`: pool = all unused `{categoryId, word}` pairs across categories; if empty, clear every category's used list.
  - Exhausted single category: clear its used list, then draw from all words except the last drawn word.
  - Pool order: categories in array order, words in array order. Pick: `pool[Math.floor(random() * pool.length)]`.

- [ ] **Step 1: Write failing tests** with a fake storage (`Map`-backed) and categories `a: ['uno','dos','tres']`, `b: ['cuatro','cinco']`:
  - Three draws from `a` return all three words, no repeat.
  - New deck with the same storage after 2 draws of `a` → third draw is the remaining word.
  - Exhaustion with `random = () => 0`: draw 3 from `a`; 4th draw ≠ the 3rd word.
  - `draw('mezcla')` with `random = () => 0.99` returns `{categoryId:'b', word:'cinco'}` and `storage.getItem('charadas.v1.used.b')` contains `'cinco'`.
  - Five mix draws cover all 5 pairs; 6th draw works (lists cleared).
  - Storage whose methods all throw → 3 draws from `a` still return 3 distinct words.
  - `getItem` returns `'{bad json'` → draw returns a word from `a`.
- [ ] **Step 2: Run** `node --test tests/deck.test.js` → FAIL.
- [ ] **Step 3: Implement `js/deck.js`.**
- [ ] **Step 4: Run** `npm test` → all PASS.
- [ ] **Step 5: Commit** `feat: add word deck with persistent no-repeat draws`.

### Task 4: Round timer and results

**Files:**
- Create: `js/round.js`
- Test: `tests/round.test.js`

**Interfaces:**
- Produces:
  - `export function createRound(durationMs: number): { start(now), pause(now), resume(now), remainingMs(now): number, isOver(now): boolean, isPaused: boolean, record(item: {categoryId, word}, correct: boolean), finish(onScreen: {categoryId, word}|null): { score: number, results: {categoryId, word, correct}[] } }` — deadline math from `now` values passed in (callers pass `performance.now()`); `remainingMs` never below 0; while paused, remaining is frozen.
  - `export function formatTime(ms: number): string` — `m:ss` of `Math.ceil(ms/1000)` seconds.
  - `export function rating(score: number): { stars: 0|1|2|3, title: string }` — 0–3 → 0 "¡Duende dormilón!"; 4–7 → 1 "¡Duende aprendiz!"; 8–11 → 2 "¡Reno veloz!"; 12+ → 3 "¡Santa legendario!".

- [ ] **Step 1: Write failing tests:**
  - `createRound(60000)`, `start(0)`: `remainingMs(10000) === 50000`; `isOver(59999) === false`; `isOver(60000) === true`; `remainingMs(70000) === 0`.
  - Pause at 10000, `remainingMs(40000) === 50000`, `isOver(100000) === false` while paused; resume at 40000 → `remainingMs(45000) === 45000`.
  - `record(x,true)`, `record(y,false)`, `finish(z)` → `score === 1`, results `[x✓, y✗, z✗]` in order; `finish(null)` adds nothing.
  - `rating(0)` → 0 ★ dormilón; `rating(3)` → 0; `rating(4)` → 1 aprendiz; `rating(11)` → 2 reno; `rating(12)` → 3 Santa; `rating(30)` → 3.
  - `formatTime(60000) === '1:00'`; `formatTime(59001) === '1:00'`; `formatTime(9000) === '0:09'`; `formatTime(0) === '0:00'`.
- [ ] **Step 2: Run** `node --test tests/round.test.js` → FAIL.
- [ ] **Step 3: Implement `js/round.js`.**
- [ ] **Step 4: Run** `npm test` → all PASS.
- [ ] **Step 5: Commit** `feat: add round timer and results`.

### Task 5: Generate the music

**Files:**
- Create: `tools/music/jobs.json`, `tools/music/finalize.py`, `tools/music/README.md`, `audio/menu.mp3`, `audio/juego.mp3`, `audio/fiesta.mp3`, `audio/music.json`

**Interfaces:**
- Produces: `audio/music.json` → `{ "menu": { "file": "audio/menu.mp3", "loop": true, "loopSeconds": 38.4, "gain": 0.7 }, "juego": { ..., "loopSeconds": <16 bars at 140>, "gain": 0.35 }, "fiesta": { "file": "audio/fiesta.mp3", "loop": false, "gain": 0.9 } }`. `loopSeconds` is the exact cut length written by `finalize.py`.

Generator dir: `G=/Users/jhendrickson/Code/Personal/hagale-pues/experiments/music`.

- [ ] **Step 1: Write `tools/music/jobs.json`** in the `gen.py` job format (`name`, `lyrics: "[Instrumental]"`, `caption`, `bpm`, `keyscale`, `timesignature: "4"`, `duration`, `seeds`). Names `charadas_menu` (100 BPM, G major, 60 s), `charadas_juego` (140 BPM, C major, 45 s), `charadas_fiesta` (120 BPM, D major, 15 s); seeds `[1, 2, 3, 4]`. Captions from the spec's Audio table, each ending with `instrumental, no vocals`.
- [ ] **Step 2: Pre-checks:** `df -h ~` shows ≥ 6 GB free; `ls -d /tmp/hagale-gpu.lock` → absent (or wait: the runner waits on its own).
- [ ] **Step 3: Generate:** `$G/scripts/run_jobs.sh /Users/jhendrickson/Code/Personal/charadas-navidad/tools/music/jobs.json` (background, then wait for exit). Expected: 12 files `$G/raw/charadas_*_s{1..4}.wav`; last line of `$G/raw/memory.log` shows `rc=0 watchdog_killed=0`.
- [ ] **Step 4: Write `tools/music/finalize.py`** (run with `$G/verify/.venv/bin/python`), reusing the method of `$G/scripts/finalize.py`: for each take, mlx-whisper large-v3-turbo-q4 (`HF_HOME=$G/.hf`) transcript; librosa tempo; pick per spec rule (no words, tempo ±5 % or half/double, lowest seed); constant `PICKS` dict overrides the pick. Loops: cut 16 bars on the fitted grid, 30 ms equal-power crossfade tail→head. Fanfare: trim trailing silence, cap 8 s, 0.4 s fade-out. Gain to −16 LUFS, true peak ≤ −1 dBTP. Write MP3 (LAME VBR q2) to `audio/` and `audio/music.json`. Print a table: track, seed, duration, LUFS, true peak, tempo, Whisper text.
- [ ] **Step 5: Run and verify** (independent tools): `ffmpeg -i audio/<t>.mp3 -af ebur128=peak=true -f null -` → I between −17 and −15 LUFS, peak ≤ −1 dBFS for each; `ffprobe` durations: menu 38.4 ± 0.06 s, juego loopSeconds ± 0.06 s, fiesta ≤ 8.1 s; each file ≤ 1.5 MB; Whisper text empty or only filler like "♪" for every picked take; loop seam: `finalize.py` prints the seam step ratio (as in the hagale report) and each loop is < 1.0× the 99th-percentile sample step.
- [ ] **Step 6: Write `tools/music/README.md`**: how to regenerate and how to swap a seed (`PICKS`). Delete the 12 raw takes from `$G/raw/` (they are only inputs; about 120 MB).
- [ ] **Step 7: Commit** `feat: add ACE-Step Christmas music`.

### Task 6: Audio engine, sound effects, sound board

**Files:**
- Create: `js/audio.js`, `js/sfx.js`
- Modify: `index.html` (sound board screen `#sonidos`, shown only when the URL has `?sonidos`; Task 7 builds the rest of the page around it)

**Interfaces:**
- Consumes: `audio/music.json` (Task 5).
- Produces (`js/audio.js`): `export function createAudio({ musicOn: boolean, sfxOn: boolean }): { unlock(): Promise<void>, loadMusic(): Promise<void>, playMusic(name: 'menu'|'juego'|'fiesta'|null, fadeMs = 400): void, pauseMusic(): void, resumeMusic(): void, setMusicOn(b), setSfxOn(b), sfx(name: SfxName): void, ctx: AudioContext }`. `unlock()` creates/resumes the context and sets `navigator.audioSession.type = 'playback'` when present; it must be called synchronously at the start of a tap handler. `playMusic('fiesta')` plays once, then returns to `menu`.
- Produces (`js/sfx.js`): `export const SFX_NAMES = ['tap','select','count','go','correct','pass','tick','timeUp','countUp','star','confetti']` and `export function playSfx(ctx: BaseAudioContext, dest: AudioNode, name: string, when = ctx.currentTime, opts = {}): number` (returns the sound length in seconds; `countUp` takes `opts.step` for rising pitch). Works with `OfflineAudioContext` for tests.

- [ ] **Step 1: Implement** `js/sfx.js` per the spec's sound-effects table and `js/audio.js` per Interfaces. Add the `#sonidos` board: one big button per track and per SFX name.
- [ ] **Step 2: SFX render check (Playwright, page JS):** for each `SFX_NAMES` entry, render into `new OfflineAudioContext(1, 44100*2, 44100)` → peak abs sample in (0.05, 1.0) and RMS > 0.005. Expected: 11/11 pass; print the peaks.
- [ ] **Step 3: Music decode check (Playwright):** `loadMusic()` then for `menu` and `juego`, decoded buffer duration vs `loopSeconds`: `|buffer.duration - loopSeconds| ≤ 0.01`, or loop points are set so `loopEnd - loopStart` equals `loopSeconds` within 0.001. Print values.
- [ ] **Step 4: Unlock/visibility check (Playwright):** before any tap, `ctx` is absent or `suspended`; after clicking "Jugar", `ctx.state === 'running'`; stub `document.hidden = true` + dispatch `visibilitychange` → music gain node value reaches 0 / source stopped within 500 ms.
- [ ] **Step 5: Commit** `feat: add audio engine, synthesized sound effects, sound board`.

### Task 7: Gamified screens and device integration

**Files:**
- Create: `index.html`, `css/styles.css`, `css/anim.css`, `js/main.js`, `js/device.js`, `js/confetti.js`, `js/fx.js`, `fonts/lilita-one.woff2` (from `https://cdn.jsdelivr.net/npm/@fontsource/lilita-one/files/lilita-one-latin-400-normal.woff2`; check it starts with `wOF2`), `fonts/OFL.txt`

**Interfaces:**
- Consumes: Tasks 1–4, 6.
- Produces (`js/device.js`): `enterFullscreen(): Promise<void>` (no-throw; `{ navigationUI: 'hide' }`), `lockLandscape(): Promise<void>` (no-throw), `requestMotionPermission(): Promise<'granted'|'denied'|'not-needed'>`, `isIOS(): boolean`, `isStandalone(): boolean`, `isLandscape(): boolean`, `prefersTilt(): boolean` (`(pointer: coarse)`), `onOrientation(cb: (beta, gamma) => void): () => void`, `createWakeLock(): { acquire(): Promise<void>, release(): void }` (re-acquires on `visibilitychange` while held), `vibrate(pattern: number|number[]): void` (no-op when absent).
- Produces (`js/confetti.js`): `fireConfetti(canvas: HTMLCanvasElement, { count = 160, durationMs = 2500 }): Promise<void>`.
- Produces (`js/fx.js`): `starBurst(x, y)`, `flyPlusOne(fromEl, toEl)`, `shake(el)`, `fitText(el)` (lower `font-size` until `scrollWidth <= clientWidth` and `scrollHeight <= clientHeight`); all no-motion under `prefers-reduced-motion` except `fitText`.

Implement the spec sections Screens, Look and feel (gamified), Audio (which track and SFX play where), and Device features as written (the "Jugar" tap sequence, iPhone home-screen tip, round-length pills, Música/Efectos toggles, credit line, re-entering full screen at round start). Use the impeccable skill for visual craft within the spec's palette, font, and component list.

Screen ids: `#inicio`, `#categorias`, `#preparacion`, `#juego`, `#resultados`, `#sonidos`; overlays `#flash`, `#pausa`. `main.js` holds a small state machine: `inicio → categorias → preparacion → juego → resultados`. In `juego`, a `requestAnimationFrame` loop updates the timer; orientation samples feed `createTiltDetector` with `locked` true during the flash; `fitText` runs on each new word. `visibilitychange` hidden or portrait (tilt mode) → pause overlay + `pauseMusic()`.

- [ ] **Step 1: Build the files.** Start a server: `python3 -m http.server 8123` (background) from the repo root.
- [ ] **Step 2: Desktop check (Playwright, 1280×800, `http://localhost:8123/?segundos=6`):** Jugar → Categorías shows 7 gift cards → click Comida → countdown → after the word shows, press ArrowRight, wait 800 ms, ArrowRight, wait 800 ms, ArrowLeft → wait for `#resultados`. Expected: score shows `2`, 0 stars, title "¡Duende dormilón!"; 4 result chips (2 ✓, 2 ✗ including the on-screen word); a confetti canvas drew pixels (read back non-transparent pixels > 0 during the cannon). Console has no errors. Screenshot every screen.
- [ ] **Step 3: Phone tilt check (Playwright, 844×390, `isMobile`, `hasTouch`, `?segundos=8`):** after Jugar, dispatch `new DeviceOrientationEvent('deviceorientation', {beta, gamma})` every 50 ms from page JS: neutral `(90, 0)` through the countdown, then `(130, 0)` 400 ms, `(90, 0)` 800 ms, `(50, 0)` 400 ms, `(90, 0)` until end. Expected: 1 ✓, 1 ✗ from the pass, plus the on-screen ✗; flash overlays green "✓ ¡Correcto!" then red "↷ ¡Paso!" (screenshots).
- [ ] **Step 4: Hold-through-flash check:** as Step 3 but hold `(130, 0)` for 2000 ms → exactly 1 ✓.
- [ ] **Step 5: Pause checks:** mid-round resize to 390×844 → `#pausa` visible, timer text frozen for 3 s, music paused; resize back, Continuar → countdown, round resumes. Then stub `document.hidden = true`, dispatch `visibilitychange` → `#pausa` visible.
- [ ] **Step 6: Fallback check:** 844×390 mobile, send only `{beta: null, gamma: null}` events → within 2 s the text "No se detectó el movimiento — usa los botones." and the two buttons show.
- [ ] **Step 7: Long-word check:** set the word to `Faltan cinco pa' las doce`, run `fitText` at 844×390 and 667×375 → no overflow; font size ≥ 40 px.
- [ ] **Step 8: Reduced-motion check:** `emulateMedia({ reducedMotion: 'reduce' })`, play to results → confetti canvas stays empty; word card has no running animations after entrance (`el.getAnimations().length === 0` after 300 ms).
- [ ] **Step 9: Run** `npm test` → all PASS.
- [ ] **Step 10: Commit** `feat: add gamified screens with tilt and button controls`.

### Task 8: Home-screen manifest, icons, README

**Files:**
- Create: `manifest.webmanifest`, `icons/icon.svg`, `icons/icon-192.png`, `icons/icon-512.png`, `icons/apple-touch-icon.png` (180), `README.md`
- Modify: `index.html` (`<link rel="manifest">`, `apple-touch-icon`, `apple-mobile-web-app-capable`, `apple-mobile-web-app-status-bar-style` = `black-translucent`, `apple-mobile-web-app-title` = `Charadas`, `theme-color` `#0b3d2c`, `viewport-fit=cover`)

Manifest: `name` "Charadas Navideñas", `short_name` "Charadas", `lang` "es", `start_url` "./", `scope` "./", `display` "fullscreen", `background_color` `#0b3d2c`, `theme_color` `#0b3d2c`, the 3 PNG icons (512 with `purpose: "any maskable"`). Icon: a gift box with a Santa hat in the palette. Render PNGs by screenshotting `icon.svg` with Playwright at each size; fallback `qlmanage -t -s <size>`.

README (English, for the owner): how to play, how to edit `js/words.js`, `npm test`, local run (`python3 -m http.server`), the `?segundos=N` and `?sonidos` URLs, how music was made (link `tools/music/README.md`), credits (ACE-Step MIT; Lilita One OFL), iPhone "Agregar a inicio" note, the Pages URL.

- [ ] **Step 1: Create files.**
- [ ] **Step 2: Verify:** `sips -g pixelWidth -g pixelHeight icons/*.png` shows 192, 512, 180; `node -e "JSON.parse(require('fs').readFileSync('manifest.webmanifest'))"` exits 0; Playwright on `http://localhost:8123/` → manifest, every icon, font, and audio URL returns 200.
- [ ] **Step 3: Commit** `feat: add web app manifest, icons, README`.

### Task 9: Deploy to GitHub Pages

- [ ] **Step 1: Create the public repo and push:** `gh repo create justintunev7/charadas-navidad --public --source . --push`. Read back: `gh repo view justintunev7/charadas-navidad --json visibility,defaultBranchRef` → `PUBLIC`, `main`.
- [ ] **Step 2: Enable Pages:** `gh api -X POST repos/justintunev7/charadas-navidad/pages -f 'source[branch]=main' -f 'source[path]=/'`. Read back: `gh api repos/justintunev7/charadas-navidad/pages` → `source.branch == "main"`, `html_url` present.
- [ ] **Step 3: Wait for the build:** poll `gh api repos/justintunev7/charadas-navidad/pages/builds/latest --jq .status` until `built` (Monitor).
- [ ] **Step 4: Verify the live site:** `curl -sS -o /dev/null -w '%{http_code}'` → `200` for `/`, `audio/menu.mp3`, `fonts/lilita-one.woff2`; page body contains `Charadas Navideñas`; Playwright on the live URL repeats Task 7 Step 2 (`?segundos=6`) → results screen appears, no console errors.
- [ ] **Step 5: Owner checklist (cannot be done by the builder):** give the owner the URL and this list: (1) open `?sonidos` and listen to the 3 tracks and 11 effects — swap any music seed or effect you dislike; (2) iPhone Safari — Jugar asks for motion permission, music starts, tilt down = ✓, tilt up = pass, the team can hear clues over the game music; (3) "Agregar a inicio", open from the home screen → no address bar; the screen stays on for a full 60 s round; (4) Android Chrome if available — full screen in landscape; (5) read the word lists in `js/words.js`.
