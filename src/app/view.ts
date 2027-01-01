import { MathUtils, Raycaster, Vector2, Vector3 } from "three";
import { MapControls } from "three/addons/controls/MapControls.js";
import { EDGE_M, keepInside, type Rect } from "../data/areas";
import type { Terrain } from "../data/cityData";
import { groundAt } from "../scene/terrain";
import type { World } from "../scene/world";
import type { FlyPad } from "../ui/flyPad";
import type { WalkPad } from "../ui/walkPad";
import { createFlying } from "./air";
import { planArc, type Arc, type Pose } from "./arc";
import { MIN_ABOVE_M } from "./glide";
import { createPace } from "./pace";
import { createRide, type Moving, type Ride } from "./ride";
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
  /** Flies over the roofs from here on, led by the hand. */
  toAir(): void;
  /** Back from the flight to the map below it. */
  leaveAir(): void;
  isFlying(): boolean;
  /** Goes along behind something that drives, until a hand takes the map, `endRide` is called or `where` has had no answer for some seconds. */
  ride(where: () => { x: number; z: number; turn: number } | null, onEnd: () => void): void;
  endRide(): void;
  isRiding(): boolean;
  isWalking(): boolean;
  focus(): { x: number; z: number };
  /** Where the eye stands while walking, or looks at from above, and its heading in degrees clockwise from north. `tilt`: how steeply it looks down, in radians. */
  gaze(): { x: number; z: number; heading: number; tilt: number; distance: number; isWalking: boolean };
  /** The map alone, as it stands in this part of the stage, drawn in exactly this size. */
  picture(width: number, height: number, part: { left: number; top: number; width: number; height: number }): HTMLCanvasElement;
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
/** Free room beside an eye that rides. With more, a wall close to the road would lift it to the roof. */
const RIDE_BESIDE_M = 0.2;
/** As far ahead as the eye looks for the street in front of it. */
const RIDE_AHEAD_M = 90;
/** Below about 28 pictures a second (23 on a phone) the map gives up sharpness and then far details. */
const STEADY_FRAME_MS = isPhone ? 36 : 30;
/** Where a flight begins: this high, looking down this steeply. Lower eyes than `AIR_FROM_M` fly on from where they are. */
const AIR_M = 130, AIR_TILT = 0.4, AIR_FROM_M = 260, AIR_OVER_ROOF_M = 12;
/** From the street it goes up to here. */
const AIR_LOW_M = 70;
/** Match the layout in styles.css. */
const PHONE_WIDTH_PX = 820;
const PANEL_WIDTH_PX = 386;
const calm = matchMedia("(prefers-reduced-motion: reduce)");

const ease = (share: number): number => (share < 0.5 ? 4 * share ** 3 : 1 - (-2 * share + 2) ** 3 / 2);

/** What the view asks about the map. It grows while areas are added. */
export interface Land {
  terrain: Terrain;
  grounds: readonly Rect[];
  /** The highest thing that stands here, with the towers of the landmarks. */
  topAt(x: number, z: number): number | null;
}
export interface Pads { walk: WalkPad; fly: FlyPad }

/** Metres from the edge of the map to the middle of the picture, and to a walker. */
export const WALK_EDGE_M = 60;

export function createView(world: World, land: Land, roofAt: (x: number, z: number, margin?: number) => number | null, isStone: (x: number, z: number, margin?: number) => boolean, stage: HTMLElement, pads: Pads): View {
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
  /** `arc`: the way over the houses to where the ride was at first, `seconds` after it began. */
  let riding: { ride: Ride; where: Parameters<View["ride"]>[0]; onEnd: () => void; arc: Arc; first: Pose; seconds: number } | null = null;
  const sharpest = Math.min(devicePixelRatio, 2), pace = createPace(STEADY_FRAME_MS, Math.min(1, 1 / sharpest));

  /** From then on the towers of the landmarks are known. Looking them up takes too long for a first step into the street. */
  let hasFlown = false;
  /** Over the houses and not through them, from where the eye is to where it will be. `pitch`: where a walker will look, if not at `to`. */
  const arcTo = (eyeTo: Vector3, to: Vector3, pitch?: number): Arc => {
    const poseOf = (eye: Vector3, toward: Vector3): Pose => ({ x: eye.x, y: eye.y, z: eye.z, yaw: Math.atan2(toward.z, toward.x), pitch: Math.asin(MathUtils.clamp(toward.y, -1, 1)) });
    const end = poseOf(eyeTo, to.clone().sub(eyeTo).normalize());
    return planArc(poseOf(camera.position, camera.getWorldDirection(new Vector3())), pitch === undefined ? end : { ...end, pitch },
      (x, z) => Math.max(groundAt(land.terrain, x, z), roofAt(x, z, 1) ?? -Infinity, hasFlown ? land.topAt(x, z) ?? -Infinity : -Infinity), calm.matches);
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
    } else if (flying.isOn()) {
      if (flying.step(passed)) refresh();
      controls.target.copy(flying.ahead);
      fitLimits();
    } else if (riding) {
      fitLimits();
    } else if (flight?.arc) {
      // The way is planned. The limits that keep a hand from leading the eye astray would bend it.
      fitLimits();
    } else {
      if (controls.update()) refresh();
      keepInCity();
    }
    camera.updateMatrixWorld();
    world.tick(seconds, controls.target);
    // After the buses have moved, or the one in front would tremble.
    if (riding) stepRide(passed);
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
  /** Moves the centre of the picture into the part that the panel leaves open. */
  const shiftOf = (width: number, height: number): { x: number; y: number } => {
    const isNarrow = width <= PHONE_WIDTH_PX, share = place === "map" ? 1 : 0;
    return { x: isNarrow ? 0 : (share * PANEL_WIDTH_PX) / 2, y: isNarrow ? share * height * 0.19 : 0 };
  };
  const resize = (): void => {
    needsResize = false;
    renderer.setPixelRatio(sharpest * pace.scale);
    renderer.setSize(stage.clientWidth, stage.clientHeight, false);
    const width = stage.clientWidth, height = Math.max(stage.clientHeight, 1);
    camera.aspect = width / height;
    const { x, y } = shiftOf(width, height);
    camera.setViewOffset(width, height, x, y, width, height);
    refresh();
  };
  const isOutside = (x: number, z: number): boolean => {
    const inside = keepInside(land.grounds, x, z, WALK_EDGE_M);
    return inside.x !== x || inside.z !== z;
  };
  const walk = createWalk(camera, renderer.domElement, pads.walk, {
    groundAt: (x, z) => groundAt(land.terrain, x, z),
    isWall: (x, z) => roofAt(x, z, BODY_M) !== null || isStone(x, z, BODY_M) || isOutside(x, z),
  }, () => refresh());
  const flying = createFlying(camera, renderer.domElement, pads.fly, {
    groundAt: (x, z) => groundAt(land.terrain, x, z), roofAt: land.topAt, inside: (x, z) => keepInside(land.grounds, x, z, WALK_EDGE_M),
  }, () => refresh());
  /** Who leads the eye: the hand on the map, or the pad of the walk or of the flight. */
  let place: "map" | "street" | "air" = "map";
  const setPlace = (next: typeof place): void => {
    if (next === place) return;
    place = next;
    if (next !== "street") walk.stop();
    if (next !== "air") flying.stop();
    controls.enabled = next === "map";
    pads.walk.show(next === "street");
    pads.fly.show(next === "air");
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
  const onGround = (bus: ReturnType<Parameters<View["ride"]>[0]>): Moving | null => bus && { ...bus, y: groundAt(land.terrain, bus.x, bus.z) };
  /** The way over the houses from the eye to where the ride goes on. */
  const wayTo = (ride: Ride): { arc: Arc; first: Pose; seconds: number } => {
    const first = { ...ride.eye }, eyeTo = new Vector3(first.x, first.y, first.z);
    return { arc: arcTo(eyeTo, eyeTo.clone().add(new Vector3(Math.cos(first.yaw), 0, Math.sin(first.yaw))), first.pitch), first, seconds: 0 };
  };
  const isInCity = ({ x, z }: Vector3): boolean => {
    const inside = keepInside(land.grounds, x, z, EDGE_M);
    return inside.x === x && inside.z === z;
  };
  const stepRide = (passed: number): void => {
    if (!riding) return;
    const bus = riding.where(), state = riding.ride.step(onGround(bus), passed);
    if (state === "over") { leaveRide(); return; }
    if (state === "leap") Object.assign(riding, wayTo(riding.ride)); else riding.seconds += passed;
    const { ride, arc, first, seconds } = riding, share = arc.seconds === 0 ? 1 : Math.min(1, seconds / arc.seconds);
    let { x, y, z, yaw, pitch } = ride.eye;
    if (share < 1) {
      // The bus drives on while the eye comes down, so the end of the way moves along with it.
      const way = arc.at(share), part = ease(share);
      x = way.x + (x - first.x) * part;
      y = way.y + (y - first.y) * part;
      z = way.z + (z - first.z) * part;
      yaw = way.yaw + Math.atan2(Math.sin(yaw - first.yaw), Math.cos(yaw - first.yaw)) * part;
      pitch = way.pitch + (pitch - first.pitch) * part;
    }
    const before = camera.position.clone(), flat = Math.cos(pitch);
    camera.position.set(x, y, z);
    // Looks at the street in front of it, so that a hand that takes over turns the map around a place on the ground.
    let away = 12;
    while (away < RIDE_AHEAD_M && y + Math.sin(pitch) * away > groundAt(land.terrain, x + Math.cos(yaw) * flat * away, z + Math.sin(yaw) * flat * away) + 3) away += 2;
    controls.target.set(x + Math.cos(yaw) * flat * away, y + Math.sin(pitch) * away, z + Math.sin(yaw) * flat * away);
    camera.lookAt(controls.target);
    camera.updateMatrixWorld();
    controls.enabled = share === 1 && isInCity(controls.target);
    // Behind a bus that stands while the map is paused nothing has to be drawn.
    if (share < 1 || !bus || before.distanceTo(camera.position) > 0.002) refresh();
  };
  /** Rises from a ride to the map above it. */
  const leaveRide = (): void => {
    const back = camera.position.clone().sub(controls.target).normalize(), { x, z } = keepInside(land.grounds, camera.position.x, camera.position.z, EDGE_M);
    back.y = 0.62;
    moveTo(x, z, 260, back);
  };
  /** The eye hangs between the houses where a ride ended. The next flight rises over them first. */
  let isLow = false;
  const endRide = (): void => {
    if (!riding) return;
    // On the way to the bus, or at the edge of the map, the place that the eye looks at is none that a hand could turn the map around.
    if (!controls.enabled) { leaveRide(); return; }
    const { onEnd } = riding;
    riding = null;
    isLow = true;
    settle();
    onEnd();
    refresh();
  };
  const moveTo = (x: number, z: number, distance: number, direction: Vector3): void => {
    // On from a planned way too: its target hangs in the air, and only another planned way leads down from there.
    const isPlanned = place !== "map" || isLow || riding !== null || flight?.arc !== undefined;
    isLow = false;
    const ended = riding;
    riding = null;
    setPlace("map");
    // For these two seconds no hand can take over: in the middle there is nothing below the eye to turn around.
    controls.enabled = !isPlanned;
    const to = new Vector3(x, groundAt(land.terrain, x, z) + 6, z);
    const eyeTo = to.clone().addScaledVector(direction.normalize(), distance);
    flight = { from: controls.target.clone(), to, eyeFrom: camera.position.clone(), eyeTo, start: performance.now() - (calm.matches ? FLY_MS : 0), ...(isPlanned ? { arc: arcTo(eyeTo, to), arrive: () => { controls.enabled = true; } } : {}) };
    ended?.onEnd();
    refresh();
  };

  controls.addEventListener("change", refresh);
  controls.addEventListener("start", () => { flight = null; endRide(); isLow = false; });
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
      const { x, z } = place === "street" ? camera.position : controls.target, toward = camera.getWorldDirection(new Vector3());
      return { x, z, heading: MathUtils.radToDeg(Math.atan2(toward.x, -toward.z)), tilt: Math.asin(MathUtils.clamp(-toward.y, -1, 1)), distance: camera.position.distanceTo(controls.target), isWalking: place === "street" };
    },
    picture: (width, height, part) => {
      const wide = stage.clientWidth, high = Math.max(stage.clientHeight, 1), scale = width / part.width, shift = shiftOf(wide, high), copy = document.createElement("canvas");
      renderer.setPixelRatio(1);
      renderer.setSize(width, height, false);
      camera.setViewOffset(wide * scale, high * scale, (shift.x + part.left) * scale, (shift.y + part.top) * scale, width, height);
      try {
        // Nothing moves on, but what is far or small is chosen anew for this size.
        world.tick(0, controls.target);
        renderer.render(scene, camera);
        Object.assign(copy, { width, height });
        const ink = copy.getContext("2d");
        if (!ink) throw new Error("No canvas");
        // In the same moment: the browser throws the drawing away after it.
        ink.drawImage(renderer.domElement, 0, 0, width, height);
      } finally {
        // And the screen again at once, or it would be empty for a moment.
        resize();
        world.tick(0, controls.target);
        renderer.render(scene, camera);
      }
      return copy;
    },
    setMotion: (next) => { isMoving = next; refresh(); },
    toStreet: ({ eye, target, pitch }) => {
      const ended = riding;
      riding = null;
      ended?.onEnd();
      if (place === "map") settle();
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
      setPlace("street");
      refresh();
    },
    leaveStreet: () => {
      const back = camera.position.clone().sub(controls.target).normalize();
      back.y = 0.62;
      moveTo(camera.position.x, camera.position.z, 260, back);
    },
    ride: (where, onEnd) => {
      const bus = onGround(where());
      if (!bus || place === "street") return;
      setPlace("map");
      endRide();
      settle();
      flight = null;
      // The ride begins behind the bus at once, and the eye flies there over the houses.
      const ride = createRide(bus, (x, z) => groundAt(land.terrain, x, z), (x, z) => roofAt(x, z, RIDE_BESIDE_M));
      riding = { ride, where, onEnd, ...wayTo(ride) };
      controls.enabled = false;
      refresh();
    },
    endRide, isRiding: () => riding !== null,
    isWalking: () => place === "street",
    toAir: () => {
      if (place === "air") return;
      hasFlown = true;
      const isFromStreet = place === "street", { x, y, z } = camera.position, toward = camera.getWorldDirection(new Vector3()), yaw = Math.atan2(toward.z, toward.x), above = y - groundAt(land.terrain, x, z), here = keepInside(land.grounds, x, z, WALK_EDGE_M);
      const isHere = !flight && !riding && !isFromStreet && above >= MIN_ABOVE_M && above < AIR_FROM_M && here.x === x && here.z === z, back = isFromStreet ? 0 : AIR_M / Math.tan(AIR_TILT), from = isFromStreet ? camera.position : controls.target;
      const spot = isHere ? here : keepInside(land.grounds, from.x - Math.cos(yaw) * back, from.z - Math.sin(yaw) * back, WALK_EDGE_M);
      const level = Math.max(isHere ? y : groundAt(land.terrain, spot.x, spot.z) + (isFromStreet ? AIR_LOW_M : AIR_M), (land.topAt(spot.x, spot.z) ?? -Infinity) + AIR_OVER_ROOF_M);
      const pose: Pose = { x: spot.x, y: level, z: spot.z, yaw, pitch: isHere ? Math.asin(MathUtils.clamp(toward.y, -1, 1)) : -AIR_TILT };
      const ended = riding;
      riding = null;
      if (place === "map") settle();
      isLow = false;
      setPlace("air");
      const eyeTo = new Vector3(pose.x, pose.y, pose.z), to = eyeTo.clone().add(new Vector3(Math.cos(yaw) * Math.cos(pose.pitch), Math.sin(pose.pitch), Math.sin(yaw) * Math.cos(pose.pitch)));
      flight = { from: controls.target.clone(), to, eyeFrom: camera.position.clone(), eyeTo, start: performance.now(), arc: arcTo(eyeTo, to), arrive: () => flying.start(pose) };
      // Already up here: the hand leads at once.
      if (isHere) { flight = null; flying.start(pose); }
      ended?.onEnd();
      refresh();
    },
    leaveAir: () => {
      const back = camera.position.clone().sub(controls.target), distance = MathUtils.clamp(back.length(), 180, 700), { x, z } = keepInside(land.grounds, controls.target.x, controls.target.z, EDGE_M);
      back.normalize().y = MathUtils.clamp(back.y, 0.5, 0.9);
      moveTo(x, z, distance, back);
    },
    isFlying: () => place === "air",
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
