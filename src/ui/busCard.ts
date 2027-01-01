import type { ShownBus } from "../live/busTracks";
import type { FeedState, LineName } from "../live/liveTypes";
import { el, icon } from "./dom";

const clock = new Intl.DateTimeFormat("he-IL", { timeZone: "Asia/Jerusalem", hour: "2-digit", minute: "2-digit", second: "2-digit" });
const shortClock = new Intl.DateTimeFormat("he-IL", { timeZone: "Asia/Jerusalem", hour: "2-digit", minute: "2-digit" });
const day = new Intl.DateTimeFormat("he-IL", { timeZone: "Asia/Jerusalem", day: "numeric", month: "numeric", year: "numeric" });

export const agoText = (ms: number): string => {
  const minutes = Math.round(ms / 60_000);
  return minutes < 1 ? "עכשיו" : minutes === 1 ? "לפני דקה" : minutes === 2 ? "לפני 2 דקות" : minutes < 60 ? `לפני ${minutes} דקות` : "לפני יותר משעה";
};

/** What the button on a card of a bus does. */
export interface RideButton { isRiding(): boolean; /** Not while walking. */ isPossible(): boolean; press(): void }

export interface BusMoment { state: FeedState; /** How many buses are on the map. */ count: number; shownTime: number; newest: number; now: number }

/** One line that always says whether the buses are live, late, missing or recorded. */
export function statusText({ state, count, shownTime, newest, now }: BusMoment): string {
  switch (state) {
    case "connecting": return "מתחבר לשידור האוטובוסים";
    case "live": return count === 0 ? "ממקם את האוטובוסים" : `${count === 1 ? "אוטובוס אמיתי אחד" : `${count} אוטובוסים אמיתיים`}, ${agoText(now - shownTime)}`;
    case "old": return newest === 0 ? "שידור האוטובוסים נפסק" : `השידור ${count > 0 ? "מתעכב" : "נפסק"}. מיקום אחרון ב־${shortClock.format(newest)}`;
    case "quiet": return "אין עכשיו אוטובוסים באזור";
    case "down": return "שידור האוטובוסים לא זמין";
    case "recorded": return `הקלטה מ־${day.format(shownTime)}, ${shortClock.format(shownTime)}`;
  }
}

export interface LiveCard { node: HTMLElement; /** Writes the current times into the card. */ update(moment: BusMoment, bus: ShownBus | null): void }

const closeButton = (close: () => void): HTMLElement => el("button", { className: "round", type: "button", ariaLabel: "סגירה", onclick: close }, icon("close"));
const row = (label: string, value: Node): HTMLElement => el("div", {}, el("dt", {}, label), el("dd", {}, value));

export function busCard(name: LineName | null, close: () => void, ride: RideButton): LiveCard {
  const place = new Text(), last = new Text(), kind = new Text(), kindBox = el("p", { className: "service bus-kind" }, kind);
  const rideText = new Text(), rideButton = el("button", { className: "tour-start", type: "button", onclick: () => ride.press() }, icon("bus"), rideText);
  const node = el("article", { className: "card" },
    el("header", {}, el("h2", {}, name?.short ? `קו ${name.short}` : "קו לא ידוע"), closeButton(close)),
    el("p", {}, name?.to ? `לכיוון ${name.to}` : "היעד לא התקבל"), kindBox,
    el("dl", { className: "bus-facts", ariaLive: "off" },
      row("מוצג כפי שהיה ב־", place), row("דיווח אחרון מהאוטובוס", last), row("מפעיל", new Text(name?.operator || "לא התקבל")), row("נוסעים, דלתות ועצירות", new Text("המחשה, לא מהשידור"))), rideButton);
  return {
    node,
    update: (moment, bus) => {
      const isRecorded = moment.state === "recorded";
      kindBox.dataset.state = bus ? moment.state : "old";
      kind.data = !bus ? "האוטובוס יצא מהמפה או הפסיק לדווח" : isRecorded ? "הקלטה, לא שידור חי" : moment.state === "live" ? "שידור חי" : "השידור מתעכב";
      const text = ride.isRiding() ? "לעצור כאן" : "לנסוע עם האוטובוס";
      if (rideText.data !== text) rideText.data = text;
      rideButton.hidden = !ride.isRiding() && (!bus || !ride.isPossible());
      if (!bus) return;
      place.data = isRecorded ? `${clock.format(moment.shownTime)}, ${day.format(moment.shownTime)}` : `${clock.format(moment.shownTime)}, ${agoText(moment.now - moment.shownTime)}`;
      last.data = clock.format(isRecorded ? bus.passedFix : bus.lastFix);
    },
  };
}

export function busInfo(close: () => void): LiveCard {
  const status = new Text(), box = el("p", { className: "service bus-kind" }, status);
  const node = el("article", { className: "card" },
    el("header", {}, el("h2", {}, "אוטובוסים בזמן אמת"), closeButton(close)), box,
    el("p", {}, "המיקומים אמיתיים, ממשרד התחבורה דרך הסדנא לידע ציבורי. הם מגיעים באיחור של כמה דקות, ולכן כל אוטובוס מוצג איפה שהיה אז."),
    el("p", { className: "note" }, "הנסיעה בין שני דיווחים, הנתיב וצורת האוטובוס הם השלמה. הרכבת הקלה והמכוניות הן המחשה."));
  return { node, update: (moment) => { box.dataset.state = moment.state; status.data = statusText(moment); } };
}
