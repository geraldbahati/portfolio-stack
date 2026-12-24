import { AlwaysDepth, DoubleSide, Group, Mesh, PlaneGeometry, Vector2 } from "three";

import { createHitArea } from "../engine/hit-area";
import { createInkMaterial, type SpaceLight } from "../engine/ink-material";
import { damp } from "../engine/math";
import { openingFor, type Pose } from "../engine/rail";
import type { Frame } from "../engine/types";
import type { FilmLibrary } from "./cinema-film";

/** Metres in front of the camera. Far enough that swaying does not carry the frames away. */
const REACH = 3;
/** Pictures beyond the first and the last, so the strip runs out of view at both ends. */
const LEADER = 5;

/**
 * The strip of film the visitor picks from: one frame for every project. It hangs down the side of
 * a wide view, and runs across the top of a tall one, where the chosen frame stays in the middle.
 */
export function createReel(library: FilmLibrary, light: SpaceLight, still: boolean) {
  const count = library.prints.length;
  const lights = new Float32Array(Math.max(1, count)).fill(0.7);
  const picture = new Vector2(1, 1);
  const material = createInkMaterial({
    light,
    side: DoubleSide,
    uniforms: {
      uStrip: { value: library.strip },
      uLights: { value: lights },
      uPicture: { value: picture },
      uPitch: { value: 1 },
      uBreadth: { value: 1 },
      uAcross: { value: 0 },
      uSlide: { value: 0 },
      uChosen: { value: -1 },
      uWind: { value: still ? 0 : 1 },
    },
    head: /* glsl */ `
      #define COUNT ${Math.max(1, count)}
      #define SHOWN ${(count + LEADER * 2).toFixed(1)}
      uniform sampler2D uStrip;
      uniform float uLights[COUNT];
      uniform vec2 uPicture;
      uniform float uPitch, uBreadth, uAcross, uSlide, uChosen, uWind;
    `,
    varyings: ["float vAlong"],
    local: /* glsl */ `
      vAlong = (0.5 - uv.y) * SHOWN;
      float away = vAlong * uPitch;
      float side = position.x * uBreadth;
      float flutter = sin(vAlong * 0.8 - uTime * 4.2) + 0.5 * sin(vAlong * 1.7 - uTime * 6.3);
      float curl = flutter * 0.16 * uWind;
      local = uAcross > 0.5 ? vec3(away, side, 0.0) : vec3(side, -away, 0.0);
      local.z += side * curl + flutter * uPitch * 0.07 * uWind;
      local.x += (1.0 - uAcross) * flutter * uPitch * 0.025 * uWind;
      local.y += uAcross * flutter * uPitch * 0.025 * uWind;
      normalLocal = normalize(vec3(-curl, 0.12 * flutter * uWind, 1.0));
    `,
    surface: /* glsl */ `
      float cell = vAlong + uSlide;
      float index = floor(cell + 0.5);
      float along = (cell - index) * uPitch;
      float side = (vUv.x - 0.5) * uBreadth;
      vec2 at = uAcross > 0.5 ? vec2(along, side) : vec2(side, -along);
      float edge = (0.5 - abs(vUv.x - 0.5)) * uBreadth;
      float unit = min(uPicture.x, uPicture.y);
      float hole = abs(fract(cell * 5.0) - 0.5);
      if (abs(edge - unit * 0.115) < unit * 0.055 && hole < 0.26) discard;
      albedo = vec3(0.15, 0.1, 0.23);
      unlit = 0.6;
      part = 0.21;
      vec2 past = abs(at) - uPicture * 0.5;
      float rim = max(past.x, past.y);
      bool isFilm = index > -0.5 && index < float(COUNT) - 0.5;
      if (rim < 0.0) {
        part = 0.3 + mod(index + 8.0, 8.0) * 0.08;
        albedo = vec3(0.24, 0.17, 0.33);
        if (isFilm) {
          float strength = uLights[int(index)];
          vec2 inside = at / uPicture + 0.5;
          vec3 still = textureLod(uStrip, vec2(inside.x, (index + 1.0 - inside.y) / float(COUNT)), 0.0).rgb;
          albedo = mix(vec3(dot(still, vec3(0.3, 0.55, 0.15))) * vec3(0.72, 0.66, 0.95), still, strength);
          albedo *= 0.35 + 0.65 * strength;
          unlit = 1.0;
          glow = 0.12 * strength;
        }
      }
      along += (index - uChosen) * uPitch;
      past = abs(uAcross > 0.5 ? vec2(along, side) : vec2(side, -along)) - uPicture * 0.5;
      if (abs(max(past.x, past.y) - unit * 0.012) < unit * 0.032) {
        albedo = vec3(1.0, 0.87, 0.36);
        unlit = 1.0;
        glow = 0.3;
        part = 0.0;
      }
    `,
  });
  material.depthFunc = AlwaysDepth;
  const strip = new Mesh(new PlaneGeometry(1, 1, 2, 160), material);
  strip.frustumCulled = false;
  strip.renderOrder = 9;
  const group = new Group();
  group.add(strip);
  const areas = library.prints.map(() => createHitArea(group, [1, 1, 0.02]));
  const { uniforms } = material;
  const set = (name: string, value: number) => {
    const uniform = uniforms[name];
    if (uniform) uniform.value = value;
  };
  let out = 1;
  let slide = 0;

  return {
    group,
    areas,
    hovered: -1,
    /**
     * Hangs the strip in front of a camera. It slides in once there is something to choose.
     * `marked` is where along it the film in the gate is, which may be between two of them.
     */
    update(
      { dt, width, height }: Frame,
      pose: Pose,
      chosen: number,
      marked: number,
      ready: boolean,
    ) {
      out = damp(out, ready ? 0 : 1, 3.4, dt);
      group.visible = out < 0.995 && count > 0;
      if (!group.visible) return;
      const tall = height > width;
      const pixel =
        (2 * REACH * Math.tan((openingFor(pose, width / height) * Math.PI) / 360)) / height;
      const wide = tall ? Math.min(width * 0.29, 150) : Math.min(Math.max(height * 0.16, 88), 180);
      const high = (wide * 9) / 16;
      const pitch = tall ? wide * 1.1 : high * 1.15;
      const breadth = tall ? high * 1.5 : wide * 1.3;
      picture.set(wide * pixel, high * pixel);
      set("uPitch", pitch * pixel);
      set("uBreadth", breadth * pixel);
      set("uAcross", tall ? 1 : 0);
      set("uChosen", marked);
      slide = tall ? damp(slide, Math.max(0, chosen), 6, dt) : (count - 1) / 2;
      set("uSlide", slide);
      lights.forEach((level, index) => {
        const goal = index === chosen ? 1 : index === this.hovered ? 0.95 : 0.62;
        lights[index] = damp(level, goal, 9, dt);
      });

      const gone = out * out * breadth * 1.6;
      const x = (tall ? 0 : width / 2 - breadth / 2 - 26 + gone) - pose.shift.x * width;
      const y = (tall ? height / 2 - 84 - breadth / 2 + gone : 0) - pose.shift.y * height;
      group.position
        .set(x * pixel, y * pixel, -REACH)
        .applyQuaternion(pose.rotation)
        .add(pose.position);
      group.quaternion.copy(pose.rotation);
      areas.forEach((area, index) => {
        const along = (index - slide) * pitch * pixel;
        area.position.set(tall ? along : 0, tall ? 0 : -along, 0);
        area.scale.set((tall ? pitch : breadth) * pixel, (tall ? breadth : pitch) * pixel, 1);
      });
      group.updateMatrixWorld(true);
    },
    dispose() {
      strip.geometry.dispose();
      material.dispose();
    },
  };
}
