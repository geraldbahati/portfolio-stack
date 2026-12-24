import { Group, type Mesh, type Object3D, type ShaderMaterial, Vector3 } from "three";

import { BEAT } from "../audio/score";
import type { ModelSet } from "../engine/assets";
import { createInkMaterial, type SpaceLight } from "../engine/ink-material";
import { clamp, damp, lerp, smooth, TAU } from "../engine/math";

/** Radius of a wheel, and metres from the bumper to the axles, as in blender/nganya.py. */
const WHEEL = 0.47;
const FRONT = 1.55;
const REAR = 6.6;
const ROAD = -0.14;

/** Metres per second squared, the seconds spent on the brakes, and those at full speed before. */
const BRAKES = 14;
const BRAKING = 1.75;
const RACING = 1.2;
const SPEED = BRAKES * BRAKING;
/** Seconds before it stands in which the tail swings round, and those that everybody gets to look. */
const SLIDE = 1.5;
const LOOK = 0.7;
/** Where its lane is, and how many metres before the stop it leaves it. */
const LANE = 2.9;
const SWERVE = 30;

/** Metres per second squared with which it pulls away, and per second at most when it is late. */
const PULL = 5.5;
const RUSH = 26;
/** Metres of its way out that are worked out, and from one place on it to the next. */
const OUT = 40;
const STEP = 0.1;
/** Radians that the front wheels can turn, and the share of a slide in which they are left. */
const LOCK = 0.62;
const PARKED = 0.38;

/** Where it stops: the middle of its bumper on the ground, and how far it has turned. */
export interface Stand {
  x: number;
  z: number;
  yaw: number;
}

/**
 * What makes the lamps of a group blink. `here` is a place on the bus. Like on the real ones, they
 * keep the beat of the music.
 */
const PATTERNS: Record<string, string> = {
  bullets: "step(0.5, fract(here.x * 0.9 + here.y * 1.7 + here.z * 0.45 - uBeat))",
  bars: "mix(0.35, 1.0, step(0.5, fract(here.x * 0.42 - here.z * 0.2 - uBeat * 0.5)))",
  amber: "mix(0.35, 1.0, step(fract(uBeat), 0.5))",
  spots: "uPulse",
  eyes: "1.0",
  neon: "uPulse",
};

/** A body on springs, which takes a while to come to rest. */
function createSpring(stiffness: number, friction: number) {
  let value = 0;
  let speed = 0;
  return (target: number, dt: number) => {
    speed += ((target - value) * stiffness - speed * friction) * dt;
    value += speed * dt;
    return value;
  };
}

/** Metres still to go when it stands in so many seconds. */
function wayLeft(seconds: number) {
  if (seconds < BRAKING) return 0.5 * BRAKES * Math.max(0, seconds) ** 2;
  return 0.5 * BRAKES * BRAKING ** 2 + SPEED * (seconds - BRAKING);
}

/** Into the road that crosses the street, as its front wheels lead it. */
function wayOut({ x, yaw, z }: Stand) {
  const way = [{ x, z, yaw, steer: clamp(-yaw * PARKED, -LOCK, LOCK) }];
  for (let gone = STEP; gone < OUT; gone += STEP) {
    const from = way[way.length - 1] as (typeof way)[number];
    const wanted = clamp((-Math.PI / 2 - from.yaw) * 2, -LOCK, LOCK);
    const steer = damp(from.steer, wanted, 7, STEP / Math.sqrt(2 * PULL * gone));
    const turned = from.yaw + (STEP * Math.tan(steer)) / (REAR - FRONT);
    // The rear axle only ever moves straight ahead.
    way.push({
      x: from.x - Math.sin(from.yaw) * REAR + Math.sin(turned) * (REAR + STEP),
      z: from.z - Math.cos(from.yaw) * REAR + Math.cos(turned) * (REAR + STEP),
      yaw: turned,
      steer,
    });
  }
  return way;
}

/**
 * The bus. It races down the street, breaks into a slide and stops across it. Every wheel turns as
 * far as the ground passes under it, and the ones in front steer.
 */
export function createNganya(set: ModelSet, light: SpaceLight, still: boolean) {
  const { part } = set;
  const body = part("nganya") as Mesh;
  const bus = new Group();
  /** Everything that rests on the springs. */
  const cabin = new Group();
  bus.position.copy(body.position);
  cabin.position.set(0, WHEEL, -(FRONT + REAR) / 2);
  bus.add(cabin);
  set.root.add(bus);
  bus.updateMatrixWorld(true);
  cabin.attach(body);
  const paint = createInkMaterial({ light, atlas: set.atlas, unlit: 0.46 });
  body.material = paint;

  const power = { value: 1 };
  const beat = { value: 0 };
  /** How bright they are when nothing but the beat decides. Without music they are steady. */
  const pulse = { value: 1 };
  let dancing = 0;
  const lamps = Object.entries(PATTERNS).map(([name, pattern]): ShaderMaterial => {
    const lamp = part(`glow_${name}`) as Mesh;
    const material = createInkMaterial({
      light,
      unlit: 1,
      uniforms: { uPower: power, uBeat: beat, uPulse: pulse },
      varyings: ["vec3 vHere"],
      head: "uniform float uPower; uniform float uBeat; uniform float uPulse;",
      local: "vHere = position;",
      surface: /* glsl */ `
        vec3 here = vHere;
        float on = ${still ? "1.0" : pattern} * uPower;
        albedo *= mix(0.4, 1.0, on);
        glow = ${name === "neon" ? "0.75" : "0.55"} * on;
      `,
    });
    lamp.material = material;
    cabin.attach(lamp);
    return material;
  });

  const wheels = ["near_0", "near_1", "far_0", "far_1"].map((name) => {
    const wheel = part(`wheel_${name}`) as Mesh;
    wheel.material = paint;
    bus.attach(wheel);
    wheel.rotation.order = "YXZ";
    return { wheel, steers: name.endsWith("0"), x: Number.NaN, z: Number.NaN };
  });

  let stand: Stand = { x: 0, z: 0, yaw: 0 };
  /** Where it is, and where it is heading. */
  const place = { x: 0, z: 0, yaw: 0, steer: 0, speed: 0 };
  /** For whatever it throws light or a shadow on: where it is on the ground, and its turn. */
  const ground = { value: new Vector3() };
  let clock = 0;
  let sliding = 0;
  let creep = 0;
  /** Metres that it has driven off again. */
  let gone = 0;
  let out: ReturnType<typeof wayOut> = [];
  const springs = {
    dive: createSpring(90, 5.5),
    lean: createSpring(70, 5),
    sink: createSpring(120, 9),
  };

  function arriveBy(seconds: number) {
    const left = Math.max(0, seconds);
    const way = wayLeft(left);
    const late = clamp(left / SLIDE);
    const turned = lerp(smooth(1 - late), 1 - late ** 2, 0.6);
    place.yaw = stand.yaw * turned;
    place.x = lerp(stand.x, LANE, smooth(way, 1, SWERVE)) - Math.sin(place.yaw) * creep;
    place.z = stand.z - way - Math.cos(place.yaw) * creep;
    place.speed = Math.min(SPEED, BRAKES * left);
    place.steer = clamp(-place.yaw * lerp(PARKED, 1, smooth(place.speed, 0, 5)), -LOCK, LOCK);
    sliding = smooth(place.speed, 0.5, 6) * smooth(turned, 0.02, 0.25);
  }

  /** Takes it up to so many metres away, or back again. */
  function driveOff(metres: number, dt: number) {
    const step = clamp(metres - gone, -RUSH * dt, RUSH * dt);
    gone += step;
    const index = Math.min(gone / STEP, out.length - 2);
    const [from, to] = [out[Math.floor(index)], out[Math.floor(index) + 1]];
    if (!from || !to) return;
    const share = index % 1;
    const beyond = gone - index * STEP;
    place.yaw = lerp(from.yaw, to.yaw, share);
    place.x = lerp(from.x, to.x, share) + Math.sin(place.yaw) * beyond;
    place.z = lerp(from.z, to.z, share) + Math.cos(place.yaw) * beyond;
    place.steer = lerp(from.steer, to.steer, share);
    place.speed = damp(place.speed, step / Math.max(dt, 1e-3), 10, dt);
    sliding = 0;
  }

  /** Keeps time, and falls in with the music when there is some. */
  function dance(heard: number | null, dt: number) {
    beat.value += dt / BEAT;
    const late = heard === null ? 0 : heard - beat.value;
    beat.value += (late - Math.round(late)) * (1 - Math.exp(-6 * dt));
    dancing = damp(dancing, heard === null ? 0 : 1, 3, dt);
    pulse.value = 1 - dancing * 0.55 * (1 - Math.exp(-3.5 * (beat.value % 1)));
  }

  /** Turns the wheels by what they have rolled since the last picture. */
  function roll() {
    const [sin, cos] = [Math.sin(place.yaw), Math.cos(place.yaw)];
    for (const state of wheels) {
      const { steers, wheel } = state;
      const { x: across, z: along } = wheel.position;
      const x = place.x + cos * across + sin * along;
      const z = place.z - sin * across + cos * along;
      const heading = place.yaw + (steers ? place.steer : 0);
      const rolled = (x - state.x) * Math.sin(heading) + (z - state.z) * Math.cos(heading);
      if (Math.abs(rolled) < WHEEL * 4)
        wheel.rotation.x = (wheel.rotation.x + rolled / WHEEL) % TAU;
      wheel.rotation.y = steers ? place.steer : 0;
      Object.assign(state, { x, z });
    }
  }

  return {
    bus,
    cabin,
    ground,
    /** 1 while its lamps are on. */
    power,
    pulse,
    /** The ones that smoke in a slide. */
    tyres: wheels.map(({ wheel }): Object3D => wheel),
    /** 0..1 while the tyres scream. */
    get sliding() {
      return sliding;
    },
    /** Whether it stands where it can be read, and whether it has done so for a moment. */
    get stands() {
      return gone === 0 && (still || clock > RACING + BRAKING - 0.3);
    },
    get seen() {
      return still || clock > RACING + BRAKING + LOOK;
    },
    get gone() {
      return gone;
    },
    /** Metres that it has rolled back from its stop. */
    set creep(metres: number) {
      creep = metres;
    },
    park(at: Stand) {
      if (stand !== at) out = wayOut(at);
      stand = at;
    },
    /** Sends it back to the far end of the street. */
    wait() {
      clock = 0;
      gone = 0;
    },
    dance,
    /** Lets it come, and then drive off so many metres. */
    update(comes: boolean, away: number, { dt, time }: { dt: number; time: number }, sunk: number) {
      if (comes) clock += dt;
      const before = place.speed;
      const yaw = place.yaw;
      if (!still && (away > 0 || gone > 0)) driveOff(away, dt);
      else arriveBy(still ? 0 : RACING + BRAKING - clock);
      roll();
      bus.position.set(place.x, ROAD, place.z);
      bus.rotation.y = place.yaw;
      ground.value.set(place.x, place.z, place.yaw);

      const step = Math.max(dt, 1e-3);
      const slowed = still ? 0 : clamp((before - place.speed) / step / BRAKES, -1, 1);
      const swung = gone === 0 ? 0 : ((place.yaw - yaw) / step) * place.speed;
      const drift = Math.sin(place.yaw) * slowed;
      cabin.rotation.x = springs.dive(slowed * Math.cos(place.yaw) * 0.04, step);
      cabin.rotation.z = springs.lean(gone > 0 ? swung * 0.012 : drift * 0.075, step);
      const rough = Math.sin(time * 31) * 0.01 * (place.speed / SPEED);
      const idle = Math.sin(time * 27) * 0.0022 * power.value;
      cabin.position.y = WHEEL - springs.sink(sunk * 0.09, step) + (still ? 0 : rough + idle);
    },
    dispose() {
      for (const material of [paint, ...lamps]) material.dispose();
    },
  };
}

export type Nganya = ReturnType<typeof createNganya>;
