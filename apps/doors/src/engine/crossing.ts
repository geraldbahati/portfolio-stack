import { CatmullRomCurve3, Matrix4, Quaternion, type Vector2, Vector3 } from "three";

import { clamp, easeInOut, lerp, smooth } from "./math";
import type { Portal } from "./portal";
import { mixPoses, type Pose } from "./rail";
import type { Space } from "./types";

const EYE = 1.5;
const APPROACH = 1.9;
const WIDE = 64;
/** Seconds that it takes to get back to the door from anywhere in a room, and those before the walk. */
const RETREAT = 1.2;
const BEFORE = 0.35;
/** Metres of way back that blur the picture as much as it gets. */
const FAR = 24;
/** Looking from the hallway into the room, on the way in and on the way out. */
const INWARDS = new Quaternion();
const SILL = new Vector3(0, EYE, 0);
const UP = new Vector3(0, 1, 0);
const matrix = new Matrix4();
const inverse = new Quaternion();
const towards = new Quaternion();
const scale = new Vector3();

/** Somewhere in a room, and how far along its rail that is. */
interface Place {
  pose: Pose;
  progress: number;
}

/**
 * One flight through a doorway: into a room, or backing out of it with the room still in view.
 * Everything is expressed in the doorway's own frame.
 */
export class Crossing {
  crossed = false;
  /** Whether the door is falling shut behind the visitor. */
  shutting = false;
  private elapsed = 0;
  private readonly duration: number;
  private readonly direction: number;
  private readonly curve: CatmullRomCurve3;
  private readonly alignAt: number;
  private readonly sillAt: number;
  private readonly start = new Quaternion();
  private readonly end = new Quaternion();
  private readonly startFov: number;
  private readonly endFov: number;
  private readonly startCrop: number;
  private readonly endCrop: number;
  private readonly startShift: Vector2;
  private readonly endShift: Vector2;
  private readonly entryTurn = new Quaternion();
  private readonly exitTurn = new Quaternion();
  private readonly retreat: number;
  /** How much faster they already are than on average. */
  private readonly momentum: number;

  /**
   * `inside` is where the visitor has got to, for those who first have to go back to the door. Others
   * may already be on their way, at so many metres per second.
   */
  constructor(
    readonly from: Space,
    readonly to: Space,
    readonly entry: Portal,
    readonly exit: Portal,
    departure: Pose,
    arrival: Pose,
    private readonly inside?: Place,
    speed = 0,
  ) {
    this.retreat = inside?.pose.position.distanceTo(departure.position) ?? 0;
    if (inside) this.elapsed = -BEFORE;
    entry.frame.decompose(scale, this.entryTurn, scale);
    exit.frame.decompose(scale, this.exitTurn, scale);
    const origin = toLocal(departure, entry.frame, this.entryTurn, this.start);
    const landing = toLocal(arrival, exit.frame, this.exitTurn, this.end);
    this.direction = origin.z >= 0 ? 1 : -1;
    this.startFov = departure.fov;
    this.endFov = arrival.fov;
    this.startCrop = departure.crop;
    this.endCrop = arrival.crop;
    this.startShift = departure.shift.clone();
    this.endShift = arrival.shift.clone();

    const align = new Vector3(
      0,
      EYE,
      this.direction * Math.min(APPROACH, Math.abs(origin.z) * 0.7),
    );
    this.curve = new CatmullRomCurve3([origin, align, SILL, landing], false, "centripetal");
    const lengths = this.curve.getLengths(90);
    const total = lengths[90] as number;
    this.alignAt = (lengths[30] as number) / total;
    this.sillAt = (lengths[60] as number) / total;
    this.duration = clamp(1.5 + total * 0.13, 1.9, 3.2);
    this.momentum = inside ? 0 : clamp((speed * this.duration) / total, 0, 2);
  }

  /** Out of a room, with the eyes still on it. */
  get out() {
    return this.direction < 0;
  }

  /** 0..1 along the flight. */
  get progress() {
    return clamp(this.elapsed / this.duration);
  }

  /** Peaks on the way back to the door, and as the visitor passes the sill. */
  get rush() {
    const { alignAt, returned, sillAt, travelled } = this;
    const back = Math.sin(returned * Math.PI) * clamp(this.retreat / FAR);
    const sill =
      smooth(travelled, alignAt * 0.6, sillAt) *
      (1 - smooth(travelled, sillAt, lerp(sillAt, 1, 0.7)));
    return Math.max(back, sill);
  }

  /** How much the view leans towards the pointer: as usual at both ends, and not at all on the sill. */
  get leaning() {
    return 1 - smooth(this.progress, 0, 0.35) + smooth(this.progress, 0.65, 1);
  }

  /** How far along its rail the visitor is in the space that they leave. */
  get place() {
    return this.inside ? lerp(this.inside.progress, this.entry.at, this.returned) : this.entry.at;
  }

  /** 0..1 on the way back to the door. */
  get returned() {
    return this.inside ? smooth(this.elapsed, -BEFORE, RETREAT - BEFORE) : 1;
  }

  private get travelled() {
    const { momentum, progress: t } = this;
    // The more of it they bring along, the less there is of a start.
    const running = momentum * (t ** 3 - 2 * t ** 2 + t) + (3 - 2 * t) * t ** 2;
    return lerp(easeInOut(t), running, Math.min(1, momentum));
  }

  /** Moves along the path and writes the pose in whichever space the visitor is now in. */
  advance(dt: number, out: Pose) {
    this.elapsed += dt;
    const u = this.travelled;
    this.curve.getPointAt(u, out.position);
    if (u < this.sillAt) {
      towards.copy(INWARDS);
      // The door stays in view on the way in, however far down the hallway it is.
      if (this.direction > 0) {
        towards.setFromRotationMatrix(matrix.lookAt(out.position, SILL, UP));
        towards.slerp(
          INWARDS,
          smooth(u, this.alignAt * 0.35, lerp(this.alignAt, this.sillAt, 0.5)),
        );
      }
      out.rotation.slerpQuaternions(this.start, towards, smooth(u, 0, this.alignAt * 0.6));
      out.fov = lerp(this.startFov, WIDE, smooth(u, 0, this.sillAt));
    } else {
      out.rotation.slerpQuaternions(INWARDS, this.end, smooth(u, this.sillAt, 1));
      out.fov = lerp(WIDE, this.endFov, smooth(u, this.sillAt, 1));
    }
    out.crop = lerp(this.startCrop, this.endCrop, smooth(u));
    out.shift
      .copy(this.startShift)
      .multiplyScalar(1 - smooth(u, 0, this.sillAt))
      .addScaledVector(this.endShift, smooth(u, this.sillAt, 1));
    this.crossed = out.position.z * this.direction <= 0;
    const frame = this.crossed ? this.exit.frame : this.entry.frame;
    out.position.applyMatrix4(frame);
    out.rotation.premultiply(this.crossed ? this.exitTurn : this.entryTurn);
    if (this.inside && !this.crossed) mixPoses(out, this.inside.pose, 1 - this.returned, out);
    return this.progress === 1;
  }
}

function toLocal(pose: Pose, frame: Matrix4, turn: Quaternion, rotation: Quaternion) {
  rotation.copy(inverse.copy(turn).invert()).multiply(pose.rotation);
  return pose.position.clone().applyMatrix4(frame.clone().invert());
}
