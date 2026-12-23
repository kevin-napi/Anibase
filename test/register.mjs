// Lets Node run the site's server code in tests the way Next.js would: finds
// "@/..." and files without their ending, and allows "server-only".
import { existsSync } from "node:fs";
import { registerHooks } from "node:module";
import { fileURLToPath } from "node:url";

const SRC = new URL("../src/", import.meta.url);

registerHooks({
  resolve(name, context, next) {
    if (name === "server-only") {
      return { url: "data:text/javascript,", shortCircuit: true };
    }
    // Its package.json leaves out how to find this outside of a bundler.
    if (name === "next/server") return next("next/server.js", context);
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
