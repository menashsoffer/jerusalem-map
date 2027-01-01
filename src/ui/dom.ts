type Child = Node | string | null;

/** Creates an element. Text is always added as text, never as HTML. */
export function el<K extends keyof HTMLElementTagNameMap>(
  tag: K, props: Partial<HTMLElementTagNameMap[K]> = {}, ...children: readonly Child[]
): HTMLElementTagNameMap[K] {
  const node = Object.assign(document.createElement(tag), props);
  node.append(...children.filter((child) => child !== null));
  return node;
}

export const need = (id: string): HTMLElement => {
  const node = document.getElementById(id);
  if (!node) throw new Error(`Missing #${id} in index.html`);
  return node;
};

const PATHS = {
  building: "M5 21V4h9v17M14 9h5v12M8 8h3M8 12h3M8 16h3M3 21h18",
  alert: "M12 4 2.8 20h18.4zM12 10v4.5M12 17.4v.1",
  heat: "M12 3c1 4 5.5 5.5 5.5 11a5.5 5.5 0 0 1-11 0c0-2.4 1.3-3.6 2.3-5 .5 1.6 1.2 2.2 2 2.4C10.6 8.5 11 5.5 12 3z",
  services: "M4 20l7-7M9 11l4 4M12 12l6-8 2 2-8 6M4 16l4 4",
  route: "M6 19a2.5 2.5 0 1 0 0-.1M18 5a2.5 2.5 0 1 0 0 .1M8.5 19H15a3.5 3.5 0 0 0 0-7H9a3.5 3.5 0 0 1 0-7h6.5",
  people: "M9 11a3.5 3.5 0 1 0 0-7 3.5 3.5 0 0 0 0 7zM2.5 20c0-4 3-6 6.5-6s6.5 2 6.5 6M16 4.500a3.5 3.5 0 0 1 0 6.300M18 14.500c2.2.8 3.5 2.7 3.5 5.5",
  floors: "M3 8l9-4 9 4-9 4zM3 12.500l9 4 9-4M3 17l9 4 9-4",
  area: "M4 9V4h5M20 15v5h-5M4 4l6 6M20 20l-6-6",
  shop: "M4 10v10h16V10M3 10l2-6h14l2 6zM10 20v-5h4v5",
  search: "M10.5 17a6.5 6.5 0 1 0 0-13 6.5 6.5 0 0 0 0 13zM15.5 15.5 21 21",
  close: "M6 6l12 12M18 6 6 18",
  camera: "M4 8h3l2-3h6l2 3h3v11H4zM12 16.500a3.500 3.500 0 1 0 0-7 3.500 3.500 0 0 0 0 7z",
  save: "M12 4v11M7.500 10.500 12 15l4.500-4.500M4 20h16",
  title: "M5 7V5h14v2M12 5v14M9 19h6",
  wide: "M3 7.500h18v9H3z",
  square: "M5.500 5.500h13v13h-13z",
  story: "M8 3.500h8v17H8z",
  day: "M12 16.500a4.5 4.5 0 1 0 0-9 4.5 4.5 0 0 0 0 9zM12 2v2.500M12 19.500V22M2 12h2.500M19.5 12H22M5 5l1.7 1.700M17.3 17.3 19 19M19 5l-1.7 1.700M6.7 17.3 5 19",
  sunset: "M7 17a5 5 0 0 1 10 0M2 17h20M5 21h14M12 3v5M9 6l3 3 3-3M4 10l1.5 1.500M20 10l-1.5 1.5",
  night: "M20 14.500A8.5 8.5 0 0 1 9.5 4 8.5 8.5 0 1 0 20 14.500z",
  overview: "M4 9V4h5M15 4h5v5M20 15v5h-5M9 20H4v-5",
  walk: "M13 5.500a1.700 1.700 0 1 0 0-3.400 1.700 1.700 0 0 0 0 3.400zM9 21l2.500-6.500L9.500 11l1-4 3 .5 1.500 3.500 3 1M11.500 14.500l3 2.500 1 4M10.500 7 7.500 9l-.5 3.500",
  stick: "M12 15a3 3 0 1 0 0-6 3 3 0 0 0 0 6zM12 2.500v2.500M10 4l2-2 2 2M12 21.500V19M10 20l2 2 2-2M2.500 12H5M4 10l-2 2 2 2M21.500 12H19M20 10l2 2-2 2",
  drag: "M8 13V6.500a1.500 1.500 0 0 1 3 0V12M11 11.500a1.500 1.500 0 0 1 3 0V13M14 12.500a1.500 1.500 0 0 1 3 0V17a5 5 0 0 1-5 5 5.500 5.500 0 0 1-4.800-2.800L5 15.500a1.500 1.500 0 0 1 2.500-1.500L8 14.500M3 6h2.500M4 4.500 2.500 6 4 7.500M14 6h6M18.500 4.500 20 6l-1.500 1.500",
  help: "M9 9a3 3 0 1 1 4.500 2.600c-1 .6-1.500 1.200-1.500 2.400M12 17.400v.1",
  bus: "M5 17V6.500A2.500 2.500 0 0 1 7.500 4h9A2.500 2.500 0 0 1 19 6.500V17zM5 11.500h14M7 17v2.500M17 17v2.500M8 14.300v.1M16 14.300v.1",
  back: "M9 5l7 7-7 7",
  broom: "M19.500 3l-7 8.500M9.500 9.500l5.500 4.500-3 6.500c-3.500 0-6.500-1-8.500-3zM8 14.500l-1.500 4M11.500 16.500l-1.500 4",
  child: "M12 9.500a3 3 0 1 0 0-6 3 3 0 0 0 0 6zM12 9.500V16M6.500 11.500 12 13l5.500-1.500M12 16l-3 5M12 16l3 5",
  pause: "M9 5v14M15 5v14",
  play: "M8 5l11 7-11 7z",
  plus: "M12 5v14M5 12h14",
  check: "M5 12.500l4.5 4.500L19 7.5",
  // Drawn by Muse.
  share: "M12 15V3M7 8l5-5 5 5M5 13v7a1 1 0 0 0 1 1h12a1 1 0 0 0 1-1v-7",
  copy: "M9 9h11v11H9zM5 15H4V4h11v1",
  // For the flight.
  fly: "M9.500 10h5l1 4h-7zM9.500 10.500 6 7.500M14.500 10.500 18 7.500M3 7.500h6M15 7.500h6M9.500 14l-1.500 3.500M14.500 14l1.500 3.500M12 12v.1",
  height: "M12 21V3M7.500 7.500 12 3l4.500 4.500M7.500 16.500 12 21l4.500-4.500",
  up: "M5 15l7-7 7 7",
  down: "M5 9l7 7 7-7",
  land: "M12 3v11M7 9l5 5 5-5M4 20h16",
  // Drawn by Muse for the settings.
  gear: "M4.8 12a7.2 7.2 0 1 0 14.4 0 7.2 7.2 0 1 0-14.4 0M8.8 12a3.2 3.2 0 1 0 6.4 0 3.2 3.2 0 1 0-6.4 0M12 2.8v3M12 18.2v3M2.8 12h3M18.2 12h3M5.5 5.5l2.1 2.1M16.4 16.4l2.1 2.1M18.5 5.5l-2.1 2.1M7.6 16.4l-2.1 2.1",
  power: "M12 3v8M6.3 6.500a8 8 0 1 0 11.400 0",
  crowd: "M5.8 8a3.2 3.2 0 1 0 6.4 0 3.2 3.2 0 1 0-6.4 0M3.5 19.5c.6-3 2.8-4.5 5.5-4.5s4.9 1.5 5.5 4.5M14.4 9.5a2.6 2.6 0 1 0 5.2 0 2.6 2.6 0 1 0-5.2 0M16.2 15.2c2.3.2 3.9 1.6 4.4 4",
  car: "M4 16.5 5.6 10a2 2 0 0 1 1.9-1.5h9a2 2 0 0 1 1.9 1.5L20 16.5M3.5 16.5h17v3h-2.2M3.5 16.5v3h2.2M9.2 19.5h5.6M6.8 12.8h10.4M5.8 19.5a1.7 1.7 0 1 0 3.4 0 1.7 1.7 0 1 0-3.4 0M14.8 19.5a1.7 1.7 0 1 0 3.4 0 1.7 1.7 0 1 0-3.4 0",
  rider: "M7.3 5.2a2.7 2.7 0 1 0 5.4 0 2.7 2.7 0 1 0-5.4 0M10 8.4v5.1M10 10.6l-3.4 2.2M10 10.6l3 1.8M10 13.5 7.6 20M10 13.5l2.8 4M14.6 13.4H20V20h-5.400zM16.4 13.4v-1.600h1.800v1.600",
  weather: "M7.5 18.500h9.500a4 4 0 0 0 .6-7.950A5.500 5.500 0 0 0 7.100 10 4.300 4.300 0 0 0 7.500 18.500zM9 21.500v.1M13 21.500v.1M17 21.500v.1",
  tree: "M4 7.5a4 4 0 1 0 8 0 4 4 0 1 0-8 0M8 11.5V20M5.8 20h4.4M13.5 20 17 12.5M20.5 20l-1.900-7.500M16.9 16.8h2.3",
} as const;
export type IconName = keyof typeof PATHS;

export function icon(name: IconName): SVGSVGElement {
  const svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
  svg.setAttribute("viewBox", "0 0 24 24");
  svg.setAttribute("aria-hidden", "true");
  svg.classList.add("icon");
  const path = document.createElementNS("http://www.w3.org/2000/svg", "path");
  path.setAttribute("d", PATHS[name]);
  svg.append(path);
  return svg;
}
