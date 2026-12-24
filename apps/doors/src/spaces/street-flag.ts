import { CanvasTexture, DoubleSide, Mesh, PlaneGeometry } from "three";

import { createInkMaterial, type SpaceLight } from "../engine/ink-material";

const WIDTH = 1.15;
const HEIGHT = 0.74;
const FINE = 220;

/** Every nganya flies one. */
export function createFlag(light: SpaceLight, still: boolean) {
  const canvas = document.createElement("canvas");
  canvas.width = WIDTH * FINE;
  canvas.height = HEIGHT * FINE;
  const context = canvas.getContext("2d");
  if (context) {
    context.fillStyle = "#1d1534";
    context.fillRect(0, 0, canvas.width, canvas.height);
    context.fillStyle = "#fff6e2";
    context.textAlign = "center";
    context.textBaseline = "middle";
    context.font = `800 ${canvas.height * 0.52}px "Syne Variable", sans-serif`;
    context.fillText("</>", canvas.width / 2, canvas.height / 2);
  }
  const cloth = new CanvasTexture(canvas);
  cloth.anisotropy = 4;
  const material = createInkMaterial({
    light,
    unlit: 0.6,
    part: 0.83,
    side: DoubleSide,
    uniforms: { uCloth: { value: cloth }, uWind: { value: still ? 0 : 1 } },
    head: "uniform sampler2D uCloth; uniform float uWind;",
    local: /* glsl */ `
      float along = uv.x;
      float phase = along * 5.2 - uTime * 6.5 * uWind;
      local.z += sin(phase) * 0.13 * along;
      local.y += cos(phase * 0.8) * 0.05 * along - 0.08 * along * along;
      normalLocal = normalize(vec3(-cos(phase) * 0.6 * along, 0.0, 1.0));
    `,
    surface: "albedo = texture(uCloth, vUv).rgb; lettered = true;",
  });
  const mesh = new Mesh(new PlaneGeometry(WIDTH, HEIGHT, 14, 3), material);
  mesh.geometry.translate(WIDTH / 2, -HEIGHT / 2, 0);
  return {
    mesh,
    dispose() {
      mesh.geometry.dispose();
      material.dispose();
      cloth.dispose();
    },
  };
}
