# Charadas Navideñas — Design

Date: 2026-12-11

## Intent

A Christmas charades game for one family party. Players are mixed ages; most are Colombian; all are Christian. It plays like the "Heads Up" style phone apps: one player holds the phone on the forehead with the screen toward the team, the team gives clues, and the player tilts the phone down for a correct guess or up to pass. On a desktop, buttons replace the tilt.

## Goals

- All game text in Spanish. Neutral Spanish by default; Colombian Spanish when a word needs a region (natilla, buñuelos, novena, aguinaldos, velitas, año viejo).
- Six Christmas categories plus a mixed category, chosen before each round. One category is the Biblical Nativity.
- Tilt control on phones (iPhone Safari and Android Chrome). Button and keyboard control on desktop.
- Full screen with no address bar.
- Frontend only: static files, no server code, no database, no accounts.
- Christmas background music on the menus and during the game; celebration sounds; tap and game sound effects.
- A very "gamified" look: wacky components, springy animations, bright fun colors.

## Non-goals

- Teams, cumulative scoreboards, player names.
- Custom word lists made in the UI (the owner edits `js/words.js`).
- Offline play (service worker). Possible later.
- Other languages, analytics, ads.

## Anti-goals (a failure even if it works)

- False tilt triggers while the player only moves the head a little, or missed triggers on a clear tilt.
- Words that kids cannot act or guess in most rounds, or words that need a region other than Colombia to understand.
- Repeated words in one party before a category runs out.
- The screen goes to sleep during a round.
- Music so loud or busy that the team cannot hear each other give clues.
- Animation that makes the word harder to read while the player's team looks at it.

## Constraints

- Motion data is only available on HTTPS pages. iPhone needs `DeviceOrientationEvent.requestPermission()` from a tap.
- iPhone Safari does not support the Fullscreen API for page elements and cannot lock orientation. The only way to hide the address bar on iPhone is "Agregar a inicio" (home-screen web app).
- Android Chrome supports `requestFullscreen()` and `screen.orientation.lock('landscape')` while in full screen.
- No runtime dependencies. No build step.

## Approaches considered

1. **Static HTML/CSS/JS with ES modules, no build** — chosen. Smallest thing that works; edit a word, push, done.
2. Vite + TypeScript — rejected: a build step and `node_modules` for ~5 screens.
3. Offline PWA with service worker — rejected for now: stale-cache confusion after word edits outweighs the benefit at one party.

## Hosting

Public GitHub repo `charadas-navidad` under the owner's account (owner chose public; Pages on a private repo needs a paid plan), GitHub Pages from `main` branch root. URL: `https://<owner>.github.io/charadas-navidad/`. HTTPS is automatic.

## Screens

All screens are `<section>` elements in `index.html`; one is visible at a time.

1. **Inicio** — title, "Jugar" button, one-line how-to. On iPhone Safari outside home-screen mode, a tip: "Para pantalla completa: toca Compartir → Agregar a inicio."
   - The "Jugar" tap does: request full screen (if supported), lock landscape (if supported, errors ignored), request motion permission (iPhone), then go to Categorías.
2. **Categorías** — a grid of 7 cards (emoji + name + short description). Round length selector: 30 / 60 / 90 / 120 s, default 60, saved in localStorage. Tap a card to start.
3. **Preparación** — "Pon el teléfono en tu frente" with an illustration. If the phone is in portrait: "Gira el teléfono" and wait. When in landscape: 3-2-1 countdown, then calibrate and start. Desktop: "¿Listos?" and the countdown starts at once.
4. **Juego** — the word in very large type, the timer in a corner, the category name small. Last 10 s: timer is red, a tick sound per second.
   - Correct: full-screen green flash "✓ ¡Correcto!" for 700 ms, chime, vibration (Android). Pass: red flash "↷ ¡Paso!" for 700 ms, low buzz. Input is ignored during the flash. The timer does not stop.
   - Desktop/button mode: two large buttons, "Pasar" (left, red) and "¡Correcto!" (right, green). Keys: Right arrow, Down arrow, Space, Enter = correct; Left arrow, Up arrow = pass. A pause button in a corner.
   - Pause: if the phone turns to portrait or the page becomes hidden, the timer stops and a pause overlay shows "Continuar" and "Terminar ronda". "Continuar" waits for landscape, then a 3-2-1 countdown and a new calibration.
5. **Tiempo / Resultados** — "¡Tiempo!" for 1.5 s, then the score (number correct) and the list of words in order, marked ✓ (green) or ✗ (gray). The word on screen when time ran out counts as ✗. Buttons: "Otra ronda" (same category) and "Categorías".

## Tilt detection

Use `deviceorientation` (beta, gamma), which follows the same spec on iOS and Android.

- The vertical component of the screen normal is `e = cos(beta) · cos(gamma)`. Flat face-up = +1, vertical = 0, face-down = −1. This is continuous, so it does not have the ±90° gamma wrap that occurs when a phone stands in landscape, and it does not depend on which landscape side is up.
- Elevation angle `a = asin(e)` in degrees.
- Calibration: at the end of the countdown, `a0` = mean of the last 300 ms of samples, clamped to [−30°, +30°].
- `delta = a − a0`. Screen tips toward the floor (head down) → `delta` negative → **correct** when `delta ≤ −35°`. Screen tips toward the ceiling (head up) → **pass** when `delta ≥ +35°`.
- Re-arm: after a trigger, a new trigger is possible only after `|delta| < 15°` (back to neutral) **and** the 700 ms flash has ended.
- The detector is a pure function/state machine in `js/tilt.js` with no DOM access, so it is unit tested with sample streams.
- Fallback: if no `deviceorientation` event with non-null beta arrives within 1500 ms after permission, or permission is denied, use button mode and show "No se detectó el movimiento — usa los botones."

Mode choice: devices with `(pointer: coarse)` try tilt mode. Others use button mode.

## Word decks

- Data in `js/words.js`: `export const CATEGORIES = [{ id, name, emoji, description, words: [string] }]`.
- Each category has at least 40 words (villancicos at least 30), no duplicates in a category (case- and accent-insensitive).
- Draw: random unused word for the category. Used words (shown, correct or pass) are saved in localStorage (`charadas.v1.used.<id>`), so they do not repeat in the party across reloads. When all are used, the used list is cleared and drawing restarts, but the last shown word is not drawn first.
- "Mezcla": draws from all categories; the used word goes into the used list of its own category.
- The deck logic is pure in `js/deck.js` with an injected storage object, for unit tests.

## Categories

| id | Name | Emoji | Content |
|---|---|---|---|
| nacimiento | El Nacimiento | ⭐ | Biblical Christmas: people, places, objects, events from Luke 1–2 and Matthew 1–2 |
| tradiciones | Tradiciones | 🕯️ | December customs; Colombian ones included |
| comida | Comida navideña | 🍮 | Christmas food and drinks |
| villancicos | Villancicos y canciones | 🎶 | Well-known carols and December songs |
| personajes | Personajes y objetos | 🎅 | Secular Christmas characters and things |
| acciones | ¡A actuar! | 🎭 | Actions to act out |
| mezcla | Mezcla | 🎁 | All of the above |

Samples (final lists in `js/words.js`, reviewed by the owner after the build):
- nacimiento: María, José, el Niño Jesús, Belén, el pesebre, el ángel Gabriel, los pastores, los Reyes Magos, la estrella de Belén, oro, incienso y mirra, el rey Herodes, "no hay lugar en el mesón", la huida a Egipto, Isabel, Emanuel.
- tradiciones: la novena de aguinaldos, el Día de las Velitas, el árbol de Navidad, el alumbrado, el amigo secreto, quemar el año viejo, las doce uvas, la Nochebuena, el Día de los Inocentes.
- comida: natilla, buñuelos, hojuelas, tamales, lechona, pernil, pavo, ponche, galletas de jengibre, sabajón, arroz con leche, chocolate caliente.
- villancicos: Noche de paz, Los peces en el río, El burrito sabanero, Campana sobre campana, El tamborilero, Feliz Navidad, Tutaina, A la nanita nana, Faltan cinco pa' las doce, El año viejo.
- personajes: Papá Noel, Rodolfo el reno, un duende, el Grinch, un muñeco de nieve, el trineo, un bastón de caramelo, una bota navideña, el muérdago, una esfera.
- acciones: envolver un regalo, decorar el árbol, rezar la novena, cantar villancicos, comer buñuelos, correr con la maleta (agüero de Año Nuevo), armar el pesebre, abrir regalos, hacer un muñeco de nieve.

Word style: mixed-age friendly; each word should be guessable by a 9-year-old or actable by an adult. Articles included where natural in Spanish ("el pesebre"), because players say them.

## Look and feel (gamified)

- **Font:** Lilita One (SIL OFL), self-hosted `fonts/lilita-one.woff2`, for titles, buttons, and the word. System sans-serif for small text.
- **Palette (classic Christmas, saturated for a game feel):** deep pine background `#0b3d2c` with a warm radial glow, candy red `#e3263b`, cranberry `#a3122a`, holly green `#1fa463`, bright gold `#ffc93c`, snow white `#fffaf0`, frost blue `#9fdcff` (accent only: snow, ice, sparkles). Candy-cane red/white stripes on the timer and selected pills. Category cards: red, green, gold, cranberry, frost, candy-cane stripe, and gold-on-red for Mezcla. Correct flash = bright holly `#2fd27a` with "✓ ¡Correcto!"; pass flash = candy red `#e3263b` with "↷ ¡Paso!". The text and icon carry the meaning, so red-green colorblind players can tell them apart.
- **Components:**
  - Chunky 3D buttons: thick darker bottom edge; on press they squash down and spring back.
  - Logo "Charadas Navideñas" with a Santa hat on the "C"; it wobbles when idle.
  - A string of twinkling colored lights along the top of menu screens; light snowfall.
  - Category cards look like gift boxes with a ribbon, tilted ±3° in alternation, with a slow idle bob. A tap shakes the box, pops the lid, and goes to Preparación.
  - Round-length selector as fat pill toggles; music and sound toggles as round icon buttons.
  - Countdown numbers slam in (scale 3 → 1 with overshoot) with a ring burst; "¡YA!" at the end.
  - Timer: a candy-cane striped bar that drains. Last 10 s: it pulses red and shakes a little.
  - Correct: green flash, a star burst, and a "+1" that flies to a bouncing score badge. Pass: red flash and the word card swooshes out to the side with a wobble.
  - Results: a confetti cannon (own canvas code), the score counts up with ticks, then 0–3 stars stamp in with a funny title, then the word chips pop in one by one.
- **Star rating and titles:** 0–3 correct = 0 ★ "¡Duende dormilón!"; 4–7 = 1 ★ "¡Duende aprendiz!"; 8–11 = 2 ★ "¡Reno veloz!"; 12+ = 3 ★ "¡Santa legendario!".
- **Readability rule:** while a word shows, it sits still on a solid color card in large snow-white Lilita One with a dark outline. Only its entrance animates (≤ 250 ms).
- **Motion:** CSS transitions/keyframes and the Web Animations API with springy overshoot curves. With `prefers-reduced-motion`, no shake, no confetti, no bob; fades only.
- **Haptics (where `navigator.vibrate` exists):** correct 60 ms; pass 30-30-30 ms; time's up 200 ms.

## Audio

All audio plays through one Web Audio `AudioContext` created and resumed on the "Jugar" tap. On iPhone, `navigator.audioSession.type = 'playback'` when supported, so the ring/silent switch does not mute the game. Two toggles on Categorías: **Música** and **Efectos** (localStorage `charadas.v1.music`, `charadas.v1.sfx`, both on by default).

**Music** — generated locally with ACE-Step 1.5 turbo through the existing capped pipeline in `hagale-pues/experiments/music` (GPU lock, 10 GB watchdog). Instrumental only. Generator jobs and the finalize script are committed in `tools/music/`; only the final MP3 files ship in `audio/`.

| Track | Use | Prompt direction | BPM / key | Shipped length |
|---|---|---|---|---|
| `menu` | Inicio, Categorías, Resultados (after the fanfare) | festive Colombian December party music: tropical cumbia rhythm, sleigh bells, brass, accordion, guacharaca, maracas, bright and happy | 100, G major | loop, 16 bars = 38.4 s |
| `juego` | Preparación and Juego | playful upbeat game-show Christmas music: fast sleigh bells, pizzicato strings, glockenspiel, bouncy bass | 140, C major | loop, 16 bars ≈ 27.4 s |
| `fiesta` | Results fanfare | triumphant festive brass fanfare, sleigh bells, glockenspiel, timpani roll, short ending | 120, D major | ≤ 8 s, fade-out |

- 4 seeds per track. Automatic pick: no clipping after gain, Whisper (Spanish and English) finds no words, measured tempo within ±5 % of the request (or half/double). Among those, the lowest seed number. The owner listens on the sound board and can swap a seed (one line in `tools/music/finalize.py`).
- Loops are cut on the fitted beat grid with a 30 ms equal-power crossfade of the tail into the head, then looped gaplessly with `AudioBufferSourceNode.loop` and explicit `loopStart`/`loopEnd` from `audio/music.json`.
- Loudness: music files at −16 LUFS integrated, true peak ≤ −1 dBTP. Playback gain: menu 0.7, juego 0.35 (the team must hear the clues), fiesta 0.9.
- Transitions: 400 ms crossfade between tracks. Music pauses with the pause overlay and when the page is hidden.
- Credit line on Inicio: "Música creada con IA (ACE-Step)."

**Sound effects** — synthesized in `js/sfx.js` with Web Audio (no files, no latency):

| Sound | When | Character |
|---|---|---|
| `tap` | every button/card tap | short bubbly pop |
| `select` | category chosen | rising blip + small sleigh-bell shake |
| `count` / `go` | 3-2-1 / "¡YA!" | wood-block beep / higher bright chord |
| `correct` | correct | bell arpeggio up + sparkle |
| `pass` | pass | cartoon "boing" sliding down |
| `tick` | each of the last 10 s | wood-block tick |
| `timeUp` | time ends | buzzer + slide whistle down |
| `countUp` | each point in the results count-up | coin blip, pitch rising |
| `star` | each star stamp | chime + thump |
| `confetti` | confetti cannon | filtered noise burst |

Sleigh bells use inharmonic sine partials with short decays plus high-pass noise. Fallback if the owner dislikes a synthesized sound: replace it with a Kenney CC0 sample in `audio/sfx/`, played through the same function name.

**Sound board:** `?sonidos` opens a hidden page with a button for each music track and sound, for the owner's listening pass.

## Device features (`js/device.js`)

- Full screen: `requestFullscreen({ navigationUI: 'hide' })` on the "Jugar" tap when available; on every later round start too if the player left full screen.
- Orientation lock: `screen.orientation.lock('landscape')` after full screen; errors ignored.
- Wake lock: `navigator.wakeLock.request('screen')` during Preparación and Juego; re-requested on `visibilitychange`.
- Home-screen mode: `manifest.webmanifest` with `display: "fullscreen"`, plus `apple-mobile-web-app-capable` and `apple-mobile-web-app-status-bar-style: black-translucent` for iPhone. Icons: 192 and 512 PNG plus a 180 PNG apple-touch-icon, rendered from one SVG.
- Viewport: `viewport-fit=cover`, safe-area padding.

## Testing

- Unit tests with `node --test` (Node built-in, no dependencies): tilt detector, deck, word-data validation (counts, duplicates, empty strings).
- Browser test with Playwright (MCP tool, not a project dependency): drive the full flow in a mobile-landscape viewport with synthetic `deviceorientation` events, and in a desktop viewport with buttons and keys.
- Audio checks in the browser: music decodes, loop lengths match `audio/music.json` within 10 ms, each SFX renders non-silent and unclipped in an `OfflineAudioContext`. Generator-side checks: ffmpeg loudness/true peak, Whisper finds no words.
- Owner listening pass on the `?sonidos` sound board.
- Real-device check by the owner on the Pages URL: one iPhone (Safari and home-screen mode) and, if available, one Android phone. This cannot be done by the builder.

## Decisions made

| Decision | Reason | Rejected |
|---|---|---|
| Tilt from `cos β · cos γ` (screen-normal elevation) | No wrap at landscape vertical; no dependence on landscape side | Raw gamma (wraps at ±90°); accelerometer gravity (sign differs between old iOS and Android) |
| Thresholds ±35°, re-arm < 15° | Typical Heads-Up feel; hysteresis prevents double triggers | Fixed absolute angles without calibration |
| Default round 60 s | Standard for the genre; kids keep focus | 90 s default |
| Used words persist in localStorage | Party may reload the page; no repeats | In-memory only |
| No teams/scoreboard | Not asked; family plays casually | Team mode |
| Movies category dropped | Latin American titles vary by country; risk of wrong titles | "Películas" category |
| Music from local ACE-Step 1.5 (owner's model), instrumental only | Owner has it; MIT weights allow use; vocals would fight the clue-giving | Stock music; songs with vocals |
| Menu music in a Colombian December party style | Most players are Colombian; it fits the party | Generic orchestral Christmas |
| SFX synthesized with Web Audio | No latency on taps; no files or licenses | AI-generated SFX (ACE-Step makes music, not short effects); stock samples (kept as fallback) |
| `audioSession.type = 'playback'` on iPhone | The party wants sound even with the silent switch on; toggles exist | Respect the silent switch |
| Classic Christmas palette (red, green, gold, white) on deep pine | Owner asked for more "Christmas-y" colors | Candy/neon palette on night blue |
| Lilita One font | Chunky, playful, and very legible for the word | Decorative script fonts (hard to read across a room) |
| `tú` in UI copy | Neutral across regions | `usted` |
| GitHub Pages from `main` root | Free HTTPS, no workflow file | Netlify (another account); Actions workflow |
| Public repo | Owner's choice; Pages on private repos needs a paid plan | Private repo |
| Timer from `performance.now()` deadlines | Interval drift and background throttling | Counting `setInterval` ticks |
| Word minimums: 40 per category, 30 for villancicos | Accuracy of real song titles matters more than count; a 60 s round uses 10–20 words | 50+ for all |
| Mezcla items are `{ categoryId, word }` pairs | Same word can appear in two categories | Global word ids |
