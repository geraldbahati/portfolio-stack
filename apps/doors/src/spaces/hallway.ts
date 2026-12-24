import { Color, Matrix4, type Mesh, type Ray, Scene, Vector3 } from "three";

import { loadModelSet } from "../engine/assets";
import { createCat } from "../engine/cat";
import { createHitArea } from "../engine/hit-area";
import { createInkMaterial, SpaceLight } from "../engine/ink-material";
import { clamp, damp, easeOutBack, lerp, smooth } from "../engine/math";
import { Portal } from "../engine/portal";
import { aimPose, createPose, type Pose } from "../engine/rail";
import { createSky } from "../engine/sky";
import type { Frame, Hotspot, RoomId, SpaceFactory } from "../engine/types";
import {
  createLeak,
  DAYLIGHT,
  DOORWAY,
  FRONT_CAT,
  loadFrontDoor,
  PAPER,
  SWING,
} from "./front-door";
import { createBug } from "./hallway-bug";
import { createGrounds } from "./hallway-grounds";
import { createHallwayInk } from "./hallway-ink";
import { createPaint } from "./hallway-paint";
import { createPictures } from "./hallway-pictures";
import { SETS } from "./sets";

interface Door {
  id: RoomId;
  /** The light that falls out of its room, and the paint that runs over it. */
  light: string;
  paint: string;
  /** Hung the other way round, so that it never opens in front of whoever comes along. */
  mirrored?: boolean;
}

/** In the order in which visitors get to them. The last is at the end, and the way on leads through it. */
const DOORS: readonly Door[] = [
  { id: "cinema", light: "#7fdcff", paint: "#37a9d3", mirrored: true },
  { id: "port", light: "#ffa552", paint: "#ff8f35" },
  { id: "street", light: "#ff9dbd", paint: "#ff6d9f" },
];
const LAST = DOORS.length - 1;
/** What only the front door has, and what a door in a side wall has not got either. */
const ONLY_IN_FRONT = ["ground", "plate"];
const ONLY_AT_THE_END = [
  ...["steps", "number"],
  ...["cat_body", "cat_head", "cat_tail", "glow_cat_eyes", "glow_cat_pupils"],
];

/** Where the visitor comes in, and how far the front door is behind them there. */
const EYE = 1.6;
const BEHIND = 1;
const LENS = 60;
const CROP = 0.6;
/** Metres from the door at the end to where they look at it, and up to their eyes there. */
const BEFORE = 4.11;
const EYE_BEFORE = 1.45;
/** Metres that they stop short of a door in a side wall, and that they keep away from it. */
const SHORT = 2.65;
const ASIDE = 0.9;
/** How far they turn towards it, in radians. A tall screen only has room for the door itself. */
const TURN = 0.6;
const TALL_TURN = 0.78;
const TALL_CROP = 0.76;
/** Share of the picture by which it slides down there, to make room for the sign. */
const LOWERED = 0.035;

/** Pixels of scrolling for a metre of hallway. */
const METRE = 380;

/** Metres from the entrance to the last line of the drawing, and seconds that it takes. */
const DEPTH = 17;
const DRAWING = 2.4;
/** Metres behind the pen at which the brush follows, and how much paint it leaves on a door. */
const BRUSH = 2.2;
const PAINTED = 0.85;

/** Falls shut faster and faster, and springs back a little from the frame. */
const slam = (t: number) =>
  t < 0.8 ? (t / 0.8) ** 2.1 : 1 - 0.045 * Math.sin(((t - 0.8) / 0.2) * Math.PI);
const overshoot = (t: number) => easeOutBack(t, 0.5);

/** Seconds until the light is out everywhere, and metres from a switch to the farthest corner. */
const DIMMING = 1.1;
const FAR = 17;

/** What the bug is full of. */
const GOO = new Color("#8fc93a");

interface Stop {
  /** Rail position, and metres along the hallway. */
  at: number;
  z: number;
  /** Where between the walls, and which way they turn there: 1 is left. */
  x: number;
  turn: number;
}

const eye = new Vector3();
const look = new Vector3();

/** How far something can go before it leaves the span between two walls. */
const reachOf = (from: number, step: number, low: number, high: number) =>
  step === 0 ? Number.POSITIVE_INFINITY : ((step > 0 ? high : low) - from) / step;

export const createHallway: SpaceFactory = async (context) => {
  const { reducedMotion, touch, tweens } = context;
  const light = new SpaceLight(DAYLIGHT);
  const sills = DOORS.map(() => new Vector3());
  const ink = createHallwayInk(
    sills,
    DOORS.map((door) => new Color(door.light)),
  );
  const [hall, front, insect] = await Promise.all([
    loadModelSet({ light, ...SETS.hallway, ...ink.surface(0.3) }),
    loadFrontDoor({ light, ...ink.surface(0.5) }),
    loadModelSet({ light, ...SETS.bug, ...ink.surface(0) }),
  ]);
  const scene = new Scene();
  const sky = createSky(light, { colors: [PAPER, PAPER, PAPER, PAPER] });
  scene.add(sky.mesh, hall.root);

  const { atlas } = front;
  const joinery = {
    leaf: createInkMaterial({ light, atlas, ...ink.surface(1) }),
    brass: createInkMaterial({ light, ...ink.surface(0) }),
  };

  const doors = DOORS.map(({ id, light: shine, paint, mirrored }, index) => {
    const isLast = index === LAST;
    const root = isLast ? front.root : front.root.clone();
    const part = (name: string) => root.getObjectByName(name) as Mesh;
    const { position, quaternion, matrixWorld } = hall.part(`door_${id}`);
    root.position.copy(position);
    root.quaternion.copy(quaternion);
    if (mirrored) root.scale.x = -1;
    scene.add(root);
    root.updateMatrixWorld(true);
    sills[index]?.copy(position);

    const leaf = part("leaf");
    leaf.material = joinery.leaf;
    const plate = hall.part(`plate_${id}`) as Mesh;
    plate.material = joinery.brass;
    leaf.attach(plate);
    for (const name of [...ONLY_IN_FRONT, ...(isLast ? [] : ONLY_AT_THE_END)]) {
      part(name).removeFromParent();
    }
    const area = createHitArea(scene, [DOORWAY.width + 0.6, DOORWAY.height + 0.6, 0.5]);
    area.geometry.translate(0, DOORWAY.height / 2 + 0.15, 0.1);
    area.position.copy(position);
    area.quaternion.copy(quaternion);
    const board = isLast ? undefined : hall.part(`sign_${id}`);
    return {
      id,
      root,
      leaf,
      targets: [area, ...(board ? [createHitArea(board, [1.4, 0.5, 0.3], [0, -0.22, 0])] : [])],
      sign: board && { board, angle: 0, speed: 0 },
      color: new Color(paint),
      at: position,
      facing: new Vector3(0, 0, 1).applyQuaternion(quaternion),
      leak: createLeak(light, root, new Color(shine)),
      portal: new Portal({ key: id, to: id, frame: matrixWorld, ...DOORWAY, at: 0 }),
      /** 0..1 while someone travels, and a crack for whoever points at it. */
      swung: 0,
      ajar: 0,
      hovered: false,
    };
  });
  type Hung = (typeof doors)[number];
  const last = doors[LAST] as Hung;
  const cat = createCat(front, context, FRONT_CAT);
  const paint = createPaint(ink, doors);
  const pictures = createPictures(hall, scene, light, ink, context);
  const bug = createBug(insect, context, (at) => paint.splat(at, GOO));

  const way = new Portal({
    key: "front",
    to: "threshold",
    frame: new Matrix4().makeTranslation(0, 0, BEHIND),
    ...DOORWAY,
    at: 0,
  });

  const switches = [
    { lever: hall.part("switch_0"), wall: hall.part("door_port") },
    { lever: hall.part("switch_1"), wall: hall.part("door_street") },
  ].map(({ lever, wall }) => ({
    lever,
    hinge: new Vector3(1, 0, 0).applyQuaternion(wall.quaternion),
  }));
  let dark = false;
  /** 0..1: how far the light has gone out, from the switch outwards. */
  let dimmed = 0;
  let flipped = -0.5;

  const corner = hall.part("corner").position;
  const brush = new Vector3();

  /** Where a ray meets the floor, the ceiling or a wall. */
  function meet({ origin, direction }: Ray) {
    const reach = Math.min(
      reachOf(origin.x, direction.x, -corner.x, corner.x),
      reachOf(origin.y, direction.y, 0, corner.y),
      reachOf(origin.z, direction.z, corner.z, Number.POSITIVE_INFINITY),
    );
    return brush.copy(origin).addScaledVector(direction, reach);
  }

  const end = last.at.z + BEFORE;
  const stops: Stop[] = [
    { at: 0, z: 0, x: 0, turn: 0 },
    ...doors.slice(0, LAST).map(({ at }) => {
      const side = -Math.sign(at.x);
      const z = at.z + SHORT;
      return { at: z / end, z, x: side * ASIDE, turn: side };
    }),
    { at: 1, z: end, x: 0, turn: 0 },
  ];
  const views = stops.map(({ at }) => at);
  /** From here on the wall at the end is what visitors look at. */
  const arriving = lerp(views[LAST] as number, 1, 0.6);
  doors.forEach(({ portal }, index) => {
    portal.at = views[index + 1] as number;
  });

  /** Along the hallway, turning to every door. */
  function stand(progress: number, out: Pose, { width, height }: Frame) {
    const next = Math.max(
      1,
      stops.findIndex(({ at }) => at >= progress),
    );
    const [from, to] = [stops[next - 1], stops[next]] as [Stop, Stop];
    const amount = clamp((progress - from.at) / (to.at - from.at));
    const eased = smooth(amount);
    const turn = lerp(from.turn, to.turn, eased);
    const tall = 1 - smooth(width / height, 0.8, 1.6);
    const angle = turn * lerp(TURN, TALL_TURN, tall);
    const high = next === LAST + 1 ? lerp(EYE, last.at.y + EYE_BEFORE, eased) : EYE;
    eye.set(lerp(from.x, to.x, eased), high, lerp(from.z, to.z, amount));
    aimPose(out, eye, look.set(-Math.sin(angle), 0, -Math.cos(angle)).add(eye), LENS);
    out.crop = lerp(CROP, TALL_CROP, Math.abs(turn));
    out.shift.set(0, -LOWERED * Math.abs(turn) * (1 - tall));
  }

  const pose = createPose();
  const grounds = createGrounds(corner, doors.slice(0, LAST));
  scene.add(grounds.floor.plane, grounds.wall.plane);
  scene.updateMatrixWorld(true);

  /** 0..1: how much of the hallway has been drawn. */
  let drawn = reducedMotion ? 1 : 0;
  let at = 0;

  function open(door: Hung, time: number) {
    const amount = Math.max(door.swung, door.ajar * (1 + Math.sin(time * 0.9) * 0.12));
    door.leaf.rotation.y = -SWING * amount;
    door.portal.open = amount > 0.004 ? amount : 0;
    door.leak.open.value = smooth(amount, 0, 0.3);
    return Math.min(1, amount * 1.6);
  }

  /** Boards swing in the draught of whoever runs past, and when they are touched. */
  function swingSign({ sign, hovered }: Hung, draught: number, dt: number) {
    if (!sign) return;
    const pull = draught * 9 + (hovered ? 2.4 : 0);
    sign.speed += (pull - sign.angle * 34 - sign.speed * 2.2) * dt;
    sign.angle += sign.speed * dt;
    sign.board.rotation.x = sign.angle;
  }

  const hotspots: Hotspot[] = [
    ...doors.flatMap((door) =>
      door.targets.map(
        (object): Hotspot => ({
          object,
          cursor: "door",
          onClick: () => context.travel(door.id, door.portal),
          onHover: (hovered) => {
            door.hovered = hovered;
          },
        }),
      ),
    ),
    cat.hotspot,
    bug.hotspot,
    ...switches.map(
      ({ lever: { position } }, index): Hotspot => ({
        object: createHitArea(hall.root, [0.34, 0.42, 0.34], position.toArray()),
        cursor: "press",
        ...(index === 0 && { label: "Light switch" }),
        onClick: () => {
          dark = !dark;
          ink.dark.set(position.x, position.y, position.z, ink.dark.w);
          if (dark) context.find("dark");
        },
      }),
    ),
  ];

  return {
    id: "hallway",
    scene,
    light,
    portals: [way, ...doors.map(({ portal }) => portal)],
    hotspots,
    scrollLength: METRE * -end,
    views,
    pose: stand,
    update(frame: Frame) {
      const { dt, presence, progress, ray, time, velocity } = frame;
      at = progress;
      if (drawn < 1) drawn = Math.min(presence > 0 ? 1 : 0.35, drawn + dt / DRAWING);
      ink.drawn.value = lerp(-2, DEPTH, drawn);

      doors.forEach((door, index) => {
        const wanted = door.hovered && context.isReady(door.id) ? 0.2 : 0;
        door.ajar = damp(door.ajar, wanted, 5, dt);
        ink.ajar[index] = open(door, time);
        const calm = ink.drawn.value > BRUSH - door.at.z ? PAINTED : 0;
        const amount = door.hovered || door.swung > 0 ? 1 : calm;
        paint.want(index, amount, door.hovered ? ray : undefined);
        swingSign(door, reducedMotion ? 0 : velocity, dt);
      });
      if (presence === 1 && !touch && !doors.some(({ hovered }) => hovered)) paint.drip(meet(ray));
      paint.update(dt);
      pictures.update();
      if (presence === 1) {
        stand(progress, pose, frame);
        grounds.see(pose, frame.width / frame.height);
        const closer = progress < arriving ? grounds.floor : grounds.wall;
        bug.update(dt, dark || drawn < 1 ? null : closer, meet(ray));
      }

      dimmed = clamp(dimmed + (dark ? dt : -dt) / DIMMING);
      flipped = damp(flipped, dark ? 0.5 : -0.5, 18, dt);
      for (const { lever, hinge } of switches) lever.quaternion.setFromAxisAngle(hinge, flipped);
      ink.dark.w = dimmed > 0 ? dimmed ** 2 * FAR : -9;
      cat.update(frame);
    },
    swing(portal, wide) {
      const door = doors.find((candidate) => candidate.portal === portal);
      if (!door) return undefined;
      const from = Math.max(door.swung, door.ajar);
      return tweens.run(
        (t) => {
          door.swung = lerp(from, wide ? 1 : 0, t);
        },
        wide ? { duration: 1.15, ease: overshoot } : { duration: 1.2, ease: slam },
      );
    },
    onEnter() {
      // Through the front door, so whoever has squashed it once before has come round.
      if (at === 0) bug.reset();
    },
    dispose() {
      for (const material of Object.values(joinery)) material.dispose();
      for (const { leak } of doors) leak.dispose();
      sky.material.dispose();
      sky.mesh.geometry.dispose();
      pictures.dispose();
      hall.dispose();
      front.dispose();
      insect.dispose();
    },
  };
};
