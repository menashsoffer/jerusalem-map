import { MathUtils, Raycaster, Vector2, Vector3 } from "three";
import { MapControls } from "three/addons/controls/MapControls.js";
import { EDGE_M, keepInside, type Rect } from "../data/areas";
import type { Terrain } from "../data/cityData";
import { groundAt } from "../scene/terrain";
import type { World } from "../scene/world";
import type { WalkPad } from "../ui/walkPad";
import { planArc, type Arc, type Pose } from "./arc";
import { createPace } from "./pace";
import type { StreetView } from "./streetView";
import { createWalk } from "./walk";

export interface View {
  /** Draws again soon. From far above nothing is drawn while nothing changes, which saves the phone's battery. */
  refresh(): void;
  /** Recomputes shadows, for example after the hour changed. */
  relight(): void;
  /** `isSeen`: comes from a side on which no house stands in the way. `axis`: looks along this line at a fixed tilt, from the end that needs the smaller turn. */
  flyTo(x: number, z: number, distance?: number, isSeen?: boolean, axis?: { x: number; z: number }): void;
  overview(): void;
  /** Goes to a view that somebody sent. `yaw` and `tilt` in radians: clockwise from north, and how steeply the eye looks down. */
  see(x: number, z: number, distance: number, yaw: number, tilt: number): void;
  /** Goes down to eye level and walks from there. */
  toStreet(view: StreetView): void;
  /** Rises from the street to the map above it. */
  leaveStreet(): void;
  isWalking(): boolean;
  focus(): { x: number; z: number };
  /** Where the eye stands while walking, or looks at from above, and its heading in degrees clockwise from north. `tilt`: how steeply it looks down, in radians. */
  gaze(): { x: number; z: number; heading: number; tilt: number; distance: number; isWalking: boolean };
  /** Starts or stops cars and people. They only move while the eye is near enough to see them. */
  setMotion(isMoving: boolean): void;
  onFrame(callback: () => void): void;
  onTap(callback: (raycaster: Raycaster) => void): void;
}

const UP = new Vector3(0, 1, 0);
/** Sides to look from, the smallest turn first. */
const TURNS = [0, 0.5, -0.5, 1, -1, 1.5, -1.5, 2, -2, 2.5, -2.5, Math.PI];
const FLY_MS = 1100;
const EYE_LEVEL_M = 1.9;
/** Free room around a walker, so that the eye never enters a wall. */
const BODY_M = 0.55;
/** From here up the city is seen as a whole and traffic stands still. */
const LIVE_BELOW_M = 750;
const isPhone = matchMedia("(max-width: 820px), (pointer: coarse)").matches;
/** Two pictures of a 72 Hz screen still fit in. */
const PHONE_FRAME_MS = 27;
const TAP_SLOP_PX = 8;
/** Below about 28 pictures a second (23 on a phone) the map gives up sharpness and then far details. */
const STEADY_FRAME_MS = isPhone ? 36 : 30;
/** Match the layout in styles.css. */
const PHONE_WIDTH_PX = 820;
const PANEL_WIDTH_PX = 386;
const calm = matchMedia("(prefers-reduced-motion: reduce)");

const ease = (share: number): number => (share < 0.5 ? 4 * share ** 3 : 1 - (-2 * share + 2) ** 3 / 2);

/** What the view asks about the map. It grows while areas are added. */
export interface Land { terrain: Terrain; grounds: readonly Rect[] }

/** Metres from the edge of the map to the middle of the picture, and to a walker. */
export const WALK_EDGE_M = 60;

export function createView(world: World, land: Land, roofAt: (x: number, z: number, margin?: number) => number | null, isStone: (x: number, z: number, margin?: number) => boolean, stage: HTMLElement, pad: WalkPad): View {
  const { camera, renderer, scene } = world;
  const controls = new MapControls(camera, renderer.domElement);
  controls.enableDamping = !calm.matches;
  controls.dampingFactor = 0.09;
  controls.minDistance = 9;
  controls.maxDistance = 2300;
  controls.zoomToCursor = true;

  const frameCallbacks: (() => void)[] = [];
  let isMoving = false, pending = false, needsResize = false, lastDraw = 0, flight: { from: Vector3; to: Vector3; eyeFrom: Vector3; eyeTo: Vector3; start: number; arc?: Arc; arrive?: () => void } | null = null;
  let lastFrame = 0, isSteady = false;
  const sharpest = Math.min(devicePixelRatio, 2), pace = createPace(STEADY_FRAME_MS, Math.min(1, 1 / sharpest));

  /** Over the houses and not through them, from where the eye is to where it will be. `pitch`: where a walker will look, if not at `to`. */
  const arcTo = (eyeTo: Vector3, to: Vector3, pitch?: number): Arc => {
    const poseOf = (eye: Vector3, toward: Vector3): Pose => ({ x: eye.x, y: eye.y, z: eye.z, yaw: Math.atan2(toward.z, toward.x), pitch: Math.asin(MathUtils.clamp(toward.y, -1, 1)) });
    const end = poseOf(eyeTo, to.clone().sub(eyeTo).normalize());
    return planArc(poseOf(camera.position, camera.getWorldDirection(new Vector3())), pitch === undefined ? end : { ...end, pitch },
      (x, z) => Math.max(groundAt(land.terrain, x, z), roofAt(x, z, 1) ?? -Infinity), calm.matches);
  };
  const keepInCity = (): void => {
    const { target } = controls;
    const before = target.clone();
    Object.assign(target, keepInside(land.grounds, target.x, target.z, EDGE_M));
    target.y = MathUtils.lerp(target.y, groundAt(land.terrain, target.x, target.z) + MathUtils.lerp(2.4, 6, height()), 0.25);
    camera.position.add(target.clone().sub(before));
    camera.position.y = Math.max(camera.position.y, groundAt(land.terrain, camera.position.x, camera.position.z) + MathUtils.lerp(EYE_LEVEL_M, 12, height()));
    // Never look out from inside a house: rise to its roof.
    const roof = flight ? null : roofAt(camera.position.x, camera.position.z);
    if (roof !== null && camera.position.y < roof + 2) {
      camera.position.y = MathUtils.lerp(camera.position.y, roof + 2.5, 0.3);
      refresh();
    }
    fitLimits();
  };
  const fitLimits = (): void => {
    // The eye may look up between the houses from the street, but from above it always looks down.
    controls.maxPolarAngle = MathUtils.degToRad(MathUtils.lerp(97, 83, height()));
    const near = MathUtils.clamp(camera.position.distanceTo(controls.target) * 0.02, 0.35, 4);
    if (Math.abs(near / camera.near - 1) > 0.2) {
      camera.near = near;
      camera.updateProjectionMatrix();
    }
  };
  /** How close to the street the eye is: 0 at eye level, 1 well above the roofs. */
  const height = (): number => MathUtils.clamp((camera.position.distanceTo(controls.target) - 25) / 120, 0, 1);
  const isLive = (): boolean => isMoving && camera.position.distanceTo(controls.target) < LIVE_BELOW_M;
  const draw = (now: number): void => {
    pending = false;
    if (isPhone && now - lastDraw < PHONE_FRAME_MS && !flight) { refresh(); return; }
    const passed = Math.min(0.1, (now - lastDraw) / 1000), seconds = isLive() ? passed : 0;
    lastDraw = now;
    // Resizing clears the picture, so it happens right before drawing.
    if (needsResize) resize();
    if (flight) {
      const { arc } = flight, time = arc ? arc.seconds * 1000 : FLY_MS, share = time === 0 ? 1 : MathUtils.clamp((now - flight.start) / time, 0, 1), eased = ease(share);
      if (arc && share < 1) {
        const { x, y, z, yaw, pitch } = arc.at(share), away = MathUtils.lerp(flight.eyeFrom.distanceTo(flight.from), flight.eyeTo.distanceTo(flight.to), eased);
        camera.position.set(x, y, z);
        controls.target.set(x + Math.cos(yaw) * Math.cos(pitch) * away, y + Math.sin(pitch) * away, z + Math.sin(yaw) * Math.cos(pitch) * away);
        camera.lookAt(controls.target);
      } else {
        controls.target.lerpVectors(flight.from, flight.to, eased);
        camera.position.lerpVectors(flight.eyeFrom, flight.eyeTo, eased);
      }
      if (share < 1) refresh();
      else {
        const { arrive } = flight;
        flight = null;
        if (arc) fitLimits();
        arrive?.();
      }
    }
    if (walk.isOn()) {
      if (walk.step(passed)) refresh();
      controls.target.copy(walk.ahead);
    } else if (flight?.arc) {
      // The way is planned. The limits that keep a hand from leading the eye astray would bend it.
      fitLimits();
    } else {
      if (controls.update()) refresh();
      keepInCity();
    }
    camera.updateMatrixWorld();
    world.tick(seconds, controls.target);
    const isBuilding = world.isBuilding();
    renderer.render(scene, camera);
    frameCallbacks.forEach((callback) => callback());

    if (isLive() || isBuilding) refresh();
    // A picture that nobody asked for while the one before was drawn says nothing about the speed of the device.
    if (isSteady && pace.frame(now - lastFrame, now, isBuilding)) {
      needsResize = true;
      world.setDetail(pace.detail);
      refresh();
    }
    lastFrame = now;
    isSteady = pending;
  };
  const refresh = (): void => {
    if (pending) return;
    pending = true;
    requestAnimationFrame(draw);
  };
  const resize = (): void => {
    needsResize = false;
    renderer.setPixelRatio(sharpest * pace.scale);
    renderer.setSize(stage.clientWidth, stage.clientHeight, false);
    const width = stage.clientWidth, height = Math.max(stage.clientHeight, 1);
    camera.aspect = width / height;
    // Moves the centre of the picture into the part that the panel leaves open.
    const isNarrow = width <= PHONE_WIDTH_PX, share = isInStreet ? 0 : 1;
    camera.setViewOffset(width, height, isNarrow ? 0 : (share * PANEL_WIDTH_PX) / 2, isNarrow ? share * height * 0.19 : 0, width, height);
    refresh();
  };
  const isOutside = (x: number, z: number): boolean => {
    const inside = keepInside(land.grounds, x, z, WALK_EDGE_M);
    return inside.x !== x || inside.z !== z;
  };
  const walk = createWalk(camera, renderer.domElement, pad, {
    groundAt: (x, z) => groundAt(land.terrain, x, z),
    isWall: (x, z) => roofAt(x, z, BODY_M) !== null || isStone(x, z, BODY_M) || isOutside(x, z),
  }, () => refresh());
  let isInStreet = false;
  const setInStreet = (next: boolean): void => {
    if (next === isInStreet) return;
    isInStreet = next;
    if (!next) walk.stop();
    controls.enabled = !next;
    pad.show(next);
    needsResize = true;
  };
  const isClear = (x: number, z: number, distance: number, direction: Vector3): boolean => {
    const ground = groundAt(land.terrain, x, z) + 1.5, way = direction.normalize();
    for (let away = 6; away < distance; away += 4) if ((roofAt(x + way.x * away, z + way.z * away) ?? -Infinity) > ground + way.y * away) return false;
    return true;
  };
  /** Forgets the last push of a hand, or it would go on after the walk. */
  const settle = (): void => {
    const eye = camera.position.clone(), target = controls.target.clone();
    controls.enableDamping = false;
    controls.update();
    controls.enableDamping = !calm.matches;
    camera.position.copy(eye);
    controls.target.copy(target);
    camera.lookAt(target);
  };
  const moveTo = (x: number, z: number, distance: number, direction: Vector3): void => {
    // On from a planned way too: its target hangs in the air, and only another planned way leads down from there.
    const isPlanned = isInStreet || flight?.arc !== undefined;
    setInStreet(false);
    // For these two seconds no hand can take over: in the middle there is nothing below the eye to turn around.
    controls.enabled = !isPlanned;
    const to = new Vector3(x, groundAt(land.terrain, x, z) + 6, z);
    const eyeTo = to.clone().addScaledVector(direction.normalize(), distance);
    flight = { from: controls.target.clone(), to, eyeFrom: camera.position.clone(), eyeTo, start: performance.now() - (calm.matches ? FLY_MS : 0), ...(isPlanned ? { arc: arcTo(eyeTo, to), arrive: () => { controls.enabled = true; } } : {}) };
    refresh();
  };

  controls.addEventListener("change", refresh);
  controls.addEventListener("start", () => { flight = null; });
  new ResizeObserver(() => { needsResize = true; refresh(); }).observe(stage);
  resize();

  const overviewDirection = new Vector3(0.28, 0.6, 0.86);
  controls.target.set(-60, groundAt(land.terrain, -60, 60) + 6, 60);
  camera.position.copy(controls.target).addScaledVector(overviewDirection.clone().normalize(), 1500);

  return {
    refresh,
    relight: () => { world.relight(); refresh(); },
    focus: () => ({ x: controls.target.x, z: controls.target.z }),
    gaze: () => {
      const { x, z } = isInStreet ? camera.position : controls.target, toward = camera.getWorldDirection(new Vector3());
      return { x, z, heading: MathUtils.radToDeg(Math.atan2(toward.x, -toward.z)), tilt: Math.asin(MathUtils.clamp(-toward.y, -1, 1)), distance: camera.position.distanceTo(controls.target), isWalking: isInStreet };
    },
    setMotion: (next) => { isMoving = next; refresh(); },
    toStreet: ({ eye, target, pitch }) => {
      if (!isInStreet) settle();
      const to = new Vector3(target.x, groundAt(land.terrain, target.x, target.z) + 2.4, target.z), eyeTo = new Vector3(eye.x, groundAt(land.terrain, eye.x, eye.z) + EYE_LEVEL_M, eye.z);
      flight = { from: controls.target.clone(), to, eyeFrom: camera.position.clone(), eyeTo, start: performance.now() - (calm.matches ? FLY_MS : 0), arc: arcTo(eyeTo, to, pitch ?? 0) };
      flight.arrive = () => {
        camera.near = 0.3;
        camera.updateProjectionMatrix();
        walk.start(eye.x, eye.z, Math.atan2(target.z - eye.z, target.x - eye.x), pitch);
      };
      // From one street to another there is no flight: it would lead through the houses.
      if (walk.isOn()) {
        flight.arrive();
        flight = null;
      }
      setInStreet(true);
      refresh();
    },
    leaveStreet: () => {
      const back = camera.position.clone().sub(controls.target).normalize();
      back.y = 0.62;
      moveTo(camera.position.x, camera.position.z, 260, back);
    },
    isWalking: () => isInStreet,
    flyTo: (x, z, distance = 260, isSeen = false, axis = undefined) => {
      const direction = camera.position.clone().sub(controls.target).normalize();
      if (axis) {
        const side = direction.x * axis.x + direction.z * axis.z < 0 ? -1 : 1;
        direction.set(axis.x * side * 0.8, 0.6, axis.z * side * 0.8);
      }
      direction.y = MathUtils.clamp(direction.y, 0.5, 0.75);
      if (isSeen) direction.applyAxisAngle(UP, TURNS.find((turn) => isClear(x, z, distance, direction.clone().applyAxisAngle(UP, turn))) ?? 0);
      moveTo(x, z, distance, direction);
    },
    see: (x, z, distance, yaw, tilt) => {
      const place = keepInside(land.grounds, x, z, EDGE_M), down = MathUtils.clamp(tilt, -0.12, 1.5);
      moveTo(place.x, place.z, MathUtils.clamp(distance, controls.minDistance, controls.maxDistance), new Vector3(-Math.sin(yaw) * Math.cos(down), Math.sin(down), Math.cos(yaw) * Math.cos(down)));
    },
    overview: () => moveTo(-60, 60, 1050, overviewDirection.clone()),
    onFrame: (callback) => frameCallbacks.push(callback),
    onTap: (callback) => {
      const raycaster = new Raycaster(), down = new Vector2();
      let pointers = 0;
      const canvas = renderer.domElement;
      canvas.addEventListener("pointerdown", (event) => {
        // Every new first finger or button starts the count again, in case the end of the last one was missed.
        if (event.isPrimary) pointers = 0;
        pointers += 1;
        down.set(event.clientX, pointers === 1 ? event.clientY : Infinity);
      });
      addEventListener("pointercancel", () => { pointers = 0; });
      addEventListener("pointerup", (event) => {
        pointers = Math.max(0, pointers - 1);
        if (event.target !== canvas || event.button > 0 || down.distanceTo(new Vector2(event.clientX, event.clientY)) > TAP_SLOP_PX) return;
        const box = canvas.getBoundingClientRect();
        const point = new Vector2(((event.clientX - box.left) / box.width) * 2 - 1, 1 - ((event.clientY - box.top) / box.height) * 2);
        raycaster.setFromCamera(point, camera);
        callback(raycaster);
      });
    },
  };
}
