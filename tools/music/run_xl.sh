#!/usr/bin/env bash
# Run a jobs file with ACE-Step 1.5 XL-sft (or DIT=acestep-v15-sft) + the 1.7B LM, under the shared GPU lock and a memory watchdog.
# Same method as hagale-pues/experiments/music/scripts/run_jobs.sh, with a larger cap for the 4B DiT.
# NO_TURBO=1 skips ACE-Step's main-model check when the turbo DiT is not installed (gen_noturbo.py).
# Usage: tools/music/run_xl.sh tools/music/jobs_xl.json      (env: LIMIT_GB, default 24; DIT; LM)
#        DIT=acestep-v15-sft LIMIT_GB=16 tools/music/run_xl.sh tools/music/jobs_sft.json
set -u
G=/Users/jhendrickson/Code/Personal/hagale-pues/experiments/music
JOBS="$(cd "$(dirname "$1")" && pwd)/$(basename "$1")"
LOG="$G/raw/run_$(basename "$JOBS" .json).log"
MEMLOG="$G/raw/memory.log"
LIMIT_KB=$(( ${LIMIT_GB:-24} * 1024 * 1024 ))
export PYTORCH_MPS_HIGH_WATERMARK_RATIO=${MPS_HIGH:-0.5} PYTORCH_MPS_LOW_WATERMARK_RATIO=${MPS_LOW:-0.4} ACESTEP_MPS_DTYPE=bfloat16
export ACESTEP_VAE_DECODE_CHUNK_SIZE=${ACESTEP_VAE_DECODE_CHUNK_SIZE:-128} MLX_MEM_LIMIT_GB=${MLX_MEM_LIMIT_GB:-5}
export DIT=${DIT:-acestep-v15-xl-sft} USE_LM=1 LM=${LM:-acestep-5Hz-lm-1.7B} HF_HOME="$G/.hf"

until mkdir /tmp/hagale-gpu.lock 2>/dev/null; do sleep 10; done
trap 'rmdir /tmp/hagale-gpu.lock 2>/dev/null' EXIT
echo "lock acquired $(date +%T) jobs=$(basename "$JOBS") limit=${LIMIT_GB:-24}GB"

GEN_CMD=("$G/scripts/gen.py")
[ -n "${NO_TURBO:-}" ] && GEN_CMD=("$(cd "$(dirname "$0")" && pwd)/gen_noturbo.py" "$G/scripts/gen.py")
(cd "$G/ACE-Step-1.5" && exec /usr/bin/time -l .venv/bin/python "${GEN_CMD[@]}" "$JOBS") >> "$LOG" 2>&1 &
TPID=$!
sleep 1
PY=$(pgrep -P "$TPID" | head -1)
peak_rss=0; peak_fp=0; killed=0
while kill -0 "$TPID" 2>/dev/null; do
  rss=$(ps -o rss= -p "$PY" 2>/dev/null | tr -d ' '); rss=${rss:-0}
  fp=$(footprint -p "$PY" 2>/dev/null | awk '/phys_footprint:/{v=$2;u=$3; if(u=="GB")v*=1048576; else if(u=="MB")v*=1024; print int(v); exit}')
  fp=${fp:-0}
  [ "$rss" -gt "$peak_rss" ] && peak_rss=$rss
  [ "$fp" -gt "$peak_fp" ] && peak_fp=$fp
  if [ "$rss" -gt "$LIMIT_KB" ] || [ "$fp" -gt "$LIMIT_KB" ]; then
    echo "WATCHDOG: over ${LIMIT_GB:-24} GB (rss=${rss}KB footprint=${fp}KB), stopping $PY" | tee -a "$LOG"
    kill -KILL "$PY"; killed=1
  fi
  sleep 2
done
wait "$TPID"; rc=$?
echo "$(date +%T) $(basename "$JOBS") rc=$rc watchdog_killed=$killed peak_rss_MB=$((peak_rss / 1024)) peak_footprint_MB=$((peak_fp / 1024))" | tee -a "$MEMLOG"
