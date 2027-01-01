import type { Notice, Topic } from "../findings/notices";
import { number } from "./buildingCard";
import { el, icon } from "./dom";

const TOPIC: Record<Topic, string> = { calls: "מוקד 106", "not-cleaned": "ניקיון רחובות", children: "גני ילדים", contradiction: "הצלבת נתונים" };

/** What is worth a look, as a short list above the contradictions. */
export function noticeList(notices: readonly Notice[], open: (notice: Notice) => void): HTMLElement | null {
  if (notices.length === 0) return null;
  return el("div", { className: "notices" },
    el("h3", {}, "כדאי לשים לב"),
    el("ul", { className: "list" }, ...notices.map((notice) => el("li", {}, el("button", { type: "button", onclick: () => open(notice) },
      el("strong", {}, notice.text), el("span", {}, notice.topics.map((topic) => TOPIC[topic]).join(" + ")))))));
}

export interface NoticeFacts {
  /** Names of the streets it rests on, without the nameless ones. */
  streets: readonly string[];
  kindergartens: readonly string[];
  /** How many buildings the calls came from, or the contradictions are in. */
  buildings: number;
}

/** One notice with what it rests on. It never says that one thing caused the other. */
export function noticeCard(notice: Notice, { streets, kindergartens, buildings }: NoticeFacts, close: () => void): HTMLElement {
  const row = (label: string, value: string): HTMLElement => el("div", {}, el("dt", {}, label), el("dd", {}, value));
  return el("article", { className: "card" },
    el("header", {}, el("h2", {}, notice.text), el("button", { className: "round", type: "button", ariaLabel: "סגירה", onclick: close }, icon("close"))),
    el("p", { className: "invented" }, "נתונים מומצאים, להדגמה"),
    el("dl", { className: "bus-facts" },
      ...(streets.length > 0 ? [row("הרחוב", streets.join(", "))] : []),
      ...(kindergartens.length > 0 ? [row("הגן", kindergartens.join(", "))] : []),
      ...(buildings > 0 ? [row(notice.topics.includes("calls") ? "הפניות" : "הסתירות", `מ־${number(buildings)} מבנים, צבועים במפה`)] : []),
      row("מקורות", notice.topics.map((topic) => TOPIC[topic]).join(" + "))),
    notice.topics.length > 1 ? el("p", {}, "שתי עובדות זו ליד זו. המפה לא אומרת שאחת גרמה לשנייה.") : null);
}
