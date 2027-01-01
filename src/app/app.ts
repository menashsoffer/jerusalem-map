import { Mesh, MeshBasicMaterial, WebGLRenderer, type Raycaster } from "three";
import type { City } from "../data/cityData";
import { AREAS, keepInside, unionOf } from "../data/areas";
import { createDemoCity, type DemoCity, type Place } from "../data/demoCity";
import { distanceToLine } from "../data/geometry";
import { joinCity } from "../data/joinCity";
import { dataFile, insidePage } from "../data/pageFiles";
import { createRoofFinder } from "../data/roofs";
import type { RuleId } from "../findings/findContradictions";
import { findNotices, type Notice } from "../findings/notices";
import { withBusStreets } from "../live/busRoads";
import { createBusFeed, fetchJson, type Feed } from "../live/busFeed";
import { createLiveBuses, type Recording } from "../live/liveBuses";
import type { HillsFile } from "../scene/hills";
import { momentOf, shownHour, sunHours, type HourChoice } from "../scene/moment";
import { LANDMARKS, type LandmarkName } from "../landmarks/facts";
import type { Extent } from "../scene/surroundings";
import { groundAt, groundRect, terrainGeometry } from "../scene/terrain";
import type { Extras } from "../scene/district";
import { findTops } from "../scene/tops";
import { createWorld } from "../scene/world";
import { createMiniMap } from "../ui/miniMap";
import { AREA_LOOK, areaSwitch, NO_NUMBER } from "../ui/areaCard";
import { buildingCard, buildingTitle, landmarkCard } from "../ui/buildingCard";
import { el, icon, need, type IconName } from "../ui/dom";
import { cleanedAgo, findingsPanel, heatPanel, introPanel, routePanel, servicesPanel, type FoundItem, type HeatKind, type ServiceLayers } from "../ui/panels";
import { searchBox } from "../ui/search";
import { fromLink, ON_FOOT_M, toLink, type Seen } from "./viewLink";
import { shareButton } from "../ui/shareButton";
import { createWeatherChip } from "../ui/weatherChip";
import { createWeatherLayer } from "./weatherLayer";
import { written } from "../ui/hourBar";
import { createPhotoMode } from "../ui/photoMode";
import { createSettingsMenu, PARTS, type PartId } from "../ui/settingsMenu";
import { noticeCard, noticeList } from "../ui/noticeCard";
import { shelterSwitch } from "../ui/shelterCard";
import { fitDistance, looksAlong, pictureOf, type Screen } from "../tour/fit";
import { findStories, type Spot, type Step } from "../tour/stories";
import { createTour } from "../tour/tour";
import { createBusLayer } from "./busLayer";
import { keepChoices as rememberParts, keepHour, readChoices, readHour } from "./choices";
import { createAreaLayer } from "./areaLayer";
import { createLabels, type Label } from "./labels";
import { FLAGGED, HEAT_CELL_M, heatLayer, hideBelow, listFindings, NOTICED, QUIET } from "./layers";
import { factAbout, fewOfEach, noticeFacts } from "./noticeFacts";
import { cityNames } from "./names";
import { createOverlays } from "./overlays";
import { createParts, type State } from "./parts";
import { createShelterLayer, densest } from "./shelterLayer";
import { planSurvey, suggestStops, surveyStart, type Survey } from "./survey";
import { standNear, streetView } from "./streetView";
import { createFlyPad } from "../ui/flyPad";
import { createWalkPad } from "../ui/walkPad";
import { createView, WALK_EDGE_M } from "./view";

type Mode = "info" | "findings" | "heat" | "services" | "route";
const MODES: Record<Mode, readonly [IconName, string]> = {
  info: ["building", "מבנים"], findings: ["alert", "סתירות"], heat: ["heat", "מפות חום"], services: ["services", "שירותים"], route: ["route", "סוקרים"],
};
const STREET_TAP_M = 9;
const DEFAULT_STOPS = 10;
/** Near enough to read one place. Calls come from 150 m around it, and need more room. */
const NOTICE_M = 230, NOTICE_CALLS_M = 420;
const WALK_NAMES_M = 110;
const BUS_VIEW_M = 170;
const FOLLOW_SUN_MS = 60_000;
const WEATHER_WAIT_MS = 8_000;
/** Two shelters that stand 40 m apart have a finger's room between them from here. On foot only shelters nearby show. */
const SHELTERS_NEAREST_M = 130, WALK_SHELTERS_M = 350;
/** Half the width and depth, in metres, of what an upright phone shows with pins that can be told apart. */
const UPRIGHT_PART_M = { x: 250, z: 350 };
/** The panel of a phone is never higher than this. See styles.css. */
const PANEL_SHARE = 0.42;
/** Somebody who points at a place on the small map wants to stand this close to it, in metres. */
const PRESSED_M = 90;
/** The middle of a bus may lie this far behind the spot that a tap hits. */
const BUS_BEHIND_M = { stone: 2, ground: 8 };

/** Returns what takes in another area, and the hills around the map, once their data is here. `extent`: the whole map with the areas that come later. */
export function startApp(first: City, extent?: Extent): { addArea(area: City): void; addHills(file: HillsFile): void } {
  // Everything below reads this object, and it takes in the areas that come later.
  const city: City = { ...first };
  const stage = need("stage"), panel = need("panel"), modeBar = need("modes");
  const isPhone = matchMedia("(max-width: 820px), (pointer: coarse)").matches;
  const renderer = new WebGLRenderer({ antialias: true, powerPreference: "high-performance" });
  stage.append(renderer.domElement);
  let feed: Feed;
  const buses = createLiveBuses(withBusStreets(city), (onFixes) => (feed = createBusFeed({ fetchJson, now: Date.now, onFixes })), async () => (insidePage("buses") ?? await fetchJson(dataFile("buses"), 20_000)) as Recording, undefined, city.street.stops);
  /** What is built now. Everything starts switched off, and the choices of this person follow after the first picture. */
  const extras: Extras = { street: false, people: false, traffic: false, riders: false, buses: false };
  const world = createWorld(city, renderer, isPhone ? "low" : "high", buses.guests, extent, extras);
  // Holy places and parts of landmarks get no invented findings and no invented kindergartens.
  const invent = (): { demo: DemoCity; found: FoundItem[] } => {
    const made = createDemoCity(city), kept = { ...made, places: made.places.filter(({ building }) => world.plan.isCounted(building)) };
    return { demo: kept, found: listFindings(city, kept).filter(({ index }) => world.plan.isCounted(index)) };
  };
  let { demo, found } = invent(), noticed: readonly Notice[] | null = null, notice: Notice | null = null;
  /** Worked out when somebody first looks, not while the map opens. */
  const allNotices = (): readonly Notice[] => (noticed ??= fewOfEach(findNotices(noticeFacts(city, demo, plan.isCounted), 60), 5, 2));
  const overlays = createOverlays(world.scene, city);
  // Outlines that went into a landmark, such as the one in the opening of the New Gate, must not stop anyone.
  const { plan } = world, findRoofs = (): ReturnType<typeof createRoofFinder> => createRoofFinder(city.buildings.filter((_, index) => !plan.open.has(index)));
  let roofAt = findRoofs();
  /** What the landmarks reach up to. Looked up when somebody flies, and again when more of them stand. */
  let tops: { count: number; at: ReturnType<typeof findTops> } | null = null;
  const topAt = (x: number, z: number): number | null => {
    const things = world.landmarks();
    if (tops?.count !== things.length) tops = { count: things.length, at: findTops(things) };
    const roof = roofAt(x, z), top = tops.at(x, z);
    return roof === null ? top : Math.max(roof, top ?? roof);
  };
  const land = { get terrain() { return city.terrain; }, grounds: [groundRect(city.terrain)], topAt };
  const isTaken = (x: number, z: number, margin?: number): boolean => roofAt(x, z, margin) !== null || plan.isStone(x, z, margin);
  const view = createView(world, land, (x, z, margin) => roofAt(x, z, margin), (x, z, margin) => plan.isStone(x, z, margin), stage, {
    walk: createWalkPad(isPhone, () => view.leaveStreet()),
    fly: createFlyPad(isPhone, { exit: () => view.leaveAir(), refresh: () => view.refresh(), land: () => { const { x, z } = world.camera.position; view.toStreet(streetView(city, isTaken, keepInside(land.grounds, x, z, WALK_EDGE_M), PRESSED_M)); } }),
  });
  const labels = createLabels(stage, isPhone ? 9 : 18);
  const miniMap = createMiniMap(({ x, z }) => {
    tour.leave();
    if (view.isWalking()) view.toStreet(streetView(city, isTaken, keepInside(land.grounds, x, z, WALK_EDGE_M), PRESSED_M)); else view.flyTo(x, z, Math.min(view.gaze().distance, 600));
  });
  const tapGround = new Mesh(terrainGeometry(city.terrain), new MeshBasicMaterial());

  let mode: Mode = "info", selected: number | null = null, rule: RuleId | null = null, heat: HeatKind = "residents";
  let tourSpots: readonly Spot[] = [], tourLines: readonly Float32Array[] = [], isTourWithPlaces = false;
  let hour: HourChoice = readHour(), survey: Survey | null = null, heatMax = 0, heatMissing = 0;
  const chosen = new Set<number>();
  const services: ServiceLayers = { cleaning: true, kindergarten: true, daycare: false };

  const replan = (): void => { survey = chosen.size > 0 ? planSurvey(city, chosen) : null; };
  /** A page inside another page has an address that opens nothing for anybody else. */
  const canShare = location.protocol.startsWith("http") && window.parent === window;
  const urlOfView = (): string => {
    const { x, z, heading, tilt, distance, isWalking } = view.gaze();
    return location.href.replace(/[?#].*$/, "") + toLink({ x, z, distance: isWalking ? 1 : Math.max(distance, ON_FOOT_M + 1), yaw: (heading * Math.PI) / 180, tilt, building: selected === null ? undefined : city.buildings[selected].id, light: hour });
  };
  const select = (index: number | null, fly = false): void => {
    tour.leave();
    selected = index;
    closeCards();
    overlays.select(index === null ? null : city.buildings[index], index !== null && plan.replaced.has(index));
    if (index !== null && fly) view.flyTo(city.buildings[index].centre.x, city.buildings[index].centre.z);
    showPanel();
    view.refresh();
  };
  /** Gates and walls are no buildings, so they open a card of their own. */
  const selectLandmark = (name: LandmarkName, building: number | null): void => {
    if (building !== null) return select(building);
    select(null);
    panel.replaceChildren(landmarkCard(LANDMARKS[name], () => select(null)));
    document.body.classList.add("has-card");
  };
  const toggleStop = (index: number): void => {
    if (!chosen.delete(index)) chosen.add(index);
    replan();
    if (mode === "route") showLayer();
    showPanel();
  };
  const suggest = (count: number): void => {
    chosen.clear();
    closeCards();
    suggestStops(city, found, count).forEach((index) => chosen.add(index));
    replan();
    selected = null;
    overlays.select(null);
    setMode("route");
    view.overview();
  };
  const copyList = (button: HTMLButtonElement): void => {
    const lines = (survey?.route.orderedStopIds ?? []).map((id, i) => `${i + 1}. ${buildingTitle(city.buildings[Number(id)])}`);
    const text = ["מסלול סוקרים (נתוני דמה)", ...lines].join("\n");
    // The clipboard is missing on pages without https.
    (navigator.clipboard?.writeText(text) ?? Promise.reject(new Error("No clipboard"))).then(
      () => button.replaceChildren(icon("check"), "הרשימה הועתקה"), () => button.replaceChildren("ההעתקה לא הצליחה"));
  };

  /** The things of one sort that the open notice rests on. */
  const about = (...kinds: ReturnType<typeof factAbout>["kind"][]): number[] => [...new Set((notice?.evidence ?? []).map(factAbout).filter(({ kind }) => kinds.includes(kind)).map(({ index }) => index))];
  const openNotice = (next: Notice): void => {
    closeCards();
    selected = null;
    overlays.select(null);
    notice = next;
    showLayer();
    showPanel();
    view.flyTo(next.x, next.z, next.topics.includes("calls") ? NOTICE_CALLS_M : NOTICE_M);
  };
  const noticeView = (): HTMLElement | null => notice && noticeCard(notice, {
    streets: [...new Set(about("street").map((index) => city.lines[index].name).filter((name) => name !== null))],
    kindergartens: about("place").map((index) => demo.places[index].name), buildings: about("calls", "contradiction").length,
  }, () => { closeCards(); showPanel(); });
  const pins = (): Label[] => {
    if (mode === "route" && survey) {
      const start = surveyStart(city);
      const at = (x: number, z: number, height: number): Pick<Label, "x" | "y" | "z" | "kind" | "reach"> =>
        ({ x, y: groundAt(city.terrain, x, z) + height, z, kind: "stop", reach: Infinity });
      return [
        { ...at(start.x, start.z, 25), text: "יציאה" },
        ...survey.route.orderedStopIds.map((id, i): Label => {
          const { centre, height } = city.buildings[Number(id)];
          return { ...at(centre.x, centre.z, height + 6), text: String(i + 1), onPress: () => select(Number(id), true) };
        }),
      ];
    }
    if (notice) return about("place").map((index): Label => {
      const { name, x, z, kind, building } = demo.places[index];
      return { text: name, x, z, kind, reach: Infinity, y: groundAt(city.terrain, x, z) + city.buildings[building].height + 5 };
    });
    const spots = tourSpots.map(({ x, z, text }): Label => ({ text, x, z, y: groundAt(city.terrain, x, z) + 22, kind: "stop", reach: Infinity }));
    if (mode !== "services" && !isTourWithPlaces) return spots;
    // Short signs in the tour, so that more of them fit.
    const signOf = (place: Place): string => (tour.isOpen() ? (place.kind === "kindergarten" ? "גן לדוגמה" : "משפחתון לדוגמה") : `${place.name} · ${place.children} ילדים`);
    return [...spots, ...demo.places.filter((place) => services[place.kind]).map((place): Label => ({
      text: signOf(place), x: place.x, z: place.z, kind: place.kind, reach: tour.isOpen() ? Infinity : 1600,
      y: groundAt(city.terrain, place.x, place.z) + city.buildings[place.building].height + 5, onPress: () => select(place.building, true),
    }))];
  };
  const showLayer = (): void => {
    // Real numbers by area take the place of the made-up heat, and then no building has a colour of its own.
    const real = mode === "heat" && !tour.isOpen() ? areas.set : null, layer = mode === "heat" && !real ? heatLayer(city, demo, heat, plan.isCounted) : null;
    const callers = new Set([...about("calls"), ...about("place").map((index) => demo.places[index].building)]), flagged = new Set(notice ? about("contradiction") : mode === "findings" ? found.filter((item) => !rule || item.finding.rule === rule).map((item) => item.index) : []);
    const colourOf = layer?.colourOf ?? (real ? () => QUIET : mode === "findings" ? (index: number) => (flagged.has(index) ? FLAGGED : callers.has(index) ? NOTICED : QUIET) : null);
    world.paint(colourOf);
    world.clearAir(mode === "heat" || mode === "findings");
    world.showWallThings(mode !== "heat" && mode !== "findings");
    if (real) overlays.showAreas(real, AREA_LOOK[real.layer].steps, NO_NUMBER);
    else overlays.showHeat(layer?.grid ?? null);
    const streets = new Set(about("street"));
    overlays.showCleaning(streets.size > 0 ? demo.cleaning.map((cleaning, index) => (streets.has(index) ? cleaning : null)) : mode === "services" && services.cleaning ? demo.cleaning : null);
    overlays.showRoute(mode === "route" && survey ? survey.lines : tourLines);
    labels.setPins(pins());
    heatMax = layer?.grid.max ?? 0;
    heatMissing = layer?.missing ?? 0;
    view.refresh();
  };
  const modePanel = (): HTMLElement => {
    switch (mode) {
      case "info": return introPanel({
        buildings: new Set(city.buildings.map((building) => building.id.split("/")[0])).size, findings: found.length, mappedFloors: city.buildings.filter((building) => building.floorsFrom === "mapped").length,
      }, () => tour.start());
      case "findings": return findingsPanel(found, rule, noticeList(allNotices(), openNotice), {
        filter: (next) => { rule = next; showLayer(); showPanel(); }, open: (index) => select(index, true), toRoute: () => suggest(DEFAULT_STOPS),
      });
      case "heat": return heatPanel(areas.set ? null : heat, heatMax, HEAT_CELL_M, hideBelow(heat), heatMissing, (kind) => { heat = kind; areas.off(); showLayer(); showPanel(); }, areaSwitch(areas.layer, areas.state, areas.set, areas.press));
      case "services": return servicesPanel(services, demo, (layer) => { services[layer] = !services[layer]; showLayer(); showPanel(); }, realSwitch());
      case "route": return routePanel(survey?.route ?? null, new Map([...chosen].map((index) => [String(index), { index, building: city.buildings[index] }])), {
        open: (index) => select(index, true), remove: toggleStop, suggest, copy: copyList,
      });
    }
  };
  const showPanel = (): void => {
    const step = tour.card();
    if (step) { panel.replaceChildren(step); panel.scrollTop = 0; return; }
    const index = selected, moving = busLayer.card(), card = moving ?? shelters.card() ?? areas.card() ?? noticeView();
    document.body.classList.toggle("has-card", index !== null || card !== null);
    if (card) { panel.replaceChildren(card); if (!moving) panel.scrollTop = 0; return; }
    const place = demo.places.find((candidate) => candidate.building === index);
    const landmark = index === null ? undefined : plan.replaced.get(index), holy = index === null ? undefined : plan.holyPlace.get(index);
    panel.replaceChildren(index === null ? modePanel() : holy ? landmarkCard(LANDMARKS[holy], () => select(null)) : buildingCard(city.buildings[index], demo.records[index], {
      landmark: landmark ? LANDMARKS[landmark] : null,
      service: place ? `${place.name} · ${place.children} ילדים (דמה)` : null, isOnRoute: chosen.has(index), toggleRoute: () => toggleStop(index), share: canShare ? shareButton(urlOfView, isPhone) : null, close: () => select(null),
    }));
    panel.scrollTop = 0;
  };
  const setMode = (next: Mode): void => {
    mode = next;
    for (const button of modeBar.children) button.setAttribute("aria-pressed", String((button as HTMLElement).dataset.mode === next));
    showLayer();
    showPanel();
  };

  const screenNow = (): Screen => {
    const width = stage.clientWidth, height = stage.clientHeight;
    return { width, height, cardTop: height - modeBar.offsetHeight - (panel.offsetHeight || height * PANEL_SHARE) };
  };
  /** One step of the tour, shown with the layers that people can also open themselves. */
  const showStep = ({ scene, look }: Step): void => {
    const show = (layers: ServiceLayers): void => { Object.assign(services, layers); setMode("services"); };
    [tourSpots, tourLines] = "spots" in scene ? [scene.spots, scene.lines] : [[], []];
    isTourWithPlaces = scene.kind === "heat" && scene.withPlaces;
    overlays.select(scene.kind === "building" ? city.buildings[scene.index] : null);
    switch (scene.kind) {
      case "gaps": case "building": rule = "area-vs-billing"; setMode("findings"); break;
      case "route": chosen.clear(); scene.stops.forEach((index) => chosen.add(index)); replan(); setMode("route"); break;
      case "heat": heat = scene.heat; if (scene.withPlaces) Object.assign(services, { kindergarten: true, daycare: true }); setMode("heat"); break;
      case "cleaning": show({ cleaning: true, kindergarten: false, daycare: false }); break;
      case "places": show({ cleaning: false, kindergarten: true, daycare: true }); break;
    }
    // On an upright screen the long side of what matters has to run into the picture, not across it.
    const screen = screenNow();
    view.flyTo(look.x, look.z, fitDistance(look, screen), scene.kind === "building", looksAlong(screen) ? look.axis : undefined);
  };
  /** Remembers what the person had chosen, and gives back the way to restore it. */
  const keepChoices = (): (() => void) => {
    const kept = { rule, heat, services: { ...services }, chosen: [...chosen] };
    selected = null;
    closeCards();
    return () => {
      ({ rule, heat } = kept);
      Object.assign(services, kept.services);
      chosen.clear();
      kept.chosen.forEach((index) => chosen.add(index));
      replan();
      [tourSpots, tourLines] = [[], []];
      isTourWithPlaces = false;
      overlays.select(null);
      setMode("info");
    };
  };
  const tour = createTour({ find: () => findStories(city, demo, found, plan.isCounted), show: showStep, keep: keepChoices, redraw: () => showPanel() });

  const showStreet = (raycaster: Raycaster): boolean => {
    const point = raycaster.intersectObject(tapGround)[0]?.point;
    if (mode !== "services" || !services.cleaning || !point || view.isWalking() || view.isFlying()) return false;
    let best = -1, distance = STREET_TAP_M;
    city.lines.forEach((line, i) => {
      const away = demo.cleaning[i] ? distanceToLine(line.line, point.x, point.z) : Infinity;
      if (away < distance) [best, distance] = [i, away];
    });
    const entry = demo.cleaning[best];
    if (!entry) return false;
    selected = null;
    closeCards();
    overlays.select(null);
    showPanel();
    panel.prepend(el("p", { className: "street", role: "status" }, el("strong", {}, city.lines[best].name ?? "רחוב ללא שם"), `נוקה ${cleanedAgo(entry.hoursAgo)}, צוות ${entry.crew} (דמה)`));
    view.refresh();
    return true;
  };
  const busLayer = createBusLayer(buses, {
    labels, isPhone, view, groundAt: (x, z) => groundAt(city.terrain, x, z), refresh: view.refresh, wait: () => feed.wait(),
    onChange: () => { tour.leave(); selected = null; shelters.close(); areas.close(); overlays.select(null); showPanel(); },
    onPress: ({ x, z }) => { if (!view.isWalking()) view.flyTo(x, z, BUS_VIEW_M, true); },
  });
  const realSwitch = (): HTMLElement => shelterSwitch(shelters.state, shelters.file, shelters.toggle);
  /** Shows all these shelters. Without an `axis` the eye goes on looking the way it does now. */
  const showShelters = (some: readonly { x: number; z: number }[], axis?: { x: number; z: number }): void => {
    const from = view.focus(), picture = pictureOf(some, axis ?? { x: world.camera.position.x - from.x, z: world.camera.position.z - from.z }, land.grounds, screenNow(), SHELTERS_NEAREST_M);
    view.flyTo(picture.x, picture.z, picture.distance, false, picture.axis);
  };
  /** A card, a street or the tour is open. What arrives late from the network leaves it alone. */
  const isBusy = (): boolean => tour.isOpen() || document.body.classList.contains("has-card") || panel.querySelector(".street") !== null;
  const shelters = createShelterLayer(stage, {
    load: async () => insidePage("shelters") ?? await fetchJson(dataFile("shelters"), 20_000),
    groundAt: (x, z) => groundAt(city.terrain, x, z), refresh: view.refresh, isWalking: view.isWalking,
    onFew: (all) => { if (!view.isWalking() && !isBusy()) showShelters(looksAlong(screenNow()) ? densest(all, UPRIGHT_PART_M) : all, { x: 0, z: 1 }); },
    onState: () => {
      // Only the switch is drawn again. Whatever else is open stays as it is.
      const old = panel.querySelector(".real.shelters"), hadFocus = old?.contains(document.activeElement);
      old?.replaceWith(realSwitch());
      if (hadFocus) panel.querySelector<HTMLElement>(".real.shelters button")?.focus({ preventScroll: true });
    },
    onChoice: () => { selected = null; busLayer.close(); overlays.select(null); showPanel(); },
    onPress: (members) => { if (view.isWalking()) return; if (members.length > 1) showShelters(members); else view.flyTo(members[0].x, members[0].z); },
  });
  const areas = createAreaLayer({
    load: (layer) => Promise.all(AREAS.map(async ({ folder }) => insidePage(folder + layer) ?? await fetchJson(dataFile(folder + layer), 20_000))),
    onState: (hadCard) => {
      if (mode !== "heat" || tour.isOpen()) return;
      showLayer();
      if (hadCard) return showArea();
      if (isBusy()) return;
      const focused = document.activeElement instanceof HTMLElement && panel.contains(document.activeElement) ? document.activeElement.dataset.layer : undefined;
      showPanel();
      if (focused) panel.querySelector<HTMLElement>(`[data-layer="${focused}"]`)?.focus({ preventScroll: true });
    },
    onChoice: () => showArea(),
  });
  /** The card and the borders of the chosen area, or neither. */
  const showArea = (): void => {
    selected = null;
    busLayer.close();
    if (areas.chosen) overlays.selectArea(areas.chosen); else overlays.select(null);
    showPanel();
    view.refresh();
  };
  const closeCards = (): void => {
    busLayer.close(); shelters.close(); areas.close();
    if (!notice) return;
    notice = null;
    showLayer();
  };
  view.onTap((raycaster) => {
    // Choosing something would colour it in the picture.
    if (photo.isOpen()) return;
    if (busLayer.tap(raycaster, () => Math.min(...([[world.solids(), BUS_BEHIND_M.stone], [[tapGround], BUS_BEHIND_M.ground]] as const).map(([things, more]) => (raycaster.intersectObjects([...things], true)[0]?.distance ?? Infinity) + more)))) return;
    if (mode === "heat" && !tour.isOpen() && areas.set) {
      // Whatever stands there, the area is what has a number. Beside all areas the tap only closes the card.
      const point = raycaster.intersectObjects([...world.solids(), tapGround], true)[0]?.point;
      if (!point || !areas.choose(point.x, point.z)) select(null);
      return;
    }
    const landmark = world.pickLandmark(raycaster);
    // A building in front of a landmark wins.
    raycaster.far = landmark?.distance ?? Infinity;
    const index = world.pickBuilding(raycaster);
    raycaster.far = Infinity;
    if (index === null && landmark) return selectLandmark(landmark.name, landmark.building);
    // A tap beside the houses does not end the tour.
    if (index === null && (tour.isOpen() || showStreet(raycaster))) return;
    select(index);
  });
  view.onFrame(() => {
    const gaze = view.gaze(), { x, z } = world.camera.position;
    miniMap.show(view.isFlying() ? { ...gaze, x, z } : gaze);
    busLayer.follow(view.isWalking());
    shelters.place(world.camera, mode === "services" && !tour.isOpen(), view.isWalking() ? WALK_SHELTERS_M : Infinity);
    labels.place(world.camera, view.isWalking() ? WALK_NAMES_M : Infinity, !tour.isOpen());
  });

  for (const [key, [iconName, text]] of Object.entries(MODES) as [Mode, readonly [IconName, string]][]) {
    const button = el("button", { type: "button", onclick: () => { tour.leave(); selected = null; closeCards(); overlays.select(null); setMode(key); } }, icon(iconName), el("span", {}, text));
    button.dataset.mode = key;
    modeBar.append(button);
  }
  const light = (): void => { world.show(momentOf(hour, Date.now())); view.relight(); };
  let asked = 0;
  // A finger on the bar asks more often than pictures are drawn.
  const setHour = (next: HourChoice): void => {
    hour = next;
    // Kept here and not later: a link that opens meanwhile brings a light that is not this person's choice.
    keepHour(next);
    asked ||= requestAnimationFrame(() => {
      asked = 0;
      light();
      showSettings();
    });
  };
  // The real light moves on by itself, and after midnight a chosen hour is one of the new day. A page that was hidden catches up when somebody comes back to it.
  const followSun = (): void => { if ((hour === "now" || typeof hour === "number") && !document.hidden) { light(); showSettings(); } };
  setInterval(followSun, FOLLOW_SUN_MS);
  document.addEventListener("visibilitychange", followSun);
  const motionButton = el("button", { type: "button", className: "round" });
  let isMoving = true;
  const setMotion = (next: boolean): void => {
    isMoving = next;
    buses.setPaused(!isMoving);
    showSettings();
    motionButton.replaceChildren(icon(isMoving ? "pause" : "play"));
    motionButton.title = motionButton.ariaLabel = isMoving ? "עצירת התנועה" : "הפעלת התנועה";
    motionButton.onclick = () => setMotion(!isMoving);
  };
  // Every switch of the settings. The map builds what is on, and nothing else.
  const parts = createParts();
  const stateOf = (id: PartId): State => parts.state(id), isOnish = (id: PartId): boolean => stateOf(id) === "on" || stateOf(id) === "loading";
  let fitted: Promise<ReadonlySet<string>> = Promise.resolve(new Set<string>());
  const BUILT = PARTS.flatMap(([id]) => (id === "weather" ? [] : [id]));
  /** Made-up weather is only for this visit, so the choice from before is kept. */
  const hadWeather = readChoices().has("weather");
  const weatherChip = createWeatherChip(), weather = createWeatherLayer({
    chip: weatherChip, fetchJson: (url) => fetchJson(url, WEATHER_WAIT_MS), search: location.search,
    onChange: (now) => { world.setWeather(now); view.relight(); showSettings(); },
  });
  /** Brings the map to what the switches say, all of them at once. Runs on every change, so nothing stays behind and nothing is built twice. */
  const fit = (): Promise<ReadonlySet<string>> => {
    const changed = BUILT.filter((id) => extras[id] !== isOnish(id));
    if (changed.length === 0) return fitted;
    for (const id of changed) extras[id] = isOnish(id);
    if (changed.includes("buses")) busLayer.setOn(extras.buses);
    fitted = world.setExtras({ ...extras });
    view.refresh();
    return fitted;
  };
  for (const id of BUILT) parts.add({
    id, needs: id === "riders" ? ["people", "traffic"] : [], isThrownAway: true,
    build: async () => { if ((await fit()).has(id)) throw new Error(`Could not build ${id}`); },
    // `fit` puts it on the map and takes it away.
    show: () => undefined, hide: () => undefined,
  });
  // The weather is no thing that stands on the map, so nothing is built for it.
  parts.add({ id: "weather", build: weather.load, show: weather.show, hide: weather.hide });
  // All at the same moment, so that the cars and people are built once.
  const switchAll = (ids: Iterable<PartId>, isOn: boolean): void => { for (const id of ids) void parts.set(id, isOn); };
  const photo = createPhotoMode({
    draw: view.picture,
    clock: () => written(shownHour(hour, sunHours(Date.now()))),
  });
  const foot = el("div", { className: "foot-row" }, el("button", { type: "button", className: "share", onclick: () => { settings.close(); photo.open(); } }, icon("camera"), "מצב צילום"), canShare ? shareButton(urlOfView, isPhone) : null);
  const settings = createSettingsMenu({ foot, onPart: (id, isOn) => { void parts.set(id, isOn); }, onAll: (isOn) => switchAll(PARTS.map(([id]) => id), isOn), onHour: setHour });
  const showSettings = (): void => {
    settings.show(stateOf, hour, sunHours(Date.now()));
    // There is only something to stop while something goes, and trees sway too.
    const isAny = BUILT.some(isOnish) || weather.isFalling();
    motionButton.hidden = !isAny;
    view.setMotion(isMoving && isAny);
  };
  parts.watch(() => { void fit(); showSettings(); rememberParts(new Set(PARTS.flatMap(([id]) => ((id === "weather" && weather.isTest ? hadWeather : isOnish(id)) ? [id] : [])))); });
  setMotion(!matchMedia("(prefers-reduced-motion: reduce)").matches);
  need("tools").append(settings.gear, el("button", { type: "button", className: "round", ariaLabel: "מבט מהרחוב", title: "מבט מהרחוב", onclick: () => (tour.leave(), view.isWalking() ? view.leaveStreet() : view.toStreet(streetView(city, isTaken, view.focus()))) }, icon("walk")), el("button", { type: "button", className: "round", ariaLabel: "טיסה מעל העיר", title: "טיסה מעל העיר", onclick: (event) => {
    tour.leave();
    // Or the key that climbs would press this button again.
    if (event.currentTarget instanceof HTMLElement) event.currentTarget.blur();
    if (view.isFlying()) view.leaveAir(); else view.toAir();
  } }, icon("fly")), el("button", { type: "button", className: "round", ariaLabel: "כל המפה", title: "כל המפה", onclick: view.overview }, icon("overview")), motionButton);
  document.body.append(settings.menu, miniMap.node, photo.node);
  need("tools").append(weatherChip.node);

  document.body.append(busLayer.status);

  const search = searchBox();
  const nameAll = (): void => {
    const names = cityNames(city, plan);
    labels.setNames(names);
    miniMap.draw({
      rect: unionOf(land.grounds), streets: city.lines.filter(({ kind }) => kind !== "rail"), green: city.areas.filter(({ kind }) => kind === "green").map(({ ring }) => ring),
      walls: city.street.walls.filter(({ kind }) => kind === "city_wall").map(({ line }) => line), places: names.filter(({ kind }) => kind !== "street"),
    });
    search.setEntries(names.map((name) => ({
      text: name.text, note: name.kind === "street" ? "רחוב" : "מקום", open: () => { tour.leave(); view.flyTo(name.x, name.z, name.kind === "street" ? 330 : 240); },
    })));
  };
  nameAll();
  need("top").append(search.form);
  light();
  showSettings();
  setMode("info");
  view.overview();
  /** A view that somebody sent. Its light is only for this visit. An area that is still on its way takes it up again, unless the person has moved on. */
  let sent: Seen | null = null;
  const open = ({ x, z, distance, yaw, tilt, building, light: sentHour }: Seen): void => {
    if (sentHour !== undefined && sentHour !== hour) { hour = sentHour; light(); showSettings(); }
    const index = building === undefined ? -1 : city.buildings.findIndex(({ id }) => id === building);
    select(index >= 0 ? index : null);
    const inside = keepInside(land.grounds, x, z, WALK_EDGE_M), isOnMap = inside.x === x && inside.z === z;
    const spot = distance <= ON_FOOT_M && isOnMap ? standNear((toX, toZ, margin) => { const held = keepInside(land.grounds, toX, toZ, WALK_EDGE_M); return held.x !== toX || held.z !== toZ || isTaken(toX, toZ, margin); }, x, z) : null;
    if (spot) view.toStreet({ eye: spot, target: { x: spot.x + Math.sin(yaw) * 20, z: spot.z - Math.cos(yaw) * 20 }, pitch: -tilt });
    // Nobody can stand there, or not yet: then from above it.
    else if (distance <= ON_FOOT_M) view.see(x, z, 90, yaw, 0.7);
    else view.see(x, z, distance, yaw, tilt);
  };
  const openSent = (): void => { sent = fromLink(location.hash); if (sent) open(sent); };
  for (const own of ["pointerdown", "wheel", "keydown"]) addEventListener(own, () => { sent = null; }, { capture: true, passive: true });
  addEventListener("hashchange", openSent);
  openSent();
  // An address that asks for made-up weather shows it without a press.
  switchAll(new Set<PartId>([...readChoices(), ...(weather.isTest ? ["weather" as const] : [])]), true);

  const addHills = (file: HillsFile): void => { world.addHills(file); view.refresh(); };
  const addArea = (area: City): void => {
    world.addArea(area);
    Object.assign(city, joinCity(city, area));
    land.grounds.push(groundRect(area.terrain));
    // Its numbers may have changed with the larger map.
    if (notice) { closeCards(); showPanel(); }
    ({ demo, found } = invent());
    noticed = null;
    roofAt = findRoofs();
    tapGround.geometry.dispose();
    tapGround.geometry = terrainGeometry(city.terrain);
    nameAll();
    showLayer();
    if (areas.chosen) overlays.selectArea(areas.chosen);
    // The counts in the panel of the mode have grown. A card that is open stays as it is.
    if (!isBusy()) showPanel();
    if (sent) open(sent);
  };
  return { addArea, addHills };
}
