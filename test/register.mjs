// Lets Node run the site's server code in tests the way Next.js would: finds
// "@/..." and files without their ending, and stands in for what only works
// while Next.js answers a request.
import { existsSync } from "node:fs";
import { registerHooks } from "node:module";
import { fileURLToPath } from "node:url";

const SRC = new URL("../src/", import.meta.url);

const STAND_INS = {
  "server-only": "",
  "next/cache":
    "export const refresh = () => {}, cacheLife = refresh, cacheTag = refresh;",
  // Tests choose who is asking with globalThis.testHeaders, and can keep cookies
  // in globalThis.testCookies.
  "next/headers": `
    export const headers = async () => globalThis.testHeaders ?? new Headers();
    export const cookies = async () => globalThis.testCookies ?? ({ get() {}, set() {}, getAll: () => [] });`,
};
// Its package.json leaves out how to find these outside of a bundler.
const WITH_ENDING = ["next/server", "next/navigation"];

registerHooks({
  resolve(name, context, next) {
    if (Object.hasOwn(STAND_INS, name)) {
      const code = encodeURIComponent(STAND_INS[name]);
      return { url: `data:text/javascript,${code}`, shortCircuit: true };
    }
    if (WITH_ENDING.includes(name)) return next(`${name}.js`, context);
    const isOurs = name.startsWith("@/") || name.startsWith(".");
    if (isOurs && context.parentURL?.startsWith(SRC.href)) {
      const url = name.startsWith("@/")
        ? new URL(name.slice(2), SRC)
        : new URL(name, context.parentURL);
      for (const ending of ["", ".ts", "/index.ts"]) {
        const file = new URL(url.href + ending);
        if (/\.\w+$/.test(file.pathname) && existsSync(fileURLToPath(file))) {
          return next(file.href, context);
        }
      }
    }
    return next(name, context);
  },
});
