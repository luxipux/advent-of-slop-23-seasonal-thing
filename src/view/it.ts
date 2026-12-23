// IT. Most of the time you only get the shadow: the arms are drawn into the shadow maps and nowhere else.
import { DynamicDrawUsage, Group, InstancedMesh, LatheGeometry, Matrix4, MeshBasicMaterial, MeshStandardMaterial, Object3D, Quaternion, Vector2, Vector3 } from 'three';
import { bones, elbow, inside, limbs, norm, sub, wall, type Limb, type V3 } from '../arms.ts';
import type { Thing } from '../rules.ts';
import { patch } from './shared.ts';

const MAX = 4 * 22;
const UP = new Vector3(0, 1, 0);

/** One bone, one metre long: thick at the ends, like something you would find in a Sunday roast. */
const BONE = new LatheGeometry(
  ([[0, -0.02], [0.75, -0.015], [1.18, 0.02], [1.2, 0.06], [0.86, 0.14], [0.7, 0.4], [0.68, 0.62], [0.84, 0.86], [1.12, 0.95], [1.08, 0.99], [0.6, 1.02], [0, 1.02]] as const).map(
    ([r, y]) => new Vector2(r, y),
  ),
  12,
);

export class It {
  readonly group = new Group();
  private readonly arms: InstancedMesh;
  private readonly ghost = new MeshBasicMaterial({ colorWrite: false, depthWrite: false });
  private readonly skin = patch(new MeshStandardMaterial({ color: 0x1b1512, roughness: 0.55 }), {
    key: 'it',
    color: 'diffuseColor.rgb *= .5 + 1.1 * fbm3(vW * vec3(30., 9., 30.));',
    roughness: 'roughnessFactor = .35 + .5 * fbm3(vW * 26.);',
    height: 'hgt = fbm3(vW * vec3(46., 12., 46.)) * .006;',
  });
  private readonly m = new Matrix4();
  private readonly q = new Quaternion();
  private readonly a = new Vector3();
  private readonly d = new Vector3();
  private readonly s = new Vector3();

  constructor() {
    this.arms = new InstancedMesh(BONE, this.ghost, MAX);
    this.arms.instanceMatrix.setUsage(DynamicDrawUsage);
    this.arms.castShadow = true;
    this.arms.frustumCulled = false;
    this.arms.count = 0;
    this.group.add(this.arms);
  }

  get visible(): boolean {
    return this.arms.material === this.skin;
  }

  draw(list: Limb[], visible: boolean, thick = 1): void {
    let n = 0;
    for (const b of list.flatMap(bones)) {
      if (n === MAX) break;
      this.a.fromArray(b.a);
      this.d.fromArray(b.b).sub(this.a);
      const l = this.d.length();
      if (l < 1e-4) continue;
      this.q.setFromUnitVectors(UP, this.d.divideScalar(l));
      const r = b.r * thick;
      this.arms.setMatrixAt(n++, this.m.compose(this.a, this.q, this.s.set(r, l, r)));
    }
    this.arms.count = n;
    this.arms.instanceMatrix.needsUpdate = true;
    this.arms.material = visible ? this.skin : this.ghost;
    this.arms.receiveShadow = visible;
  }

  /** Behind a thing, pretending. */
  hide(t: Thing, s: number, pose: number, curl: number): void {
    this.draw(limbs(t, s, pose, curl), false);
  }

  gone(): void {
    this.arms.count = 0;
  }

  dispose(): void {
    this.arms.dispose();
    this.ghost.dispose();
    this.skin.dispose();
  }
}

/** A hand that is flat on a surface with the fingers spread. */
function hand(at: V3, n: V3, forward: V3, size: number): V3[][] {
  const f = new Vector3(...forward).addScaledVector(new Vector3(...n), -new Vector3(...forward).dot(new Vector3(...n))).normalize();
  const side = new Vector3(...n).cross(f);
  return [0, 1, 2, 3, 4].map((i) => {
    const a = (i - 2) * 0.55;
    const dir = f.clone().multiplyScalar(Math.cos(a)).addScaledVector(side, Math.sin(a));
    const line: V3[] = [];
    for (const [l, up] of [[0, 0.03], [0.09, 0.07], [0.2, 0.055], [0.29, 0.02], [0.35, 0.005]] as const) {
      line.push(inside([at[0] + dir.x * l * size + n[0] * up, at[1] + dir.y * l * size + n[1] * up, at[2] + dir.z * l * size + n[2] * up], 0.004));
    }
    return line;
  });
}

const smooth = (a: number, b: number, x: number): number => {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};

export interface Pose {
  at: Vector3;
  turn: Quaternion;
  limbs: Limb[];
}

/** The way out: up the nearest wall, along the roof and over your head. `u` goes from 0 to 1. */
export function escape(t: Thing, home: Quaternion, u: number): Pose {
  const side = t.x < 0 ? -1 : 1;
  const mid = 1.25;
  const phi0 = Math.atan2(t.y - mid, Math.abs(t.x) + 0.2);
  const phi = (v: number): number => phi0 + (Math.PI * 0.52 - phi0) * smooth(0, 0.92, v);
  const z = (v: number): number => t.z + (0.9 - t.z) * (0.12 * v + 0.88 * v * v);
  const surface = (v: number, dz = 0, dphi = 0): { at: V3; n: V3 } => {
    const a = phi(Math.min(1.15, Math.max(0, v))) + dphi;
    return wall([0, mid, Math.min(1.1, Math.max(-5.1, z(Math.max(0, v)) + dz))], [Math.cos(a) * side, Math.sin(a), 0]);
  };
  const loose = smooth(0, 0.22, u);
  const s = surface(u);
  const n = new Vector3();
  for (const d of [-0.3, -0.12, 0, 0.12, 0.3]) n.add(new Vector3(...surface(u, 0, d).n));
  n.normalize();
  const lift = 0.42 * smooth(0, 0.1, u);
  const start = new Vector3(t.x, t.y + lift, t.z);
  const at = start.lerp(new Vector3(...s.at).addScaledVector(n, 0.4), loose);
  const ahead = new Vector3(...surface(u + 0.05).at).sub(new Vector3(...surface(u - 0.05).at)).normalize();
  const right = ahead.clone().cross(n).normalize();
  const back = right.clone().cross(n).normalize();
  const m = new Matrix4().makeBasis(right, n, back);
  const turn = home.clone().slerp(new Quaternion().setFromRotationMatrix(m), loose);
  at.addScaledVector(n, 0.03 * Math.sin(u * 60));

  const stride = 7;
  const list = [0, 1, 2, 3].map((i): Limb => {
    const off = [0, 0.5, 0.75, 0.25][i]!;
    const front = i < 2 ? 1 : -1;
    const lr = i % 2 ? 1 : -1;
    const k = u * stride + off;
    const step = Math.floor(k);
    const go = smooth(0, 0.45, k - step);
    const hold = (j: number): { at: V3; n: V3 } => surface((j - off + 0.5) / stride + front * 0.035 + 0.02, lr * 0.42, lr * 0.08 * front);
    const p = hold(step - 1);
    const q = hold(step);
    const f = new Vector3(...p.at).lerp(new Vector3(...q.at), go).addScaledVector(new Vector3(...q.n), Math.sin(go * Math.PI) * 0.22);
    const floor = new Vector3(t.x + lr * (t.w + 0.35), Math.max(0, t.y - 0.1), t.z + front * 0.28);
    const foot = floor.lerp(f, loose).toArray() as V3;
    const shoulder = at.clone().addScaledVector(right, lr * Math.min(0.14, t.w * 0.6)).addScaledVector(back, -front * 0.1).addScaledVector(n, Math.min(0.2, t.h * 0.3));
    const sh = shoulder.toArray() as V3;
    const reach = Math.max(0.42, (shoulder.distanceTo(new Vector3(...foot)) / 2) * 1.15);
    const joint = inside(elbow(sh, foot, reach, n.clone().multiplyScalar(1.4).addScaledVector(right, lr * 0.8).toArray() as V3), 0.04);
    return { arm: [sh, joint, foot], fingers: hand(foot, loose > 0.4 ? q.n : [0, 1, 0], ahead.toArray() as V3, 0.75), thick: 0.032 };
  });
  return { at, turn, limbs: list };
}

/** Above your bed. `u` from 0 to 1 it comes down, `v` from 0 to 1 it arrives. */
export function looming(t: Thing, eye: V3, u: number, v: number, time: number): Pose {
  const sway = Math.sin(time * 0.9) * 0.05;
  const top = new Vector3(sway, 3.1 - 0.75 * u - t.h * 0.25, -1.5 + 0.25 * u);
  const face = new Vector3(eye[0], eye[1] + 0.25, eye[2] - 0.5);
  const at = top.clone().lerp(face, v * v);
  const o = new Object3D();
  // Upside down, with its face to you.
  o.rotation.set(Math.PI - 0.35, 0, sway * 2 + 0.12, 'YXZ');
  o.rotateY(Math.PI);
  const list = [0, 1, 2, 3].map((i): Limb => {
    const lr = i % 2 ? 1 : -1;
    const sh: V3 = [at.x + lr * Math.min(0.16, t.w * 0.7), at.y - 0.05, at.z];
    if (i < 2) {
      const w = wall([0, 1.6, -1.9], norm([lr * 0.75, 1, -0.2]));
      const reach = Math.max(0.55, (Math.hypot(...sub(w.at, sh)) / 2) * 1.12);
      return { arm: [sh, inside(elbow(sh, w.at, reach, [lr, -0.6, 0.1]), 0.04), w.at], fingers: hand(w.at, w.n, [lr * 0.4, 0.2, 1], 0.9), thick: 0.034 };
    }
    const h: V3 = [lr * (0.62 - 0.3 * v) + sway, 1.75 - 0.2 * u - 0.25 * v, -0.75 + 0.45 * v];
    const reach = Math.max(0.5, (Math.hypot(...sub(h, sh)) / 2) * 1.2);
    const fingers = [0, 1, 2, 3, 4].map((j) => {
      const a = (j - 2) * 0.42 + Math.sin(time * 1.4 + j) * 0.05;
      const line: V3[] = [];
      for (const [l, dn] of [[0, 0], [0.1, 0.0], [0.21, 0.05], [0.3, 0.13], [0.36, 0.22]] as const) line.push([h[0] + Math.sin(a) * l - lr * dn * 0.4, h[1] - dn * 0.9 + 0.02, h[2] + Math.cos(a) * l * 0.8]);
      return line;
    });
    return { arm: [sh, elbow(sh, h, reach, [lr, 0.5, -0.1]), h], fingers, thick: 0.034 };
  });
  return { at, turn: o.quaternion.clone(), limbs: list };
}
