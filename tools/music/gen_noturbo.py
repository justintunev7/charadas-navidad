"""Run hagale-pues scripts/gen.py with ACE-Step's "main model" check turned off.

ACE-Step counts the turbo DiT as part of its main bundle (with the VAE, the text encoder and
the 1.7B LM). When turbo is missing it re-downloads the whole bundle before it loads any model,
even if the requested DiT (here XL sft) is present. This wrapper skips only that check; the
VAE and the text encoder must still exist. Run from the ACE-Step-1.5 directory:
  .venv/bin/python /path/to/gen_noturbo.py /path/to/gen.py jobs.json
"""
import os
import runpy
import sys

sys.path.insert(0, os.getcwd())
import acestep.core.generation.handler.init_service_downloads as downloads  # noqa: E402

for need in ("vae", "Qwen3-Embedding-0.6B"):
    if not os.path.isdir(os.path.join(os.getcwd(), "checkpoints", need)):
        sys.exit(f"missing checkpoints/{need}")

downloads.check_main_model_exists = lambda *a, **k: True
gen = sys.argv[1]
sys.argv = [gen] + sys.argv[2:]
runpy.run_path(gen, run_name="__main__")
