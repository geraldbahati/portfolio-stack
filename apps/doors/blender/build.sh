#!/bin/bash
# Rebuilds baked sets: ./build.sh cinema [--draft]. Needs Blender 5 or newer, and uv for the lettering font and for packing.
set -euo pipefail
cd "$(dirname "$0")"
set_name="$1"
shift
mkdir -p .cache
for font in ExtraBold:800 Bold:700; do
  file=".cache/Syne-${font%:*}.ttf"
  [ -f "$file" ] || uvx --with brotli fonttools varLib.instancer \
    ../node_modules/@fontsource-variable/syne/files/syne-latin-wght-normal.woff2 wght="${font#*:}" -o "$file"
done
"${BLENDER:-/Applications/Blender.app/Contents/MacOS/Blender}" -b --factory-startup \
  --python-exit-code 1 --python-expr "import sys; sys.path.insert(0, '$PWD')" -P "$set_name.py" -- "$@" 2>&1 | grep --line-buffered -E "^\[kit\]|Error|Traceback|^  File|line [0-9]"
uv run pack.py "$set_name"
drawing="../src/assets/$set_name.sketch.json"
if [ -f "$drawing" ]; then
  bunx biome format --write "$drawing"
fi
