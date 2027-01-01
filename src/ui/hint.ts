import { el } from "./dom";

export interface Hint {
  node: HTMLElement;
  toggle(): void;
  /** Opens by itself only until somebody has seen it once. */
  offer(isShown: boolean): void;
  /** Tells how far the person has come, so that the hint goes away by itself. */
  moved(metres: number): void;
}

/** Some places where the page is shown refuse to store anything. */
const remember = (key: string): void => { try { localStorage.setItem(key, "1"); } catch { /* The hint shows again next time. */ } };
const isRemembered = (key: string): boolean => { try { return localStorage.getItem(key) === "1"; } catch { return false; } };

export const hintRow = (picture: Node, text: string): HTMLElement => el("li", {}, picture, el("span", {}, text));
export const keys = (...names: string[]): HTMLElement => el("kbd", { dir: "ltr" }, ...names.map((name) => el("b", {}, name)));

/** A few lines on how to move, for the first time. `goneAfterM`: who has come this far has understood. */
export function createHint(key: string, goneAfterM: number, rows: readonly HTMLElement[]): Hint {
  const node = el("div", { className: "walk-hint", role: "status", hidden: true }, el("ul", {}, ...rows), el("button", { type: "button", className: "wide", onclick: () => close() }, "הבנתי"));
  let metres = 0, from = 0;
  const open = (): void => { node.hidden = false; from = metres; };
  const close = (): void => { node.hidden = true; remember(key); };
  return {
    node,
    toggle: () => { if (node.hidden) open(); else close(); },
    offer: (isShown) => {
      metres = 0;
      if (isShown && !isRemembered(key)) open(); else node.hidden = true;
    },
    moved: (total) => {
      metres = total;
      if (!node.hidden && total - from > goneAfterM) close();
    },
  };
}
