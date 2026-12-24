import {
  DoubleSide,
  Group,
  Mesh,
  Quaternion,
  Scene,
  SphereGeometry,
  TorusGeometry,
  Vector3,
} from "three";

import { loadModelSet, type ModelSet } from "../engine/assets";
import { createCat } from "../engine/cat";
import { Glide } from "../engine/glide";
import { createHitArea } from "../engine/hit-area";
import { createInkMaterial, createOverlayMaterial, SpaceLight } from "../engine/ink-material";
import { clamp, lerp, smooth, span } from "../engine/math";
import { Portal } from "../engine/portal";
import {
  aimPose,
  createPose,
  mixPoses,
  openingFor,
  type Pose,
  Rail,
  type RailKey,
} from "../engine/rail";
import { createSky } from "../engine/sky";
import type { Caption, Frame, Hotspot, SpaceContext, SpaceFactory } from "../engine/types";
import { besideLabel } from "../lib/layout";
import { createDust, createPopcorn, createRocks, createStreaks } from "./cinema-debris";
import { FilmLibrary } from "./cinema-film";
import { createLooseFilm, createProjection, SCREEN_WIDTH } from "./cinema-projection";
import { createReel } from "./cinema-reel";
import { createSemicolon } from "./cinema-semicolon";
import { SETS } from "./sets";

/** The flight from the door to the seats, and the farewell, in pixels of scrolling. */
const FLIGHT = 2600;
const FAREWELL = 2100;
const TOTAL = FLIGHT + FAREWELL;
/** Pixels from one film to the next, for which the visitor stays seated. */
const STEP = 160;
const SEATED = FLIGHT / TOTAL;
/** Metres per second at which everything outside flies past, whether anyone scrolls or not. */
const CRUISE = 46;
/** How briskly the film is wound on, and visitors are carried to another seat. */
const WINDING = 5.6;
const SHUFFLE = 3.6;
/** Without motion there is only a cut. */
const AT_ONCE = 1e4;
/** Seconds that an eye takes to see something, in which the film moves on. */
const BLINK = 1 / 30;

type Seat = Required<Omit<RailKey, "at" | "roll">>;

/** Places to sit, one after the other. Every one keeps the picture large and in the middle. */
const SEATS: readonly Seat[] = [
  { eye: [1.75, 3.3, 8.9], look: [-0.95, 3.0, -7], fov: 44, crop: 0.45 },
  { eye: [-0.55, 2.4, 5.0], look: [-1.0, 3.15, -7.7], fov: 50, crop: 0.45 },
  { eye: [-3.9, 2.3, 5.6], look: [-0.9, 3.15, -7.7], fov: 48, crop: 0.45 },
];

const RAIL: readonly RailKey[] = [
  { at: 0, eye: [-1.84, 20.55, 60.16], look: [-1, 21.5, 0], fov: 52 },
  { at: 420 / TOTAL, eye: [-2.2, 21.2, 55], look: [-0.8, 13, 0], fov: 54 },
  { at: 1150 / TOTAL, eye: [-6.5, 14.6, 35], look: [-0.4, 4.6, -3], fov: 60 },
  { at: 1800 / TOTAL, eye: [-5.6, 6.4, 20], look: [0.2, 3.8, -3], fov: 60 },
  { at: SEATED, ...(SEATS[0] as Seat) },
  { at: 1 - 1150 / TOTAL, eye: [-3.3, 2.15, 5.0], look: [0.6, 2.05, -1.2], fov: 45 },
  { at: 1 - 700 / TOTAL, eye: [-3.6, 2.4, 5.6], look: [0.55, 2.05, -1.2], fov: 45 },
  { at: 1, eye: [-16.5, 13.5, 34], look: [-0.6, 4.6, 0], fov: 46, crop: 0.2 },
];

/** Pixels between the label and the screen, and how far the picture moves at most to leave them. */
const GAP = 14;
const FURTHEST = 0.14;

const seen = new Vector3();
const eye = new Vector3();
const aim = new Vector3();
const turned = new Quaternion();

/** How far from the left something is in a view, as a share of its width. */
function leftOf(point: Vector3, pose: Pose, aspect: number) {
  seen.copy(point).sub(pose.position).applyQuaternion(turned.copy(pose.rotation).invert());
  const half = Math.tan((openingFor(pose, aspect) * Math.PI) / 360) * aspect;
  return (seen.x / -seen.z / half + 1) / 2;
}

/** How far visitors get up on the way from one seat to another, in metres. */
const RISE = 0.9;

/** Where somebody is who changes seats. Every seat has its share. */
function between(shares: readonly number[], out: Pose) {
  eye.set(0, 0, 0);
  aim.set(0, 0, 0);
  let [fov, crop, settled] = [0, 0, 0];
  for (const [index, share] of shares.entries()) {
    const seat = SEATS[index] as Seat;
    eye.addScaledVector(seen.set(...seat.eye), share);
    aim.addScaledVector(seen.set(...seat.look), share);
    fov += seat.fov * share;
    crop += seat.crop * share;
    settled += share ** 2;
  }
  eye.y += (1 - settled) * 2 * RISE;
  aimPose(out, eye, aim, fov);
  out.crop = crop;
}

const LOOSE_FILM = [
  [1.45, 7.9, 12.6],
  [-0.4, 9.2, 13.4],
  [-4.2, 8.2, 12.6],
  [-8.2, 4.6, 9.4],
  [-11.4, 1.4, 5.6],
  [-13.4, 1.8, 0.2],
  [-13.2, 5.2, -5.6],
  [-10.4, 9.4, -10.6],
  [-4.6, 11.8, -14.4],
  [2.6, 10.6, -16.4],
  [9.2, 7.0, -14.8],
  [14.6, 5.2, -9.2],
  [16.4, 8.6, -2.0],
  [14.8, 13.6, 4.0],
  [11.0, 17.0, 7.0],
] as const;

const SKY = ["#d7dcf6", "#86bce6", "#2f80bf", "#0c4488"] as const;

export const createCinema: SpaceFactory = async (context) => {
  const { audio, detail, reducedMotion, touch } = context;
  const films = await context.films;
  const light = new SpaceLight({
    shade: "#2c86a6",
    mid: "#8ccfe8",
    lit: "#e3cdf8",
    key: { direction: [-0.5, 0.75, 0.42], amount: 0.62 },
    lightA: "#ffe9b8",
    lightB: "#ffd59a",
    fog: { color: "#6aabd9", near: 70, far: 190 },
    grain: 0.2,
  });
  const [set, library] = await Promise.all([
    loadModelSet({ light, ...SETS.cinema }),
    FilmLibrary.open(films),
  ]);
  const scene = new Scene();
  const sky = createSky(light, { colors: SKY, heights: [-0.16, 0.42], stars: 0.85 });
  scene.add(sky.mesh, set.root);

  const rail = new Rail(RAIL);
  const lens = new Vector3().setFromMatrixPosition(set.part("lens").matrixWorld);
  const projection = createProjection(library, light, set.part("screen"), set.part("lens"), detail);
  const film = createLooseFilm(
    library,
    light,
    LOOSE_FILM.map(([x, y, z]) => new Vector3(x, y, z)),
  );
  const rocks = createRocks(set, detail === 0 ? 30 : 66);
  const streaks = createStreaks(light, detail === 0 ? 150 : 340);
  const dust = createDust(light, lens, projection.screen.position, detail === 0 ? 40 : 130);
  const bucket = new Vector3(-0.63, 1.32, 2.26);
  const popcorn = createPopcorn(light, bucket, detail === 0 ? 22 : 46);
  const reel = createReel(library, light, reducedMotion);
  const semicolon = createSemicolon(light, context);
  /** The sky and everything in it. The wreck stays upright, so this is what tilts when it banks. */
  const outside = new Group();
  outside.add(streaks.mesh, ...rocks.meshes);
  scene.add(projection.screen, projection.beam, film.strip, dust.mesh, popcorn.mesh);
  scene.add(outside, semicolon.mesh, reel.group);

  const curtain = createCurtain(set, light);
  const helmet = createCatHelmet(set, light);
  const cat = createCat(set, context);
  const viewer = createViewer(set, light, context, () => {
    popcorn.burst(bucket, 2.4);
    turn(1);
  });
  const reels = [set.part("reel_front"), set.part("reel_back")];
  const loose = set.part("seat_adrift");
  loose.attach(set.part("cushion_adrift"));
  const mooring = loose.position.clone();

  const doorway = new Portal({
    key: "cinema",
    to: "hallway",
    frame: set.part("doorway").matrixWorld,
    width: 1.3,
    height: 2.5,
    at: 0,
    shut: set.part("shut"),
  });

  const captions = films.map(
    ({ title, tagline, year, client, tags, live, page }, index): Caption => ({
      note: [year, client].filter(Boolean).join(" · "),
      title,
      brief: tags[0],
      text: tagline,
      tags,
      links: live ? [{ label: "Visit site", href: live }] : [],
      place: [index + 1, films.length],
      page,
    }),
  );

  const missing: Caption = {
    title: "Projects",
    text: "The films cannot be loaded right now. Please come back in a few minutes.",
  };

  const last = Math.max(0, films.length - 1);
  const evening = STEP * last;
  const length = TOTAL + evening;
  /** Where on the way from the door to the farewell somebody is. It goes on after the last film. */
  const placeAt = (progress: number) => {
    const pixels = progress * length;
    return (pixels - clamp(pixels - FLIGHT, 0, evening)) / TOTAL;
  };

  /** The film to show, and what should be in the gate: 0 the countdown, then every film, the end card. */
  let chosen = 0;
  let goal = 0;
  let winding = WINDING;
  const gate = new Glide(goal);
  const shares = SEATS.map((_, index) => new Glide(index === 0 ? 1 : 0));
  let place = 0;
  let drift = 0;
  const view = createPose();
  const chair = createPose();
  const edge = projection.screen.localToWorld(new Vector3(-0.5, 0, 0).multiplyScalar(SCREEN_WIDTH));
  const isShown = (index: number) => Math.abs(gate.value - index - 1) < 0.02;
  const seated = () => Math.abs(place - SEATED) < 0.02;

  /** Winds the film on until a frame is in the gate. Further away takes longer, but not by much. */
  function wind(to: number) {
    if (goal === to) return;
    goal = to;
    winding = reducedMotion ? AT_ONCE : WINDING / (1 + Math.abs(to - gate.value) * 0.12);
  }

  const show = (index: number) => {
    if (seated()) context.visit(index);
  };
  const turn = (direction: number) => show((chosen + direction + films.length) % films.length);

  /** The rail leads to the first seat. The visitor sits wherever the film on show put them. */
  function look(progress: number, out: Pose, { width, height }: Frame) {
    const at = placeAt(progress);
    rail.sample(at, out);
    const near = 1 - smooth(Math.abs(at - SEATED), 0.004, 0.09);
    if (near === 0) return;
    const covered = width > height ? (besideLabel(width) + GAP) / width : 0;
    chair.shift.x = clamp(covered - leftOf(edge, chair, width / height), 0, FURTHEST);
    mixPoses(out, chair, near, out);
  }

  const hotspots: Hotspot[] = [
    ...films.map(
      ({ live, title }, index): Hotspot => ({
        object: projection.screen,
        enabled: () => seated() && isShown(index),
        ...(live && {
          cursor: "visit",
          label: `Visit ${title}`,
          ...(touch ? { href: live } : { onClick: () => context.open(live) }),
        }),
      }),
    ),
    ...films.map(
      ({ title }, index): Hotspot => ({
        object: reel.areas[index] as Mesh,
        cursor: "press",
        label: `Show ${title}`,
        enabled: () => seated() && index !== chosen,
        onClick: () => show(index),
        onHover: (hovered) => {
          reel.hovered = hovered ? index : -1;
        },
      }),
    ),
    { ...viewer.hotspot, enabled: () => films.length > 1 && seated() },
    { ...semicolon.hotspot, enabled: seated },
    cat.hotspot,
  ];

  return {
    id: "cinema",
    scene,
    light,
    portals: [doorway],
    hotspots,
    scrollLength: length,
    views: Array.from({ length: last + 1 }, (_, index) => (FLIGHT + index * STEP) / length),
    pace: 560,
    get addressed() {
      return films.findIndex(({ page }) => page.path === location.pathname);
    },
    caption: () => (seated() ? (captions[chosen] ?? missing) : null),
    ...(films.length > 1 && { turn }),
    pose: look,
    update(frame) {
      const { dt, goal: heading, presence, progress, time, velocity } = frame;
      const inside = presence === 1;
      const pace = Math.abs(velocity);
      const calm = reducedMotion ? 0 : 1;
      place = placeAt(progress);
      const pixels = place * TOTAL;
      chosen = Math.round(clamp((heading * length - FLIGHT) / STEP, 0, last));

      const countdown = span(pixels, 700, FLIGHT - 120) * 3;
      if (countdown === 3) wind(pixels > FLIGHT + 260 ? films.length + 1 : chosen + 1);
      const before = gate.value;
      const position = gate.follow(goal, winding, dt);
      const speed = dt > 0 ? Math.abs(position - before) / dt : 0;
      const leaving = Math.abs(position - library.playingIndex - 1);
      const wanted = goal === 0 ? chosen : goal - 1;
      library.update(inside ? wanted : -1, isShown(wanted), inside && leaving < 0.98, dt);
      projection.wind(position, reducedMotion ? 0 : speed * BLINK, countdown);
      const flicker = reducedMotion ? 1 : 0.985 + Math.sin(time * 47) * 0.015;
      const shutter = (1 - smooth(speed, 0, 2) * 0.3) * flicker;
      const { color, level } = projection.cast;
      light.setLight("lightA", color, (0.4 + level * 0.5) * shutter);
      projection.brightness = (0.45 + level * 0.45) * shutter;

      const seat = chosen % SEATS.length;
      const shuffle = reducedMotion ? AT_ONCE : SHUFFLE;
      between(
        shares.map((share, index) => share.follow(index === seat ? 1 : 0, shuffle, dt)),
        chair,
      );
      const gust = 0.72 + Math.sin(time * 0.9) * 0.16 + Math.sin(time * 2.3) * 0.12;
      chair.position.x += calm * Math.sin(time * 1.9) * 0.018;
      chair.position.y += calm * (Math.sin(time * 2.7) * 0.014 + Math.sin(time * 13) * 0.0025);

      drift += dt * (reducedMotion ? 0.4 : CRUISE + pace * 40);
      film.pull(position * 4 + time * 0.05);
      const wheel = position * 9 + time * 0.5;
      reels.forEach((spool, index) => {
        spool.rotation.x = wheel * (index === 0 ? 1.2 : 1);
      });
      rocks.update(time, drift);
      streaks.update(calm * clamp(0.62 + pace * 0.38), drift * 1.6);
      popcorn.update(dt, time, calm * (0.16 + velocity * 0.6));
      const bank = calm * (Math.sin(time * 0.31) * 0.09 + Math.sin(time * 0.17) * 0.06);
      outside.rotation.set(calm * Math.sin(time * 0.23) * 0.035, 0, bank);
      sky.mesh.rotation.copy(outside.rotation);

      curtain.update(calm * (gust + pace * 0.4));
      loose.position.set(
        mooring.x + Math.sin(time * 0.61) * 0.3,
        mooring.y + Math.sin(time * 0.83) * 0.35,
        mooring.z + calm * 0.5 + Math.cos(time * 0.57) * 0.25,
      );
      loose.rotation.set(
        Math.sin(time * 0.59) * 0.22 + 0.18,
        time * 0.05,
        Math.sin(time * 0.76) * 0.2,
      );
      semicolon.update(time, !reducedMotion);
      viewer.update(frame, smooth(pixels, TOTAL - 1500, TOTAL - 1200));
      cat.update(frame);
      helmet.update();
      look(progress, view, frame);
      reel.update(frame, view, chosen, position - 1, inside && seated());
    },
    onEnter() {
      goal = 0;
      gate.jump(goal);
      audio.roll(true);
    },
    onLeave() {
      library.rest();
      audio.roll(false);
    },
    dispose() {
      const items = [projection, film, rocks, streaks, dust, popcorn, curtain, helmet, viewer];
      for (const item of [...items, reel, semicolon]) item.dispose();
      library.dispose();
      sky.mesh.geometry.dispose();
      sky.material.dispose();
      set.dispose();
    },
  };
};

/** Half torn from its rail, the curtain never quite hangs still. */
function createCurtain(set: ModelSet, light: SpaceLight) {
  const cloth = set.part("curtain") as Mesh;
  const material = createInkMaterial({
    light,
    atlas: set.material.uniforms.uAtlas?.value,
    side: DoubleSide,
    uniforms: { uGust: { value: 0 } },
    head: "uniform float uGust;",
    local: /* glsl */ `
      float hang = clamp(-local.y / 5.9, 0.0, 1.0);
      float billow = sin(uTime * 1.1 - hang * 3.4 + local.x * 1.2) * (0.16 + uGust * 0.5);
      local.z += (billow + uGust * 1.4) * hang * hang * 1.6;
      local.x += sin(uTime * 0.8 - hang * 2.6) * 0.16 * hang * hang;
      normalLocal.x += cos(uTime * 1.1 - hang * 3.4 + local.x * 1.2) * 0.12 * hang;
    `,
  });
  cloth.material = material;
  let gust = 0;
  return {
    update(pace: number) {
      gust = lerp(gust, pace, 0.06);
      if (material.uniforms.uGust) material.uniforms.uGust.value = gust;
    },
    dispose: () => material.dispose(),
  };
}

/** Even up here the cat plays by the rules. */
function createCatHelmet(set: ModelSet, light: SpaceLight) {
  const centre = new Vector3();
  const head = set.part("cat_head");
  const material = createOverlayMaterial({
    light,
    uniforms: { uCentre: { value: centre } },
    head: "uniform vec3 uCentre;",
    fragment: /* glsl */ `
      vec3 outwards = normalize(vWorld - uCentre);
      vec3 toEye = normalize(cameraPosition - vWorld);
      float rim = 1.0 - max(0.0, dot(outwards, toEye));
      float shine = smoothstep(0.93, 0.955, dot(outwards, normalize(vec3(-0.45, 0.62, 0.6))));
      float edge = smoothstep(0.84, 0.95, rim);
      color = mix(vec3(0.82, 0.95, 1.0), vec3(0.08, 0.16, 0.3), smoothstep(0.93, 0.965, rim));
      color = mix(color, vec3(1.0), shine);
      alpha = max(0.1 + rim * rim * 0.32, max(shine * 0.95, edge * 0.85));
    `,
  });
  const glass = new Mesh(new SphereGeometry(0.215, 36, 24), material);
  glass.renderOrder = 5;
  const metal = createInkMaterial({ light, color: "#ff9d4d", part: 0.71 });
  const collar = new Mesh(new TorusGeometry(0.105, 0.02, 10, 30).rotateX(Math.PI / 2), metal);
  collar.position.y = -0.185;
  glass.add(collar);
  set.root.add(glass);
  const lift = new Vector3(0, 0.075, 0.02);
  return {
    update() {
      head.getWorldPosition(centre).add(lift);
      glass.position.copy(centre);
    },
    dispose() {
      glass.geometry.dispose();
      collar.geometry.dispose();
      material.dispose();
      metal.dispose();
    },
  };
}

const TOWARDS_US = new Vector3(-1, 0, 1).normalize();

/** Somebody came all this way for the film. The popcorn is harder, with a helmet on. */
function createViewer(
  set: ModelSet,
  light: SpaceLight,
  { reducedMotion, tweens }: SpaceContext,
  spill: () => void,
) {
  const head = set.part("astronaut_head");
  const arm = set.part("astronaut_arm");
  const raised = set.part("astronaut_sleeve");
  const hand = set.part("astronaut_wave");
  arm.rotation.order = "ZYX";
  raised.attach(hand);
  const screenAt = new Vector3().setFromMatrixPosition(set.part("screen").matrixWorld);
  const suit = createInkMaterial({
    light,
    atlas: set.material.uniforms.uAtlas?.value,
    uniforms: { uScreenAt: { value: screenAt } },
    head: "uniform vec3 uScreenAt;",
    surface: /* glsl */ `
      baked.r = mix(baked.r, 1.0, 0.4);
      baked.g = smoothstep(-0.1, 0.7, dot(normalWorld, normalize(uScreenAt - vWorld))) * 0.8;
      baked.b = 0.0;
    `,
  });
  for (const piece of [head, arm, raised, hand, set.part("astronaut_body")]) {
    (piece as Mesh).material = suit;
  }
  const area = createHitArea(set.root, [1.1, 1.6, 1.1], [-0.6, 1.4, 2.5]);
  let startled = 0;
  let snack = 4;
  let busy = false;

  const hotspot: Hotspot = {
    object: area,
    cursor: "press",
    label: "Ask the astronaut for the next project",
    onClick() {
      if (busy) return;
      busy = true;
      spill();
      void tweens
        .run(
          (t) => {
            startled = Math.sin(t * Math.PI) ** 0.6;
          },
          { duration: 1.5 },
        )
        .then(() => {
          busy = false;
        });
    },
  };

  return {
    hotspot,
    /** `farewell` turns the astronaut round to wave. */
    update(
      { dt, time, pointer }: { dt: number; time: number; pointer: { x: number; y: number } },
      farewell: number,
    ) {
      if (!reducedMotion) snack -= dt;
      if (snack < -1.7) snack = 5 + Math.random() * 5;
      const reach = snack < 0 ? Math.sin(clamp(-snack / 1.7) * Math.PI) : 0;
      const bump = smooth(reach, 0.9, 1) * 0.05;
      head.rotation.set(
        lerp(pointer.y * 0.08 + 0.12 - bump, 0.02, farewell) + startled * 0.24,
        lerp(Math.sin(time * 0.3) * 0.06 - pointer.x * 0.1, 2.35, farewell) + startled * 0.3,
        lerp(Math.sin(time * 0.23) * 0.05, 0.12, farewell),
      );
      const waving = farewell > 0.35;
      arm.visible = !waving;
      raised.visible = waving;
      arm.rotation.set(
        lerp(reach * 0.72, 0.2, smooth(farewell, 0, 0.35)) + startled * 1.6,
        0,
        smooth(farewell, 0, 0.35) * -0.5 + startled * 0.5,
      );
      raised.rotation.z = lerp(1.5, 0, smooth(farewell, 0.35, 0.9)) + startled * 0.2;
      hand.quaternion.setFromAxisAngle(
        TOWARDS_US,
        Math.sin(time * 5.4) * 0.34 * smooth(farewell, 0.7, 1),
      );
    },
    dispose: () => suit.dispose(),
  };
}
