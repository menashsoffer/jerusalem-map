import { el, icon, type IconName } from "./dom";

export type Shape = "wide" | "square" | "story";
/** In pixels of the finished picture. */
export const PHOTO_SIZES: Record<Shape, readonly [width: number, height: number]> = { wide: [1920, 1080], square: [1440, 1440], story: [1080, 1920] };
const SHAPES: readonly (readonly [Shape, string, IconName])[] = [["wide", "רחב", "wide"], ["square", "ריבוע", "square"], ["story", "סטורי", "story"]];
/** In every picture, and nobody can switch it off: whoever gets the picture sees where it comes from and that it is a drawing. */
const CREDIT = "© OpenStreetMap · Overture Maps · Terrain Tiles · הדמיה, לא צילום";
const TITLE_MAX = 40, MARGIN_PX = 12, FONT = 'Assistant, "Segoe UI", Arial, sans-serif';
const INK = "#1d2a33", BLUE = "#1766b5";

/** A part of the screen, in pixels of the page. */
export interface Part { left: number; top: number; width: number; height: number }
export interface PhotoMode { node: HTMLElement; isOpen(): boolean; open(): void; close(): void }
interface Tools {
  /** The map alone, as it stands in this part of the screen, in exactly this size. */
  draw(width: number, height: number, part: Part): HTMLCanvasElement;
  /** "18:15": the light that the map shows. */
  clock(): string;
}

/** Draws the map, the credit, and a title with the hour, where there is one. */
export function compose(map: HTMLCanvasElement, title: string, clock: string): HTMLCanvasElement {
  const { width, height } = map, page = el("canvas", { width, height }), ink = page.getContext("2d");
  if (!ink) throw new Error("No canvas");
  const scale = Math.min(width, height) / 1080, edge = 30 * scale;
  ink.drawImage(map, 0, 0);
  ink.direction = "rtl";
  ink.textAlign = "center";
  ink.textBaseline = "middle";
  /** A line of text at the largest size up to `size` that fits into `room`. Returns its width. */
  const fit = (text: string, weight: number, size: number, room: number): number => {
    ink.font = `${weight} ${size}px ${FONT}`;
    const wide = ink.measureText(text).width;
    if (wide <= room) return wide;
    ink.font = `${weight} ${Math.floor((size * room) / wide)}px ${FONT}`;
    return ink.measureText(text).width;
  };
  const plate = (x: number, y: number, wide: number, high: number, round: number): void => {
    ink.fillStyle = "rgb(255 253 248 / 0.93)";
    ink.beginPath();
    ink.roundRect(x, y, wide, high, round);
    ink.fill();
  };
  const creditHigh = 50 * scale, creditY = height - edge - creditHigh, creditWide = fit(CREDIT, 600, 27 * scale, width - 2 * edge - 44 * scale) + 44 * scale;
  plate(edge, creditY, creditWide, creditHigh, creditHigh / 2);
  ink.fillStyle = INK;
  ink.fillText(CREDIT, edge + creditWide / 2, creditY + creditHigh / 2);
  const words = [...title.trim()].slice(0, TITLE_MAX).join("");
  if (!words) return page;
  const wide = Math.max(width * 0.34, fit(words, 800, 66 * scale, width * 0.78) + 90 * scale), high = 154 * scale, y = creditY - 18 * scale - high;
  plate((width - wide) / 2, y, wide, high, 26 * scale);
  ink.fillStyle = INK;
  ink.fillText(words, width / 2, y + 60 * scale);
  ink.font = `700 ${38 * scale}px ${FONT}`;
  ink.fillStyle = BLUE;
  ink.fillText(clock, width / 2, y + 121 * scale);
  return page;
}

/** A frame over the map and one press for a clean picture to send. Designed by Muse for this map. Everything else on the screen is away meanwhile, and the map still moves under it. */
export function createPhotoMode({ draw, clock }: Tools): PhotoMode {
  let shape: Shape = "wide", isTitled = true, isBusy = false, before: Element | null = null, file: File | null = null, address = "";
  const hour = el("div", { className: "hour" }), title = el("input", { type: "text", maxLength: TITLE_MAX, value: "ירושלים", ariaLabel: "כותרת התמונה", placeholder: "כותרת", autocomplete: "off", oninput: () => showHour() });
  const caption = el("div", { className: "caption" }, title, hour), frame = el("div", { className: "frame" }, caption, el("div", { className: "credit" }, CREDIT));
  /** Without a title there is no hour in the picture either. */
  const showHour = (): void => { hour.hidden = !title.value.trim(); };
  const problem = el("p", { role: "alert", hidden: true }, "הצילום לא הצליח. אפשר לנסות שוב.");
  const shapes = SHAPES.map(([id, name, picture]) => ({ id, button: el("button", { type: "button", onclick: () => choose(id) }, icon(picture), name) }));
  const titleButton = el("button", { type: "button", onclick: () => setTitled(!isTitled) }, icon("title"), "כותרת");
  const shoot = el("button", { type: "button", className: "shoot", onclick: () => void take() }, icon("camera"), "צילום");
  const bar = el("div", { className: "bar" }, problem, el("div", { role: "group", ariaLabel: "צורת התמונה" }, ...shapes.map(({ button }) => button), titleButton), el("div", {}, el("button", { type: "button", onclick: () => close() }, icon("close"), "סגירה"), shoot));
  const small = el("img", { alt: "התמונה שצולמה" }), flash = el("i", { className: "flash" });
  const save = (): void => { el("a", { href: address, download: "jerusalem.jpg" }).click(); };
  const share = el("button", { type: "button", className: "main", onclick: () => { if (file) navigator.share({ files: [file] }).catch(() => undefined); } }, icon("share"), "שיתוף");
  const result = el("div", { className: "result", role: "status", hidden: true }, small, el("strong", {}, "התמונה מוכנה"), el("div", {}, share, el("button", { type: "button", onclick: save }, icon("save"), "שמירה"), el("button", { type: "button", ariaLabel: "סגירת התמונה", onclick: () => { result.hidden = true; } }, icon("close"))));
  const node = el("section", { id: "photo", role: "dialog", ariaLabel: "מצב צילום", hidden: true }, frame, flash, result, bar);

  const layout = (): void => {
    if (node.hidden) return;
    const [width, height] = PHOTO_SIZES[shape], roomX = innerWidth - 2 * MARGIN_PX, roomY = innerHeight - bar.offsetHeight - 2 * MARGIN_PX, scale = Math.min(roomX / width, roomY / height);
    Object.assign(frame.style, { width: `${width * scale}px`, height: `${height * scale}px`, left: `${(innerWidth - width * scale) / 2}px`, top: `${MARGIN_PX + (roomY - height * scale) / 2}px` });
  };
  const choose = (next: Shape): void => {
    shape = next;
    for (const { id, button } of shapes) button.ariaPressed = String(id === shape);
    layout();
  };
  const setTitled = (next: boolean): void => {
    isTitled = next;
    titleButton.ariaPressed = String(next);
    caption.hidden = !next;
  };
  const tell = (isProblem: boolean): void => {
    problem.hidden = !isProblem;
    layout();
  };
  const take = async (): Promise<void> => {
    if (isBusy || node.hidden) return;
    // Not disabled: that would take the focus away from somebody at a keyboard.
    isBusy = true;
    shoot.ariaBusy = "true";
    result.hidden = true;
    tell(false);
    try {
      const [width, height] = PHOTO_SIZES[shape], { left, top, width: wide, height: high } = frame.getBoundingClientRect();
      const page = compose(draw(width, height, { left, top, width: wide, height: high }), isTitled ? title.value : "", clock());
      const blob = await new Promise<Blob | null>((done) => { page.toBlob(done, "image/jpeg", 0.92); });
      if (!blob) throw new Error("No picture");
      URL.revokeObjectURL(address);
      address = small.src = URL.createObjectURL(blob);
      file = new File([blob], "jerusalem.jpg", { type: "image/jpeg" });
      share.hidden = !navigator.canShare?.({ files: [file] });
      result.hidden = false;
      flash.classList.remove("go");
      // The flash begins again only after the page has seen it gone.
      void flash.offsetWidth;
      flash.classList.add("go");
    } catch (reason) {
      console.error(reason);
      tell(true);
    } finally {
      isBusy = false;
      shoot.ariaBusy = "false";
    }
  };
  const close = (): void => {
    if (node.hidden) return;
    node.hidden = true;
    document.body.classList.remove("photo-open");
    if (before instanceof HTMLElement) before.focus({ preventScroll: true });
  };
  const open = (): void => {
    if (!node.hidden) return;
    before = document.activeElement;
    node.hidden = false;
    result.hidden = true;
    hour.textContent = clock();
    document.body.classList.add("photo-open");
    tell(false);
    shoot.focus({ preventScroll: true });
  };
  addEventListener("resize", layout);
  // First in line, and alone: the same key also ends the walk and the tour.
  addEventListener("keydown", (event) => {
    if (event.key !== "Escape" || node.hidden) return;
    event.stopImmediatePropagation();
    close();
  }, true);
  choose(shape);
  setTitled(true);
  return { node, isOpen: () => !node.hidden, open, close };
}
