import { type Object3D, Quaternion, Vector3 } from "three";

import type { ModelSet } from "./assets";
import { createHitArea } from "./hit-area";
import { clamp, damp, smooth } from "./math";
import type { Frame, Hotspot, SpaceContext } from "./types";

const FORWARD = new Vector3(0, 0, 1);
const MAX_YAW = 1.25;
const MAX_PITCH = 0.5;
/** Seconds after the site has opened in which it sits as still as the sketch of it. */
const STILL = 0.9;

/** How often it has to be stroked before it says what it thinks. */
const PATIENCE = 3;

/** Where a cat is looking, how far it is from blinking, and how often it has been stroked. */
export const createMood = () => ({ yaw: 0, pitch: 0, tilt: 0, blink: 2, strokes: 0 });

/**
 * Brings a set's black cat to life: it watches the pointer, blinks, and answers when touched. A cat
 * that sits in two spaces at once has one `mood` in both.
 */
export function createCat(
  set: Pick<ModelSet, "part">,
  { burst, find, tweens, reducedMotion }: SpaceContext,
  mood = createMood(),
) {
  const head = set.part("cat_head");
  const tail = set.part("cat_tail");
  const eyes = set.part("glow_cat_eyes");
  const pupils = set.part("glow_cat_pupils");
  const facing = set.part("cat_facing");
  head.attach(eyes);
  head.attach(pupils);

  const body = facing.quaternion.clone();
  const inverse = body.clone().invert();
  const centre = head.getWorldPosition(new Vector3());
  const target = new Vector3();
  const turn = new Quaternion();

  const area = createHitArea(head.parent as Object3D, [0.46, 0.56, 0.46]);
  area.position.copy(head.position).y -= 0.12;

  const hotspot: Hotspot = {
    object: area,
    cursor: "press",
    onClick() {
      mood.blink = 0;
      void tweens.run(
        (t) => {
          mood.tilt = Math.sin(t * Math.PI) * 0.35;
        },
        { duration: 0.9 },
      );
      mood.strokes += 1;
      if (mood.strokes % PATIENCE > 0) return;
      find("cat");
      burst("LGTM!", head.getWorldPosition(target));
    },
  };

  return {
    head,
    hotspot,
    /** `at` overrides what the cat is looking at, in world space. */
    update({ dt, time, ray }: Frame, at?: Vector3) {
      if (at) target.copy(at);
      else ray.at(ray.origin.distanceTo(centre) * 0.72, target);
      target.sub(centre).applyQuaternion(inverse);
      const wantedYaw = Math.atan2(target.x, target.z);
      const wantedPitch = Math.atan2(target.y, Math.hypot(target.x, target.z));
      const reachable = time > STILL && Math.abs(wantedYaw) < 2.2;
      const [toYaw, toPitch] = reachable
        ? [clamp(wantedYaw, -MAX_YAW, MAX_YAW), clamp(wantedPitch, -MAX_PITCH, MAX_PITCH)]
        : [0, 0];
      mood.yaw = damp(mood.yaw, toYaw, 5, dt);
      mood.pitch = damp(mood.pitch, toPitch, 5, dt);
      head.quaternion
        .setFromAxisAngle(UP, mood.yaw)
        .multiply(turn.setFromAxisAngle(SIDE, -mood.pitch))
        .multiply(turn.setFromAxisAngle(FORWARD, mood.tilt))
        .premultiply(body);

      if (reducedMotion) return;
      mood.blink -= dt;
      if (mood.blink < -0.22) mood.blink = 1.5 + Math.random() * 4;
      const shut = smooth(Math.abs(mood.blink + 0.1), 0.02, 0.1);
      eyes.scale.y = Math.max(0.06, shut);
      pupils.scale.y = Math.max(0.06, shut);
      const flick = Math.max(0, Math.sin(time * 0.7)) ** 6;
      tail.rotation.y = Math.sin(time * 1.4) * 0.12 + Math.sin(time * 7) * flick * 0.3;
    },
  };
}

const UP = new Vector3(0, 1, 0);
const SIDE = new Vector3(1, 0, 0);
