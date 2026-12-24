import { Color, type Mesh, Scene } from "three";

import { createCat } from "../engine/cat";
import { createHitArea } from "../engine/hit-area";
import { SpaceLight } from "../engine/ink-material";
import { damp, easeOutBack, smooth } from "../engine/math";
import { Portal } from "../engine/portal";
import { Rail } from "../engine/rail";
import { createSky } from "../engine/sky";
import type { Hotspot, SpaceFactory } from "../engine/types";
import {
  createGround,
  createLeak,
  DAYLIGHT,
  DOORWAY,
  FRONT_CAT,
  loadFrontDoor,
  PAPER,
  SWING,
  tintLeak,
} from "./front-door";
import { THRESHOLD_RAIL } from "./threshold-view";

export const createThreshold: SpaceFactory = async (context) => {
  const { tweens, reducedMotion } = context;
  const light = new SpaceLight(DAYLIGHT);
  const set = await loadFrontDoor({ light });
  const { root, part, atlas } = set;
  const scene = new Scene();
  const sky = createSky(light, { colors: [PAPER, PAPER, PAPER, PAPER] });
  scene.add(sky.mesh, root);

  const ground = createGround(light, atlas, { value: 1 });
  (part("ground") as Mesh).material = ground;
  const leak = createLeak(light, root, new Color());
  const leaf = part("leaf");
  leaf.attach(part("plate"));
  const cat = createCat(set, context, FRONT_CAT);

  const rail = new Rail(THRESHOLD_RAIL);
  const portal = new Portal({
    key: "front",
    to: "hallway",
    frame: part("doorway").matrixWorld,
    ...DOORWAY,
    at: 1,
  });

  let pushed = 0;
  let nudge = 0;
  let unlocked = 0;

  const hotspots: Hotspot[] = [
    cat.hotspot,
    {
      object: createHitArea(
        part("doorway"),
        [DOORWAY.width, DOORWAY.height, 0.02],
        [0, DOORWAY.height / 2, -0.1],
      ),
      cursor: "door",
      label: "Open the door",
      onClick: () => context.travel("hallway"),
      onHover: (hovered) => {
        if (!hovered || portal.open > 0) return;
        void tweens.run(
          (t) => {
            nudge = Math.sin(t * Math.PI) * 0.05;
          },
          { duration: 0.5 },
        );
      },
    },
  ];

  return {
    id: "threshold",
    scene,
    light,
    portals: [portal],
    hotspots,
    scrollLength: 2000,
    views: [0],
    hint: () => (context.touch ? "Swipe up, or tap the door" : "Scroll, or click the door"),
    pose: (progress, out) => rail.sample(progress, out),
    update(frame) {
      const { dt, time, progress } = frame;
      unlocked = damp(unlocked, context.isReady("hallway") ? 1 : 0, 4, dt);
      const open = Math.max(smooth(progress, 0.34, 0.86) * unlocked, pushed);
      leaf.rotation.y = -(open * SWING + nudge * unlocked);
      portal.open = open > 0.002 ? open : 0;
      cat.update(frame);
      tintLeak(leak.color, reducedMotion ? 0 : time);
      leak.open.value = smooth(open, 0, 0.3);
    },
    swing(_portal, open) {
      if (open === pushed > 0.5 || (open && portal.open > 0.6)) return undefined;
      const from = pushed;
      return tweens.run(
        (t) => {
          pushed = from + ((open ? 1 : 0) - from) * t;
        },
        { duration: open ? 1.1 : 0.8, ...(open && { ease: (t: number) => easeOutBack(t, 0.6) }) },
      );
    },
    onEnter: () => {
      pushed = 0;
    },
    dispose() {
      set.dispose();
      ground.dispose();
      leak.dispose();
      sky.material.dispose();
      sky.mesh.geometry.dispose();
    },
  };
};
