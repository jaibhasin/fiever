#!/bin/bash
# Builds build/Fiever.dmg: Fiever for a Mac with nothing else installed. docs/download.md explains it.
#
#   packaging/make-dmg.sh           the newest commit on GitHub's main, whatever is open here
#   packaging/make-dmg.sh --here    the last commit on the branch you are on
#
# It always builds a clean copy of a commit, so your .env, keys and unsaved work can't get in.
#
#   Fiever.app/Contents/MacOS/Fiever               the app
#   Fiever.app/Contents/Helpers/node               Node itself, so the user needs none
#   Fiever.app/Contents/Resources/helper/main.mjs  the helper and its packages, as one file
#   Fiever.app/Contents/Resources/panel/           the page that draws
#   Fiever.app/Contents/Resources/Credits.rtf      everyone's licences, for About Fiever
#
# With a "Developer ID Application" certificate in the Keychain it makes the real app, and sends it to
# Apple's check if a notarytool profile called fiever-notary is there too. Without the certificate it
# makes "Fiever Trial", which leaves a real Fiever on the same Mac alone (AppCopy.swift).
#
# Two settings, from the environment or from a line in your .env:
#   FIEVER_SITE=https://…      adds "Get the Newest Version…" to the menu, which opens that page
#   FIEVER_USAGE_KEY=phc_…     PostHog's project key, instead of the one in packaging/usage-key. Without
#                              either, the app asks for no email and shares nothing
set -euo pipefail
cd "$(dirname "$0")/.."
repo=$PWD
work=$repo/build/download
source=$work/source
say() { echo "==> $*"; }
stop() { echo "Stopped: $*" >&2; exit 1; }

# The newest Node 24, straight from nodejs.org. To update it, change both lines: the second is on
# https://nodejs.org/dist/<version>/SHASUMS256.txt, beside node-<version>-darwin-arm64.tar.xz.
node_version=v24.24.0
node_sha=b44dda7ea8b483f634fc68905757ce3f75f20a52467d748a12dfc364eb605960

[ "$(uname -m)" = arm64 ] || stop "build this on a Mac with Apple silicon."
python=$(command -v python3.14 python3.13 python3.12 python3.11 python3 | head -1)
"$python" -c 'import sys; sys.exit(sys.version_info < (3, 11))' || stop "this needs Python 3.11 or newer: brew install python"

# ---- a clean copy of the commit ----
if [ "${1:-}" = --here ]; then
  commit=$(git rev-parse HEAD)
else
  git fetch --quiet origin main
  commit=$(git rev-parse FETCH_HEAD)
fi
build=$(git rev-list --count "$commit")
say "Building $(git log -1 --format='%h %s' "$commit")"
mkdir -p "$work"
rm -rf "$source" "$work/stage"
mkdir -p "$source" "$work/stage"
git archive "$commit" | tar -x -C "$source"

# ---- the parts ----
say "The app"
swift build -c release --product Fiever --package-path "$source/app" --scratch-path "$work/swift" \
  -Xswiftc -file-prefix-map -Xswiftc "$source=."
binary=$(swift build -c release --package-path "$source/app" --scratch-path "$work/swift" --show-bin-path)/Fiever

say "The panel and the helper"
(cd "$source/panel" && npm ci --no-audit --no-fund --loglevel=error && npm run --silent build)
(cd "$source/helper" && npm ci --omit=dev --no-audit --no-fund --loglevel=error)
# Some packages still use the old require(), which an ES module has to be given.
(cd "$source" && panel/node_modules/.bin/esbuild helper/src/main.ts --bundle --platform=node --format=esm \
  --target=node24 --legal-comments=none --log-level=warning --metafile="$work/helper.json" --outfile="$work/helper/main.mjs" \
  --banner:js='import { createRequire } from "node:module"; const require = createRequire(import.meta.url);')

say "Node $node_version"
node=$work/node-$node_version-darwin-arm64
if ! echo "$node_sha  $node.tar.xz" | shasum -a 256 --check --status 2>/dev/null; then
  curl -fsSL "https://nodejs.org/dist/$node_version/$(basename "$node").tar.xz" -o "$node.tar.xz"
  echo "$node_sha  $node.tar.xz" | shasum -a 256 --check --status || stop "Node's download isn't the file it should be."
fi
rm -rf "$node" && tar -xf "$node.tar.xz" -C "$work"

# ---- the app, put together ----
identity=$(security find-identity -v -p codesigning | awk '/Developer ID Application/ {print $2; exit}')
name=Fiever
id=app.fiever.mac
if [ -z "$identity" ]; then
  name="Fiever Trial"
  id=app.fiever.mac.trial
fi
app="$work/stage/$name.app"
say "$name.app"
mkdir -p "$app/Contents/MacOS" "$app/Contents/Helpers" "$app/Contents/Resources/helper"
cp "$binary" "$app/Contents/MacOS/Fiever"
# The names of functions go beside the app, not in it: with them a crash report can be read later.
rm -rf "$work/Fiever.dSYM"
dsymutil "$app/Contents/MacOS/Fiever" -o "$work/Fiever.dSYM"
strip -Sx "$app/Contents/MacOS/Fiever"
cp "$node/bin/node" "$app/Contents/Helpers/node"
cp "$work/helper/main.mjs" "$source/helper/src/drawing/language.txt" "$app/Contents/Resources/helper/"
cp -R "$source/panel/dist" "$app/Contents/Resources/panel"
cp "$source/app/Resources/AppIcon.icns" "$source"/app/Resources/MenuBarTemplate*.png "$app/Contents/Resources/"
"$node/bin/node" "$source/packaging/licenses.mjs" "$source" "$node/LICENSE" "$work/helper.json" "$app/Contents/Resources/Credits.rtf"

plist="$app/Contents/Info.plist"
cp "$source/app/Info.plist" "$plist"
set_plist() { /usr/libexec/PlistBuddy -c "Delete :$1" "$plist" 2>/dev/null || true; /usr/libexec/PlistBuddy -c "Add :$1 string $2" "$plist"; }
set_plist CFBundleIdentifier "$id"
set_plist CFBundleName "$name"
set_plist CFBundleVersion "$build"
set_plist FieverCommit "$(git rev-parse --short "$commit")"
setting() { # only this one line of .env is read, never the rest
  if [ -n "${!1:-}" ]; then echo "${!1}"; elif [ -f "$repo/.env" ]; then sed -n "s/^$1=//p" "$repo/.env" | tail -1 | tr -d "\"' "; fi
}
site=$(setting FIEVER_SITE)
usage_key=$(setting FIEVER_USAGE_KEY)
[ -n "$usage_key" ] || usage_key=$(sed '/^#/d' "$source/packaging/usage-key" | tr -d '[:space:]')
[ -z "$site" ] || set_plist FieverSite "$site"
if [ -n "$usage_key" ]; then
  # PostHog has two kinds. A phc_ key can only add data, so it may be in an app. A phx_ key can read them.
  [[ $usage_key == phc_* ]] || stop "PostHog's key should start with phc_. It is the project key, not a personal one."
  set_plist FieverUsageKey "$usage_key"
fi

# ---- signed from the inside out ----
sign() { # entitlements, file, more options
  local rules=$1 file=$2; shift 2
  if [ -n "$identity" ]; then set -- --timestamp "$@"; fi
  codesign --force --options runtime --entitlements "$rules" --sign "${identity:--}" "$@" "$file"
}
sign "$source/packaging/node.entitlements" "$app/Contents/Helpers/node" --identifier "$id.node"
sign "$source/packaging/app.entitlements" "$app"

# ---- nothing of the builder's inside ----
say "Checking what is inside"
codesign --verify --deep --strict "$app"
if find "$app" -name '.env*' -o -name '.git*' | grep .; then stop "a private file got into the app."; fi
if grep -E 'FieverEnvFile|FieverNodePath' "$plist"; then stop "the app points at files on this Mac."; fi
if grep -rlF "$HOME" "$app"; then stop "the files above hold a path from this Mac."; fi
if grep -rlE 'sk-(proj|ant|svcacct)-[A-Za-z0-9_-]{16}|gh[pousr]_[A-Za-z0-9]{30}|GOCSPX-[A-Za-z0-9_-]{20}' "$app"; then
  stop "the files above hold something that looks like a key."
fi

# ---- the disk image ----
say "The disk image"
[ -x "$work/python/bin/dmgbuild" ] || "$python" -m venv "$work/python"
"$work/python/bin/pip" install --quiet --disable-pip-version-check --require-hashes -r "$source/packaging/requirements.txt"
dmg=$repo/build/Fiever.dmg
rm -f "$dmg"
"$work/python/bin/dmgbuild" -s "$source/packaging/window.py" -D app="$app" -D here="$source/packaging" "$name" "$dmg" >/dev/null

if [ -n "$identity" ]; then
  codesign --timestamp --sign "$identity" "$dmg"
  if xcrun notarytool history --keychain-profile fiever-notary >/dev/null 2>&1; then
    say "Apple's check, usually a few minutes"
    xcrun notarytool submit "$dmg" --keychain-profile fiever-notary --wait
    xcrun stapler staple "$dmg"
    spctl --assess --type open --context context:primary-signature --verbose "$dmg"
  else
    echo "Signed, but not checked by Apple yet, so macOS still warns people. See docs/download.md."
  fi
else
  echo "No Developer ID certificate here, so this is a trial copy, and macOS warns people when they open it."
fi
echo "Built $dmg: $name $(/usr/libexec/PlistBuddy -c 'Print :CFBundleShortVersionString' "$plist") ($build), $(du -h "$dmg" | cut -f1 | xargs), $(du -sh "$app" | cut -f1 | xargs) installed"
