#!/bin/bash
# 构建 HeaderSwitcher、安装到 /Applications，并清掉构建目录里的重复插件注册
# 用法: tools/install.sh
set -euo pipefail

cd "$(dirname "$0")/.."
PROJECT_DIR="$(pwd)"

echo "==> 构建"
/Applications/Xcode.app/Contents/Developer/usr/bin/xcodebuild \
    -project HeaderSwitcher.xcodeproj \
    -scheme HeaderSwitcher \
    -configuration Debug \
    -derivedDataPath ./build \
    build | tail -3

APP="$PROJECT_DIR/build/Build/Products/Debug/HeaderSwitcher.app"
DEST="/Applications/HeaderSwitcher.app"
LSR=/System/Library/Frameworks/CoreServices.framework/Frameworks/LaunchServices.framework/Support/lsregister

echo "==> 退出正在运行的应用"
osascript -e 'quit app "HeaderSwitcher"' 2>/dev/null || true
sleep 1

echo "==> 安装到 $DEST"
rsync -a --delete "$APP/" "$DEST/"

# Xcode 每次构建都会把 build/Build/Products 下的 .app 注册进 LaunchServices，
# 同一个 bundle id 出现两条记录时 Safari 扩展列表会显示两个 HeaderSwitcher。
echo "==> 注销构建目录副本（避免 Safari 扩展列表重复）"
"$LSR" -u "$APP" >/dev/null 2>&1 || true

# rsync 原地替换会留下失效的 LaunchServices / PluginKit 记录，Safari 会把扩展
# 从「扩展」列表里直接丢掉（app 在、appex 没注册）。每次安装后强制重注册。
echo "==> 重注册扩展（app + appex）"
"$LSR" -f "$DEST" >/dev/null 2>&1 || true
/usr/bin/pluginkit -a "$DEST/Contents/PlugIns/HeaderSwitcher Extension.appex" >/dev/null 2>&1 || true

echo "==> 清理图标缓存中的旧条目"
touch "$DEST"

echo "==> 启动"
open -a "$DEST"
echo "完成。若 Safari 扩展列表仍有重复，请完全退出 Safari（⌘Q）后重新打开。"
