import { Vector3, type PerspectiveCamera } from "three";
import { el } from "../ui/dom";

export interface Label {
  text: string;
  x: number;
  y: number;
  z: number;
  kind: "street" | "landmark" | "stop" | "kindergarten" | "daycare" | "bus";
  /** Not shown from farther than this. */
  reach: number;
  onPress?: () => void;
  isChosen?: boolean;
}

export interface Labels {
  /** Names of streets and places that are always available. */
  setNames(labels: readonly Label[]): void;
  /** Pins of the current layer. They win over names. */
  setPins(labels: readonly Label[]): void;
  /** Labels of things that move. Their places may change between pictures. They win over names, and only the first `most` that fit are shown. */
  setMoving(labels: readonly Label[], most: number): void;
  /** `namesWithin`: on foot, only names nearby help. `withMoving`: false hides what moves, and gives its room to the names. */
  place(camera: PerspectiveCamera, namesWithin?: number, withMoving?: boolean): void;
}

interface Item { label: Label; node: HTMLElement; width: number }

export function createLabels(stage: HTMLElement, maxNames: number): Labels {
  const layer = el("div", { className: "labels" });
  stage.append(layer);
  let names: Item[] = [], pins: Item[] = [], moving: Item[] = [], mostMoving = 0;
  const point = new Vector3();

  const build = (labels: readonly Label[]): Item[] => labels.map((label) => {
    const node = label.onPress
      ? el("button", { className: `label ${label.kind}`, type: "button", ariaPressed: label.isChosen === undefined ? null : String(label.isChosen), onclick: label.onPress }, label.text)
      : el("span", { className: `label ${label.kind}` }, label.text);
    node.hidden = true;
    layer.append(node);
    return { label, node, width: label.kind === "stop" ? 30 : label.kind === "bus" ? 24 + label.text.length * 9 : 14 + label.text.length * 8.4 };
  });
  const replace = (old: readonly Item[], labels: readonly Label[]): Item[] => {
    old.forEach((item) => item.node.remove());
    return build(labels);
  };

  return {
    setNames: (labels) => { names = replace(names, labels); },
    setPins: (labels) => { pins = replace(pins, labels); },
    setMoving: (labels, most) => { moving = replace(moving, labels); mostMoving = most; },
    place: (camera, namesWithin = Infinity, withMoving = true) => {
      const width = stage.clientWidth, height = stage.clientHeight;
      const taken: { x: number; y: number; width: number }[] = [];
      let shownNames = 0, shownMoving = 0;
      const show = (item: Item, isPin: boolean): boolean => {
        const { label, node } = item;
        point.set(label.x, label.y, label.z);
        const isNear = camera.position.distanceTo(point) < (isPin ? label.reach : Math.min(label.reach, namesWithin));
        point.project(camera);
        const x = ((point.x + 1) / 2) * width, y = ((1 - point.y) / 2) * height;
        const fits = isNear && point.z < 1 && x > 20 && x < width - 20 && y > 60 && y < height - 20
          && (label.kind === "stop" || !taken.some((other) => Math.abs(other.x - x) < (other.width + item.width) / 2 && Math.abs(other.y - y) < 26))
          && (isPin || shownNames < maxNames);
        node.hidden = !fits;
        if (!fits) return false;
        if (!isPin) shownNames += 1;
        taken.push({ x, y, width: item.width });
        node.style.transform = `translate(${x.toFixed(1)}px, ${y.toFixed(1)}px) translate(-50%, -50%)`;
        return true;
      };
      pins.forEach((item) => show(item, true));
      for (const item of moving) {
        if (!withMoving || shownMoving >= mostMoving) item.node.hidden = true;
        else if (show(item, true)) shownMoving += 1;
      }
      names.forEach((item) => show(item, false));
    },
  };
}
