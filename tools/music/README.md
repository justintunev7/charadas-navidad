# Music

The three tracks in `audio/` were generated locally with [ACE-Step 1.5](https://github.com/ace-step/ACE-Step-1.5) (turbo, MIT license) through the capped pipeline in `hagale-pues/experiments/music` (GPU lock, 10 GB memory watchdog).

| Track | Use | Seed |
|---|---|---|
| `menu.mp3` | menus, results | see `analysis.json` / `audio/music.json` |
| `juego.mp3` | during a round | |
| `fiesta.mp3` | results fanfare | |

## Regenerate

```bash
G=/Users/jhendrickson/Code/Personal/hagale-pues/experiments/music
$G/scripts/run_jobs.sh "$PWD/tools/music/jobs.json"          # 12 takes -> $G/raw/charadas_*.wav (~1 min)
rm tools/music/analysis.json                                   # only if the takes changed
HF_HOME=$G/.hf HF_HUB_OFFLINE=1 $G/verify/.venv/bin/python tools/music/finalize.py
```

## Swap a take after listening

Set `PICKS` in `finalize.py`, e.g. `PICKS = {"menu": 3}`, and run `finalize.py` again. The raw takes were deleted after the first build, so regenerate them first. Same seed and settings should give the same take, but this is not verified on Apple MPS; listen again after regenerating.

## Pick rule

No vocals (AST "Singing" < 0.04 and "Speech" < 0.1) and tempo within ±5 % of the request; lowest seed wins. Whisper text is logged in `analysis.json` but not used: it hallucinates words ("Thank you.") on instrumental music.
