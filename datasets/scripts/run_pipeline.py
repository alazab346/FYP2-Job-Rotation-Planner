"""Stage 3 pipeline: generate the synthetic pilot dataset, then validate it (V1-V10).

Usage (from the repository root, with the local virtual environment):
    datasets/.venv/Scripts/python.exe -I datasets/scripts/run_pipeline.py

Options:
    --generate-only      write the outputs and stop (no validation, no determinism run)
    --out-root PATH      write seed/, fixtures/ and processed/ under PATH (default: datasets/)
    --skip-determinism   skip the two-run byte-identical check (V6)
"""
import argparse
import sys
from pathlib import Path

HERE = Path(__file__).resolve().parent
sys.path.insert(0, str(HERE))
DATASETS = HERE.parent


def generate(raw_dir, out_root):
    from export import export_all
    from generate import build_state
    from tonge_fixture import build_tonge

    st = build_state(raw_dir)
    tonge = build_tonge(raw_dir)
    return st, export_all(st, tonge, out_root)


def main(argv=None):
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("--raw-dir", default=str(DATASETS / "raw"))
    ap.add_argument("--out-root", default=str(DATASETS))
    ap.add_argument("--generate-only", action="store_true")
    ap.add_argument("--skip-determinism", action="store_true")
    args = ap.parse_args(argv)

    from state import ResolutionError
    try:
        st, files = generate(args.raw_dir, args.out_root)
    except ResolutionError as exc:
        print(f"GENERATION STOPPED: {exc}")
        return 2
    print(f"generated {len(files)} files under {args.out_root}")
    if args.generate_only:
        return 0

    from validate import run_all
    return run_all(args.raw_dir, args.out_root, skip_determinism=args.skip_determinism)


if __name__ == "__main__":
    sys.exit(main())
