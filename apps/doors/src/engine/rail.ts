import { Matrix4, type PerspectiveCamera, Quaternion, Vector2, Vector3 } from "three";

import { clamp, lerp } from "./math";

export interface Pose {
  position: Vector3;
  rotation: Quaternion;
  fov: number;
  /** What a narrow screen gives up: 0 keeps the full width in frame, 1 keeps the full height. */
  crop: number;
  /** Shares of its width and height by which the picture moves right and up, without a turn. */
  shift: Vector2;
}

export interface RailKey {
  at: number;
  eye: readonly [number, number, number];
  look: readonly [number, number, number];
  /** Vertical field of view for a 16:9 frame, in degrees. */
  fov?: number;
  /** Camera roll in radians. */
  roll?: number;
  crop?: number;
}

const DEFAULT_FOV = 48;
const DEFAULT_CROP = 0.35;
const UP = new Vector3(0, 1, 0);
const matrix = new Matrix4();
const eye = new Vector3();
const look = new Vector3();
const rollAxis = new Vector3(0, 0, 1);
const roll = new Quaternion();

export function createPose(): Pose {
  return {
    position: new Vector3(),
    rotation: new Quaternion(),
    fov: DEFAULT_FOV,
    crop: DEFAULT_CROP,
    shift: new Vector2(),
  };
}

export function copyPose({ position, rotation, fov, crop, shift }: Pose, out: Pose = createPose()) {
  out.position.copy(position);
  out.rotation.copy(rotation);
  out.shift.copy(shift);
  return Object.assign(out, { fov, crop });
}

/** Writes the pose that lies between two others. */
export function mixPoses(from: Pose, to: Pose, amount: number, out: Pose) {
  out.position.lerpVectors(from.position, to.position, amount);
  out.rotation.slerpQuaternions(from.rotation, to.rotation, amount);
  out.fov = lerp(from.fov, to.fov, amount);
  out.crop = lerp(from.crop, to.crop, amount);
  out.shift.lerpVectors(from.shift, to.shift, amount);
}

export function aimPose(out: Pose, from: Vector3, at: Vector3, fov = DEFAULT_FOV, angle = 0) {
  out.position.copy(from);
  out.rotation.setFromRotationMatrix(matrix.lookAt(from, at, UP));
  if (angle !== 0) out.rotation.multiply(roll.setFromAxisAngle(rollAxis, angle));
  out.fov = fov;
}

/** Poses are framed for 16:9. Narrow screens open the vertical field of view to compensate. */
export function openingFor({ fov, crop }: Pick<Pose, "crop" | "fov">, aspect: number) {
  const half = Math.tan((fov * Math.PI) / 360);
  const widen = Math.max(1, (16 / 9 / aspect) ** (1 - crop));
  return clamp((Math.atan(half * widen) * 360) / Math.PI, 10, 110);
}

export function applyPose(camera: PerspectiveCamera, pose: Pose) {
  const { aspect } = camera;
  camera.position.copy(pose.position);
  camera.quaternion.copy(pose.rotation);
  camera.fov = openingFor(pose, aspect);
  camera.setViewOffset(aspect, 1, -pose.shift.x * aspect, pose.shift.y, aspect, 1);
  camera.updateMatrixWorld();
}

/** Cubic Hermite with finite-difference tangents, so uneven keyframe spacing stays smooth. */
function hermite(times: number[], values: number[], segment: number, t: number) {
  const at = (i: number) => values[clamp(i, 0, values.length - 1)] as number;
  const time = (i: number) => times[clamp(i, 0, times.length - 1)] as number;
  const slope = (i: number) => {
    const gap = time(i + 1) - time(i - 1);
    return gap === 0 ? 0 : (at(i + 1) - at(i - 1)) / gap;
  };
  const width = time(segment + 1) - time(segment);
  const t2 = t * t;
  const t3 = t2 * t;
  return (
    (2 * t3 - 3 * t2 + 1) * at(segment) +
    (t3 - 2 * t2 + t) * width * slope(segment) +
    (-2 * t3 + 3 * t2) * at(segment + 1) +
    (t3 - t2) * width * slope(segment + 1)
  );
}

/** A camera path through keyframes, sampled by scroll progress. */
export class Rail {
  private readonly times: number[];
  private readonly channels: number[][];

  constructor(keys: readonly RailKey[]) {
    this.times = keys.map((key) => key.at);
    this.channels = [
      ...[0, 1, 2].map((axis) => keys.map((key) => key.eye[axis] as number)),
      ...[0, 1, 2].map((axis) => keys.map((key) => key.look[axis] as number)),
      keys.map((key) => key.fov ?? DEFAULT_FOV),
      keys.map((key) => key.roll ?? 0),
      keys.map((key) => key.crop ?? DEFAULT_CROP),
    ];
  }

  sample(progress: number, out: Pose) {
    const last = this.times.length - 1;
    let segment = 0;
    while (segment < last - 1 && progress > (this.times[segment + 1] as number)) segment++;
    const start = this.times[segment] as number;
    const end = this.times[Math.min(segment + 1, last)] as number;
    const t = end === start ? 0 : clamp((progress - start) / (end - start));
    const [ex, ey, ez, lx, ly, lz, fov, angle, crop] = this.channels.map((channel) =>
      hermite(this.times, channel, segment, t),
    ) as [number, number, number, number, number, number, number, number, number];
    aimPose(out, eye.set(ex, ey, ez), look.set(lx, ly, lz), fov, angle);
    out.crop = crop;
    out.shift.set(0, 0);
  }
}
