/** Data that lies inside the page itself, in the version that is one single file. Null when it lies beside the page. See tools/one_file.mjs. */
export function insidePage(name: string): unknown {
  const text = document.getElementById(`data-${name}`)?.textContent;
  return text ? JSON.parse(text) : null;
}
