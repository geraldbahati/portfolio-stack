import { Mesh, type Object3D, PlaneGeometry, Vector3 } from "three";

import type { ModelSet } from "../engine/assets";
import { createHitArea } from "../engine/hit-area";
import { createInkMaterial, createOverlayMaterial, type SpaceLight } from "../engine/ink-material";
import { damp, easeInOut, smooth, TAU } from "../engine/math";
import type { Frame, Hotspot, SpaceContext } from "../engine/types";

/** The conveyor belt: metres between two parcels, how fast they go, and where they come and go. */
const SPACING = 1.42;
const SPEED = 0.52;
const HATCH = 2.75;
/** Where the robot stamps them, seen from the middle of the container and from its own foot. */
const STAMP = -0.28;
const REACH = { across: 0.44, forward: 0.9 };
/** Lengths of the robot's upper and lower arm, and of its hand. */
const UPPER = 0.76;
const LOWER = 0.66;
const HAND = 0.24;
/** Height of its shoulder above a parcel. */
const SHOULDER = -0.34;

/** Seconds that the old computer stays off, and that it is happy afterwards. */
const OFF = 0.9;
const HAPPY = 6;

const point = new Vector3();

/** Angles of an arm with two parts that reaches a point, `out` metres away and `up` metres above. */
function reachFor(out: number, up: number) {
  const far = Math.min(Math.hypot(out, up), UPPER + LOWER - 0.01);
  const lift = Math.atan2(up, out);
  const inner = Math.acos((UPPER ** 2 + far ** 2 - LOWER ** 2) / (2 * UPPER * far));
  const elbow = Math.acos((UPPER ** 2 + LOWER ** 2 - far ** 2) / (2 * UPPER * LOWER));
  return { shoulder: Math.PI / 2 - lift - inner, elbow: Math.PI - elbow };
}

/**
 * Everything that moves in the containers. In each of them one thing answers when it is touched.
 * `open` says how far each container is open, the newest first.
 */
export function createScenes(
  set: ModelSet,
  light: SpaceLight,
  { burst, reducedMotion, tweens }: SpaceContext,
  open: readonly number[],
) {
  const { part, root } = set;
  const newest = part("newest");

  // The bank, which moves with its container.
  const [vault, wheel, mug, cash] = ["vault_door", "vault_wheel", "mug", "cash"].map(part) as [
    Object3D,
    Object3D,
    Object3D,
    Object3D,
  ];
  vault.attach(wheel);
  newest.attach(vault);
  newest.attach(mug);
  newest.attach(cash);
  vault.rotation.set(0, 0, 0);
  const paid = cash.position.clone();
  const hot = { value: 0.45 };
  const steam = new Mesh(
    new PlaneGeometry(0.62, 0.86).translate(0, 0.43, 0),
    createOverlayMaterial({
      light,
      uniforms: { uHot: hot },
      head: "uniform float uHot;",
      fragment: /* glsl */ `
        float rise = vUv.y / uHot;
        float wisps = 0.0;
        for (int i = 0; i < 2; i++) {
          float side = float(i) * 2.0 - 1.0;
          float bend = sin(vUv.y * 13.0 - uTime * 2.4 + float(i) * 2.1) * 0.085 * smoothstep(0.0, 0.3, vUv.y);
          float thin = 0.036 * (1.0 - rise * 0.75);
          wisps = max(wisps, smoothstep(thin, thin * 0.55, abs(vUv.x - 0.5 - side * 0.12 - bend)));
        }
        alpha = wisps * step(rise, 1.0) * smoothstep(0.02, 0.08, vUv.y) * 0.9;
        color = vec3(1.0, 0.985, 0.94);
      `,
    }),
  );
  steam.position.set(0, 0.29, 0.02);
  mug.add(steam);

  // The conveyor belt and its robot.
  const parcel = part("parcel");
  const stamp = part("stamp");
  parcel.attach(stamp);
  const belt = parcel.position.clone();
  const along = new Vector3(1, 0, 0).applyQuaternion(parcel.quaternion);
  const count = Math.ceil((HATCH * 2) / SPACING);
  const parcels = Array.from({ length: count }, (_, index) => {
    const twin = index === 0 ? parcel : parcel.clone();
    root.add(twin);
    return { twin, mark: twin.getObjectByName("stamp") as Object3D };
  });
  const [base, arm, reach, hand] = ["robot_base", "robot_arm", "robot_reach", "robot_hand"].map(
    part,
  ) as [Object3D, Object3D, Object3D, Object3D];
  reach.attach(hand);
  arm.attach(reach);
  base.attach(arm);
  const facing = base.rotation.y;
  let spin = 0;
  const leds = part("glow_leds") as Mesh;
  const blinking = createInkMaterial({
    light,
    unlit: 1,
    glow: 0.8,
    surface: /* glsl */ `
      float beat = floor(uTime * 3.4 + vPart * 40.0);
      float lit = step(0.32, hash(vec2(floor(vPart * 255.0), beat)));
      albedo *= mix(0.3, 1.0, lit);
      glow *= lit;
    `,
  });
  leds.material = blinking;

  // The shop that is not finished.
  const version = part("version");
  const duck = part("duck");
  const pond = duck.position.y;
  let squeak = 0;

  // The help desk.
  const [blue, sad, happy, jam] = ["glow_blue", "glow_sad", "glow_happy", "glow_jam"].map(part) as [
    Object3D,
    Object3D,
    Object3D,
    Object3D,
  ];
  const waves = [0, 1, 2].map((index) => part(`wifi_${index}`));
  let restarted = Number.NEGATIVE_INFINITY;

  // The university.
  const cap = part("cap");
  const heart = part("glow_heart");
  const shelf = cap.position.y;
  let thrown = 0;

  let clock = 0;
  const shout = (word: string, from: Object3D, above: number) => {
    burst(word, from.getWorldPosition(point).setY(point.y + above));
  };
  /** Something to touch in one of the containers, as long as that one is open. */
  const toy = (
    container: number,
    object: Object3D,
    size: readonly [number, number, number],
    middle: readonly [number, number, number],
    label: string,
    onClick: () => void,
  ): Hotspot => ({
    object: createHitArea(object, size, middle),
    cursor: "press",
    label,
    enabled: () => (open[container] ?? 0) > 0.9,
    onClick,
  });

  const hotspots = [
    toy(0, mug, [0.55, 0.6, 0.5], [0, 0.2, 0], "Drink some Java", () => {
      shout("JAVA!", mug, 0.5);
      void tweens.run(
        (t) => {
          hot.value = 0.45 + Math.sin(t * Math.PI) * 0.55;
          mug.rotation.z = Math.sin(t * Math.PI * 6) * 0.16 * (1 - t);
        },
        { duration: 1.5 },
      );
    }),
    toy(1, base, [0.9, 1.9, 0.9], [0.1, 1, 0], "Say hello to the robot", () => {
      shout("200 OK!", base, 1.9);
      void tweens.run(
        (t) => {
          spin = easeInOut(t) * TAU;
        },
        { duration: 1.3 },
      );
    }),
    toy(2, duck, [0.6, 0.6, 0.6], [0, 0.2, 0], "Explain the bug to the duck", () => {
      shout("QUACK!", duck, 0.5);
      void tweens.run(
        (t) => {
          squeak = Math.abs(Math.sin(t * Math.PI * 3)) * (1 - t);
        },
        { duration: 0.9 },
      );
    }),
    toy(3, blue, [1, 0.9, 0.4], [0, 0, 0], "Turn it off and on again", () => {
      if (clock - restarted < OFF + HAPPY) return;
      restarted = clock;
      void tweens.run(() => undefined, { duration: OFF }).then(() => shout("IT WORKS!", blue, 0.4));
    }),
    toy(4, cap, [1, 0.6, 1], [0, 0.1, 0], "Throw the hat", () => {
      shout("A++!", cap, 0.7);
      void tweens.run(
        (t) => {
          thrown = t;
        },
        { duration: 1.1 },
      );
    }),
  ];

  function work(time: number) {
    for (const [index, { twin, mark }] of parcels.entries()) {
      const way = (time * SPEED + index * SPACING) % (count * SPACING);
      const x = way - HATCH;
      twin.position.copy(belt).addScaledVector(along, x);
      twin.visible = x < HATCH;
      mark.visible = x > STAMP;
    }
    // The hand comes down whenever a parcel is below it.
    const since = (((time * SPEED - HATCH - STAMP) % SPACING) + SPACING) % SPACING;
    const near = Math.min(since, SPACING - since) / SPACING;
    const press = smooth(1 - near / 0.17);
    const out = Math.hypot(REACH.across, REACH.forward);
    const yaw = Math.atan2(REACH.forward, REACH.across) * -1;
    const lift = SHOULDER + HAND + 0.42 * (1 - press) + 0.36;
    const { shoulder, elbow } = reachFor(out * (0.86 + 0.14 * press), lift);
    base.rotation.y = facing + yaw + spin + Math.sin(time * SPEED * 2) * 0.12 * (1 - press);
    arm.rotation.z = -shoulder;
    reach.rotation.z = -elbow;
    hand.rotation.z = shoulder + elbow - Math.PI;
  }

  return {
    hotspots,
    update({ dt, time }: Frame) {
      clock += dt;
      const calm = reducedMotion ? 0 : 1;
      const [bank = 0] = open;
      const unlocked = smooth(bank, 0.62, 1);
      wheel.rotation.z = -unlocked * 5;
      vault.rotation.y = damp(vault.rotation.y, -1.75 * smooth(bank, 0.8, 1), 3.4, dt);
      const pays = smooth(Math.sin(time * 0.7), 0.1, 0.6) * calm;
      cash.position.copy(paid);
      cash.position.z -= 0.16 * (1 - pays);

      work(reducedMotion ? 1.7 : time);

      version.rotation.z = Math.sin(time * 1.1) * 0.07 * calm;
      duck.scale.set(1 + squeak * 0.12, 1 - squeak * 0.2, 1 + squeak * 0.12);
      duck.position.y = pond + squeak * 0.16;

      const since = clock - restarted;
      const awake = since > OFF;
      const well = awake && since < OFF + HAPPY;
      blue.visible = awake;
      sad.visible = awake && !well;
      happy.visible = well;
      jam.visible = Math.sin(time * 5) > -0.3 || reducedMotion;
      const searching = reducedMotion ? 3 : (time * 2.2) % 4;
      for (const [index, wave] of waves.entries()) wave.visible = searching > index;

      cap.position.y = shelf + Math.sin(thrown * Math.PI) * 0.75;
      cap.rotation.x = thrown * TAU;
      heart.scale.setScalar(1 + calm * 0.14 * Math.max(0, Math.sin(time * 6)) ** 6);
    },
    dispose() {
      steam.geometry.dispose();
      steam.material.dispose();
      blinking.dispose();
    },
  };
}
