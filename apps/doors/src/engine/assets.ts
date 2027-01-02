import { type Group, Mesh, type Object3D, type ShaderMaterial, Texture } from "three";

import { createInkMaterial, type InkMaterialOptions, type SpaceLight } from "./ink-material";
import { unpackModel } from "./model";

/** Has to match the preload, or Safari downloads the file twice. */
const LIKE_PRELOAD: RequestInit = { mode: "no-cors", credentials: "include" };

const downloads = new Map<string, Promise<Blob>>();

async function fetchFile(url: string) {
  const response = await fetch(url, LIKE_PRELOAD);
  if (!response.ok) throw new Error(`${url}: ${response.status}`);
  return response.blob();
}

export function download(url: string): Promise<Blob> {
  const known = downloads.get(url);
  if (known) return known;
  const file = fetchFile(url);
  file.catch(() => downloads.delete(url));
  downloads.set(url, file);
  return file;
}

/** Models are stored gzipped, because Cloudflare does not compress binary files. */
async function loadModel(url: string) {
  const file = await download(url);
  const [first, second] = new Uint8Array(await file.slice(0, 2).arrayBuffer());
  if (first !== 0x1f || second !== 0x8b) return unpackModel(await file.arrayBuffer());
  const unzipped = file.stream().pipeThrough(new DecompressionStream("gzip"));
  return unpackModel(await new Response(unzipped).arrayBuffer());
}

/** Light maps and the files they came from, to restore them after a lost context. */
const lightMaps = new Map<Texture, Blob>();

/** Decodes off the main thread. */
const decode = (picture: Blob) =>
  createImageBitmap(picture, { premultiplyAlpha: "none", colorSpaceConversion: "none" });

async function loadLightMap(url: string) {
  const picture = await download(url);
  const texture = new Texture<ImageBitmap | null>(await decode(picture));
  texture.flipY = false;
  texture.anisotropy = 4;
  texture.needsUpdate = true;
  // Frees 16 MB once the texture is on the GPU.
  texture.onUpdate = () => texture.image?.close();
  lightMaps.set(texture, picture);
  return texture;
}

/** Decodes all light maps again after a lost context. */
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
  atlas: Texture | null;
  /** Named object from the Blender scene. Throws if it is missing. */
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
 * Loads a baked Blender scene. Parts named `glow_*` keep their plain colour and bloom, everything
 * else shares one ink material.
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
