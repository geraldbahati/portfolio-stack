import { Vector3 } from "three";

import { createHitArea } from "../engine/hit-area";
import { easeInOut } from "../engine/math";
import type { Hotspot, SpaceContext } from "../engine/types";
import type { Nganya } from "./street-nganya";
import type { createSmoke } from "./street-smoke";
import type { Ticker } from "./street-ticker";

/** Where the bus goes after each click on its front. Nobody should go on after the last one. */
const STAGES = ["LOCALHOST", "STAGING", "PROD", "FRIDAY 5PM"];
const RED = "#ff3b4e";
/** Metres that it takes to undo everything. */
const BACK = 1.5;

/** A bus on its way to production. On a Friday it does not get far. */
export function createDeploy(
  nganya: Nganya,
  ticker: Ticker,
  smoke: ReturnType<typeof createSmoke>,
  { burst, find, reducedMotion, tweens }: SpaceContext,
) {
  const area = createHitArea(nganya.cabin, [2.5, 3.5, 0.5], [0, 1.45, 4.05]);
  const bonnet = new Vector3();
  let stage = 0;
  let down = false;
  let sunk = 0;

  const wait = (duration: number) => tweens.run(() => undefined, { duration });
  const front = () => area.localToWorld(bonnet.set(0, -0.6, 0.4));

  function fume(size: number) {
    if (!reducedMotion) smoke.puff(front(), size, "#6b5a86");
  }

  async function deploy() {
    down = true;
    ticker.show("DEPLOYING");
    await wait(1.3);
    nganya.power.value = 0;
    sunk = 1;
    ticker.show("503", RED);
    burst("503!", front());
    for (let puff = 0; puff < 16; puff++) {
      fume(0.3);
      await wait(0.09);
    }
    await wait(0.4);
    ticker.show("ROLLBACK", RED);
    await tweens.run(
      (t) => {
        nganya.creep = Math.sin(t * Math.PI) * (reducedMotion ? 0 : BACK);
        if (t < 0.5) return;
        nganya.power.value = 1;
        sunk = 0;
      },
      { duration: 3.4, ease: easeInOut },
    );
    find("friday");
    ticker.show("ALL GOOD");
    await wait(1.8);
    down = false;
    stage = 0;
  }

  const hotspot: Hotspot = {
    object: area,
    cursor: "press",
    label: "Send the bus to its next stop",
    enabled: () => nganya.stands,
    onClick() {
      if (down) return;
      stage += 1;
      if (stage > STAGES.length) void deploy();
    },
  };

  return {
    hotspot,
    /** What the sign says, unless somebody is about to choose a link. */
    get sign() {
      if (down) return null;
      return STAGES[stage - 1] ?? "SAY HELLO";
    },
    /** How far the bus is down on its springs, 0..1. */
    get sunk() {
      return sunk;
    },
  };
}
