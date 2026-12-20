/** Turns the Worker's two TypeScript files into the modules Cloudflare runs. Used by the setup script and tests. */
import { readFileSync } from "node:fs";
import { stripTypeScriptTypes } from "node:module";
import { join } from "node:path";

export function workerModules(root = process.cwd()): { name: string; code: string }[] {
  const read = (path: string) => stripTypeScriptTypes(readFileSync(join(root, "src/lib", path), "utf8"));
  const main = read("deploy/worker.ts");
  const linked = main.replace('"../pipeline/views"', '"./views.js"');
  if (linked === main) throw new Error("worker.ts no longer imports ../pipeline/views");
  return [
    { name: "worker.js", code: linked },
    { name: "views.js", code: read("pipeline/views.ts") },
  ];
}
