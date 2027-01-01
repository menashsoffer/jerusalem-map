import "./styles.css";
import { startApp } from "./app/app";
import { AREAS, LOWEST_M, unionOf, type Area } from "./data/areas";
import { loadCity, type City } from "./data/cityData";
import { dataFile, insidePage } from "./data/pageFiles";
import { fetchJson } from "./live/busFeed";
import type { HillsFile } from "./scene/hills";
import { need } from "./ui/dom";

const bar = need("loading-bar"), loading = need("loading"), message = need("loading-text");

const FONT_WAIT_MS = 1500;
/** The first pictures get the device for themselves. */
const LATER_MS = 1500;
const TRIES = 3, RETRY_MS = 15_000;

function canDraw3d(): boolean {
  return document.createElement("canvas").getContext("webgl2") !== null;
}

async function start(): Promise<void> {
  if (!canDraw3d()) {
    message.textContent = "הדפדפן הזה לא מציג תלת־ממד. כדאי לנסות ב־Chrome או ב־Safari מעודכן.";
    return;
  }
  const [first, ...later] = AREAS, city = await loadCity(first, null, (share) => { bar.style.width = `${Math.round(share * 100)}%`; });
  message.textContent = "בונה את העיר";
  // The signs in the streets are painted once, so their letters have to be here first. A slow font does not hold up the map.
  await Promise.race([Promise.all([600, 700, 800].map((weight) => document.fonts.load(`${weight} 40px Assistant`, "אבג"))).catch(() => []), new Promise((resolve) => setTimeout(resolve, FONT_WAIT_MS))]);
  // Lets the browser show the text before the heavy work starts.
  await new Promise((resolve) => setTimeout(resolve, 40));
  const { addArea, addHills } = startApp(city, { rect: unionOf(AREAS.map(({ ground }) => ground)), lowest: LOWEST_M });
  loading.classList.add("done");
  setTimeout(() => loading.remove(), 700);
  setTimeout(() => {
    // Without the hills the map ends in haze over flat ground.
    void loadHills().then(addHills).catch((error: unknown) => { console.error(error); });
    void addLater(later, city.treeMeshes, addArea);
  }, LATER_MS);
}

async function loadHills(): Promise<HillsFile> {
  return (insidePage("hills") ?? await fetchJson(dataFile("hills"), 20_000)) as HillsFile;
}

/** The other areas come one after the other while the first one is already in use. Without them the map still works. */
async function addLater(areas: readonly Area[], treeMeshes: City["treeMeshes"], add: (area: City) => void): Promise<void> {
  for (const area of areas) {
    for (let tries = 0; tries < TRIES; tries++) {
      const city = await loadCity(area, treeMeshes).catch((error: unknown) => { console.error(error); return null; });
      // Outside the tries, because an area must not come in twice.
      if (city) { add(city); break; }
      await new Promise((resolve) => setTimeout(resolve, RETRY_MS * (tries + 1)));
    }
  }
}

start().catch((error: unknown) => {
  console.error(error);
  message.textContent = "המפה לא נטענה. כדאי לרענן את הדף.";
});
