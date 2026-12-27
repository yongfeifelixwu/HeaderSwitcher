#!/bin/bash
# Rebuild every HeaderSwitcher icon from the single brand source in design/.
# Source of truth: design/brand-on.svg (colour) + design/brand-off.svg (muted)
# Requires Microsoft Edge for SVG rasterising (no other rasteriser on this box).
set -euo pipefail
ROOT="$(cd "$(dirname "$0")/.." && pwd)"
D="$ROOT/design"
EDGE="/Applications/Microsoft Edge.app/Contents/MacOS/Microsoft Edge"

render() { # $1 = svg, $2 = out png
  cat > "$D/.wrap.html" <<HTML
<!DOCTYPE html><html><head><meta charset="utf-8"><style>html,body{margin:0;padding:0;background:transparent;width:1024px;height:1024px;overflow:hidden}</style></head><body><img src="$(basename "$1")" width="1024" height="1024" style="display:block"></body></html>
HTML
  "$EDGE" --headless=new --disable-gpu --hide-scrollbars \
    --default-background-color=00000000 --window-size=1024,1024 \
    --screenshot="$2" "file://$D/.wrap.html" >/dev/null 2>&1
  rm -f "$D/.wrap.html"
}

render "$D/brand-on.svg"  "$D/raster/on-1024.png"
render "$D/brand-off.svg" "$D/raster/off-1024.png"
mkdir -p "$D/raster"
for s in 16 32 48 64 128 256 512; do
  sips -z $s $s "$D/raster/on-1024.png"  --out "$D/raster/on-$s.png"  >/dev/null
  sips -z $s $s "$D/raster/off-1024.png" --out "$D/raster/off-$s.png" >/dev/null
done

AI="$ROOT/HeaderSwitcher/Assets.xcassets/AppIcon.appiconset"
EX="$ROOT/HeaderSwitcher Extension/Resources/icons"
cp "$D/raster/on-16.png"   "$AI/mac-icon-16@1x.png"
cp "$D/raster/on-32.png"   "$AI/mac-icon-16@2x.png"
cp "$D/raster/on-32.png"   "$AI/mac-icon-32@1x.png"
cp "$D/raster/on-64.png"   "$AI/mac-icon-32@2x.png"
cp "$D/raster/on-128.png"  "$AI/mac-icon-128@1x.png"
cp "$D/raster/on-256.png"  "$AI/mac-icon-128@2x.png"
cp "$D/raster/on-256.png"  "$AI/mac-icon-256@1x.png"
cp "$D/raster/on-512.png"  "$AI/mac-icon-256@2x.png"
cp "$D/raster/on-512.png"  "$AI/mac-icon-512@1x.png"
cp "$D/raster/on-1024.png" "$AI/mac-icon-512@2x.png"
cp "$D/raster/on-512.png"  "$ROOT/HeaderSwitcher/Resources/Icon.png"

# Toolbar icons: both states use the brand tile (colour squircle + white SH).
# Safari 26+ re-inks extension buttons as monochrome ink (alpha = 1 - luminance),
# so the "hollow" off art showed up as bare SH letters in the toolbar and no
# longer matched the app icon. Keep on/off identical so the toolbar always reads
# as the same SH tile; state is carried by the badge count instead.
for s in 16 32 48 128; do
  cp "$D/raster/on-$s.png" "$EX/icon-$s.png"
  cp "$D/raster/on-$s.png" "$EX/icon-$s-off.png"
done
echo "icons regenerated from design/brand-*.svg"
