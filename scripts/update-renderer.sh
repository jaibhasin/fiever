#!/bin/bash
# Refreshes Fiever's own copy of the 3D renderer from the openui-threejs repo, which it only reads.
# Run it after you change and build the renderer there. Fiever itself never needs that repo.
#
#   panel/vendor/threejs-lang.mjs        the renderer, used by the page in the floating panel
#   helper/vendor/widget-language.mjs    the same language without its drawing code, to try out a widget
#   helper/src/drawing/language.txt      the list of shapes it can draw, which goes into the AI's prompt
#   helper/src/widgets/language.txt      what a widget has on top: controls, a timer and functions
#
# All come from the same build, so the AI is never told about a shape the renderer doesn't know.
set -euo pipefail
cd "$(dirname "$0")/.."
source_repo="${1:-$HOME/Desktop/openui-threejs}"
renderer="$source_repo/packages/threejs-lang/dist/index.mjs"
[ -f "$renderer" ] || { echo "No built renderer at $renderer. Build it there first."; exit 1; }
# An old build would bring back mistakes that are long corrected in the source, so refuse one.
for package in lang-core threejs-lang; do
  newer=$(find "$source_repo/packages/$package/src" -name '*.ts' -not -path '*__tests__*' -newer "$source_repo/packages/$package/dist/index.mjs" | head -1)
  [ -z "$newer" ] || { echo "$package was changed after it was built ($newer). Build it again first."; exit 1; }
done
[ -d panel/node_modules ] || (cd panel && npm ci --no-audit --no-fund)

# One file with everything except three and zod, which npm installs for us.
panel/node_modules/.bin/esbuild "$renderer" --bundle --format=esm --charset=utf8 --log-level=warning \
  --external:three --external:'three/*' --external:zod --external:'zod/*' \
  --outfile=panel/vendor/threejs-lang.mjs

# The helper runs a widget before anybody sees it, to find its mistakes (helper/src/widgets/program.ts). It
# needs the parser, the functions and each part's arguments, but nothing that draws: no three.js.
mkdir -p helper/vendor
headless="$(dirname "$renderer")/headless.mjs"
node --input-type=module - "$renderer" "$headless" > helper/vendor/entry.mjs <<'JS'
const [renderer, headless] = process.argv.slice(2);
const { threeLibrary } = await import(renderer);
const { outlineOf } = await import(headless);
const core = JSON.stringify("@openuidev/lang-core");
console.log(`import { libraryFromOutline, standardFunctions } from ${JSON.stringify(headless)};
export { createProgram } from ${JSON.stringify(headless)};
export { mergeStatements, split, tokenize } from ${core};
export const library = libraryFromOutline(${JSON.stringify(outlineOf(threeLibrary))}, standardFunctions);`);
JS
NODE_PATH="$source_repo/packages/threejs-lang/node_modules" panel/node_modules/.bin/esbuild helper/vendor/entry.mjs \
  --bundle --format=esm --charset=utf8 --log-level=warning --platform=node \
  --external:zod --external:'zod/*' --outfile=helper/vendor/widget-language.mjs
rm helper/vendor/entry.mjs

# The renderer can describe itself to an AI. We take that description but not its demo instructions: ours are
# in helper/src/drawing/guide.ts and cards.ts, and in helper/src/widgets/guide.ts. The list is in two parts:
#   drawing/language.txt   what every answer may draw with: 3D, sketches on Paper, cards and layout
#   widgets/language.txt   what people press, type into and wait for. Only sent when a widget is made.
# Photo is in neither, because the panel can't load pictures from the internet.
mkdir -p helper/src/widgets
node --input-type=module - "$renderer" <<'JS'
import { writeFileSync } from "node:fs";
const { threeLibrary } = await import(process.argv[2]);
const forWidgets = ["Form", "Input", "Select", "SelectItem", "Slider", "Toggle", "Button", "Timer"];
const shapes = threeLibrary.extend({ components: { remove: [...forWidgets, "Photo"] } });
const raw = shapes.prompt({ preamble: "# The drawing language", bindings: false }).trim();
// Only the parts: the functions are for widgets. And the renderer's own Action/Hoisting/Final Verification sections
// tell the model to put `root = Stack(...)` FIRST, which contradicts our spoken-first streaming order.
const drawing = raw
  .split(/\n## (?:Built-in Functions|Action )/)[0]
  .split("\n")
  .filter((line) => !/^Props (typed `ActionExpression`|marked `\$binding<type>`)/.test(line))
  .join("\n")
  .trim();
writeFileSync("helper/src/drawing/language.txt", `${drawing}\n`);

// Of the whole list, the lines of the parts and functions above. "children" can hold anything: say so once.
const all = threeLibrary.extend({ components: { remove: ["Photo"] } }).prompt({ preamble: "", bindings: true }).split("\n");
const partLines = all.filter((line) => forWidgets.some((name) => line.startsWith(`${name}(`)));
const functionLines = all.filter((line) => /^@[A-Z]\w*\(.* — /.test(line));
const widgets = [...partLines, "", ...functionLines].join("\n").replace(/children: \([^)]*\)\[\]/g, "children: any[]");
writeFileSync("helper/src/widgets/language.txt", `${widgets}\n`);
JS

{
  echo "Built by scripts/update-renderer.sh. Don't edit these files by hand."
  echo "Source: @openuidev/threejs-lang, github.com/jaibhasin/openui, commit $(git -C "$source_repo" rev-parse HEAD)"
} > panel/vendor/README.txt
echo "Updated the renderer copy ($(du -h panel/vendor/threejs-lang.mjs | cut -f1 | xargs)) and language.txt ($(wc -c < helper/src/drawing/language.txt | xargs) characters)"
