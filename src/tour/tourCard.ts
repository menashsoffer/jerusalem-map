import { CLEANING_LEVELS } from "../app/overlays";
import { el, icon, type IconName } from "../ui/dom";
import type { Story, StoryId } from "./stories";

const DEPARTMENTS: Record<StoryId, readonly [IconName, string]> = { collection: ["area", "גבייה"], sanitation: ["broom", "תברואה"], education: ["child", "חינוך"] };
const INVENTED = "הסיפור והמספרים מומצאים להדגמה";

const header = (title: Node | string, leave: () => void): HTMLElement => el("header", {}, title,
  el("button", { className: "leave", type: "button", ariaLabel: "יציאה מהסיור", onclick: leave }, "יציאה", icon("close")));

export function chooserCard(stories: readonly Story[], choose: (story: Story) => void, leave: () => void): HTMLElement {
  return el("section", { className: "tour" },
    header("סיור הדגמה", leave),
    el("p", { className: "invented" }, INVENTED),
    el("ul", { className: "departments" }, ...stories.map((story, at) => {
      const [iconName, name] = DEPARTMENTS[story.id];
      const button = el("button", { type: "button", onclick: () => choose(story) }, icon(iconName), name);
      if (at === 0) button.dataset.forward = "";
      return el("li", {}, button);
    })));
}

/** In the order of CLEANING_LEVELS. */
const CLEANED = ["ביממה", "לפני 1–3 ימים", "4 ימים ומעלה"];

function cleaningLegend(): HTMLElement {
  return el("ul", { className: "legend", ariaLabel: "מתי נוקה הרחוב" }, "נוקה:", ...CLEANING_LEVELS.map(({ colour }, at) => {
    const swatch = el("i");
    swatch.style.background = colour;
    return el("li", {}, swatch, CLEANED[at]);
  }));
}

export function stepCard(story: Story, at: number, actions: { leave: () => void; back: () => void; forward: () => void }): HTMLElement {
  const { title, text, figures, scene } = story.steps[at], isLast = at === story.steps.length - 1;
  const forward = el("button", { className: "wide", type: "button", onclick: actions.forward }, isLast ? "עוד סיפור" : "הבא");
  forward.dataset.forward = "";
  return el("section", { className: "tour" },
    header(DEPARTMENTS[story.id][1], actions.leave),
    el("ol", { className: "steps", role: "img", ariaLabel: `שלב ${at + 1} מתוך ${story.steps.length}` }, ...story.steps.map((_, i) => el("li", { className: i < at ? "past" : i === at ? "now" : "" }))),
    el("p", { className: "invented" }, INVENTED),
    el("h2", {}, title), el("p", {}, text),
    figures.length > 0 ? el("div", { className: "sides" }, ...figures.map(({ label, value }) => el("div", {}, el("span", {}, label), el("strong", {}, value)))) : null,
    scene.kind === "cleaning" ? cleaningLegend() : null,
    isLast ? el("p", { className: "question" }, story.question) : null,
    el("div", { className: "go" }, el("button", { className: "round", type: "button", ariaLabel: "חזרה", onclick: actions.back }, icon("back")), forward));
}
