import { el, icon } from "./dom";

export interface SearchEntry { text: string; note: string; open: () => void }

const LIMIT = 7;
/** Ignores quote marks, hyphens, spaces and direction marks, so that אל אקצא finds אל־אקצא. */
export const plain = (text: string): string => text.replace(/["'׳״\u05be\u200e\u200f\s-]/g, "").toLowerCase();

export function searchBox(): { form: HTMLElement; setEntries(entries: readonly SearchEntry[]): void } {
  let known: { entry: SearchEntry; key: string }[] = [];
  const input = el("input", { id: "search", type: "search", placeholder: "רחוב או מקום", autocomplete: "off", ariaLabel: "חיפוש רחוב או מקום" });
  const results = el("ul", { className: "results", hidden: true });
  const form = el("form", { className: "search", role: "search" }, icon("search"), input, results);
  let matches: readonly SearchEntry[] = [];

  const open = (entry: SearchEntry | undefined): void => {
    if (!entry) return;
    results.hidden = true;
    input.value = entry.text;
    input.blur();
    entry.open();
  };
  input.oninput = () => {
    const wanted = plain(input.value);
    matches = wanted.length === 0 ? [] : known.filter(({ key }) => key.includes(wanted))
      .sort((a, b) => Number(b.key.startsWith(wanted)) - Number(a.key.startsWith(wanted))).slice(0, LIMIT).map(({ entry }) => entry);
    results.replaceChildren(...(wanted.length > 0 && matches.length === 0
      ? [el("li", { className: "empty" }, "לא נמצא במפה")]
      : matches.map((entry) => el("li", {}, el("button", { type: "button", onclick: () => open(entry) }, entry.text, el("small", {}, entry.note))))));
    results.hidden = wanted.length === 0;
  };
  form.onsubmit = (event) => { event.preventDefault(); open(matches[0]); };
  addEventListener("pointerdown", (event) => { if (!form.contains(event.target as Node)) results.hidden = true; });
  return { form, setEntries: (entries) => { known = entries.map((entry) => ({ entry, key: plain(entry.text) })); } };
}
