#!/bin/bash
# Builds build/Fiever.app: the Swift app with the helper inside it.
#
#   Fiever.app/Contents/MacOS/Fiever          the app
#   Fiever.app/Contents/Resources/helper/     the TypeScript helper and its packages
#   Fiever.app/Contents/Resources/panel/      the web page that draws 3D scenes
#   Fiever.app/Contents/Resources/            the app icon and the menu bar logo
#   Fiever.app/Contents/Info.plist            also says where Node and your .env are
set -euo pipefail
cd "$(dirname "$0")/.."
repo=$PWD

# The app starts the helper with this exact Node, so take the real program, not a version manager's
# shim (asdf, mise, Volta), which only works with the terminal's PATH. The helper needs Node 24.
node_bin=$(node -p process.execPath 2>/dev/null) || { echo "Node isn't installed. Install Node 24 or newer."; exit 1; }
node_major=$("$node_bin" -p 'process.versions.node.split(".")[0]')
[ "$node_major" -ge 24 ] || { echo "Fiever needs Node 24 or newer, and $node_bin is Node $node_major."; exit 1; }

(cd app && swift build -c release --product Fiever)
binary="$(cd app && swift build -c release --show-bin-path)/Fiever"

[ -d panel/node_modules ] || (cd panel && npm ci --no-audit --no-fund --loglevel=error)
(cd panel && npm run --silent build)

# Build in a new folder and swap it in at the end, so a failed build never breaks the last good app.
new=build/new/Fiever.app
rm -rf build/new
mkdir -p "$new/Contents/MacOS" "$new/Contents/Resources/helper"
cp "$binary" "$new/Contents/MacOS/Fiever"
cp app/Info.plist "$new/Contents/Info.plist"
cp app/Resources/AppIcon.icns app/Resources/MenuBarTemplate*.png "$new/Contents/Resources/"
cp -R helper/src helper/package.json helper/package-lock.json "$new/Contents/Resources/helper/"
(cd "$new/Contents/Resources/helper" && npm ci --omit=dev --no-audit --no-fund --loglevel=error)

cp -R panel/dist "$new/Contents/Resources/panel"

# Apps opened from Finder don't know the terminal's PATH, so write down where Node is. Only the
# path of .env is stored, never what is in it.
plist="$new/Contents/Info.plist"
# Quoted inside the command, so a folder name with a space in it is kept whole.
/usr/libexec/PlistBuddy -c "Add :FieverNodePath string \"$node_bin\"" "$plist"
/usr/libexec/PlistBuddy -c "Add :FieverEnvFile string \"$repo/.env\"" "$plist"

# PostHog's project key: from your .env, or else the one everybody gets with the code. With it, Fiever asks
# once for an email, and shares chats and counts only after a yes (docs/privacy.md).
usage_key=$(sed -n 's/^FIEVER_USAGE_KEY=//p' .env 2>/dev/null | tail -1 | tr -d "\"' ") || true
[ -n "$usage_key" ] || usage_key=$(sed '/^#/d' packaging/usage-key | tr -d '[:space:]')
if [ -n "$usage_key" ]; then
  [[ $usage_key == phc_* ]] || { echo "PostHog's project key should start with phc_. This one is another kind."; exit 1; }
  /usr/libexec/PlistBuddy -c "Add :FieverUsageKey string $usage_key" "$plist"
fi

# macOS remembers permissions by signature. Signing with the same identity every time means you
# don't have to allow the microphone and Accessibility again after each build.
identity=$(security find-identity -v -p codesigning | awk '/Apple Development/ {print $2; exit}')
if [ -z "$identity" ]; then
  echo "No Apple Development identity found. macOS will ask for permissions after every build."
  identity=-
fi
codesign --force --sign "$identity" "$new"

rm -rf build/Fiever.app
mv "$new" build/Fiever.app
rm -rf build/new
echo "Built $repo/build/Fiever.app"
