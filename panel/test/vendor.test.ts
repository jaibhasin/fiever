import source from "../vendor/threejs-lang.mjs?raw";
import readme from "../vendor/README.txt?raw";
import panel from "../package.json";
import { describe, expect, it } from "vitest";

// openui-threejs 0.1.2 fixed a Figure background colour that filled the whole shared canvas:
// clear() has to reset the clear colour, or the next full clear paints the last background.
describe("vendored renderer", () => {
  it("resets the clear colour before clearing the shared canvas", () => {
    const clear = source.slice(source.indexOf("    clear() {"), source.indexOf("    dispose() {"));
    expect(clear).toContain("renderer.setClearColor(0, 0)");
  });

  // The version is written once, in package.json. If this fails, the version was changed but the copy was not
  // built again: run scripts/update-renderer.sh.
  it("was built from exactly the versions in package.json", () => {
    const renderer = panel.devDependencies["openui-threejs"];
    const parser = panel.devDependencies["@openuidev/lang-core"];
    for (const version of [renderer, parser]) expect(version).toMatch(/^\d+\.\d+\.\d+$/); // no ^ or ~
    expect(readme).toContain(`openui-threejs ${renderer} from npm`);
    expect(readme).toContain(`@openuidev/lang-core ${parser}`);
  });
});
