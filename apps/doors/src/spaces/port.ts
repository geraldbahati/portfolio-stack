import { Group, type Object3D, Ray, Scene, Vector3, Vector4 } from "three";

import { loadModelSet } from "../engine/assets";
import { createCat } from "../engine/cat";
import { createHitArea } from "../engine/hit-area";
import { SpaceLight } from "../engine/ink-material";
import { easeInOut, smooth, span } from "../engine/math";
import { Portal } from "../engine/portal";
import { createPose, mixPoses, type Pose } from "../engine/rail";
import { createSky } from "../engine/sky";
import type { Caption, Frame, Hotspot, SpaceFactory } from "../engine/types";
import { JOBS, SHOWN, STACK } from "../lib/experience";
import { besideLabel } from "../lib/layout";
import { createScenes } from "./port-scenes";
import { createShutters, openAt } from "./port-shutters";
import { createWhale } from "./port-whale";
import { SETS } from "./sets";

/** Size of a container, as in blender/jobs.py. */
const WIDE = 6.06;
const DEEP = 2.6;
const STOREY = 2.9;

/** The whole stack from the door, then every container from the newest down to the crates. */
const STOPS = JOBS.length + 2;
const LAST = STOPS - 1;
/** Pixels of scrolling from one stop to the next. The first way is the longest. */
const APPROACH = 1500;
const DOWN = 860;
const LENGTH = APPROACH + DOWN * (LAST - 1);
const VIEWS = Array.from({ length: STOPS }, (_, stop) =>
  stop === 0 ? 0 : (APPROACH + DOWN * (stop - 1)) / LENGTH,
);

/** Where the visitor stands at first, and what the picture has to leave free around the stack. */
const DOORSTEP = new Vector3(0, 1.7, -1.5);
const ABOVE = 64;
const BELOW = 96;
const OPENING = 38;
/** What the cat and the crane need above the containers, in metres. */
const CROWN = 1.1;
const GAP = 44;
/** What the buttons take at the top of a tall screen, and a job and the map at the bottom of it. */
const BUTTONS = 72;
const WORDS = 400;

/** When the crane lowers the newest container, when it leaves, and when the visit goes on by itself. */
const LOWER = [0.1, 2] as const;
const GO = [2.3, 4.6] as const;
const ONWARD = 2.9;
/** Metres above its place at which the newest container starts. */
const HANG = 15;
/** Height of the cat in the model's metres. It is a large cat. */
const CAT = 1.7;

const UP = new Vector3(0, 1, 0);
const front = new Vector3();

export const createPort: SpaceFactory = async (context) => {
  const { reducedMotion, visit } = context;
  const light = new SpaceLight({
    shade: "#c06a55",
    mid: "#ffc48a",
    lit: "#fff4d6",
    key: { direction: [-0.55, 0.73, 0.5], amount: 0.5 },
    lightB: "#fff3d2",
    fog: { color: "#ffe3b0", near: 70, far: 420 },
    grain: 0.16,
  });
  const lamps = Array.from({ length: JOBS.length + 1 }, () => 0);
  const ring = new Vector4();
  const [set] = await Promise.all([
    loadModelSet({
      light,
      ...SETS.port,
      glowStrength: 0.22,
      uniforms: { uLamps: { value: lamps }, uWhale: { value: ring } },
      head: `uniform float uLamps[${lamps.length}]; uniform vec4 uWhale;`,
      surface: /* glsl */ `
        baked.b *= uLamps[int(clamp(floor(vWorld.y / ${STOREY.toFixed(1)}), 0.0, ${JOBS.length}.0))];
      `,
      finish: /* glsl */ `
        if (vWorld.y < -2.95) {
          float calm = 1.0 - smoothstep(90.0, 330.0, vDistance);
          float swell = valueNoise(vec2(vWorld.x * 0.16 + uTime * 0.35, vWorld.z * 0.62 - uTime * 0.1));
          color = mix(color, vec3(0.80, 0.96, 0.88), smoothstep(0.76, 0.79, swell) * 0.75 * calm);
          color = mix(color, vec3(0.09, 0.42, 0.50), smoothstep(0.26, 0.22, swell) * 0.55 * calm);
          vec2 away = (vWorld.xz - uWhale.xy) * vec2(0.46, 1.0);
          float foam = length(away) + valueNoise(vWorld.xz * 0.9 + uTime * 0.6) * 0.7;
          color = mix(color, vec3(0.93, 1.0, 0.97), smoothstep(3.5, 3.2, foam) * step(0.05, uWhale.z));
        }
      `,
    }),
    ...[700, 800].map((weight) => document.fonts.load(`${weight} 40px "Syne Variable"`)),
  ]);
  const { part, root } = set;
  const scene = new Scene();
  const sky = createSky(light, {
    colors: ["#ffd9a0", "#ffe6b8", "#6cc9c4", "#1f8ea6"],
    heights: [0.02, 0.42],
    fragment: /* glsl */ `
      vec2 drift = vec2(dir.x / max(0.2, -dir.z) * 2.1 + uTime * 0.004, dir.y * 6.5);
      float heap = fbm(drift) + fbm(drift * 2.7 + 4.0) * 0.35;
      float cloud = smoothstep(0.74, 0.765, heap) * smoothstep(0.04, 0.16, dir.y);
      float shaded = smoothstep(0.8, 0.83, fbm(drift + vec2(0.05, -0.16)) + fbm(drift * 2.7 + 4.0) * 0.35);
      color = mix(color, mix(vec3(1.0, 0.86, 0.72), vec3(1.0, 0.98, 0.93), shaded), cloud);
    `,
  });
  scene.add(sky.mesh, root);

  /** Where every stop is, from the newest container down to the crates. */
  const floors = Array.from({ length: LAST }, (_, index) => part(`floor_${LAST - 1 - index}`));
  const top = floors[0] as Object3D;
  const newest = part("newest");
  const place = newest.position.clone();
  const shutters = createShutters(JOBS, floors.slice(0, -1), light);
  scene.add(shutters.mesh);
  const scenes = createScenes(set, light, context, shutters.open);
  const whale = createWhale(set, context, ring);
  const spreader = part("spreader");
  spreader.quaternion.copy(top.quaternion);

  const cat = createCat(set, context);
  const catRay = new Ray();
  const seat = part("cat_body").position.clone();
  const perch = new Group();
  const den = new Group();
  den.position.copy(seat).negate();
  den.add(cat.hotspot.object, ...["cat_body", "cat_head", "cat_tail"].map(part));
  perch.add(den);
  perch.scale.setScalar(CAT);
  root.add(perch);

  const doorway = new Portal({
    key: "port",
    to: "hallway",
    frame: part("doorway").matrixWorld,
    width: 1.3,
    height: 2.5,
    at: 0,
  });

  const captions: Caption[] = [
    ...JOBS.map(
      ({ employer, role, years, text, tools }, index): Caption => ({
        note: `${years} · ${employer}`,
        title: role,
        brief: employer,
        // A line of the label must not end after the hyphen.
        text: text.replaceAll("M-Pesa", "M-\u2060Pesa"),
        tags: tools.slice(0, SHOWN),
        place: [index + 1, LAST],
      }),
    ),
    { title: "Tech stack", groups: STACK, place: [LAST, LAST] },
  ];

  /** Which stop the visitor is at. Halves are between two. */
  const stopAt = (progress: number) => {
    const pixels = progress * LENGTH;
    return pixels < APPROACH ? pixels / APPROACH : 1 + (pixels - APPROACH) / DOWN;
  };

  let stop = 0;
  let clock = 0;
  let onward = false;
  const from = createPose();
  const to = createPose();

  /** The whole stack, with the door at the visitor's back. */
  function frameAll(out: Pose, { width, height }: Frame) {
    const tall = STOREY * floors.length + CROWN;
    const away = DOORSTEP.z - top.position.z;
    const metre = tall / (height - ABOVE - BELOW);
    out.position.copy(DOORSTEP);
    out.rotation.identity();
    out.fov = (Math.atan((metre * height) / 2 / away) * 360) / Math.PI;
    out.crop = 1;
    // On a phone it stands a little to the left, or nobody would ever see the whale.
    const aside = width > height ? 0 : -Math.max(0, width - WIDE / metre - 24) * 0.3;
    out.shift.set(aside / width, (BELOW + DOORSTEP.y / metre) / height - 0.5);
  }

  /** One container, as wide as there is room for it. */
  function frameOne(index: number, out: Pose, { width, height }: Frame) {
    const floor = floors[index] as Object3D;
    const wide = width > height;
    const [left, right] = wide ? [besideLabel(width) + GAP, width - 28] : [10, width - 10];
    const scale = Math.min(
      ((right - left) * (wide ? 0.86 : 1)) / WIDE,
      (height * (wide ? 0.47 : 0.3)) / STOREY,
    );
    const middle = wide ? height * 0.45 : (BUTTONS + Math.min(height * 0.5, height - WORDS)) / 2;
    const half = (OPENING * Math.PI) / 360;
    front.set(0, 0, 1).applyQuaternion(floor.quaternion);
    out.position
      .copy(floor.position)
      .addScaledVector(UP, STOREY / 2)
      .addScaledVector(front, height / scale / (2 * Math.tan(half)));
    out.rotation.copy(floor.quaternion);
    out.fov = OPENING;
    out.crop = 1;
    out.shift.set(((left + right) / 2 - width / 2) / width, (height / 2 - middle) / height);
  }

  const frameStop = (index: number, out: Pose, frame: Frame) => {
    if (index === 0) frameAll(out, frame);
    else frameOne(index - 1, out, frame);
  };

  const containers = floors.map((floor, index): Hotspot => {
    const area = createHitArea(floor, [WIDE, STOREY, 0.3], [0, STOREY / 2, 0]);
    const job = JOBS[index];
    return {
      object: area,
      cursor: "press",
      label: job ? `${job.role}, ${job.employer}, ${job.years}` : "Tech stack",
      enabled: () => Math.abs(stop - index - 1) > 0.5,
      onClick: () => visit(index + 1),
    };
  });

  // Next to the things that answer in an open container there is only something to look at.
  const insides = floors.map((floor, index): Hotspot => {
    const size = [WIDE * 1.28, STOREY * 1.28, 0.1] as const;
    return {
      object: createHitArea(floor, size, [0, STOREY / 2, -DEEP]),
      enabled: () => Math.abs(stop - index - 1) < 0.5,
    };
  });

  return {
    id: "port",
    scene,
    light,
    portals: [doorway],
    hotspots: [...scenes.hotspots, cat.hotspot, whale.hotspot, ...containers, ...insides],
    scrollLength: LENGTH,
    views: VIEWS,
    caption: (progress) => captions[Math.round(stopAt(progress)) - 1] ?? null,
    close: () => visit(0),
    pose(progress, out, frame) {
      const at = stopAt(progress);
      const below = Math.min(Math.floor(at), LAST - 1);
      frameStop(below, from, frame);
      frameStop(below + 1, to, frame);
      mixPoses(from, to, at - below, out);
    },
    update(frame) {
      const { dt, presence, progress, time } = frame;
      stop = stopAt(progress);
      if (presence === 1) clock += dt;
      if (!onward && clock > ONWARD) {
        onward = true;
        if (progress < 0.001 && !reducedMotion) visit(1);
      }

      const lowered = reducedMotion ? 1 : easeInOut(span(clock, ...LOWER));
      const gone = reducedMotion ? 1 : smooth(clock, ...GO);
      const lifted = (1 - lowered) * HANG;
      newest.position.copy(place).y += lifted;
      const sway = Math.sin(time * 1.3) * 0.12 * (1 - lowered + gone);
      const roof = place.y + STOREY + lifted;
      spreader.position.set(place.x + sway, roof + gone * 26, top.position.z - 1.3);
      perch.position.set(place.x + 1.6, roof, top.position.z - 0.9);

      for (const index of floors.keys()) {
        const open = openAt(stop - index - 1);
        if (index < JOBS.length) shutters.open[index] = open;
        const lit = smooth(open, 0.1, 0.5);
        const flicker = lit < 1 && !reducedMotion ? 0.6 + 0.4 * Math.sin(time * 60 + index) : 1;
        lamps[LAST - 1 - index] = lit * flicker;
      }
      shutters.update(lifted);
      scenes.update(frame);
      whale.update(frame, frame.width > frame.height ? 21 : 11.5, -76);

      catRay.copy(frame.ray);
      catRay.origin.sub(perch.position).divideScalar(CAT).add(seat);
      cat.update({ ...frame, ray: catRay });
    },
    onEnter() {
      clock = 0;
      onward = false;
    },
    dispose() {
      shutters.dispose();
      scenes.dispose();
      sky.mesh.geometry.dispose();
      sky.material.dispose();
      set.dispose();
    },
  };
};
