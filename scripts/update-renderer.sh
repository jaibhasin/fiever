#!/bin/bash
# Builds Fiever's own copy of the 3D renderer from the npm package openui-threejs. To update it:
#
#   1. change the version of openui-threejs in panel/package.json
#   2. cd panel && npm install
#   3. scripts/update-renderer.sh
#
# It writes these, always all of them from that one version, so the AI is never told about a shape the
# renderer doesn't know (panel/test/vendor.test.ts fails when step 3 was forgotten):
#
#   panel/vendor/threejs-lang.mjs        the renderer, used by the page in the floating panel
#   helper/vendor/widget-language.mjs    the same language without its drawing code, to try out a widget
#   helper/src/drawing/language.txt      the list of shapes it can draw, which goes into the AI's prompt
#   helper/src/widgets/language.txt      what a widget has on top: controls, a timer and functions
#   panel/vendor/README.txt              the versions they came from
#
# Why copies, and not an import from the package: the helper has no three.js, which the package needs, and
# nobody who only builds or runs Fiever needs this script.
set -euo pipefail
cd "$(dirname "$0")/.."
export OPENUI_TELEMETRY_DISABLED=1  # OpenUI's packages can report how they are used

version_in() { node -p "JSON.parse(require('fs').readFileSync('$1', 'utf8'))$2"; }
wanted=$(version_in panel/package.json '.devDependencies["openui-threejs"]')
installed=$(version_in panel/node_modules/openui-threejs/package.json .version 2>/dev/null || echo none)
[ "$installed" = "$wanted" ] || { echo "panel/package.json asks for openui-threejs $wanted, but $installed is installed. Run npm install in panel first."; exit 1; }

# The renderer has OpenUI's parser built in, but doesn't pass on the three functions that change a program's
# text. Those come from the parser's own package, which must be the same version, or the two could read a
# program differently.
parser=$(version_in panel/node_modules/@openuidev/lang-core/package.json .version)
built_in=$(sed -nE 's/^const SDK_VERSION = "(.*)";$/\1/p' panel/node_modules/openui-threejs/dist/*.mjs | head -1)
[ -z "$built_in" ] || [ "$built_in" = "$parser" ] || { echo "openui-threejs $installed has lang-core $built_in built in, but panel/package.json has $parser. Make them the same."; exit 1; }

# One file with everything except three and zod, which npm installs for us.
echo 'export * from "openui-threejs";' | NODE_PATH=panel/node_modules panel/node_modules/.bin/esbuild --bundle --format=esm --charset=utf8 --log-level=warning \
  --external:three --external:'three/*' --external:zod --external:'zod/*' \
  --outfile=panel/vendor/threejs-lang.mjs

# The helper runs a widget before anybody sees it, to find its mistakes (helper/src/widgets/program.ts). It
# needs the parser, the functions and each part's arguments, but nothing that draws: no three.js.
mkdir -p helper/vendor
(cd panel && node --input-type=module -) > helper/vendor/entry.mjs <<'JS'
import { threeLibrary } from "openui-threejs";
import { outlineOf } from "openui-threejs/headless";
console.log(`import { libraryFromOutline, standardFunctions } from "openui-threejs/headless";
export { createProgram } from "openui-threejs/headless";
export { mergeStatements, split, tokenize } from "@openuidev/lang-core";
export const library = libraryFromOutline(${JSON.stringify(outlineOf(threeLibrary))}, standardFunctions);`);
JS
NODE_PATH=panel/node_modules panel/node_modules/.bin/esbuild helper/vendor/entry.mjs \
  --bundle --format=esm --charset=utf8 --log-level=warning --platform=node \
  --external:zod --external:'zod/*' --outfile=helper/vendor/widget-language.mjs
rm helper/vendor/entry.mjs

# The renderer can describe itself to an AI. We take that description but not its demo instructions: ours are
# in helper/src/drawing/guide.ts and cards.ts, and in helper/src/widgets/guide.ts. The list is in two parts:
#   drawing/language.txt   what every answer may draw with: 3D, sketches on Paper, cards and layout
#   widgets/language.txt   what people press, type into and wait for. Only sent when a widget is made.
# Photo is in neither, because the panel can't load pictures from the internet.
mkdir -p helper/src/widgets
(cd panel && node --input-type=module -) <<'JS'
import { writeFileSync } from "node:fs";
import { threeLibrary } from "openui-threejs";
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
writeFileSync("../helper/src/drawing/language.txt", `${drawing}\n`);

// Of the whole list, the lines of the parts and functions above. "children" can hold anything: say so once.
const all = threeLibrary.extend({ components: { remove: ["Photo"] } }).prompt({ preamble: "", bindings: true }).split("\n");
const partLines = all.filter((line) => forWidgets.some((name) => line.startsWith(`${name}(`)));
const functionLines = all.filter((line) => /^@[A-Z]\w*\(.* — /.test(line));
const widgets = [...partLines, "", ...functionLines].join("\n").replace(/children: \([^)]*\)\[\]/g, "children: any[]");
writeFileSync("../helper/src/widgets/language.txt", `${widgets}\n`);
JS

{
  echo "Built by scripts/update-renderer.sh. Don't edit these files by hand."
  echo "Source: openui-threejs $installed from npm (github.com/jaibhasin/openui), with @openuidev/lang-core $parser"
} > panel/vendor/README.txt
echo "Built the renderer copy from openui-threejs $installed ($(du -h panel/vendor/threejs-lang.mjs | cut -f1 | xargs)) and language.txt ($(wc -c < helper/src/drawing/language.txt | xargs) characters)"
