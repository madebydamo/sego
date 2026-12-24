#!/usr/bin/env bash
# Builds the real container image of the plugin, starts it on this computer only (127.0.0.1:8399), and checks the files of the listening mode.
# Needs Nix and Docker. Everything it starts is removed at the end.
set -euo pipefail
here=$(cd "$(dirname "$0")/.." && pwd); tmp=$(mktemp -d); name=sego-image-test; url=http://127.0.0.1:8399; image=
end() { docker rm -f $name >/dev/null 2>&1 || true; [ -n "$image" ] && docker rmi "$image" >/dev/null 2>&1 || true; rm -rf "$tmp"; }; trap end EXIT
cat > "$tmp/image.nix" <<N
let
  f = builtins.getFlake "git+file://$here";
  neo = f.inputs.neo;
  lib = f.inputs.nixpkgs.lib;
  host = lib.nixosSystem {
    system = "x86_64-linux";
    specialArgs.lib = lib.extend (_: _: {neo = neo.lib.neo;});
    modules = [neo.nixosModules.default f.nixosModules.default {neo.services = {sego.enabled = true; swag.domain = "example.org";};}];
  };
in host.config.neo.core.containerImages.sego
N
nix build --impure --file "$tmp/image.nix" copyToDockerDaemon -o "$tmp/copy"; env -u LD_LIBRARY_PATH "$tmp/copy/bin/copy-to-docker-daemon" >/dev/null 2>&1
image=sego:$(nix eval --impure --raw --file "$tmp/image.nix" imageTag); docker run -d --name $name --read-only --tmpfs=/tmp --cap-drop=ALL -p 127.0.0.1:8399:8080 "$image" >/dev/null; sleep 2
bad=0; check() { if [ "$2" = "$3" ]; then echo "ok    $1: $2"; else echo "WRONG $1: $2, expected $3"; bad=1; fi; }
type() { curl -sS -o /dev/null -w '%{http_code} %{content_type}' "$url$1"; }
check /health "$(curl -sS $url/health)" ok
check .onnx "$(type /ear/models/words.onnx)" "200 application/octet-stream"
check .wasm "$(type /ear/ort/ort-wasm-simd-threaded.wasm)" "200 application/wasm"
check .mjs "$(type /ear/ort/ort.wasm.bundle.min.mjs)" "200 text/javascript"
check .bin "$(type /ear/models/words.bin)" "200 application/octet-stream"
check "the .wasm is compressed" "$(curl -sI -H 'Accept-Encoding: gzip' $url/ear/ort/ort-wasm-simd-threaded.wasm | tr -d '\r' | sed -n 's/^Content-Encoding: //p')" gzip
check "/link without WebSocket" "$(curl -sS -o /dev/null -w '%{http_code}' $url/link)" 426
check "nothing from other servers" "$(curl -sI $url/ | grep -c "Content-Security-Policy: default-src 'self'")" 1
rule=$(curl -sI $url/ | tr -d '\r' | sed -n 's/^Content-Security-Policy: //p')
for p in / /ear/phone.html; do check "the same rule in the page $p" "$(curl -sS "$url$p" | grep -cF "<meta http-equiv=\"Content-Security-Policy\" content=\"$rule\">")" 1; done
check "microphone only for the page" "$(curl -sI $url/ | grep -c 'Permissions-Policy: microphone=(self)')" 1
exit $bad
