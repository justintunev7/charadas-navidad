# Music

The three tracks in `audio/` were generated locally with [ACE-Step 1.5](https://github.com/ace-step/ACE-Step-1.5) (MIT license): the **XL sft** music model (`acestep-v15-xl-sft`) with the **4B LM** (`acestep-5Hz-lm-4B`) planning each song. They run through the capped pipeline in `hagale-pues/experiments/music` (shared GPU lock, memory watchdog).

| Track | Use | Seed (XL run, 2026-12-12) |
|---|---|---|
| `menu.mp3` | menus, results | 1 |
| `juego.mp3` | during a round | 2 |
| `fiesta.mp3` | results fanfare | 1 |

Settings (`jobs_xl.json`): 40 steps, shift 1.0, CFG 7, seeds 1–3. On this Mac (48 GB) one take of 60 s took about 160 s; peak memory was 22.5 GB.

## Regenerate

```bash
G=/Users/jhendrickson/Code/Personal/hagale-pues/experiments/music
NO_TURBO=1 MPS_HIGH=0.7 MPS_LOW=0.6 DIT=acestep-v15-xl-sft LM=acestep-5Hz-lm-4B LIMIT_GB=28 \
  tools/music/run_xl.sh tools/music/jobs_xl.json             # 9 takes -> $G/raw/charadas_xl_*.wav (~17 min)
rm tools/music/analysis_jobs_xl.json                           # only if the takes changed
HF_HOME=$G/.hf HF_HUB_OFFLINE=1 $G/verify/.venv/bin/python tools/music/finalize.py --jobs jobs_xl.json --out tools/music/xl
cp tools/music/xl/*.mp3 tools/music/xl/music.json audio/       # after listening
```

- `MPS_HIGH=0.7`: the default GPU cap (50 %, 18.7 GiB) is too small for XL sft + the 4B LM (out of memory on the first take).
- `NO_TURBO=1` runs `gen_noturbo.py`, which skips ACE-Step's "main model" check. ACE-Step counts the turbo model as part of its base bundle and re-downloads the whole bundle (~9 GB) when turbo is missing, even when XL sft is installed. The turbo model was removed from this machine to make room for XL.
- The older turbo build (`jobs.json`, `analysis.json`, `finalize.py` with no flags) is in git history before the XL switch.

## Swap a take after listening

Set `PICKS` in `finalize.py`, e.g. `PICKS = {"menu": 3}`, and run `finalize.py` again with the same flags. The raw takes are in `$G/raw/` until deleted. Same seed and settings should give the same take, but this is not verified on Apple MPS; listen again after regenerating.

## Pick rule

No vocals (AST "Singing" < 0.04 and "Speech" < 0.1) and tempo within ±5 % of the request; lowest seed wins. Whisper text is logged in the analysis file but not used: it hallucinates words ("Thank you.") on instrumental music.

## Loudness

Gain to −16 LUFS integrated, limited so the true peak stays ≤ −1 dBTP. The XL fanfare hits the peak limit first and ends at −18.2 LUFS; its playback gain (0.9 vs 0.7 for the menu) evens it out in the game.
