import {
  ACESFilmicToneMapping, CircleGeometry, Matrix4, Mesh, MeshBasicMaterial, MeshStandardMaterial, PCFShadowMap, PerspectiveCamera, Scene, SRGBColorSpace, Vector3, type Object3D, type Raycaster, type WebGLRenderer,
} from "three";
import { distanceTo } from "../data/areas";
import type { City } from "../data/cityData";
import { joinPlans, type LandmarkHit, type LandmarkPlan } from "../landmarks/landmarks";
import { createStones } from "../landmarks/stones";
import type { Guests } from "../life/guests";
import type { Rgb } from "./buildings";
import { createDistrict, STAGES, type District, type ExtraId, type Extras, type Kit } from "./district";
import { createHills, type HillsFile } from "./hills";
import { createInView } from "./inView";
import { createLight } from "./light";
import type { Moment } from "./moment";
import type { Weather } from "../data/weather";
import { createFalling, type Falling } from "./falling";
import { createHillLights, type HillLights } from "./farLights";
import { litShare } from "./windowLight";
import { createFacadeSet } from "./stoneFacade";
import { createSurroundings, type Extent } from "./surroundings";
import { groundRect } from "./terrain";
import { lookOf } from "./weatherLook";

export interface World {
  scene: Scene;
  camera: PerspectiveCamera;
  renderer: WebGLRenderer;
  /** The landmarks of all areas. It stays the same object and takes in each new area. Buildings go by their number on the whole map, here and below. */
  plan: LandmarkPlan;
  /** Colours every building for a layer; null brings back the stone. */
  paint(colourOf: ((index: number) => Rgb) | null): void;
  /** The nearest ordinary building and the nearest landmark under a tap. */
  pickBuilding(raycaster: Raycaster): number | null;
  pickLandmark(raycaster: Raycaster): LandmarkHit | null;
  /** Everything of stone that stands now. */
  solids(): Object3D[];
  /** The landmarks that stand now. */
  landmarks(): Object3D[];
  /** The light of a moment, and how many windows are lit. Call `relight` after it. */
  show(moment: Moment): void;
  /** The weather over the city, or null for the fine day that was painted by hand. Call `relight` after it. */
  setWeather(weather: Weather | null): void;
  /** The ground around the map up to the horizon. Until it is here, flat ground takes its place. */
  addHills(file: HillsFile): void;
  /** Less haze and no weather while a data layer is on, so that its colours stay readable. */
  clearAir(isData: boolean): void;
  /** Balconies and awnings keep their own colours, so they step aside while a layer colours the walls. */
  showWallThings(isShown: boolean): void;
  /** How far small things are drawn: 2 is as far as they should be, less is for devices that cannot keep up. */
  setDetail(detail: 0 | 1 | 2): void;
  /** Computes shadows and nearby details again before the next frame. */
  relight(): void;
  /** Call before every frame. Details and shadows follow the view; traffic moves when `seconds` is above 0. */
  tick(seconds: number, target: Vector3): void;
  /** Another part of the city. It is built bit by bit while frames are drawn, as soon as the eye is near enough. */
  addArea(city: City): void;
  /** Switches things on and off. What is off is not built. Done when all that is near has it; fails when something could not be built. */
  setExtras(extras: Extras): Promise<ReadonlySet<ExtraId>>;
  /** Something is still being built, so more frames are needed. */
  isBuilding(): boolean;
}

const FAR_M = 9000;
/** How much is left of the distance of small things at each level of detail. */
const REACH_SHARE = [0.35, 0.65, 1] as const;
/** Steps of traffic played before cars and people are shown, so that the streets start out busy. A few at a time, so that the picture does not stop. */
const WARM_UP_STEPS = 40, WARM_UP_AT_ONCE = 5;
const STALE_TURN = Math.cos((14 * Math.PI) / 180);
/** Small things are chosen again after the eye has turned this far or moved this far, by itself or as a share of the distance it looks at. */
const TURN = (2.5 * Math.PI) / 180, STEP_M = 1.1, STEP_SHARE = 0.03;
/** How far the eye may be from an area to have it near or standing. Leaving takes `SLACK_M` more, so that nobody flickers on a border. */
const NEAR_M = { high: 700, low: 350 }, STANDING_M = { high: 4000, low: 2600 }, SLACK_M = 250;
/** Cars and people of an area move while the view is at most this far from it. */
const LIVELY_M = 200;
/** From farther away than this nobody sees single drops. */
const DROPS_M = 500;
/** Milliseconds of building between two pictures. A single piece may take longer. */
const WORK_MS = 8;

export const ALL_EXTRAS: Extras = { street: true, people: true, traffic: true, riders: true, buses: true };

const lowestOf = ({ terrain }: City): number => terrain.heights.reduce((low, height) => Math.min(low, height), Infinity);

/** `extent`: the whole map with the areas that come later. Without it the map ends with `city`. */
export function createWorld(city: City, renderer: WebGLRenderer, quality: "high" | "low", guests?: Guests, extent: Extent = { rect: groundRect(city.terrain), lowest: lowestOf(city) }, extras: Extras = ALL_EXTRAS): World {
  renderer.toneMapping = ACESFilmicToneMapping;
  renderer.outputColorSpace = SRGBColorSpace;
  // Asking whether every shader is fine makes the browser wait for each of them.
  renderer.debug.checkShaderErrors = import.meta.env.DEV;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = PCFShadowMap;
  renderer.shadowMap.autoUpdate = false;

  const scene = new Scene();
  const camera = new PerspectiveCamera(42, 1, 3, FAR_M);
  const light = createLight(scene, renderer, quality === "high" ? 4096 : 2048, FAR_M);
  const surroundings = createSurroundings(extent, quality), facades = createFacadeSet(quality);
  facades.dress(surroundings);
  const stones = createStones(quality, facades.redTileRoof);
  for (const material of stones.all) surroundings.apply(material, { lamplit: material === stones.material("far") });
  const objects = new MeshStandardMaterial({ vertexColors: true });
  surroundings.apply(objects, { look: true });
  const vehicleGlass = new MeshStandardMaterial({ color: "#0f171b", roughness: 0.06, transparent: true, opacity: 0.46, depthWrite: false });
  surroundings.apply(vehicleGlass);
  const kit: Kit = { quality, surroundings, facades, stones, objects, vehicleGlass };
  const beyond = new Mesh(new CircleGeometry(FAR_M, 48).rotateX(-Math.PI / 2), new MeshStandardMaterial({ color: "#a39a7c", roughness: 1 }));
  beyond.position.y = extent.lowest - 4;
  scene.add(beyond);

  const districts: District[] = [];
  const plan = joinPlans([]);
  let colours: ((index: number) => Rgb) | null = null, isShown = true, night = 0;
  let work: { district: District; steps: Generator<void, readonly ExtraId[] | void>; isRising: boolean } | null = null;
  const waiting: ((missing: ReadonlySet<ExtraId>) => void)[] = [];
  /** What an area could not be fitted with. It is tried again once somebody changes a switch. */
  const unfit = new WeakMap<District, { extras: Extras; missing: readonly ExtraId[] }>(), fits = (district: District): boolean => district.isFitting(extras) || unfit.get(district)?.extras === extras;

  const add = (own: City, isFirst: boolean): District => {
    const last = districts[districts.length - 1], first = last ? last.first + last.city.buildings.length : 0;
    // A copy, because the caller's city takes in the areas that come later.
    const district = createDistrict({ ...own }, first, kit, isFirst ? guests : undefined);
    districts.push(district);
    Object.assign(plan, joinPlans(districts));
    scene.add(district.group);
    if (colours) paintOne(district);
    district.showWallThings(isShown);
    return district;
  };
  const paintOne = (district: District): void => { const { first } = district, all = colours; district.paint(all && ((index) => all(first + index))); };
  /** Steps of the warm-up that each area has behind it. */
  const warm = new WeakMap<object, number>();
  let isWarming = false, hasDrawn = false;
  /** After a step up or down: the new things need the hour, a place in the picture and their shadows. */
  const settle = (district: District): void => {
    district.setNight(night);
    seenDistance = 0;
  };
  const start = add(city, true);
  // Ground, houses and landmarks are there before the first picture. Streets, trees, cars and people follow while it can already be moved.
  for (const _ of start.rise()) { /* In one go. */ }

  /** Areas that could not be built further. They stay as they are, and the rest of the map goes on. */
  const stuck = new WeakSet<District>();
  const wish = (district: District): number => {
    const away = distanceTo(groundRect(district.city.terrain), camera.position.x, camera.position.z), now = STAGES.indexOf(district.stage);
    const within = (reach: number, stage: number): boolean => away < reach + (now >= stage ? SLACK_M : 0);
    const wanted = within(NEAR_M[quality], 2) ? 2 : within(STANDING_M[quality], 1) ? 1 : 0;
    return stuck.has(district) ? Math.min(now, wanted) : wanted;
  };
  /** Puts away what is far and builds what is near, a few milliseconds at a time. */
  const build = (): void => {
    for (const district of districts) if (district.trim(extras)) settle(district);
    for (const district of districts) if (work?.district !== district && STAGES.indexOf(district.stage) > wish(district)) { district.fall(); settle(district); }
    const until = performance.now() + WORK_MS;
    do {
      if (!work) {
        const rising = districts.find((one) => STAGES.indexOf(one.stage) < wish(one)), district = rising ?? districts.find((one) => !fits(one));
        if (!district) {
          if (waiting.length > 0) {
            const missing = new Set(districts.flatMap((one) => { const own = unfit.get(one); return own?.extras === extras ? own.missing : []; }));
            for (const done of waiting.splice(0)) done(missing);
          }
          return;
        }
        work = { district, steps: rising ? district.rise() : district.fit(() => extras), isRising: rising !== undefined };
      }
      const { district, steps, isRising } = work;
      try {
        const { done, value } = steps.next();
        if (!done) continue;
        settle(district);
        work = null;
        if (value && value.length > 0) unfit.set(district, { extras, missing: value });
      } catch (error) {
        console.error(error);
        // What is switched on takes care of its own errors, so this is about the area itself.
        if (isRising) stuck.add(district); else unfit.set(district, { extras, missing: [] });
        work = null;
      }
    } while (performance.now() < until);
  };

  let moment: Moment | null = null, weather: Weather | null = null, isData = false, falling: Falling | null = null, hillLights: HillLights | null = null;
  const shine = (): void => {
    if (!moment) return;
    const look = weather && !isData ? lookOf(weather) : null, mood = light.show(moment, look);
    night = mood.night;
    facades.setNight(night, moment.clock);
    stones.setNight(night);
    surroundings.setNight(night);
    surroundings.setWeather(look?.wet ?? 0, look?.snow ?? 0);
    for (const district of districts) district.setNight(night);
    renderer.toneMappingExposure = mood.exposure;
    // Street lamps burn all night. Together with them even late at night half of the lights are on.
    hillLights?.show(night, Math.min(1, 0.45 + litShare("home", moment.clock)), mood.density);
    if (!falling && look && look.drops + look.snow > 0) {
      falling = createFalling(quality);
      scene.add(falling.mesh);
    }
    // Most of the wind over Jerusalem comes from the west. The direction itself is not asked for.
    const wind = (weather?.windKmh ?? 0) / 3.6;
    falling?.show(look?.drops ?? 0, look?.snow ?? 0, mood.air, [wind, wind * 0.25]);
  };

  const looking = new Vector3(), seenLooking = new Vector3(), seenTarget = new Vector3();
  const inView = createInView(), picture = new Matrix4(), chosenShape = new Matrix4(), chosenLooking = new Vector3(), chosenFrom = new Vector3();
  const isChosenAgain = (distance: number): boolean => chosenLooking.dot(looking) < Math.cos(TURN) || chosenFrom.distanceTo(camera.position) > Math.max(STEP_M, distance * STEP_SHARE)
    // Turning a phone or making the window wider shows more.
    || [0, 5, 8, 9].some((i) => chosenShape.elements[i] !== camera.projectionMatrix.elements[i]);
  let seenDistance = 0, reachShare = 1;
  return {
    scene, camera, renderer, plan,
    paint: (colourOf) => { colours = colourOf; districts.forEach(paintOne); },
    pickBuilding: (raycaster) => {
      const hits = districts.flatMap(({ standing, first }) => { const hit = standing?.buildings.pick(raycaster); return hit ? [{ index: first + hit.index, distance: hit.distance }] : []; });
      return hits.sort((a, b) => a.distance - b.distance)[0]?.index ?? null;
    },
    pickLandmark: (raycaster) => {
      const hits = districts.flatMap(({ standing, first }): LandmarkHit[] => {
        const hit = standing?.landmarks.pick(raycaster);
        return hit ? [{ ...hit, building: hit.building === null ? null : first + hit.building }] : [];
      });
      return hits.sort((a, b) => a.distance - b.distance)[0] ?? null;
    },
    solids: () => districts.flatMap(({ standing }) => (standing ? [standing.buildings.group, standing.landmarks.group] : [])),
    landmarks: () => districts.flatMap(({ standing }) => (standing ? [standing.landmarks.group] : [])),
    clearAir: (next) => {
      light.clear(next);
      if (isData === next) return;
      isData = next;
      if (weather) shine();
    },
    setWeather: (next) => { weather = next; shine(); },
    addHills: (file) => {
      const hills = createHills(file, surroundings.weather);
      scene.add(hills);
      scene.remove(beyond);
      hillLights = createHillLights(file, extent.rect, quality);
      scene.add(hillLights.points);
      shine();
    },
    show: (next) => { moment = next; shine(); },
    showWallThings: (next) => {
      isShown = next;
      for (const district of districts) district.showWallThings(next);
      seenDistance = 0;
    },
    setDetail: (detail) => {
      if (reachShare === REACH_SHARE[detail]) return;
      reachShare = REACH_SHARE[detail];
      seenDistance = 0;
    },
    relight: () => { seenDistance = 0; },
    addArea: (own) => { add(own, false); },
    setExtras: (next) => {
      extras = { ...next };
      return new Promise((done) => { waiting.push(done); });
    },
    isBuilding: () => work !== null || isWarming || waiting.length > 0 || districts.some((district) => STAGES.indexOf(district.stage) !== wish(district) || !fits(district)),
    tick: (seconds, target) => {
      // Nothing holds up the very first picture.
      if (hasDrawn) build();
      hasDrawn = true;
      camera.getWorldDirection(looking);
      const distance = camera.position.distanceTo(target);
      const isStale = seenDistance === 0 || seenTarget.distanceTo(target) > seenDistance * 0.22 || Math.abs(distance / seenDistance - 1) > 0.25
        || seenLooking.dot(looking) < STALE_TURN;
      if (isStale) {
        // Also what stands outside the picture, because its shadow is painted now.
        for (const district of districts) district.look(camera.position, looking, reachShare, null);
        light.follow(target, camera.position);
        renderer.shadowMap.needsUpdate = true;
        seenDistance = distance;
        seenTarget.copy(target);
        seenLooking.copy(looking);
        chosenLooking.set(0, 0, 0);
      } else if (isChosenAgain(distance)) {
        // The shadows are painted, so now only what is in the picture counts.
        const { elements } = camera.projectionMatrix;
        chosenLooking.copy(looking);
        chosenFrom.copy(camera.position);
        chosenShape.copy(camera.projectionMatrix);
        picture.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse);
        inView.set(picture.elements, camera.position, (renderer.domElement.height / 2) * elements[5], Math.max(STEP_M, distance * STEP_SHARE), TURN);
        for (const district of districts) district.look(camera.position, looking, reachShare, inView);
      }
      light.centre(camera.position);
      hillLights?.setHeight(renderer.domElement.height);
      isWarming = false;
      for (const { life, city: own, first } of districts) {
        // The real buses run in the first area. Their names and times show from far away, so there everything goes on.
        const isHost = guests !== undefined && first === 0;
        if (!life && isHost) guests.step();
        if (!life) continue;
        life.group.visible = isHost || distanceTo(groundRect(own.terrain), target.x, target.z) < LIVELY_M;
        if (!life.group.visible) continue;
        const done = warm.get(life) ?? 0;
        if (done < WARM_UP_STEPS) {
          for (let i = 0; i < WARM_UP_AT_ONCE; i++) life.step(0.25, target);
          warm.set(life, done + WARM_UP_AT_ONCE);
          isWarming = true;
          // They show from the next picture on, and their shadows with them.
          if (done + WARM_UP_AT_ONCE >= WARM_UP_STEPS) seenDistance = 0;
          life.group.visible = false;
          continue;
        }
        life.step(seconds, target);
      }
      surroundings.blow(seconds);
      falling?.step(seconds, distance < DROPS_M);
    },
  };
}

/** Plain unlit material for lines and outlines that must stay readable day and night. */
export const markerMaterial = (colour: string): MeshBasicMaterial =>
  new MeshBasicMaterial({ color: colour, toneMapped: false, fog: false });
