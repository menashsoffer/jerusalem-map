import { shareLink } from "../app/viewLink";
import { el, icon } from "./dom";

const DONE_MS = 1800;

/** One press sends this very view to somebody. Designed by Muse for this map. `urlOf` is asked at the press. */
export function shareButton(urlOf: () => string, isPhone: boolean): HTMLElement {
  const word = el("span", { role: "status" }, "שיתוף המבט"), row = el("input", { type: "text", readOnly: true, hidden: true, dir: "ltr", ariaLabel: "קישור למבט" });
  let timer = 0;
  const button = el("button", { type: "button", className: "share" }, icon("share"), word);
  button.onclick = async () => {
    const url = urlOf(), result = await shareLink(url, isPhone);
    row.hidden = result !== "blocked";
    if (result === "blocked") {
      // Copying is not allowed here, so the person copies by hand.
      row.value = url;
      row.focus();
      row.select();
    }
    if (result !== "copied") return;
    word.textContent = "הקישור הועתק";
    clearTimeout(timer);
    timer = window.setTimeout(() => { word.textContent = "שיתוף המבט"; }, DONE_MS);
  };
  return el("div", { className: "sharing" }, button, row);
}
