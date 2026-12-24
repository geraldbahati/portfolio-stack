import { Color, type Mesh, type Object3D } from "three";

import { createCat } from "../engine/cat";
import { SpaceLight } from "../engine/ink-material";
import { damp, smooth } from "../engine/math";
import { Portal } from "../engine/portal";
import type { Frame, SpaceContext } from "../engine/types";
import {
  createGround,
  createLeak,
  DAYLIGHT,
  DOORWAY,
  FRONT_CAT,
  loadFrontDoor,
  SWING,
  tintLeak,
} from "./front-door";
import { FRONT, opened, undrawn } from "./street-way";

/** Metres up to which the lowest step is round. From close by, only pieces of its edge get a line. */
const RIM = 0.013;

/**
 * The front door at the end of the street, in the light of the landing page. It opens as somebody
 * walks up to it, and leads back into the hallway.
 */
export async function createFront(light: SpaceLight, context: SpaceContext) {
  const daylight = new SpaceLight(DAYLIGHT, light);
  const { atlas, dispose, part, root } = await loadFrontDoor({ light: daylight });
  root.position.copy(FRONT);
  root.visible = false;
  root.updateMatrixWorld(true);
  const shown = { value: 0 };
  const sheet = part("ground") as Mesh;
  const ground = createGround(daylight, atlas, shown);
  sheet.material = ground;
  sheet.position.y += RIM;
  const leak = createLeak(daylight, root, new Color());
  const leaf = part("leaf");
  leaf.attach(part("plate"));
  const cat = createCat({ part }, context, FRONT_CAT);
  const cats: Object3D[] = ["cat_body", "cat_head", "cat_tail"].map(part);
  const portal = new Portal({
    key: "front",
    to: "hallway",
    frame: part("doorway").matrixWorld,
    ...DOORWAY,
    at: 1,
  });
  let unlocked = 0;

  return {
    root,
    portal,
    /** Its cat only comes when nobody can see the other one any more. */
    update(frame: Frame, alone: boolean) {
      const { dt, progress, time } = frame;
      unlocked = damp(unlocked, context.isReady(portal.to) ? 1 : 0, 4, dt);
      const open = opened(progress) * unlocked;
      leaf.rotation.y = -open * SWING;
      portal.open = open > 0.002 ? open : 0;
      leak.open.value = smooth(open, 0, 0.3);
      tintLeak(leak.color, context.reducedMotion ? 0 : time);
      shown.value = smooth(progress, 0.92, 1);
      sheet.visible = undrawn(progress) > 1.1;
      for (const object of cats) object.visible = alone;
      cat.update(frame);
    },
    dispose() {
      ground.dispose();
      leak.dispose();
      dispose();
    },
  };
}
