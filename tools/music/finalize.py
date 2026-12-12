"""Pick and finish the ACE-Step takes for Charadas Navideñas.

Run with the hagale-pues verification venv (numpy, soundfile, librosa, mlx-whisper, transformers):
  G=/Users/jhendrickson/Code/Personal/hagale-pues/experiments/music
  HF_HOME=$G/.hf $G/verify/.venv/bin/python tools/music/finalize.py [--analyze-only] [--jobs jobs_xl.json --out tools/music/xl]

Steps:
1. Analyze every raw take $G/raw/charadas_<track>_s<seed>.wav: tempo (librosa), Whisper text and
   no-speech probability, AST "Singing"/"Speech" scores (vocal check independent of Whisper).
   Results are cached in tools/music/analysis.json.
2. Pick per track: no vocals (AST Singing < 0.04 and Speech < 0.1), tempo within ±5 % of the request (or half/double), lowest seed.
   PICKS overrides the automatic pick (owner listening pass).
3. Loops: 16 bars on the fitted beat grid, 30 ms equal-power crossfade of the tail into the head.
   Fanfare: trailing silence trimmed, capped at 8 s, 0.4 s fade-out.
4. Gain to -16 LUFS integrated, true peak <= -1 dBTP; MP3 (LAME VBR q2) to audio/; audio/music.json.
"""
import json
import re
import subprocess
import sys
from pathlib import Path

import librosa
import numpy as np
import soundfile as sf

G = Path("/Users/jhendrickson/Code/Personal/hagale-pues/experiments/music")
RAW = G / "raw"
REPO = Path(__file__).resolve().parents[2]
def _arg(flag, default):
    return sys.argv[sys.argv.index(flag) + 1] if flag in sys.argv else default


JOBS_FILE = Path(__file__).with_name(_arg("--jobs", "jobs.json"))
OUT = (REPO / _arg("--out", "audio")).resolve()
CACHE = Path(__file__).with_name("analysis.json" if JOBS_FILE.name == "jobs.json" else f"analysis_{JOBS_FILE.stem}.json")
JOBS = json.loads(JOBS_FILE.read_text())
PREFIX = JOBS[0]["name"].rsplit("_", 1)[0] + "_"  # charadas_ or charadas_xl_

TRACKS = {  # track -> (job name, loop?, playback gain)
    "menu": (PREFIX + "menu", True, 0.7),
    "juego": (PREFIX + "juego", True, 0.35),
    "fiesta": (PREFIX + "fiesta", False, 0.9),
}
PICKS = {}  # e.g. {"menu": 3} to force seed 3 after a listening pass
LOOP_BARS = 16
XFADE_S = 0.03
FANFARE_MAX_S = 8.0
TARGET_LUFS, TP_MAX = -16.0, -1.0
WHISPER = "mlx-community/whisper-large-v3-turbo-q4"
AST = "MIT/ast-finetuned-audioset-10-10-0.4593"
# AST max-window probabilities. Positive controls (hagale vocal songs): Singing 0.073-0.081;
# instrumental control: 0.010. Speech catches shouted voices.
SINGING_MAX = 0.04
SPEECH_MAX = 0.1


def job(name):
    return next(j for j in JOBS if j["name"] == name)


_ast = None


def ast_vocals(path):
    global _ast
    import torch
    from transformers import ASTFeatureExtractor, ASTForAudioClassification
    if _ast is None:
        _ast = (ASTForAudioClassification.from_pretrained(AST).eval(), ASTFeatureExtractor.from_pretrained(AST))
    m, fe = _ast
    y, _ = librosa.load(path, sr=16000, mono=True)
    segs = [y[i:i + 160000] for i in range(0, max(1, len(y) - 40000), 160000)]
    with torch.no_grad():
        pw = torch.sigmoid(m(**fe(segs, sampling_rate=16000, return_tensors="pt")).logits)
    lab = {v: int(k) for k, v in m.config.id2label.items()}
    pmax = pw.max(0).values
    return {n: round(float(pmax[lab[n]]), 3) for n in ["Singing", "Speech", "Music"]}


def whisper(path):
    import mlx_whisper
    r = mlx_whisper.transcribe(str(path), path_or_hf_repo=WHISPER, condition_on_previous_text=False)
    segs = r.get("segments", [])
    nsp = float(np.mean([s.get("no_speech_prob", 1.0) for s in segs])) if segs else 1.0
    return {"text": r["text"].strip(), "lang": r.get("language"), "no_speech": round(nsp, 3)}


def tempo(y, sr, bpm):
    mono = librosa.to_mono(y.T)
    _, beats = librosa.beat.beat_track(y=mono, sr=sr, start_bpm=bpm, units="time", tightness=400)
    k = np.arange(len(beats))
    period, offset = np.polyfit(k, beats, 1)
    ratio = (60 / period) / bpm
    for f in (0.5, 2.0):  # beat tracker locked to half or double time
        if abs(ratio / f - 1) < 0.05 and abs(ratio - 1) >= 0.05:
            period *= f
    return beats, float(period), float(offset), round(float((60 / period) / bpm), 4)


def analyze():
    cache = json.loads(CACHE.read_text()) if CACHE.exists() else {}
    for track, (name, _, _) in TRACKS.items():
        j = job(name)
        for seed in j["seeds"]:
            key = f"{name}_s{seed}"
            if key in cache:
                continue
            path = RAW / f"{key}.wav"
            y, sr = sf.read(path, always_2d=True)
            _, _, _, ratio = tempo(y, sr, j["bpm"])
            cache[key] = {"tempo_ratio": ratio, "whisper": whisper(path), "ast": ast_vocals(path),
                          "clip_samples": int((np.abs(y) >= 0.999).sum())}
            CACHE.write_text(json.dumps(cache, indent=1, ensure_ascii=False))
            print(key, json.dumps(cache[key], ensure_ascii=False), flush=True)
    return cache


def ok(rec):
    # Whisper text is kept for information only: on these instrumental takes it hallucinates
    # ("Thank you.", "¡Suscríbete al canal!") with no_speech 0.0, so it cannot prove absence of vocals.
    a = rec["ast"]
    no_vocals = a["Singing"] < SINGING_MAX and a["Speech"] < SPEECH_MAX
    tempo_ok = abs(rec["tempo_ratio"] - 1) <= 0.05
    return no_vocals and tempo_ok


def pick(track, cache):
    name = TRACKS[track][0]
    if track in PICKS:
        return PICKS[track], "override"
    for seed in job(name)["seeds"]:
        if ok(cache[f"{name}_s{seed}"]):
            return seed, "auto"
    raise SystemExit(f"No take of {track} passes the rule; set PICKS[{track!r}] after listening.")


def measure(path):
    r = subprocess.run(["ffmpeg", "-nostats", "-i", str(path), "-af", "ebur128=peak=true", "-f", "null", "-"],
                       capture_output=True, text=True).stderr
    s = r[r.rfind("Summary:"):]
    return float(re.search(r"I:\s+(-?[\d.]+) LUFS", s).group(1)), float(re.search(r"Peak:\s+(-?[\d.]+) dBFS", s).group(1))


def write_mp3(y, sr, track):
    tmp = OUT / f"_{track}.wav"
    sf.write(tmp, y, sr, subtype="FLOAT")
    lufs, tp = measure(tmp)
    g = min(TARGET_LUFS - lufs, TP_MAX - tp)
    sf.write(tmp, y * (10 ** (g / 20)), sr, subtype="FLOAT")
    subprocess.run(["ffmpeg", "-y", "-loglevel", "error", "-i", str(tmp), "-codec:a", "libmp3lame", "-q:a", "2",
                    str(OUT / f"{track}.mp3")], check=True)
    tmp.unlink()
    return round(g, 2)


def make_loop(y, sr, bpm):
    beats, period, offset, _ = tempo(y, sr, bpm)
    grid = offset + period * np.arange(len(beats))
    start_t = float(grid[np.argmin(np.abs(grid - 1.0))])
    s, L, X = int(round(start_t * sr)), int(round(LOOP_BARS * 4 * period * sr)), int(XFADE_S * sr)
    seg = y[s:s + L + X].copy()
    if len(seg) < L + X:
        raise SystemExit("Take too short for the loop")
    t = np.linspace(0, np.pi / 2, X)[:, None]
    out = seg[:L].copy()
    out[:X] = seg[:X] * np.sin(t) + seg[L:L + X] * np.cos(t)
    m = out.mean(axis=1)
    p99 = float(np.percentile(np.abs(np.diff(m)), 99))
    seam = abs(float(m[0] - m[-1])) / max(p99, 1e-9)
    return out, {"loopSeconds": round(L / sr, 4), "fitted_bpm": round(60 / period, 3), "seam_over_p99": round(seam, 3)}


def make_fanfare(y, sr):
    mono = np.abs(y).max(axis=1)
    loud = np.where(mono > 10 ** (-50 / 20))[0]
    end = min(len(y), loud[-1] + int(0.2 * sr)) if len(loud) else len(y)
    end = min(end, int(FANFARE_MAX_S * sr))
    y = y[:end].copy()
    n = int(0.4 * sr)
    y[-n:] *= np.linspace(1, 0, n)[:, None]
    return y


def main():
    cache = analyze()
    if "--analyze-only" in sys.argv:
        return
    OUT.mkdir(exist_ok=True)
    meta, rows = {}, []
    for track, (name, loop, gain) in TRACKS.items():
        seed, how = pick(track, cache)
        y, sr = sf.read(RAW / f"{name}_s{seed}.wav", always_2d=True)
        entry = {"file": f"audio/{track}.mp3", "loop": loop, "gain": gain}
        info = {}
        if loop:
            y, info = make_loop(y, sr, job(name)["bpm"])
            entry["loopSeconds"] = info["loopSeconds"]
        else:
            y = make_fanfare(y, sr)
        info["gain_db"] = write_mp3(y, sr, track)
        meta[track] = entry
        rec = cache[f"{name}_s{seed}"]
        rows.append((track, seed, how, round(len(y) / sr, 3), info, rec["whisper"]["text"][:40], rec["ast"]))
    (OUT / "music.json").write_text(json.dumps(meta, indent=2) + "\n")
    for r in rows:
        print(*r, sep=" | ")


if __name__ == "__main__":
    main()
