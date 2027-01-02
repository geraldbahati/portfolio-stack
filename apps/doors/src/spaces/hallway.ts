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
  light: string;
  paint: string;
  /** Hinged on the other side, so it does not open towards the visitor. */
  mirrored?: boolean;
}

/** In walking order. The last one is at the end of the hallway. */
const DOORS: readonly Door[] = [
  { id: "cinema", light: "#7fdcff", paint: "#37a9d3", mirrored: true },
  { id: "port", light: "#ffa552", paint: "#ff8f35" },
  { id: "street", light: "#ff9dbd", paint: "#ff6d9f" },
];
const LAST = DOORS.length - 1;
// Parts that no door in the hallway has, and those that side doors do not have either.
const ONLY_IN_FRONT = ["ground", "plate"];
const ONLY_AT_THE_END = [
  ...["steps", "number"],
  ...["cat_body", "cat_head", "cat_tail", "glow_cat_eyes", "glow_cat_pupils"],
];

// Eye height at the entrance, and distance to the front door behind it, in metres.
const EYE = 1.6;
const BEHIND = 1;
const LENS = 60;
const CROP = 0.6;
// Distance and eye height in front of the door at the end, in metres.
const END_DISTANCE = 4.11;
const END_EYE = 1.45;
// Distance in front of a side door, and offset to the opposite side, in metres.
const SIDE_DISTANCE = 2.65;
const SIDE_OFFSET = 0.9;
// Turn towards a side door in rad. Tall screens only have room for the door itself.
const TURN = 0.6;
const TALL_TURN = 0.78;
const TALL_CROP = 0.76;
const LOWERED = 0.035; // lens shift in front of a side door, to make room for its sign

const PX_PER_METRE = 380;

// The hallway is drawn from the entrance to DEPTH metres in DRAWING seconds.
const DEPTH = 17;
const DRAWING = 2.4;
// The paint follows the lines at this distance (m) and covers this much of a door (0..1).
const BRUSH = 2.2;
const PAINTED = 0.85;

/** Easing of a door that falls shut and bounces off the frame once. */
const slam = (t: number) =>
  t < 0.8 ? (t / 0.8) ** 2.1 : 1 - 0.045 * Math.sin(((t - 0.8) / 0.2) * Math.PI);
const overshoot = (t: number) => easeOutBack(t, 0.5);

// Darkness spreads from the switch in this time (s) up to this distance (m).
const DIMMING = 1.1;
const FAR = 17;

const GOO = new Color("#8fc93a");

interface Stop {
  /** Rail position, and metres along the hallway. */
  at: number;
  z: number;
  /** Offset from the middle, and direction of the turn: 1 is left. */
  x: number;
  turn: number;
}

const eye = new Vector3();
const look = new Vector3();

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
      /** How far it is open while somebody walks through, and while it is hovered, 0..1. */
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
  /** How far the light has gone out, 0..1. */
  let dimmed = 0;
  let flipped = -0.5;

  const corner = hall.part("corner").position;
  const brush = new Vector3();

  function meet({ origin, direction }: Ray) {
    const reach = Math.min(
      reachOf(origin.x, direction.x, -corner.x, corner.x),
      reachOf(origin.y, direction.y, 0, corner.y),
      reachOf(origin.z, direction.z, corner.z, Number.POSITIVE_INFINITY),
    );
    return brush.copy(origin).addScaledVector(direction, reach);
  }

  const end = last.at.z + END_DISTANCE;
  const stops: Stop[] = [
    { at: 0, z: 0, x: 0, turn: 0 },
    ...doors.slice(0, LAST).map(({ at }) => {
      const side = -Math.sign(at.x);
      const z = at.z + SIDE_DISTANCE;
      return { at: z / end, z, x: side * SIDE_OFFSET, turn: side };
    }),
    { at: 1, z: end, x: 0, turn: 0 },
  ];
  const views = stops.map(({ at }) => at);
  /** Rail position from which the visitor faces the end wall. */
  const arriving = lerp(views[LAST] as number, 1, 0.6);
  doors.forEach(({ portal }, index) => {
    portal.at = views[index + 1] as number;
  });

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
    const high = next === LAST + 1 ? lerp(EYE, last.at.y + END_EYE, eased) : EYE;
    eye.set(lerp(from.x, to.x, eased), high, lerp(from.z, to.z, amount));
    aimPose(out, eye, look.set(-Math.sin(angle), 0, -Math.cos(angle)).add(eye), LENS);
    out.crop = lerp(CROP, TALL_CROP, Math.abs(turn));
    out.shift.set(0, -LOWERED * Math.abs(turn) * (1 - tall));
  }

  const pose = createPose();
  const grounds = createGrounds(corner, doors.slice(0, LAST));
  scene.add(grounds.floor.plane, grounds.wall.plane);
  scene.updateMatrixWorld(true);

  /** Share of the hallway that has been drawn. */
  let drawn = reducedMotion ? 1 : 0;
  let at = 0;

  function open(door: Hung, time: number) {
    const amount = Math.max(door.swung, door.ajar * (1 + Math.sin(time * 0.9) * 0.12));
    door.leaf.rotation.y = -SWING * amount;
    door.portal.open = amount > 0.004 ? amount : 0;
    door.leak.open.value = smooth(amount, 0, 0.3);
    return Math.min(1, amount * 1.6);
  }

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
    scrollLength: PX_PER_METRE * -end,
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
      // Coming in through the front door brings the bug back.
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
