import { type Group, Mesh, type Object3D, type ShaderMaterial, Texture } from "three";

import { createInkMaterial, type InkMaterialOptions, type SpaceLight } from "./ink-material";
import { unpackModel } from "./model";

/** Asks for a file exactly as a preload does. Otherwise Safari downloads it a second time. */
const LIKE_PRELOAD: RequestInit = { mode: "no-cors", credentials: "include" };

const downloads = new Map<string, Promise<Blob>>();

async function fetchFile(url: string) {
  const response = await fetch(url, LIKE_PRELOAD);
  if (!response.ok) throw new Error(`${url}: ${response.status}`);
  return response.blob();
}

/** Gets a file, and only once however often it is asked for. */
export function download(url: string): Promise<Blob> {
  const known = downloads.get(url);
  if (known) return known;
  const file = fetchFile(url);
  file.catch(() => downloads.delete(url));
  downloads.set(url, file);
  return file;
}

/** Models are shipped gzipped. The edge does not compress binary files by itself. */
async function loadModel(url: string) {
  const file = await download(url);
  const [first, second] = new Uint8Array(await file.slice(0, 2).arrayBuffer());
  if (first !== 0x1f || second !== 0x8b) return unpackModel(await file.arrayBuffer());
  const unzipped = file.stream().pipeThrough(new DecompressionStream("gzip"));
  return unpackModel(await new Response(unzipped).arrayBuffer());
}

/** Light maps that only the graphics card has unpacked, and what they were unpacked from. */
const lightMaps = new Map<Texture, Blob>();

/** Unpacks a picture away from the page, which would stand still for it otherwise. */
const decode = (picture: Blob) =>
  createImageBitmap(picture, { premultiplyAlpha: "none", colorSpaceConversion: "none" });

async function loadLightMap(url: string) {
  const picture = await download(url);
  const texture = new Texture<ImageBitmap | null>(await decode(picture));
  texture.flipY = false;
  texture.anisotropy = 4;
  texture.needsUpdate = true;
  // Once it is on the graphics card, the page has no use for sixteen megabytes of pixels.
  texture.onUpdate = () => texture.image?.close();
  lightMaps.set(texture, picture);
  return texture;
}

/** Unpacks all light maps again, for a graphics card that has lost them. */
export async function restoreLightMaps() {
  await Promise.all(
    [...lightMaps].map(async ([texture, picture]) => {
      texture.image = null;
      texture.image = await decode(picture);
      texture.needsUpdate = true;
    }),
  );
}

export interface ModelSet {
  root: Group;
  material: ShaderMaterial;
  glow: ShaderMaterial;
  /** The baked light, for further materials. */
  atlas: Texture | null;
  /** A named part or anchor from the Blender scene. Throws when it is missing. */
  part: (name: string) => Object3D;
  dispose: () => void;
}

export interface ModelSetOptions extends Omit<InkMaterialOptions, "light" | "atlas"> {
  light: SpaceLight;
  model: string;
  atlas?: string;
  glowStrength?: number;
}

/**
 * Loads a baked Blender set. Parts named `glow_*` are light sources: they keep their plain colour
 * and bloom, everything else shares one ink material.
 */
export async function loadModelSet(options: ModelSetOptions): Promise<ModelSet> {
  const { light, model, atlas: atlasUrl, glowStrength = 0.9, ...surface } = options;
  const [root, atlas] = await Promise.all([
    loadModel(model),
    atlasUrl ? loadLightMap(atlasUrl) : null,
  ]);
  const material = createInkMaterial({ ...surface, light, atlas });
  const glow = createInkMaterial({ ...surface, light, unlit: 1, glow: glowStrength });
  const parts = new Map<string, Object3D>();
  root.traverse((object) => {
    parts.set(object.name, object);
    if (object instanceof Mesh) {
      object.material = object.name.startsWith("glow_") ? glow : material;
    }
  });
  root.updateMatrixWorld(true);

  return {
    root,
    material,
    glow,
    atlas,
    part(name) {
      const found = parts.get(name);
      if (!found) throw new Error(`Model part "${name}" is missing from ${model}`);
      return found;
    },
    dispose() {
      root.traverse((object) => {
        if (object instanceof Mesh) object.geometry.dispose();
      });
      material.dispose();
      glow.dispose();
      if (!atlas) return;
      lightMaps.delete(atlas);
      atlas.dispose();
    },
  };
}
