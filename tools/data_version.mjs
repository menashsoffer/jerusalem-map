import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { DATA_FILES } from "./data_files.mjs";

/** Changes whenever one of the data files does. */
export function dataVersion() {
  const hash = createHash("sha256");
  for (const name of DATA_FILES) hash.update(name).update(readFileSync(new URL(`../public/data/${name}.json`, import.meta.url)));
  return hash.digest("hex").slice(0, 10);
}
