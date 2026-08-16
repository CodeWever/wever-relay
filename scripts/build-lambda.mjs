import { build } from "esbuild";
import { resolve } from "node:path";

const outputArgument = process.argv.slice(2).find((argument) => !argument.startsWith("--"));
const withoutEsmRequireShim = process.argv.includes("--without-esm-require-shim");

await build({
  entryPoints: ["apps/api/src/handler.ts"],
  bundle: true,
  platform: "node",
  target: "node22",
  format: "esm",
  outfile: resolve(outputArgument ?? ".aws-sam/local/handler.mjs"),
  ...(withoutEsmRequireShim ? {} : {
    banner: {
      js: "import { createRequire } from 'node:module'; const require = createRequire(import.meta.url);"
    }
  })
});
