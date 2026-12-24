// album.mjs: draws a list of scenes with the real page, checks each one in a browser and takes pictures.
//   node dev/album.mjs <folder>     reads <folder>/scenes.json: [{name, ask, kind, codes}, ...]
// It leaves in the folder:
//   index.html   every scene side by side, ready to play with. The page makes Fiever's moves itself.
//   *.png        a picture of each, and one with every slider at its far end
//   seen.json    {name: [what is wrong]}
// Fits in: helper/dev/try-play.ts runs it. It needs Google Chrome, and nothing beyond `npm ci`.
import { build } from "esbuild";
import { execFile } from "node:child_process";
import { existsSync } from "node:fs";
import { copyFile, mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { promisify } from "node:util";
import { scriptOptions } from "../build.mjs";

const panel = fileURLToPath(new URL("..", import.meta.url));
const folder = resolve(process.argv[2] ?? "");
const scenes = JSON.parse(await readFile(join(folder, "scenes.json"), "utf8"));
const run = promisify(execFile);

await build({ ...scriptOptions, entryPoints: [`${panel}dev/albumPage.ts`], outfile: join(folder, "page.js") });
await copyFile(`${panel}style.css`, join(folder, "style.css"));
await copyFile(`${panel}dev/album.html`, join(folder, "scene.html"));
await writeFile(join(folder, "scenes.js"), `window.SCENES = ${JSON.stringify(scenes)};\n`);

const plain = (words) => words.replace(/[&<>"]/g, (sign) => `&#${sign.charCodeAt(0)};`);
await writeFile(
  join(folder, "index.html"),
  `<!doctype html><html lang="en"><meta charset="utf-8"><title>Fiever: 3D to play with</title>
<style>:root{color-scheme:light dark}body{font:15px -apple-system,system-ui,sans-serif;margin:32px;display:grid;grid-template-columns:repeat(auto-fill,minmax(560px,1fr));gap:28px}
figure{margin:0}iframe{width:100%;height:520px;border:0;border-radius:18px}figcaption{margin:0 4px 10px}</style>
${scenes.map(({ name, ask }) => `<figure><figcaption>${plain(ask)}</figcaption><iframe loading="lazy" src="scene.html#${encodeURIComponent(name)}"></iframe></figure>`).join("\n")}</html>\n`,
);

const chrome = [
  "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
  `${process.env.HOME}/Applications/Google Chrome.app/Contents/MacOS/Google Chrome`,
  "/usr/bin/google-chrome",
].find((path) => existsSync(path));

/** Runs Chrome once, without a window and away from the user's own profile. */
async function look(name, options) {
  const profile = await mkdtemp(join(tmpdir(), "fiever-album-"));
  try {
    const page = `${pathToFileURL(join(folder, "scene.html"))}`;
    const { stdout } = await run(
      chrome,
      ["--headless=new", `--user-data-dir=${profile}`, "--no-first-run", "--hide-scrollbars", "--allow-file-access-from-files",
        // A machine without a graphics chip draws in software.
        ...(process.platform === "linux" ? ["--use-angle=swiftshader", "--enable-unsafe-swiftshader"] : []),
        "--window-size=760,600", "--timeout=80000", ...options(page)],
      { maxBuffer: 1 << 26, timeout: 100_000 },
    );
    return stdout;
  } finally {
    await rm(profile, { recursive: true, force: true });
  }
}

const seen = {};
async function check({ name, kind }) {
  const at = encodeURIComponent(name);
  const wait = "--virtual-time-budget=9000"; // milliseconds of the page's own clock
  const longer = "--virtual-time-budget=16000";
  const html = await look(name, (page) => [wait, "--dump-dom", `${page}?check#${at}`]);
  const report = /<script id="seen" type="application\/json">([\s\S]*?)<\/script>/.exec(html)?.[1];
  seen[name] = report ? JSON.parse(report) : ["the page never finished drawing it"];
  await look(name, (page) => [wait, `--screenshot=${join(folder, `${name}.png`)}`, `${page}#${at}`]);
  if (kind === "values") await look(name, (page) => [longer, `--screenshot=${join(folder, `${name}-far.png`)}`, `${page}?far#${at}`]);
}

if (chrome) {
  const queue = [...scenes];
  await Promise.all(Array.from({ length: 2 }, async () => {
    for (let scene = queue.shift(); scene; scene = queue.shift()) await check(scene).catch((error) => (seen[scene.name] = [`Chrome: ${String(error.message).slice(0, 200)}`]));
  }));
}
await writeFile(join(folder, "seen.json"), JSON.stringify(seen, null, 2));
console.log(`Play with them: open ${join(folder, "index.html")}${chrome ? "\nPictures are in the same folder." : "\nNo pictures, because Google Chrome isn't installed."}`);
