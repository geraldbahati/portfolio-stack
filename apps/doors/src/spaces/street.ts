import { Group, Matrix4, type Mesh, Ray, Scene, Vector3 } from "three";

import { loadModelSet } from "../engine/assets";
import { createCat } from "../engine/cat";
import { createInkMaterial, SpaceLight } from "../engine/ink-material";
import { lerp, smooth } from "../engine/math";
import { Portal } from "../engine/portal";
import { createPose, type Pose } from "../engine/rail";
import { createSky } from "../engine/sky";
import type { Frame, Hotspot, SpaceFactory } from "../engine/types";
import { SETS } from "./sets";
import { createDeploy } from "./street-deploy";
import { createFlag } from "./street-flag";
import { createFront } from "./street-front";
import { createMural } from "./street-mural";
import { createNganya } from "./street-nganya";
import { createPaper } from "./street-paper";
import { createPetals } from "./street-petals";
import { createSmoke } from "./street-smoke";
import { createTicker } from "./street-ticker";
import { frameBus, isTall, standFor } from "./street-view";
import { driven, FRONT, LENGTH, PACE, undrawn, unpainted, walk } from "./street-way";

/** How far they have come through the door when the bus sets off. */
const COMES = 0.55;
/** Seconds without a picture after which it is back where it came from. */
const HIDDEN = 0.4;
/** Metres after which it is around the corner, and seconds until it comes back for who stays. */
const AROUND = 16;
const AGAIN = 1.2;
/** Metres per second squared with which it leaves behind the back of whoever goes home. */
const PULL = 5.5;
/** A tall screen would only show the road between the houses if they did not stand closer. */
const NARROW = 0.76;
/** Where the cat sits when nobody would see it on the bus. */
const KERBSIDE = new Vector3(0.82, -0.14, -12.7);

/** Angle from the middle of the sun to its edge, from the door and from between the houses. */
const SUN = [0.13, 0.24] as const;
/** How much the view turns after the pointer: through the long lens at first, and at the end. */
const SWAY = [0.45, 1] as const;

export const createStreet: SpaceFactory = async (context) => {
  const { audio, burst, detail, reducedMotion } = context;
  const contacts = await context.contacts;
  const light = new SpaceLight({
    shade: "#5b1d63",
    mid: "#dc6a86",
    lit: "#ffd08c",
    lightA: "#ffe7a0",
    lightB: "#ff8fd0",
    key: { direction: [-0.35, 0.8, -0.25], amount: 0.5 },
    fog: { color: "#f0806c", near: 26, far: 150 },
    grain: 0.16,
  });
  const paper = createPaper();
  const ground = { value: new Vector3() };
  const power = { value: 1 };
  const [set, front] = await Promise.all([
    loadModelSet({
      light,
      ...SETS.street,
      glowStrength: 0.55,
      uniforms: { uBus: ground, uPower: power, ...paper.uniforms },
      head: `uniform vec3 uBus; uniform float uPower;${paper.head}`,
      veil: paper.surface,
      surface: "if (unlit < 0.5) unlit = 0.22;",
      finish: /* glsl */ `
        if (vWorld.y < 0.02 && normalWorld.y > 0.9) {
          vec2 away = vWorld.xz - uBus.xy;
          float s = sin(uBus.z);
          float c = cos(uBus.z);
          vec2 own = vec2(c * away.x - s * away.y, s * away.x + c * away.y);
          vec2 past = abs(own - vec2(0.0, -4.2)) - vec2(1.15, 4.1);
          float edge = length(max(past, 0.0)) + min(max(past.x, past.y), 0.0);
          color *= 1.0 - 0.72 * smoothstep(0.7, -0.35, edge);
          color += vec3(1.0, 0.16, 0.62) * exp(-max(edge, 0.0) * 1.5) * smoothstep(-0.8, 0.15, edge) * 0.42 * uPower;
          vec2 beam = vec2(abs(own.x) - 0.85, own.y - 3.6) / vec2(1.5 + own.y * 0.12, 3.6);
          color += vec3(1.0, 0.86, 0.62) * smoothstep(1.0, 0.1, length(beam)) * 0.3 * uPower;
        }
      `,
    }),
    createFront(light, context),
    ...[700, 800].map((weight) => document.fonts.load(`${weight} 40px "Syne Variable"`)),
  ]);
  const { part, root } = set;
  const scene = new Scene();
  const size = { value: 0 };
  const sky = createSky(light, {
    colors: ["#7d2a73", "#ffb45e", "#ee4c8a", "#4a1a72"],
    heights: [0.06, 0.43],
    uniforms: {
      uSun: { value: new Vector3(0.1, 0.13, -1).normalize() },
      uSize: size,
      ...paper.uniforms,
    },
    head: `uniform vec3 uSun; uniform float uSize;${paper.head}`,
    fragment: /* glsl */ `
      float cloud = fbm(vec2(dir.x * 3.0 / -dir.z + uTime * 0.004, dir.y * 24.0));
      color = mix(color, vec3(1.0, 0.66, 0.46), smoothstep(0.5, 0.76, cloud) * 0.5);
      float away = distance(dir, uSun);
      float bars = smoothstep(0.0, 0.004, abs(fract(dir.y * 40.0) - 0.5) - (0.5 - smoothstep(0.16, 0.02, dir.y) * 0.3));
      float disc = (1.0 - smoothstep(uSize, uSize + 0.001, away)) * (1.0 - bars);
      color = mix(color, mix(vec3(1.0, 0.62, 0.3), vec3(1.0, 0.93, 0.62), smoothstep(0.02, 0.24, dir.y)), disc);
      glow = 0.16 * disc;
      ${paper.sky}
    `,
  });
  scene.add(sky.mesh, root, front.root);

  const tubes = createInkMaterial({
    light,
    unlit: 1,
    uniforms: paper.uniforms,
    head: paper.head,
    veil: paper.surface,
    surface: /* glsl */ `
      part = 0.0;
      float buzz = step(0.12, hash(vec2(floor(uTime * 14.0), 4.0)) + step(0.4, fract(uTime * 0.13)));
      float lit = ${reducedMotion ? "1.0" : "mix(1.0, buzz, step(6.0, vWorld.y) * step(vWorld.y, 6.9) * step(0.0, vWorld.x))"};
      albedo *= mix(0.4, 1.0, lit);
      glow = 0.7 * lit;
    `,
  });
  (part("glow_tubes") as Mesh).material = tubes;

  const nganya = createNganya(set, light, reducedMotion);
  const { bus, cabin } = nganya;
  const [mural, windscreen, sign, mast] = ["mural", "windscreen", "sign", "flag"].map((name) => {
    const place = part(name);
    cabin.attach(place);
    return place;
  }) as [Group, Group, Group, Group];
  const boards = createMural(contacts, light, mural, windscreen);
  const ticker = createTicker(light, sign, reducedMotion);
  const smoke = createSmoke(light, detail === 0 ? 48 : 100);
  const flag = createFlag(light, reducedMotion);
  mast.add(flag.mesh);
  const petals = createPetals(light, part("tree").position, detail === 0 ? 34 : 70);
  scene.add(smoke.mesh, petals.mesh);
  const deploy = createDeploy(nganya, ticker, smoke, context);

  const cat = createCat(set, context);
  const catRay = new Ray();
  /** Carries the cat from where it was modelled to where it sits. */
  const perch = new Group();
  root.add(perch);
  perch.add(cat.hotspot.object, ...["cat_body", "cat_head", "cat_tail"].map(part));
  cabin.attach(perch);
  const aboard = perch.matrix.compose(perch.position, perch.quaternion, perch.scale).clone();
  perch.matrixAutoUpdate = false;
  const seat = part("cat_body").position;
  const roadside = new Matrix4()
    .makeTranslation(KERBSIDE)
    .multiply(new Matrix4().makeRotationY(-1))
    .multiply(new Matrix4().makeTranslation(-seat.x, -seat.y, -seat.z));

  const doorway = new Portal({
    key: "street",
    to: "hallway",
    frame: part("doorway").matrixWorld,
    width: 1.3,
    height: 2.5,
    at: 0,
  });

  const name = "BAHATI";
  let said: string | null = null;
  const links = boards.places.map((place): Hotspot => {
    const { handle, href, id, label } = place.contact;
    return {
      object: place.aside,
      label: `${label}: ${handle}`,
      href,
      enabled: () => nganya.stands,
      onHover: (hovered) => {
        place.hovered = hovered;
      },
      onClick: () => {
        if (id !== "email") return;
        // Not everybody has a mail program that opens when they click on an address.
        navigator.clipboard?.writeText(handle).then(
          () => {
            burst("Copied!", place.aside.getWorldPosition(new Vector3()));
            said = "COPIED!";
            setTimeout(() => {
              said = null;
            }, 2600);
          },
          () => undefined,
        );
      },
    };
  });

  const watching = createPose();
  const here = createPose();
  const rows = [...["set", "glow_lamps", "glow_tubes"].map(part), petals.mesh];
  const exhaust = new Vector3();
  let inside = false;
  let seen = 0;
  let due = 0;
  /** Seconds since the visitor went back through the door, and since they came back to the bus. */
  let left = 0;
  let back = 0;
  let sway = 1;
  let music = 1;

  function stand(progress: number, out: Pose, frame: Frame) {
    frameBus(watching, frame);
    walk(progress, watching, frame, out);
  }

  /**
   * The bus comes when somebody does, and drives off when they walk on or go home. Once it is around
   * the corner it only comes back down the street.
   */
  function conduct(frame: Frame) {
    const { dt, presence, progress, time } = frame;
    const hidden = time - seen > HIDDEN;
    const { gone } = nganya;
    let away = 0;
    seen = time;
    if (inside && presence === 1) {
      left = 0;
      away = driven(progress);
      back = away === 0 && gone > AROUND ? back + dt : 0;
      if (back > AGAIN) nganya.wait();
      else if (gone > AROUND) away = Math.max(away, gone);
    } else if (inside || (gone > 0 && presence === 0 && !hidden)) {
      left += dt;
      if (gone > 0 || nganya.stands) away = gone + PULL * left * dt;
    } else {
      if (gone > 0) nganya.wait();
      front.root.visible = false;
      left = 0;
    }
    nganya.update(inside || left > 0 || presence > COMES, away, frame, deploy.sunk);
    if (nganya.gone > 1) front.root.visible = true;
    return nganya.gone - gone;
  }

  /** Smoke from the tyres in a slide, and from the exhaust as it pulls away. */
  function fume(dt: number, moved: number) {
    due -= dt;
    if (due > 0 || reducedMotion) return;
    if (nganya.sliding > 0.05) {
      due = 0.05;
      for (const tyre of nganya.tyres) {
        const at = tyre.getWorldPosition(exhaust).setY(0.12);
        smoke.puff(at, 0.16 + nganya.sliding * 0.3, "#ffe7da", { x: 1.2, z: 2.2 });
      }
      petals.gust();
    } else if (moved > 0 && nganya.gone < AROUND) {
      due = 0.07;
      if (nganya.gone < 5)
        smoke.puff(bus.localToWorld(exhaust.set(0.9, 0.4, -8.6)), 0.2, "#8d7aa8");
      petals.gust();
    }
  }

  return {
    id: "street",
    scene,
    light,
    portals: [doorway, front.portal],
    hotspots: [...links, cat.hotspot, deploy.hotspot],
    scrollLength: LENGTH,
    pace: PACE,
    views: [0],
    scenic: true,
    get holds() {
      return !nganya.seen;
    },
    get sway() {
      return sway;
    },
    get music() {
      return music;
    },
    pose: stand,
    update(frame) {
      const { dt, height, progress, time, width } = frame;
      const tall = isTall(frame);
      stand(progress, here, frame);
      paper.lay(here, FRONT, width / height, undrawn(progress), unpainted(progress));
      size.value = lerp(...SUN, smooth(progress, 0, 0.6));
      sway = lerp(...SWAY, smooth(progress, 0.2, 0.9));
      // The bus takes it along.
      music = lerp(1, 0.25, smooth(progress, 0.05, 0.8));
      for (const row of rows) {
        row.scale.x = tall ? NARROW : 1;
        row.visible = undrawn(progress) < 5;
      }

      nganya.park(standFor(frame));
      boards.face(tall, name);
      links.forEach((link, index) => {
        const place = boards.places[index];
        if (place) link.object = tall ? place.ahead : place.aside;
      });
      if (perch.parent !== (tall ? root : cabin)) (tall ? root : cabin).add(perch);
      perch.matrix.copy(tall ? roadside : aboard);

      const moved = conduct(frame);
      front.update(frame, nganya.gone > AROUND && (!tall || here.position.z < KERBSIDE.z));
      ground.value.copy(nganya.ground.value);
      if (!reducedMotion) nganya.dance(audio.beat, dt);
      power.value = nganya.power.value * nganya.pulse.value;
      const chosen = boards.places.find(({ hovered }) => hovered);
      const words = nganya.gone > 0 ? "EXIT 0" : (said ?? chosen?.contact.handle ?? deploy.sign);
      if (words) ticker.show(words);
      fume(dt, moved);
      bus.updateMatrixWorld(true);
      boards.update(dt);
      ticker.update(dt);
      smoke.update(dt);
      petals.update(dt, time, reducedMotion);
      root.updateMatrixWorld(true);
      catRay.copy(frame.ray).applyMatrix4(perch.matrixWorld.clone().invert());
      cat.update({ ...frame, ray: catRay });
    },
    onEnter() {
      inside = true;
      back = 0;
    },
    onLeave() {
      inside = false;
    },
    dispose() {
      front.dispose();
      nganya.dispose();
      boards.dispose();
      ticker.dispose();
      flag.dispose();
      tubes.dispose();
      smoke.dispose();
      petals.dispose();
      sky.mesh.geometry.dispose();
      sky.material.dispose();
      set.dispose();
    },
  };
};
