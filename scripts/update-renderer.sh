#!/bin/bash
# Refreshes Fiever's own copy of the 3D renderer from the openui-threejs repo, which it only reads.
# Run it after you change and build the renderer there. Fiever itself never needs that repo.
#
#   panel/vendor/threejs-lang.mjs      the renderer, used by the page in the floating panel
#   helper/src/drawing/language.txt    the list of shapes it can draw, which goes into the AI's prompt
#
# Both come from the same build, so the AI is never told about a shape the renderer doesn't know.
set -euo pipefail
cd "$(dirname "$0")/.."
source_repo="${1:-$HOME/Desktop/openui-threejs}"
renderer="$source_repo/packages/threejs-lang/dist/index.mjs"
[ -f "$renderer" ] || { echo "No built renderer at $renderer. Build it there first."; exit 1; }
[ -d panel/node_modules ] || (cd panel && npm ci --no-audit --no-fund)

# One file with everything except three and zod, which npm installs for us.
panel/node_modules/.bin/esbuild "$renderer" --bundle --format=esm --charset=utf8 --log-level=warning \
  --external:three --external:'three/*' --external:zod --external:'zod/*' \
  --outfile=panel/vendor/threejs-lang.mjs
cp "$source_repo/LICENSE" panel/vendor/LICENSE

# The renderer can describe itself to an AI. We take that description but not its demo instructions:
# ours are in helper/src/drawing/guide.ts and cards.ts. We keep 3D parts, hand-drawn Paper sketches,
# Tabs, and layout/display components so the AI can design custom visuals. Form and external Photo
# stay out because nothing in the panel handles form submits or remote images yet. Slider, Toggle and
# Button do work: helper/src/drawing/play.ts teaches them, only to questions about playing.
node --input-type=module - "$renderer" > helper/src/drawing/language.txt <<'JS'
const { threeLibrary } = await import(process.argv[2]);
const unused = [
  "Form", "Input", "Select", "SelectItem", "Slider", "Toggle", "Button", "Photo",
];
const shapes = threeLibrary.extend({ components: { remove: unused } });
const raw = shapes.prompt({ preamble: "# The drawing language", bindings: false }).trim();
// Strip the renderer's own Action/Hoisting/Final Verification sections, which tell the model to put
// `root = Stack(...)` FIRST and directly contradict our spoken-first streaming order.
const cutoff = raw.indexOf("\n## Action ");
const trimmed = (cutoff === -1 ? raw : raw.slice(0, cutoff))
  .split("\n")
  .filter(
    (line) =>
      !line.startsWith("Props typed `ActionExpression`") &&
      !line.startsWith("Props marked `$binding<type>`"),
  )
  .join("\n")
  .trim();
console.log(trimmed);
JS

{
  echo "Built by scripts/update-renderer.sh. Don't edit these files by hand."
  echo "Source: @openuidev/threejs-lang, github.com/jaibhasin/openui, commit $(git -C "$source_repo" rev-parse HEAD)"
} > panel/vendor/README.txt
echo "Updated the renderer copy ($(du -h panel/vendor/threejs-lang.mjs | cut -f1 | xargs)) and language.txt ($(wc -c < helper/src/drawing/language.txt | xargs) characters)"
