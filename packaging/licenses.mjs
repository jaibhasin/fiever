// Writes Credits.rtf, which macOS shows in About Fiever: the licence of everything the download carries.
//
//   node licenses.mjs <source> <node's LICENSE> <esbuild's list of files> <Credits.rtf>
//
// The packages come from what really went into the helper and the panel, so a new one can't be
// forgotten. A package that doesn't say what its licence is stops the build.

import { existsSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";

const [source, nodeLicense, metafile, out] = process.argv.slice(2);

/** "helper/node_modules/ws/lib/x.js" ─▶ "helper/node_modules/ws" */
const packageOf = (file) => /^(.*node_modules\/(?:@[^/]+\/)?[^/]+)\//.exec(file)?.[1];
const helperFiles = Object.keys(JSON.parse(readFileSync(metafile, "utf8")).inputs);
const folders = new Set(helperFiles.map(packageOf).filter(Boolean));
// The panel is bundled by its own build, which keeps no list, so take what it depends on.
for (const name of Object.keys(JSON.parse(readFileSync(join(source, "panel/package.json"), "utf8")).dependencies)) {
  folders.add(`panel/node_modules/${name}`);
}

const parts = new Map([
  ["Fiever", readFileSync(join(source, "LICENSE"), "utf8")],
  ["openui-threejs, the 3D renderer", readFileSync(join(source, "panel/vendor/LICENSE"), "utf8")],
]);
const mit = readFileSync(join(source, "LICENSE"), "utf8").replace(/^Copyright.*$/m, "Copyright (c) HOLDER");
for (const folder of [...folders].sort()) {
  const { name, version, license, author } = JSON.parse(readFileSync(join(source, folder, "package.json"), "utf8"));
  const file = readdirSync(join(source, folder)).find((f) => /^licen[cs]e/i.test(f));
  // Some packages only name their licence. MIT's words are the same for everyone, apart from the name.
  if (!file && license !== "MIT") throw new Error(`${name} has no licence file. Add its licence by hand before shipping it.`);
  const text = file ? readFileSync(join(source, folder, file), "utf8") : mit.replace("HOLDER", author?.name ?? author ?? name);
  parts.set(`${name} ${version} (${license})`, text);
}
if (!existsSync(nodeLicense)) throw new Error("Node's licence is missing.");
parts.set("Node.js", readFileSync(nodeLicense, "utf8"));

const rtf = (text) =>
  text
    .replace(/[\\{}]/g, "\\$&")
    .replace(/\r?\n/g, "\\line\n")
    .replace(/[^\x00-\x7f]/g, (c) => [...Array(c.length).keys()].map((i) => `\\u${(c.charCodeAt(i) << 16) >> 16}?`).join(""));
const body = [...parts].map(([name, text]) => `{\\b ${rtf(name)}}\\line\\line\n${rtf(text.trim())}\\par\\par\n`).join("");
const intro = "Fiever is open source: github.com/jaibhasin/fiever. It stands on the work below. Thank you.";
writeFileSync(out, `{\\rtf1\\ansi{\\fonttbl{\\f0\\fswiss Helvetica;}}\\f0\\fs20 ${rtf(intro)}\\par\\par\n${body}}`);
console.log(`Licences of ${parts.size} parts`);
