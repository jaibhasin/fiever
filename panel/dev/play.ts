// play.ts: the real page, plus a way for dev/play.mjs to find a part so that it can tap it. Development only.
import "../src/main.ts";
import { pointOf } from "../src/play/touch.ts";

(window as unknown as { __pointOf: typeof pointOf }).__pointOf = pointOf;
