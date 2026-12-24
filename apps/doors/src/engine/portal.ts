import {
  AlwaysDepth,
  AlwaysStencilFunc,
  BackSide,
  BoxGeometry,
  EqualStencilFunc,
  Frustum,
  GLSL3,
  Matrix4,
  Mesh,
  type Object3D,
  type PerspectiveCamera,
  ReplaceStencilOp,
  Scene,
  ShaderMaterial,
  Sphere,
  Vector3,
  type Vector4,
} from "three";

import type { SpaceId } from "./types";

const NEAR_REACH = 0.7;
const FAR_REACH = 0.02;
const point = new Vector3();
const normal = new Vector3();
const sphere = new Sphere();
const frustum = new Frustum();

interface PortalOptions {
  /** Doorways with the same key in two spaces are the two sides of one door. */
  key: string;
  to: SpaceId;
  /** Doorway frame in this space: origin on the sill, +Z towards the hallway. */
  frame: Matrix4;
  width: number;
  height: number;
  /** Rail progress where the visitor stands when using this doorway. */
  at: number;
  /** Fills the doorway while it is shut, on the side that does not own the moving leaf. */
  shut?: Object3D;
}

export class Portal {
  readonly key: string;
  readonly to: SpaceId;
  at: number;
  readonly width: number;
  readonly height: number;
  readonly frame: Matrix4;
  private readonly shut: Object3D | undefined;
  private opened = 0;

  constructor({ key, to, at, frame, width, height, shut }: PortalOptions) {
    this.key = key;
    this.to = to;
    this.at = at;
    this.frame = frame;
    this.width = width;
    this.height = height;
    this.shut = shut;
  }

  /** 0 is shut and hides the far side, 1 is wide open. */
  get open() {
    return this.opened;
  }

  set open(amount) {
    this.opened = amount;
    if (this.shut) this.shut.visible = amount < 0.001;
  }

  /** Whether any of the opening can be on screen. */
  inView(camera: PerspectiveCamera) {
    sphere.center.set(0, this.height / 2, 0).applyMatrix4(this.frame);
    sphere.radius = Math.hypot(this.width, this.height) / 2 + 0.1;
    matrix.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse);
    return frustum.setFromProjectionMatrix(matrix).intersectsSphere(sphere);
  }

  /** Signed distance from the doorway plane, positive on the hallway side. */
  side(position: Vector3) {
    return point.copy(position).applyMatrix4(matrix.copy(this.frame).invert()).z;
  }

  /** Carries transforms from this side of the door to the other. */
  through(other: Portal, out: Matrix4) {
    return out.copy(this.frame).invert().premultiply(other.frame);
  }

  /** Hides whatever stands between the viewer and the doorway on the far side. */
  clip(viewer: Vector3, out: Vector4) {
    const facing = this.side(viewer) > 0 ? -1 : 1;
    normal.setFromMatrixColumn(this.frame, 2).normalize().multiplyScalar(facing);
    point.setFromMatrixPosition(this.frame);
    out.set(normal.x, normal.y, normal.z, 0.01 - normal.dot(point));
  }
}

const matrix = new Matrix4();

const OPENING_VERTEX = /* glsl */ `
void main() {
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  #ifdef FAR
    gl_Position.z = gl_Position.w * 0.999999;
  #endif
}
`;

const OPENING_FRAGMENT = /* glsl */ `
layout(location = 0) out highp vec4 outColor;
layout(location = 1) out highp vec4 outInk;
void main() {
  outColor = vec4(0.0);
  outInk = vec4(0.0);
}
`;

/** Marks the visible part of a doorway in the stencil, then opens the depth buffer inside it. */
export class PortalCutter {
  readonly scene = new Scene();
  private readonly geometry = new BoxGeometry(1, 1, 1).translate(0, 0.5, -0.5);
  private readonly mark = new ShaderMaterial({
    glslVersion: GLSL3,
    vertexShader: OPENING_VERTEX,
    fragmentShader: OPENING_FRAGMENT,
    side: BackSide,
    depthWrite: false,
    colorWrite: false,
    stencilWrite: true,
    stencilRef: 1,
    stencilFunc: AlwaysStencilFunc,
    stencilZPass: ReplaceStencilOp,
  });
  private readonly clear = new ShaderMaterial({
    glslVersion: GLSL3,
    vertexShader: OPENING_VERTEX,
    fragmentShader: OPENING_FRAGMENT,
    defines: { FAR: "" },
    side: BackSide,
    depthFunc: AlwaysDepth,
    stencilWrite: true,
    stencilWriteMask: 0,
    stencilRef: 1,
    stencilFunc: EqualStencilFunc,
  });
  private readonly openings = [
    new Mesh(this.geometry, this.mark),
    new Mesh(this.geometry, this.clear),
  ];

  constructor() {
    this.openings.forEach((mesh, index) => {
      mesh.matrixAutoUpdate = false;
      mesh.frustumCulled = false;
      mesh.renderOrder = index;
      this.scene.add(mesh);
    });
  }

  /**
   * Close up, the opening becomes a box reaching away from the viewer so the near plane never
   * slices it. From further off it is flat, or it would show past the edges of a standing door.
   */
  prepare(portal: Portal, camera: PerspectiveCamera) {
    const side = portal.side(camera.position);
    const reach = Math.abs(side) < 1.4 ? NEAR_REACH : FAR_REACH;
    matrix
      .makeScale(portal.width, portal.height, side >= 0 ? reach : -reach)
      .premultiply(portal.frame);
    for (const mesh of this.openings) mesh.matrix.copy(matrix);
    return this.scene;
  }

  dispose() {
    this.geometry.dispose();
    this.mark.dispose();
    this.clear.dispose();
  }
}
