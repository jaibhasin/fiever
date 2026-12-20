// build.mjs: builds the page into dist/ (index.html, style.css and one script, page.js).
// Fits in: `npm run build` runs this; scripts/make-app.sh copies dist/ into the app.
// The script is a classic one (format "iife", not an ES module) because WKWebView loads the page
// from a file:// URL, where module scripts are blocked. three and zod come from node_modules and
// esbuild bundles only one copy of each into page.js.

import { build } from "esbuild";
import { cpSync, mkdirSync, rmSync } from "node:fs";
import { fileURLToPath, pathToFileURL } from "node:url";

const here = fileURLToPath(new URL(".", import.meta.url));

/** Shared with dev/serve.mjs, so the replay page runs exactly the code that ships. */
export const scriptOptions = {
  bundle: true,
  format: "iife",
  platform: "browser",
  target: "safari16",
  minify: true,
  legalComments: "eof", // keep the open-source licence notices at the end of the script
  logLevel: "warning",
  define: { "process.env.NODE_ENV": '"production"' },
};

// Only build when run directly (`node build.mjs`), not when dev/serve.mjs imports scriptOptions.
if (import.meta.url === pathToFileURL(process.argv[1] ?? "").href) {
  rmSync(`${here}dist`, { recursive: true, force: true });
  mkdirSync(`${here}dist`);
  await build({ ...scriptOptions, entryPoints: [`${here}src/main.ts`], outfile: `${here}dist/page.js` });
  cpSync(`${here}index.html`, `${here}dist/index.html`);
  cpSync(`${here}style.css`, `${here}dist/style.css`);
  console.log("built panel/dist");
}
