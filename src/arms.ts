// The shape of IT, and where its shadow lands. Plain numbers, shared by the 3D room, the flat room and the tests.
import { EYE, LAMP, ROOM, THINGS, yawOf, type Thing } from './rules.ts';

export type V3 = [number, number, number];
export const add = (a: V3, b: V3, k = 1): V3 => [a[0] + b[0] * k, a[1] + b[1] * k, a[2] + b[2] * k];
export const sub = (a: V3, b: V3): V3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
export const dot = (a: V3, b: V3): number => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
export const len = (a: V3): number => Math.hypot(...a);
export const norm = (a: V3): V3 => {
  const l = len(a) || 1;
  return [a[0] / l, a[1] / l, a[2] / l];
};
export const mix = (a: V3, b: V3, t: number): V3 => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];

/** The attic as planes that all face the inside. The room is convex, so this is all the collision it needs. */
const slope = norm([ROOM.ridge - ROOM.knee, -ROOM.x, 0]);
export const PLANES: readonly { n: V3; d: number }[] = [
  { n: [0, 1, 0], d: 0 },
  { n: [1, 0, 0], d: ROOM.x },
  { n: [-1, 0, 0], d: ROOM.x },
  { n: [0, 0, 1], d: -ROOM.far },
  { n: [0, 0, -1], d: ROOM.back },
  { n: slope, d: -slope[1] * ROOM.ridge },
  { n: [-slope[0], slope[1], 0], d: -slope[1] * ROOM.ridge },
];

/** Where a ray from inside the room meets a wall, the floor or the roof. */
export function wall(from: V3, dir: V3): { at: V3; t: number; n: V3 } {
  let t = Infinity;
  let n: V3 = [0, 1, 0];
  for (const p of PLANES) {
    const v = dot(p.n, dir);
    if (v > -1e-9) continue;
    const k = (dot(p.n, from) + p.d) / -v;
    if (k < t) {
      t = k;
      n = p.n;
    }
  }
  return { at: add(from, dir, t), t, n };
}

/** Pushes a point back into the room. */
export function inside(p: V3, margin: number): V3 {
  let q = p;
  for (let i = 0; i < 2; i++) {
    for (const pl of PLANES) {
      const gap = dot(pl.n, q) + pl.d - margin;
      if (gap < 0) q = add(q, pl.n, -gap);
    }
  }
  return q;
}

/** Two bones of the same length between two points, with the joint pushed towards `pole`. */
export function elbow(a: V3, b: V3, bone: number, pole: V3): V3 {
  const d = sub(b, a);
  const l = len(d);
  const axis = norm(d);
  const p = norm(add(pole, axis, -dot(pole, axis)));
  return add(mix(a, b, 0.5), p, Math.sqrt(Math.max(0, bone * bone - (l * l) / 4)));
}

export interface Limb {
  /** Shoulder, elbow, wrist. */
  arm: V3[];
  fingers: V3[][];
  thick: number;
}

/** The arms of IT behind a thing. `s` is how far it lets them out, `curl` moves one finger. */
export function limbs(t: Pick<Thing, 'x' | 'y' | 'z' | 'w' | 'h'>, s: number, pose: number, curl = 0, lamp: V3 = LAMP as V3): Limb[] {
  const f = norm([t.x - lamp[0], 0, t.z - lamp[2]]);
  const r: V3 = [-f[2], 0, f[0]];
  const far = Math.hypot(t.x - lamp[0], t.z - lamp[2]);
  const k = Math.min(1.05, Math.max(0.21, far / 4.2)) * (0.85 + 0.15 * s);
  const m = k * (0.2 + 0.46 * s);
  const mid: V3 = add([t.x, t.y, t.z], f, 0.06);
  /** Sideways, up. */
  const at = (side: number, up: number): V3 => inside(add(add(mid, r, side), [0, 1, 0], up), 0.07);
  const { w, h } = t;

  return [-1, 1].map((side, n) => {
    let hand: V3;
    let dir: [number, number];
    let pole: [number, number];
    let slack = 1.12;
    if (pose === 4 ? n === 1 : pose === 0) {
      hand = at(side * (w * 0.7 + 0.28 * m), h + 0.36 * m);
      dir = [0.35, 0.95];
      pole = [1, -0.2];
    } else if (pose === 1 && n === 0) {
      hand = at(side * (w * 0.5 + 0.14 * m), h + 0.6 * m);
      dir = [0.85, -0.2];
      pole = [1, 0.2];
    } else if (pose === 1 || pose === 4) {
      hand = at(side * (w + 0.3 * m), h * 0.76);
      dir = [0.4, -0.9];
      pole = [0.6, 1];
      slack = 1.3;
    } else if (pose === 2) {
      hand = at(side * (w * 0.5 + 0.18 * m), h + 0.52 * m);
      dir = [0.6, 0.75];
      pole = [1, 0.1];
    } else {
      hand = at(side * (w + 0.34 * m), h * 0.6);
      dir = [0.3, -0.95];
      pole = [0.6, 1];
      slack = 1.4;
    }
    const shoulder = at(side * Math.min(w * 0.6, 0.16), h * 0.6);
    const bone = Math.max(0.2 * k, (len(sub(hand, shoulder)) / 2) * slack);
    const joint = inside(elbow(shoulder, hand, bone, add([0, pole[1], 0], r, side * pole[0])), 0.05);
    const base = Math.atan2(dir[1], dir[0]);
    const fingers: V3[][] = [];
    for (let i = 0; i < 5; i++) {
      const thumb = i === 4;
      let a = base + (thumb ? -1.25 : (i - 1.5) * 0.36);
      const size = k * (0.72 + 0.28 * s) * (thumb ? 0.7 : 1 - Math.abs(i - 1.4) * 0.07);
      let p = hand;
      const line: V3[] = [p];
      for (const [j, l] of [0.09, 0.13, 0.11, 0.09].entries()) {
        p = add(add(p, r, side * Math.cos(a) * l * size), [0, 1, 0], Math.sin(a) * l * size);
        line.push(inside(p, 0.03));
        a -= (thumb ? 0.15 : 0.2) + (i === 1 && n === 1 && j > 0 ? curl * 0.6 : 0);
      }
      fingers.push(line);
    }
    return { arm: [shoulder, joint, hand], fingers, thick: 0.034 * k };
  });
}

/** Every bone as a pair of points with a thickness. */
export function bones(l: Limb): { a: V3; b: V3; r: number }[] {
  const out: { a: V3; b: V3; r: number }[] = [];
  l.arm.slice(1).forEach((b, i) => out.push({ a: l.arm[i]!, b, r: l.thick * (i ? 0.85 : 1) }));
  for (const f of l.fingers) f.slice(1).forEach((b, i) => out.push({ a: f[i]!, b, r: l.thick * [0.62, 0.48, 0.4, 0.3][i]! }));
  return out;
}

/** Where the flashlight throws the shadow of a point. */
export const shadow = (p: V3, lamp: V3 = LAMP as V3): V3 => wall(lamp, norm(sub(p, lamp))).at;
/** Yaw and pitch of a point, seen from the pillow. */
export const seen = (p: V3): [number, number] => {
  const d = sub(p, EYE as V3);
  return [Math.atan2(d[0], -d[2]), Math.atan2(d[1], Math.hypot(d[0], d[2]))];
};

/** The outline of a thing, facing the flashlight. */
export function outline(t: Thing): V3[] {
  const f = norm([t.x - LAMP[0], 0, t.z - LAMP[2]]);
  const r: V3 = [-f[2], 0, f[0]];
  return [-1, 1].flatMap((x) => [0, 1].map((y) => add(add([t.x, t.y, t.z], r, x * t.w), [0, 1, 0], y * t.h)));
}

/** What the flashlight points at, from the pillow: the nearest thing under the spot, or the closest one next to it. */
export function pick(yaw: number, pitch: number, slack = 0.05): Thing | null {
  let best: Thing | null = null;
  let score = slack;
  for (const t of [...THINGS].sort((a, b) => a.ring - b.ring)) {
    const d = Math.hypot(t.x - EYE[0], t.z - EYE[2]);
    const half = Math.atan(t.w / d);
    const lo = Math.atan2(t.y - EYE[1], d);
    const hi = Math.atan2(t.y + t.h - EYE[1], d);
    const off = Math.hypot(Math.max(0, Math.abs(yaw - yawOf(t)) - half), Math.max(0, lo - pitch, pitch - hi));
    if (off < score) {
      best = t;
      score = off;
    }
  }
  return best;
}

/** You point at what you see, so the flashlight turns towards that thing and not towards the wall behind it. */
export function aimed(yaw: number, pitch: number): V3 {
  const dir: V3 = [Math.sin(yaw) * Math.cos(pitch), Math.sin(pitch), -Math.cos(yaw) * Math.cos(pitch)];
  const t = pick(yaw, pitch);
  const at = t ? add(EYE as V3, dir, Math.hypot(t.x - EYE[0], t.y + t.h / 2 - EYE[1], t.z - EYE[2])) : wall(EYE as V3, dir).at;
  return norm(sub(at, LAMP as V3));
}

/** How wide the flashlight shines, in radians from the middle to where it is still bright. */
export const CONE = 0.44;

/** Degrees of arm shadow you can see from bed when you point the flashlight at the thing, past the thing itself and past its own honest shadow. */
export function telltale(t: Thing, s: number, pose: number): number {
  const quad = (ps: V3[]): [number, number][] => [ps[0]!, ps[1]!, ps[3]!, ps[2]!].map(seen);
  const covers = (q: [number, number][], [x, y]: [number, number]): boolean => {
    let odd = false;
    q.forEach(([ax, ay], i) => {
      const [bx, by] = q[(i + 1) % 4]!;
      if (ay > y !== by > y && x < ((bx - ax) * (y - ay)) / (by - ay) + ax) odd = !odd;
    });
    return odd;
  };
  const hides = [quad(outline(t)), quad(outline(t).map((p) => shadow(p)))];
  const beam = norm(sub([t.x, t.y + t.h * 0.55, t.z], LAMP as V3));
  let sum = 0;
  for (const b of limbs(t, s, pose).flatMap(bones)) {
    const n = 6;
    for (let i = 0; i < n; i++) {
      if (dot(norm(sub(mix(b.a, b.b, (i + 0.5) / n), LAMP as V3)), beam) < Math.cos(CONE)) continue;
      const p = seen(shadow(mix(b.a, b.b, i / n)));
      const q = seen(shadow(mix(b.a, b.b, (i + 1) / n)));
      if (hides.some((h) => covers(h, p))) continue;
      sum += Math.hypot((q[0] - p[0]) * Math.cos(p[1]), q[1] - p[1]);
    }
  }
  return (sum * 180) / Math.PI;
}
