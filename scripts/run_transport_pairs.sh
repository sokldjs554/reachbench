#!/usr/bin/env bash
# Serve dist first. Both arms are computed in Chromium; no result file is an input.
set -euo pipefail
cd "$(dirname "$0")/.."
conditions=(pair-clean pair-slick pair-moderate pair-x34 pair-x38 pair-x40 pair-x42 pair-reverse pair-lateral pair-downward pair-combined)
python scripts/transport_eval.py --seeds 41 45791 --conditions "${conditions[@]}" --output docs/transport-pairs/dev "$@"
python scripts/transport_eval.py --seeds 9321 23117 46049 80369 108433 210731 --conditions "${conditions[@]}" --output docs/transport-pairs/eval "$@"
node scripts/report_transport_pairs.mjs
