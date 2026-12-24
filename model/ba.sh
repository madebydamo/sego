#!/usr/bin/env bash
# Run one model step in the warm Baku session: ./ba.sh 10_body.js '{"voxel":0.002}'
# Any other arguments go straight to ba: ./ba.sh -- session.shutdown
set -euo pipefail
here="$(cd "$(dirname "$0")" && pwd)"; export PATH="$HOME/.local/bin:$PATH"
if [ -d /run/opengl-driver/lib ]; then # NixOS: Baku is a prebuilt binary, so point it at the Vulkan loader and driver
  vk="$(ls -d /nix/store/*-vulkan-loader-*/lib 2>/dev/null | tail -1)"
  export NIX_LD_LIBRARY_PATH="${NIX_LD_LIBRARY_PATH:-/run/current-system/sw/share/nix-ld/lib}:$vk:/run/opengl-driver/lib"
  export LD_LIBRARY_PATH="$NIX_LD_LIBRARY_PATH"
  icd=/run/opengl-driver/share/vulkan/icd.d/radeon_icd.x86_64.json; [ -f "$icd" ] && export VK_DRIVER_FILES="$icd"
fi
s="${BAKU_SESSION:-sego}"
if [ "$1" = "--" ]; then shift; exec ba --session "$s" "$@"; fi
mkdir -p "$here/build/lib" # the same motion engine as the viewer, as a module
sed 's/^(function (root) {$/const root = {};/; s/^})(typeof window.*$/export const Gait = root.Gait;/' "$here/../viewer/gait.js" > "$here/build/lib/gait_engine.js"
exec ba --session "$s" script --root "$here" --module_paths "[\"$here/src\",\"$here/build/lib\"]" --timeout_ms 600000 --params "${2:-{\}}" "$here/src/$1"
