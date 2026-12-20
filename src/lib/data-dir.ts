/** Root of the local file stores used until Supabase is connected. Gitignored. Tests point it elsewhere. */
import { join } from "node:path";

export function dataPath(...parts: string[]): string {
  const root = process.env.SPLETKO_DATA_DIR || join(/* turbopackIgnore: true */ process.cwd(), ".data");
  return join(/* turbopackIgnore: true */ root, ...parts);
}

export const isMissingFile = (err: unknown) => (err as NodeJS.ErrnoException).code === "ENOENT";
