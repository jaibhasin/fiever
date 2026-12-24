#!/bin/bash
# Tries the disk image the way a stranger would, on a Mac without Node, the code or a .env file. The
# GitHub build runs it on a fresh Mac (.github/workflows/download.yml). Don't run it on your own: it
# removes Node and clicks around.
#
#   try-dmg.sh Fiever.dmg pictures/
set -uo pipefail
[ -n "${CI:-}" ] || { echo "Only for the GitHub build: it removes Node from the Mac it runs on."; exit 1; }
dmg=$1
pictures=$2
mkdir -p "$pictures"
failed=0
check() { # what should be true, then a command
  local what=$1; shift
  if "$@" >/dev/null; then echo "PASS  $what"; else echo "FAIL  $what"; failed=1; fi
}
# Kept as a file, and printed to the log too, because some places can read a build's log but not its files.
picture() {
  screencapture -x "$pictures/$1.png"
  sips -s format jpeg -s formatOptions 80 -Z 1600 "$pictures/$1.png" --out /tmp/shown.jpg >/dev/null 2>&1
  echo "SNAPSHOT-BEGIN $1.jpg"
  base64 -b 8000 -i /tmp/shown.jpg | sed 's/^/SNAPSHOT /'
  echo "SNAPSHOT-END"
}
within() { # seconds, then a command: tries once a second until it works
  local end=$((SECONDS + $1)); shift
  while [ $SECONDS -lt $end ]; do "$@" >/dev/null 2>&1 && return 0; sleep 1; done
  return 1
}
# A Mac that nobody watches can leave a script waiting on a question for minutes, so give each 10 seconds.
script() { perl -e 'alarm 10; exec @ARGV' osascript "$@"; }
# Everything the app's windows say, one thing a line, and a click on one of their buttons.
words() {
  script <<'APPLESCRIPT' 2>&1
tell application "System Events" to tell process "Fiever"
  set found to ""
  repeat with i from 1 to count of windows
    set everything to entire contents of window i
    repeat with one in everything
      try
        set found to found & (name of one as text) & linefeed
      end try
      try
        set found to found & (title of one as text) & linefeed
      end try
      try
        set found to found & (value of one as text) & linefeed
      end try
      try
        set found to found & (description of one as text) & linefeed
      end try
    end repeat
  end repeat
  return found
end tell
APPLESCRIPT
}
says() { words | grep -qF "$1"; }
click() {
  script - "$1" <<'APPLESCRIPT'
on run {wanted}
  tell application "System Events" to tell process "Fiever"
    repeat with i from 1 to count of windows
      set everything to entire contents of window i
      repeat with one in everything
        try
          if role of one is "AXButton" and (name of one is wanted or title of one is wanted or description of one is wanted) then
            click one
            return "clicked " & wanted
          end if
        end try
      end repeat
    end repeat
  end tell
  error "no button " & wanted
end run
APPLESCRIPT
}
press() { # Return, or Command and this key, in Fiever
  local keys="keystroke \"$1\" using command down"
  [ "$1" != return ] || keys="key code 36"
  script -e 'tell application "System Events"' -e 'set frontmost of process "Fiever" to true' -e 'delay 0.5' \
    -e "$keys" -e 'end tell'
}

echo "macOS $(sw_vers -productVersion), $(uname -m). Gatekeeper: $(spctl --status 2>&1)"
script -e 'tell application "Finder" to close every window' >/dev/null 2>&1

# ---- a Mac with nothing on it ----
for node in $(which -a node 2>/dev/null) /opt/homebrew/bin/node /usr/local/bin/node; do sudo rm -f "$node"; done
hash -r
check "there is no Node on this Mac" bash -c '! command -v node'

# ---- the download, marked as Safari marks one ----
mark="0081;$(printf %x "$(date +%s)");Safari;$(uuidgen)"
xattr -w com.apple.quarantine "$mark" "$dmg"
echo "Download: $(du -h "$dmg" | cut -f1)"
open "$dmg"
within 60 bash -c 'ls -d /Volumes/Fiever*/*.app'
volume=$(ls -d /Volumes/Fiever* | head -1)
app=$(ls -d "$volume"/*.app | head -1)
name=$(basename "$app" .app)
check "the signature is whole on the disk image" codesign --verify --deep --strict "$app"
sleep 4
picture 1-disk-image
script -e 'tell application "System Events" to tell appearance preferences to set dark mode to true'; sleep 3
picture 1-disk-image-dark
script -e 'tell application "System Events" to tell appearance preferences to set dark mode to false'; sleep 2

# ---- opened right in that window: it should offer to move ----
# Without the mark, because nobody here can press Open Anyway. What macOS says with it is the last step.
hdiutil detach "$volume" -force >/dev/null
xattr -d com.apple.quarantine "$dmg"
hdiutil attach -quiet "$dmg"
open "$app" &
check "opened from the disk image, it offers to move" within 40 says "to Applications?"
sleep 1; picture 2-offers-to-move
click "Move to Applications"
installed="/Applications/$name.app"
check "it moved itself to Applications" within 40 test -d "$installed/Contents/Helpers"
check "and runs from there" within 40 pgrep -f "$installed/Contents/MacOS/Fiever"
hdiutil detach "$volume" -force >/dev/null; sleep 1
check "it still runs with the disk image gone" pgrep -f "$installed/Contents/MacOS/Fiever"

# ---- the first run ----
check "the first run opens" within 30 says "Ask your Mac out loud"
picture 3-welcome
check "the helper runs with the Node it carries" within 20 pgrep -f "$installed/Contents/Helpers/node $installed/Contents/Resources/helper/main.mjs"
press return  # Get Started is the button that Return presses
check "Return opens the page for the keys" within 10 says "You pay only for what you use"
picture 4-keys
printf 'sk_made_up_by_the_test_0123456789' | pbcopy
press v
check "a wrong key is checked with Sarvam and refused" within 20 says "know this key"
picture 5-wrong-key
echo "The window says: $(words | grep -v 'missing value' | awk 'NF && !seen[$0]++' | tr '\n' '|' | cut -c1-1500)"

# ---- closed halfway, it carries on next time ----
press q; sleep 3
check "Command Q quits it, with its helper" bash -c "! pgrep -f 'Helpers/node'"
open "$installed" &
check "the first run comes back at the next launch" within 30 says "Ask your Mac out loud"

# ---- what is inside ----
check "the signature is whole" codesign --verify --deep --strict "$installed"
codesign -dv --entitlements - "$installed/Contents/Helpers/node" 2>&1 | grep -E 'Identifier|flags|allow' 
check "it knows no .env and no path of the builder" bash -c "! /usr/libexec/PlistBuddy -c Print '$installed/Contents/Info.plist' | grep -E 'EnvFile|NodePath|/Users/'"
check "nothing crashed" bash -c '! ls ~/Library/Logs/DiagnosticReports 2>/dev/null | grep -iE "fiever|node"'
echo "helper.log: $(cat "$HOME/Library/Logs/$name/helper.log")"
echo "Installed: $(du -sh "$installed" | cut -f1)"

# ---- what macOS tells a stranger today ----
press q; sleep 2
xattr -w com.apple.quarantine "$mark" "$installed"
echo "Gatekeeper on this copy: $(spctl --assess --type execute --verbose=2 "$installed" 2>&1 | tr '\n' ' ')"
open "$installed" &
sleep 8
picture 6-what-macos-says
kill %% 2>/dev/null
exit $failed
