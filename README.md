# Charadas Navideñas

A Spanish Christmas charades game for the browser, in the style of "Heads Up". Static files only: no server, no database.

**Play:** https://justintunev7.github.io/charadas-navidad/

## How to play

1. Tap **¡Jugar!** (on iPhone, allow motion access), then pick a category.
2. Hold the phone sideways on your forehead, screen toward your team.
3. Your team gives clues. Tilt **down** for a correct guess, **up** to pass.
4. When the time ends, you see your score, stars, and every word.

On a computer, use the buttons or the keys: → ↓ Space Enter = correct, ← ↑ = pass, Esc = pause.

**iPhone full screen:** Safari cannot hide its address bar for a web page. Tap **Share → Add to Home Screen** and open the game from the home screen.

Turning the phone upright or leaving the app pauses the round.

## Edit the words

All words are in `js/words.js`, one string per word. Run the checks after editing:

```bash
npm test   # Node 24+, no dependencies: checks word counts and duplicates, tilt, deck, timer
```

Words already shown are remembered in the browser (localStorage) so they do not repeat until a category runs out.

## Run locally

```bash
python3 -m http.server 8123   # then open http://localhost:8123/
```

Tilt needs HTTPS on a real phone, so test motion on the deployed site.

Hidden URLs:
- `?segundos=N` sets the round length to N seconds (for testing).
- `?sonidos` opens a sound board with every music track and sound effect.

## Music and sounds

- Music (`audio/`) was generated locally with ACE-Step 1.5. How to regenerate or swap a take: [tools/music/README.md](tools/music/README.md).
- Sound effects are synthesized in the browser (`js/sfx.js`); there are no effect files.

## Credits

- Music: generated with [ACE-Step 1.5](https://github.com/ace-step/ACE-Step-1.5) (MIT).
- Font: [Lilita One](https://fonts.google.com/specimen/Lilita+One) by Juan Montoreano (SIL Open Font License, `fonts/OFL.txt`).
