import { Color, type IUniform, Mesh, type Object3D, PlaneGeometry, type Texture } from "three";

import { loadModelSet, type ModelSetOptions } from "../engine/assets";
import { createMood } from "../engine/cat";
import { createInkMaterial, createOverlayMaterial, type SpaceLight } from "../engine/ink-material";
import { smooth } from "../engine/math";
import { SETS } from "./sets";

export const PAPER = "#fbf9f4";

/** The light on the front door, and on whatever goes with it. */
export const DAYLIGHT = {
  shade: "#c4bcb4",
  mid: "#ddd6cc",
  lit: "#f3efe7",
  lightA: PAPER,
  grain: 0.14,
} as const;

/** How far its leaf swings, in radians. */
export const SWING = 1.95;

export const DOORWAY = { width: 1.3, height: 2.5 } as const;

/** The cat beside it. The hallway ends at the front door, so it is one cat in two spaces. */
export const FRONT_CAT = createMood();

/** What shines through under it comes from all the worlds behind it in turn. */
const LEAKS = ["#4cc3ea", "#ff8a2b", "#ff4f9b"].map((hex) => new Color(hex));

export function tintLeak(color: Color, time: number) {
  const phase = (time * 0.22) % LEAKS.length;
  const from = LEAKS[Math.floor(phase)] as Color;
  const to = LEAKS[(Math.floor(phase) + 1) % LEAKS.length] as Color;
  return color.lerpColors(from, to, smooth(phase % 1, 0.55, 1));
}

/** The front door. The hallway behind it has three more of its kind. */
export const loadFrontDoor = (options: Omit<ModelSetOptions, "model" | "atlas">) =>
  loadModelSet({ ...options, ...SETS.door });

/** The paper around the front door. It takes the shadows, and nobody sees where it ends. */
export const createGround = (light: SpaceLight, atlas: Texture | null, shown: IUniform<number>) =>
  createInkMaterial({
    light,
    atlas,
    uniforms: { uShown: shown },
    varyings: ["vec2 vSpot"],
    head: "uniform float uShown;",
    local: "vSpot = position.xz;",
    finish: /* glsl */ `
      float bare = smoothstep(1.6, 3.3, length(vSpot - vec2(0.5, 0.1)));
      color = mix(vec3(0.984, 0.976, 0.957), color, (1.0 - bare) * uShown);
    `,
  });

/** Light from what lies behind a door, as it falls out underneath. */
export function createLeak(light: SpaceLight, door: Object3D, color: Color) {
  const open: IUniform<number> = { value: 0 };
  const gap = door.getObjectByName("glow_gap") as Mesh;
  const shine = createInkMaterial({
    light,
    unlit: 1,
    glow: 0.8,
    uniforms: { uColor: { value: color } },
    surface: "albedo = uColor; part = 0.0;",
  });
  gap.material = shine;
  const spill = new Mesh(
    new PlaneGeometry(1.9, 1.5).rotateX(-Math.PI / 2),
    createOverlayMaterial({
      light,
      uniforms: { uColor: { value: color }, uOpen: open },
      head: "uniform vec3 uColor; uniform float uOpen;",
      fragment: /* glsl */ `
        float side = smoothstep(0.5, 0.12 + (1.0 - vUv.y) * 0.2, abs(vUv.x - 0.5));
        float speck = (hash(floor(gl_FragCoord.xy / uPixel) + uBoil) - 0.5) * 0.12;
        color = uColor;
        alpha = side * smoothstep(0.1, 1.0, vUv.y) * (0.34 + speck) * (1.0 - uOpen);
      `,
    }),
  );
  spill.position.set(0, 0.036, 0.78);
  door.add(spill);
  return {
    color,
    /** 0..1: how much of it gets lost because the door stands open. */
    open,
    dispose() {
      shine.dispose();
      spill.geometry.dispose();
      spill.material.dispose();
    },
  };
}
