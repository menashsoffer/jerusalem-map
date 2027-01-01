/** Data that lies inside the page itself, in the version that is one single file. Null when it lies beside the page. See tools/one_file.mjs. */
export function insidePage(name: string): unknown {
  const text = document.getElementById(`data-${name}`)?.textContent;
  return text ? JSON.parse(text) : null;
}

/** Set in vite.config.ts. */
declare const __DATA_VERSION__: string;

/** Where a data file lies beside the page. The version keeps a new page from reading an old file that the browser still holds, and the other way round. */
export const dataFile = (name: string): string => `./data/${name}.json${typeof __DATA_VERSION__ === "undefined" ? "" : `?v=${__DATA_VERSION__}`}`;
