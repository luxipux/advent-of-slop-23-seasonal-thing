// The paper attic: the same room, the same angles and the same shadows, cut out of paper. No WebGL, and none of the 3D code is downloaded for it.
import { add, aimed, bones, elbow, limbs, mix, norm, shadow, sub, wall, CONE, type Limb, type V3 } from '../arms.ts';
import { moonLight, moonPhase } from '../moon.ts';
import { AWAY, EYE, LAMP, ROOM, THINGS, pitchOf, thing, yawOf, type Thing, type ThingId } from '../rules.ts';
import type { Night } from '../sim.ts';
import type { Comfort, Spot, View } from './api.ts';
import { ART, YOU, type Part } from './paper.ts';

const { x: X, far: FAR, back: BACK, knee: KNEE, ridge: RIDGE } = ROOM;
/** The window: left, right, bottom, top. */
const [WL, WR, WB, WT] = [-0.55, 0.55, 1.37, 2.73];
const LAMP_POINT = LAMP as V3;
const SUN: V3 = [0.9, 1.75, 11.5];
const INK = '#150e0b';

const ease = (a: number, b: number, x: number): number => {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};
const damp = (a: number, b: number, k: number, dt: number): number => b + (a - b) * Math.exp(-k * dt);
const rand = (n: number): number => {
  const v = Math.sin(n * 127.1 + 311.7) * 43758.5453;
  return v - Math.floor(v);
};
/** Where the eyes are in something that has none: how high, and how far apart. */
const EYES: Record<ThingId, readonly [number, number]> = {
  tree: [0.7, 0.09], horse: [0.62, 0.1], coat: [0.895, 0.045], presents: [0.62, 0.08], nutcracker: [0.715, 0.036], sled: [0.72, 0.08],
  teddy: [0.7, 0.046], gingerbread: [0.274, 0.088], gramophone: [0.72, 0.05], jack: [0.81, 0.024], globe: [0.52, 0.03], stocking: [0.66, 0.035],
};
const rgb = (c: readonly number[], k = 1, a = 1): string => `rgba(${c.map((v) => Math.round(Math.min(255, v * k))).join()},${a})`;
const across = (t: Thing): number => Math.hypot(t.x - EYE[0], t.z - EYE[2]);

type Box = readonly [x0: number, x1: number, y0: number, y1: number, z0: number, z1: number, colour: readonly number[]];
const OAK = [128, 84, 50];
const DARK = [84, 54, 36];
/** What the small things stand on. */
const FURNITURE: Partial<Record<ThingId, Box[]>> = {
  globe: [[1.1, 1.13, 0, 0.4, -0.29, -0.26, DARK], [1.47, 1.5, 0, 0.4, -0.29, -0.26, DARK], [1.1, 1.13, 0, 0.4, -0.64, -0.61, DARK], [1.47, 1.5, 0, 0.4, -0.64, -0.61, DARK], [1.08, 1.52, 0.37, 0.57, -0.63, -0.27, DARK], [1.05, 1.55, 0.57, 0.62, -0.66, -0.24, OAK]],
  jack: [[-1.61, -0.99, 0.02, 0.42, -0.64, -0.2, [92, 62, 40]], [-1.63, -0.97, 0.42, 0.52, -0.66, -0.18, [116, 78, 50]]],
  gingerbread: [[-2.45, -2.41, 0, 0.58, -1.4, -1.36, DARK], [-2.2, -2.16, 0, 0.58, -1.4, -1.36, DARK], [-2.32, -2.28, 0, 0.58, -1.62, -1.58, DARK], [-2.5, -2.1, 0.57, 0.62, -1.65, -1.25, OAK]],
  gramophone: [[2.22, 2.58, 0, 0.05, -1.68, -1.32, DARK], [2.36, 2.44, 0.05, 0.62, -1.54, -1.46, DARK], [2.12, 2.68, 0.61, 0.66, -1.78, -1.22, OAK]],
  teddy: [[2.58, 2.62, 0, 1.02, -3, -2.96, OAK], [2.58, 2.62, 0, 1.02, -2.54, -2.5, OAK], [2.59, 2.61, 0.62, 0.7, -2.96, -2.54, OAK], [2.59, 2.61, 0.9, 0.98, -2.96, -2.54, OAK], [2.17, 2.21, 0, 0.42, -2.54, -2.5, OAK], [2.17, 2.21, 0, 0.42, -3, -2.96, OAK], [2.15, 2.62, 0.41, 0.46, -3, -2.5, OAK]],
};

const PATCHES = [[128, 38, 34], [44, 82, 64], [198, 176, 134], [50, 60, 98], [176, 118, 48]];
/** The quilt, with your legs under it. */
const cover = (x: number, z: number): number => {
  let y = 0.54;
  for (const s of [-1, 1]) {
    const d = (x - s * 0.15) / 0.12;
    y += (0.08 + 0.05 * Math.exp(-(((z + 1.4) / 0.12) ** 2))) * Math.exp(-d * d) * ease(-1.62, -1.5, z);
  }
  return y - Math.max(0, Math.abs(x) - 0.56) * 2.6;
};

const VINE: V3[] = Array.from({ length: 25 }, (_, i) => {
  const t = i / 24;
  const x = -2.55 + t * 5.1;
  return [x, 1.35 + (1 - Math.abs(x) / 3) * 2.1 - 0.24 - Math.abs(Math.sin(t * Math.PI * 4)) * 0.13, FAR + 0.07];
});
const BULBS = [[255, 96, 50], [255, 190, 80], [90, 214, 120], [110, 150, 255]];

interface Scenelet {
  time: number;
  run(t: number): boolean;
  done: () => void;
}
/** A thing that is not where it belongs. */
interface Loose {
  t: Thing;
  at: V3;
  turn: number;
  arms: Limb[];
  eyes: boolean;
}

export class Paper implements View {
  readonly kind = 'flat';
  readonly canvas = document.createElement('canvas');
  comfort: Comfort = { soft: false, still: false };
  onLost: () => void = () => undefined;
  onSlow: () => void = () => undefined;

  private readonly g = this.canvas.getContext('2d', { alpha: false })!;
  private readonly dim = document.createElement('canvas').getContext('2d')!;
  private readonly light = document.createElement('canvas').getContext('2d')!;
  private readonly phase = moonPhase(new Date());
  /** Where the shadows of things that stay at home fall. The flashlight never moves, it only turns. */
  private readonly casts = new Map<ThingId, V3[][]>();
  private readonly order = [...THINGS].sort((a, b) => across(b) - across(a));

  private w = 2;
  private h = 2;
  private f = 1;
  private time = 0;
  private yaw = 0;
  private pitch = -0.1;
  private want: [number, number] = [0, -0.1];
  private aim: [number, number] = [0, -0.1];
  private beam: V3 = [0, 0, -1];
  private power = 0;
  private dimmed = 1;
  /** The little lights go out when IT stands up. */
  private fairy = 1;
  private depth = 0;
  private near = 0;
  private stir = 0;
  private sway = 0;
  private arms: Limb[] = [];
  private shown = '';
  private name = '';
  private morning: number | null = null;
  private day = 0;
  private play: Scenelet | null = null;
  private loose: Loose | null = null;
  private hold: [number, number, number, number] | null = null;
  private readonly rings = Array.from({ length: 4 }, () => ({ x: 0, y: 0, age: 99, it: true }));
  // Sine and cosine of where you look, because every point needs them.
  private c = [1, 0, 1, 0];

  constructor(host: HTMLElement) {
    host.append(this.canvas);
    for (const t of THINGS) this.casts.set(t.id, ART[t.id].filter((p) => !p.glow).map((p) => this.stand(t, p, LAMP_POINT).map((q) => shadow(q))));
    this.resize();
  }

  // Looking -----------------------------------------------------------------------------------------------------------

  resize(): void {
    const b = this.canvas.parentElement!.getBoundingClientRect();
    const k = Math.min(window.devicePixelRatio || 1, 1.75);
    this.w = this.canvas.width = Math.max(2, Math.round(b.width * k));
    this.h = this.canvas.height = Math.max(2, Math.round(b.height * k));
    this.dim.canvas.width = Math.ceil(this.w / 2);
    this.dim.canvas.height = Math.ceil(this.h / 2);
    this.light.canvas.width = Math.ceil(this.w / 8);
    this.light.canvas.height = Math.ceil(this.h / 8);
    this.f = this.h / 2 / Math.tan(this.span()[1]);
  }

  span(): [number, number] {
    const v = ((this.w > this.h ? 60 : 76) * Math.PI) / 360;
    return [Math.atan((Math.tan(v) * this.w) / this.h), v];
  }

  dirAt(x: number, y: number): [number, number] {
    const b = this.canvas.getBoundingClientRect();
    const k = this.w / b.width;
    const u = ((x - b.left) * k - this.w / 2) / this.f;
    const v = (this.h / 2 - (y - b.top) * k) / this.f;
    const [cy, sy, cp, sp] = this.c as [number, number, number, number];
    const ahead = cp - v * sp;
    const up = sp + v * cp;
    return [Math.atan2(ahead * sy + u * cy, ahead * cy - u * sy), Math.atan2(up, Math.hypot(ahead, u))];
  }

  /** Right, down and away, in pixels, pixels and metres. */
  private eye(p: readonly number[]): V3 {
    const [cy, sy, cp, sp] = this.c as [number, number, number, number];
    const x = p[0]! - EYE[0];
    const y = p[1]! - EYE[1];
    const z = p[2]! - EYE[2];
    const a = x * sy - z * cy;
    return [x * cy + z * sy, y * cp - a * sp, a * cp + y * sp];
  }

  private at(p: readonly number[]): V3 {
    const [x, y, z] = this.eye(p);
    return [this.w / 2 + (this.f * x) / z, this.h / 2 - (this.f * y) / z, z];
  }

  spot(id: ThingId): Spot | null {
    const t = thing(id);
    const top = this.at([t.x, t.y + t.h, t.z]);
    if (top[2] < 0.1) return null;
    const k = this.canvas.getBoundingClientRect().width / this.w;
    return { x: top[0] * k, top: top[1] * k, foot: this.at([t.x, t.y, t.z])[1] * k };
  }

  look(yaw: number, pitch: number, aimYaw: number, aimPitch: number): void {
    this.want = [yaw, pitch];
    this.aim = [aimYaw, aimPitch];
  }

  // Pen and scissors --------------------------------------------------------------------------------------------------

  /** Adds a polygon to the current path. Cuts off what is behind you. */
  private trace(g: CanvasRenderingContext2D, points: readonly (readonly number[])[], k = 1): boolean {
    const near = 0.06;
    let e = points.map((p) => this.eye(p));
    if (e.some((p) => p[2] < near)) {
      const cut: V3[] = [];
      e.forEach((a, i) => {
        const b = e[(i + 1) % e.length]!;
        if (a[2] >= near) cut.push(a);
        if (a[2] >= near !== b[2] >= near) cut.push(mix(a, b, (near - a[2]) / (b[2] - a[2])));
      });
      e = cut;
    }
    if (e.length < 3) return false;
    e.forEach((p, i) => g[i ? 'lineTo' : 'moveTo']((this.w / 2 + (this.f * p[0]) / p[2]) * k, (this.h / 2 - (this.f * p[1]) / p[2]) * k));
    g.closePath();
    return true;
  }

  private face(points: readonly (readonly number[])[], fill: string, ink = 0): void {
    const g = this.g;
    g.beginPath();
    if (!this.trace(g, points)) return;
    g.fillStyle = fill;
    g.fill();
    if (!ink) return;
    g.strokeStyle = INK;
    g.lineWidth = ink;
    g.stroke();
  }

  private lines(pairs: readonly (readonly [V3, V3])[], colour: string, width: number): void {
    const g = this.g;
    g.beginPath();
    for (const [a, b] of pairs) {
      let p = this.eye(a);
      let q = this.eye(b);
      if (p[2] < 0.06 && q[2] < 0.06) continue;
      if (p[2] < 0.06) p = mix(p, q, (0.06 - p[2]) / (q[2] - p[2]));
      if (q[2] < 0.06) q = mix(q, p, (0.06 - q[2]) / (p[2] - q[2]));
      g.moveTo(this.w / 2 + (this.f * p[0]) / p[2], this.h / 2 - (this.f * p[1]) / p[2]);
      g.lineTo(this.w / 2 + (this.f * q[0]) / q[2], this.h / 2 - (this.f * q[1]) / q[2]);
    }
    g.strokeStyle = colour;
    g.lineWidth = width;
    g.stroke();
  }

  private box([x0, x1, y0, y1, z0, z1, c]: Box): void {
    const ink = this.ink(Math.hypot((x0 + x1) / 2, (z0 + z1) / 2 - EYE[2]));
    if (EYE[1] > y1) this.face([[x0, y1, z0], [x1, y1, z0], [x1, y1, z1], [x0, y1, z1]], rgb(c, 1.22), ink);
    if (EYE[1] < y0) this.face([[x0, y0, z0], [x1, y0, z0], [x1, y0, z1], [x0, y0, z1]], rgb(c, 0.6), ink);
    if (EYE[0] < x0) this.face([[x0, y0, z0], [x0, y0, z1], [x0, y1, z1], [x0, y1, z0]], rgb(c, 0.82), ink);
    if (EYE[0] > x1) this.face([[x1, y0, z0], [x1, y0, z1], [x1, y1, z1], [x1, y1, z0]], rgb(c, 0.82), ink);
    if (EYE[2] > z1) this.face([[x0, y0, z1], [x1, y0, z1], [x1, y1, z1], [x0, y1, z1]], rgb(c), ink);
  }

  private ink(away: number): number {
    return Math.max(0.6, (this.f * 0.0065) / Math.max(0.6, away));
  }

  /** A paper figure turned towards the flashlight, to throw a shadow, or square to your eyes, to be seen. */
  private stand(t: { x: number; y: number; z: number; h: number }, part: Part, lamp: V3 | null, turn = 0): V3[] {
    const f: V3 = lamp ? norm([t.x - lamp[0], 0, t.z - lamp[2]]) : [this.c[1]!, 0, -this.c[0]!];
    const out: V3[] = [];
    const [c, s] = [Math.cos(turn), Math.sin(turn)];
    const m = t.h / 2;
    for (let i = 0; i < part.at.length; i += 2) {
      const u = part.at[i]!;
      const v = part.at[i + 1]! - m;
      const a = u * c - v * s;
      out.push([t.x - f[2] * a, t.y + m + u * s + v * c, t.z + f[0] * a]);
    }
    return out;
  }

  private figure(t: Thing, at: V3 = [t.x, t.y, t.z], turn = 0): void {
    const g = this.g;
    const here = { x: at[0], y: at[1], z: at[2], h: t.h };
    const away = Math.hypot(at[0], at[1] + t.h / 2 - EYE[1], at[2] - EYE[2]);
    if (this.eye([at[0], at[1] + t.h / 2, at[2]])[2] < 0.2) return;
    g.lineJoin = 'round';
    for (const part of ART[t.id]) {
      if (part.glow) continue;
      this.face(this.stand(here, part, null, turn), part.fill, part.ink ? this.ink(away) : 0);
    }
  }

  private shine(p: readonly number[], size: number, c: readonly number[], k: number): void {
    const [x, y, z] = this.at(p);
    if (z < 0.1 || k <= 0) return;
    const r = Math.max(1.5, (this.f * size) / z);
    const g = this.g;
    g.fillStyle = rgb(c, 1, 0.16 * k);
    g.beginPath();
    g.arc(x, y, r * 3.4, 0, 7);
    g.fill();
    g.fillStyle = rgb(c, 1, 0.3 * k);
    g.beginPath();
    g.arc(x, y, r * 1.8, 0, 7);
    g.fill();
    g.fillStyle = rgb(c.map((v) => v * 0.5 + 128), 1, k);
    g.beginPath();
    g.arc(x, y, r, 0, 7);
    g.fill();
  }

  /** The arms themselves. You only see them when it is too late. */
  private flesh(arms: readonly Limb[]): void {
    const g = this.g;
    g.lineCap = 'round';
    for (const [colour, extra] of [[INK, 1], ['#57483b', 0.55]] as const) {
      g.strokeStyle = colour;
      for (const b of arms.flatMap(bones)) {
        const p = this.at(b.a);
        const q = this.at(b.b);
        if (p[2] < 0.1 || q[2] < 0.1) continue;
        g.lineWidth = Math.max(1, ((2 * b.r * this.f) / Math.min(p[2], q[2])) * extra);
        g.beginPath();
        g.moveTo(p[0], p[1]);
        g.lineTo(q[0], q[1]);
        g.stroke();
      }
    }
  }

  // The room ----------------------------------------------------------------------------------------------------------

  private outside(min: number): void {
    const g = this.g;
    const d = this.day;
    const open = ease(300, 312, min);
    g.save();
    g.beginPath();
    this.trace(g, [[WL, WB, FAR], [WR, WB, FAR], [WR, WT, FAR], [WL, WT, FAR]]);
    g.clip();
    const top = this.at([0, WT, FAR])[1];
    const low = this.at([0, WB, FAR])[1];
    const sky = g.createLinearGradient(0, top, 0, low);
    const blend = (a: number[], b: number[]): string => rgb(mix(a as V3, b as V3, d));
    sky.addColorStop(0, blend([10, 18, 42], [120, 138, 200]));
    sky.addColorStop(1, blend([34, 52, 92], [255, 190, 120]));
    g.fillStyle = sky;
    g.fillRect(0, 0, this.w, this.h);
    // The real moon of tonight.
    const [mx, my, mz] = this.at([0.3, 2.82, -7.2]);
    const r = (this.f * 0.2) / mz;
    const turn = this.phase * Math.PI * 2;
    const lit: [number, number][] = [];
    for (let i = 0; i <= 14; i++) lit.push([Math.sin((i / 14) * Math.PI), Math.cos((i / 14) * Math.PI)]);
    for (let i = 14; i >= 0; i--) lit.push([Math.cos(turn) * Math.sin((i / 14) * Math.PI), Math.cos((i / 14) * Math.PI)]);
    const side = Math.sin(turn) < 0 ? -1 : 1;
    g.fillStyle = `rgba(190,206,240,${0.16 * (1 - d) * moonLight(this.phase)})`;
    g.beginPath();
    g.arc(mx, my, r * 1.7, 0, 7);
    g.fill();
    g.fillStyle = `rgba(240,240,232,${1 - d * 0.7})`;
    g.beginPath();
    for (const [x, y] of lit) g.lineTo(mx + x * r * side, my - y * r);
    g.fill();
    for (let i = 0; i < 9; i++) {
      const x = -1.7 + i * 0.42 + rand(i) * 0.2;
      const h = 1.25 + rand(i + 40) * 0.55;
      this.face([[x - 0.22, 0.6, -7.2], [x + 0.22, 0.6, -7.2], [x, h + 0.3, -7.2]], blend([10, 18, 26], [92, 74, 92]));
    }
    g.fillStyle = blend([190, 206, 235], [255, 236, 224]);
    for (let i = 0; i < 46; i++) {
      const s = 0.3 + rand(i) * 0.7;
      const t = (rand(i + 9) + (this.comfort.still ? 0 : this.time) * 0.06 * s) % 1;
      const [x, y, z] = this.at([-1.6 + rand(i + 5) * 3.2 + Math.sin(this.time * 0.5 + i) * 0.05, 3.6 - t * 3, -6.6]);
      g.fillRect(x, y, (this.f * 0.022 * s) / z, (this.f * 0.022 * s) / z);
    }
    g.restore();
    const wood = '#b9aa90';
    const bar = (x0: number, x1: number, y0: number, y1: number): void => this.face([[x0, y0, FAR + 0.03], [x1, y0, FAR + 0.03], [x1, y1, FAR + 0.03], [x0, y1, FAR + 0.03]], wood, 1);
    for (const s of [-1, 1]) {
      // The wings swing out at five in the morning. Somebody lets the snow in.
      const c = Math.cos(open * 1.25) * 0.55;
      const z = FAR - Math.sin(open * 1.25) * 0.55;
      const at = (k: number, y: number): V3 => [s * (0.55 - c * k), y, FAR + (z - FAR) * k];
      const strip = (a: V3, b: V3, w: number): void => this.lines([[a, b]], wood, (this.f * w) / 5.4);
      strip(at(0, WB), at(0, WT), 0.05);
      strip(at(1, WB), at(1, WT), 0.05);
      for (const y of [WB + 0.02, 2.03, WT - 0.02]) strip(at(0, y), at(1, y), 0.045);
    }
    bar(WL - 0.09, WL, WB - 0.09, WT + 0.09);
    bar(WR, WR + 0.09, WB - 0.09, WT + 0.09);
    bar(WL - 0.09, WR + 0.09, WT, WT + 0.09);
    bar(WL - 0.17, WR + 0.17, WB - 0.05, WB);
  }

  private walls(): void {
    const g = this.g;
    const thin = Math.max(1, this.f * 0.0016);
    this.face([[-X, 0, BACK], [X, 0, BACK], [X, 0, FAR], [-X, 0, FAR]], '#9b6d44');
    const planks: [V3, V3][] = [];
    for (let x = -2.88; x < X; x += 0.24) planks.push([[x, 0, FAR], [x, 0, BACK]]);
    for (let i = 0; i < 25; i++) for (const n of [0, 1, 2]) planks.push([[-3 + i * 0.24 + 0.12 - 0.12, 0, -4.9 + n * 2 + rand(i * 3 + n) * 1.6], [-3 + i * 0.24 + 0.24, 0, -4.9 + n * 2 + rand(i * 3 + n) * 1.6]]);
    this.lines(planks, '#5f3f27', thin);
    for (const s of [-1, 1]) {
      this.face([[s * X, 0, FAR], [s * X, 0, BACK], [s * X, KNEE, BACK], [s * X, KNEE, FAR]], '#c4b592');
      this.face([[s * X, KNEE, FAR], [s * X, KNEE, BACK], [0, RIDGE, BACK], [0, RIDGE, FAR]], '#b5a585');
      const boards: [V3, V3][] = [];
      for (let i = 1; i < 14; i++) boards.push([[s * X * (1 - i / 14), KNEE + ((RIDGE - KNEE) * i) / 14, FAR], [s * X * (1 - i / 14), KNEE + ((RIDGE - KNEE) * i) / 14, BACK]]);
      this.lines(boards, '#85755a', thin);
    }
    g.beginPath();
    this.trace(g, [[-X, 0, FAR], [X, 0, FAR], [X, KNEE, FAR], [0, RIDGE, FAR], [-X, KNEE, FAR]]);
    this.trace(g, [[WL, WB, FAR], [WL, WT, FAR], [WR, WT, FAR], [WR, WB, FAR]]);
    g.fillStyle = '#d2c3a0';
    g.fill('evenodd');
    // Snowflakes on the wallpaper.
    const stars: [V3, V3][] = [];
    const flake = (put: (u: number, v: number) => V3, u: number, v: number): void => {
      for (let i = 0; i < 3; i++) {
        const a = (i * Math.PI) / 3 + 0.5;
        stars.push([put(u + Math.cos(a) * 0.04, v + Math.sin(a) * 0.04), put(u - Math.cos(a) * 0.04, v - Math.sin(a) * 0.04)]);
      }
    };
    for (let j = 0; j < 8; j++) {
      const v = 0.36 + j * 0.38;
      for (let u = -2.8 + (j % 2) * 0.2; u < 2.9; u += 0.4) {
        if (v > KNEE + (1 - Math.abs(u) / X) * (RIDGE - KNEE) - 0.12 || (Math.abs(u) < 0.72 && v > 1.2)) continue;
        flake((a, b) => [a, b, FAR + 0.005], u, v);
      }
      if (v < 1.25) for (let u = -5 + (j % 2) * 0.2; u < 0; u += 0.4) for (const s of [-1, 1]) flake((a, b) => [s * (X - 0.005), b, a], u, v);
    }
    this.lines(stars, '#a99a7b', thin);
    this.face([[-X, 0, FAR + 0.01], [X, 0, FAR + 0.01], [X, 0.13, FAR + 0.01], [-X, 0.13, FAR + 0.01]], '#dcd0b6', thin);
    for (const s of [-1, 1]) {
      this.face([[s * (X - 0.01), 0, FAR], [s * (X - 0.01), 0, BACK], [s * (X - 0.01), 0.13, BACK], [s * (X - 0.01), 0.13, FAR]], '#cdbfa3', thin);
      this.face([[s * (X - 0.02), KNEE - 0.04, FAR], [s * (X - 0.02), KNEE - 0.04, BACK], [s * (X - 0.02), KNEE + 0.03, BACK], [s * (X - 0.02), KNEE + 0.03, FAR]], '#7b5232', thin);
    }
    for (const [s, z, w, h] of [[-1, -2.2, 0.34, 0.42], [1, -2.55, 0.3, 0.38]] as const) {
      for (const [k, c] of [[1, '#8d6b35'], [0.78, '#3a2f27']] as const) {
        this.face([[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([a, b]) => [s * 2.96, 0.96 + (b! * h * k) / 2, z + (a! * w * k) / 2]), c, thin);
      }
    }
    [[1.25, 0.86, '#7e2b27'], [1.02, 0.7, '#b59c72'], [0.78, 0.54, '#35513f'], [0.52, 0.36, '#a58a66'], [0.26, 0.18, '#7e2b27']].forEach(([a, b, c]) => {
      const e: V3[] = Array.from({ length: 30 }, (_, i) => [0.5 + Math.cos((i / 30) * 6.2832) * (a as number), 0.003, -2.95 + Math.sin((i / 30) * 6.2832) * (b as number)]);
      this.face(e, c as string, thin * 0.8);
    });
    this.lines(VINE.slice(1).map((p, i) => [VINE[i]!, p] as const), '#2c4a30', (this.f * 0.07) / 5.2);
  }

  private rafter(z: number): void {
    const ink = this.ink(Math.abs(z - EYE[2]) + 1);
    for (const s of [-1, 1]) {
      this.face([[s * X, KNEE - 0.1, z - 0.09], [s * X, KNEE - 0.1, z], [0, RIDGE - 0.1, z], [0, RIDGE - 0.1, z - 0.09]], '#4f3424', ink);
      this.face([[s * X, KNEE, z], [s * X, KNEE - 0.1, z], [0, RIDGE - 0.1, z], [0, RIDGE, z]], '#6a4730', ink);
    }
  }

  /** Every shadow in one colour on its own sheet, so that two of them on top of each other are not darker. */
  private shadows(hit: V3): void {
    const g = this.dim;
    const { width, height } = g.canvas;
    const k = width / this.w;
    g.setTransform(1, 0, 0, 1, 0, 0);
    g.globalCompositeOperation = 'source-over';
    g.clearRect(0, 0, width, height);
    g.fillStyle = g.strokeStyle = '#1a0f0c';
    g.lineCap = 'round';
    const bone = (from: V3, a: V3, b: V3, r: number): void => {
      let p = shadow(a, from);
      for (let i = 1; i <= 3; i++) {
        const at = mix(a, b, i / 3);
        const q = shadow(at, from);
        const [x0, y0, z0] = this.at(p);
        const [x1, y1, z1] = this.at(q);
        p = q;
        if (z0 < 0.1 || z1 < 0.1) continue;
        const spread = Math.hypot(...sub(q, from)) / Math.hypot(...sub(at, from));
        g.lineWidth = Math.max(1, ((2 * r * spread * this.f) / z1) * k);
        g.beginPath();
        g.moveTo(x0 * k, y0 * k);
        g.lineTo(x1 * k, y1 * k);
        g.stroke();
      }
    };
    if (this.morning === null) {
      for (const t of THINGS) {
        for (const b of FURNITURE[t.id] ?? []) this.hull(g, [0, 1].flatMap((i) => [2, 3].flatMap((j) => [4, 5].map((l) => shadow([b[i] as number, b[j] as number, b[l] as number])))), k);
        if (this.loose?.t.id === t.id) {
          for (const p of ART[t.id]) if (!p.glow) this.fill(g, this.stand({ x: this.loose.at[0], y: this.loose.at[1], z: this.loose.at[2], h: t.h }, p, LAMP_POINT, this.loose.turn).map((q) => shadow(q)), k);
        } else for (const p of this.casts.get(t.id)!) this.fill(g, p, k);
      }
      for (const b of (this.loose?.arms ?? this.arms).flatMap(bones)) bone(LAMP_POINT, b.a, b.b, b.r);
      // The light ends where the cone ends.
      const [x, y, z] = this.at(hit);
      const r = ((Math.tan(CONE) * Math.hypot(...sub(hit, LAMP_POINT)) * this.f) / Math.max(0.3, z)) * k;
      const glow = g.createRadialGradient(x * k, y * k, r * 0.55, x * k, y * k, r * 1.25);
      glow.addColorStop(0, '#000');
      glow.addColorStop(1, '#0000');
      g.globalCompositeOperation = 'destination-in';
      g.fillStyle = z > 0 ? glow : '#0000';
      g.fillRect(0, 0, width, height);
    } else {
      for (const p of YOU) this.fill(g, p.at.reduce<V3[]>((o, v, i) => (i % 2 ? (o[o.length - 1]![1] = v) : o.push([v + this.sway, 0, 0.32]), o), []).map((q) => shadow(q, SUN)), k);
      for (const b of this.arms.flatMap(bones)) bone(SUN, b.a, b.b, b.r * 1.5);
    }
    this.g.globalAlpha = this.morning === null ? 0.66 * Math.min(1, this.power * this.dimmed * 1.3) : 0.72 * this.day;
    this.g.drawImage(g.canvas, 0, 0, this.w, this.h);
    this.g.globalAlpha = 1;
  }

  private fill(g: CanvasRenderingContext2D, points: V3[], k: number): void {
    g.beginPath();
    if (this.trace(g, points, k)) g.fill();
  }

  /** The outline around a few points. */
  private hull(g: CanvasRenderingContext2D, points: V3[], k: number): void {
    const p = points.map((q) => this.at(q));
    if (p.some((q) => q[2] < 0.1)) return;
    p.sort((a, b) => a[0] - b[0] || a[1] - b[1]);
    const half = (list: V3[]): V3[] => {
      const out: V3[] = [];
      for (const c of list) {
        while (out.length > 1) {
          const [a, b] = [out[out.length - 2]!, out[out.length - 1]!];
          if ((b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]) > 0) break;
          out.pop();
        }
        out.push(c);
      }
      return out.slice(0, -1);
    };
    g.beginPath();
    for (const q of [...half(p), ...half([...p].reverse())]) g.lineTo(q[0] * k, q[1] * k);
    g.fill();
  }

  private bed(): void {
    for (const s of [-1, 1]) this.box([s * 0.63 - 0.03, s * 0.63 + 0.03, 0, 0.68, -1.85, -1.79, OAK]);
    this.box([-0.62, 0.62, 0.25, 0.62, -1.84, -1.8, OAK]);
    const [nx, nz] = [8, 14];
    const at = (i: number, j: number): V3 => {
      const x = -0.68 + (1.36 * i) / nx;
      const z = -1.74 + (2.1 * j) / nz;
      return [Math.sign(x) * Math.min(Math.abs(x), 0.56 + Math.max(0, Math.abs(x) - 0.56) * 0.35), cover(x, z), z];
    };
    const thin = Math.max(1, this.f * 0.0016);
    for (let j = 0; j < nz; j++) {
      for (let i = 0; i < nx; i++) {
        const q = [at(i, j), at(i + 1, j), at(i + 1, j + 1), at(i, j + 1)] as const;
        const up = 0.92 + (q[1][1] - q[0][1]) * 1.7 + (q[0][1] - q[3][1]) * 1.2;
        this.face(q, rgb(PATCHES[Math.floor(rand(i * 7 + j * 13) * 5)]!, up), thin);
      }
    }
  }

  private hand(): void {
    const g = this.g;
    const at = (k: number): V3 => this.at(add(LAMP_POINT, this.beam, k));
    g.lineCap = 'butt';
    for (const [from, to, r, c] of [[-0.2, -0.02, 0.024, '#9b2a25'], [-0.03, 0.03, 0.04, '#b5342d'], [-0.24, -0.08, 0.05, '#35607e']] as const) {
      const p = at(from);
      const q = at(to);
      if (p[2] < 0.06 || q[2] < 0.06) continue;
      if (r === 0.05) g.lineCap = 'round';
      g.beginPath();
      g.moveTo(p[0], p[1]);
      g.lineTo(q[0], q[1]);
      g.strokeStyle = INK;
      g.lineWidth = (2 * (r + 0.004) * this.f) / q[2];
      g.stroke();
      g.strokeStyle = c;
      g.lineWidth = (2 * r * this.f) / q[2];
      g.stroke();
    }
  }

  /** The darkness, as a small picture that everything else is multiplied with. */
  private shade(hit: V3, tree: number, night: Night): void {
    const g = this.light;
    const { width: w, height: h } = g.canvas;
    const k = w / this.w;
    const d = this.day;
    g.globalCompositeOperation = 'source-over';
    g.fillStyle = rgb(mix([26, 28, 44], [150, 104, 76], d));
    g.fillRect(0, 0, w, h);
    g.globalCompositeOperation = 'lighter';
    const pool = (p: readonly number[], r: number, stops: readonly (readonly [number, string])[]): void => {
      const [x, y, z] = this.at(p);
      if (z < 0.15) return;
      const a = g.createRadialGradient(x * k, y * k, 0, x * k, y * k, Math.max(1, ((r * this.f) / z) * k));
      for (const [o, c] of stops) a.addColorStop(o, c);
      g.fillStyle = a;
      g.fillRect(0, 0, w, h);
    };
    const flicker = this.comfort.still ? 1 : 0.95 + 0.05 * Math.sin(this.time * 1.3);
    if (tree > 0) pool([-1.6, 1.05, -4.2], 2.6, [[0, rgb([190, 108, 52], tree * flicker)], [0.45, rgb([92, 48, 24], tree * flicker)], [1, '#000']]);
    pool([0, 1.95, FAR], 1.7, [[0, rgb([34, 46, 84], (1 - d) * moonLight(this.phase))], [1, '#000']]);
    const on = this.power * this.dimmed * (0.72 + 0.28 * Math.min(1, night.battery / 30));
    if (on > 0.01) {
      // Halfway between the spot on the wall and the same light on something close to you.
      const near = add(LAMP_POINT, this.beam, Math.min(2.2, Math.hypot(...sub(hit, LAMP_POINT))));
      const a = this.at(hit);
      const b = this.at(near);
      if (a[2] > 0.15 && b[2] > 0.15) {
        const r = (Math.tan(CONE) * Math.hypot(...sub(hit, LAMP_POINT)) * this.f) / a[2] + Math.hypot(a[0] - b[0], a[1] - b[1]) * 0.35;
        const [x, y] = [(a[0] * 0.65 + b[0] * 0.35) * k, (a[1] * 0.65 + b[1] * 0.35) * k];
        const s = g.createRadialGradient(x, y, 0, x, y, r * k * 1.3);
        for (const [o, l] of [[0, 1], [0.34, 0.94], [0.6, 0.72], [0.74, 0.34], [0.86, 0.11], [1, 0]] as const) s.addColorStop(o, rgb([238, 216, 172], on * l));
        g.fillStyle = s;
        g.fillRect(0, 0, w, h);
      }
      g.fillStyle = rgb([24, 19, 13], on);
      g.fillRect(0, 0, w, h);
    }
    if (d > 0) {
      g.fillStyle = rgb([150, 112, 62], d);
      this.fill(g, [[-1.45, 0.3], [1.45, 0.3], [1.45, 2.3], [-1.45, 2.3]].map(([x, y]) => shadow([x!, y!, BACK + 0.1], SUN)), k);
    }
    this.g.globalCompositeOperation = 'multiply';
    this.g.drawImage(g.canvas, 0, 0, this.w, this.h);
    this.g.globalCompositeOperation = 'lighter';
    this.g.globalAlpha = 0.07;
    this.g.drawImage(g.canvas, 0, 0, this.w, this.h);
    this.g.globalAlpha = 1;
    this.g.globalCompositeOperation = 'source-over';
  }

  private lamps(tree: number, night: Night): void {
    const g = this.g;
    g.globalCompositeOperation = 'lighter';
    const twinkle = (i: number): number => tree * (this.comfort.still ? 0.9 : 0.75 + 0.25 * Math.sin(this.time * 1.3 + i * 2.1));
    for (let i = 0; i < 26; i++) {
      const f = (i / 25) * 24;
      const a = VINE[Math.floor(f)]!;
      const p = mix(a, VINE[Math.min(24, Math.floor(f) + 1)]!, f % 1);
      this.shine([p[0], p[1] - 0.05, FAR + 0.12], 0.016, BULBS[i % 4]!, twinkle(i));
    }
    for (const t of THINGS) {
      if (this.loose?.t.id === t.id) continue;
      ART[t.id].forEach((part, i) => {
        if (part.glow) this.shine(this.stand(t, part, null)[0]!, part.glow, BULBS[i % 4]!, t.id === 'tree' ? twinkle(i) : 0.8 * (1 - this.day));
      });
    }
    if (this.loose?.eyes) {
      const { t, at } = this.loose;
      const [up, out] = EYES[t.id];
      for (const s of [-1, 1]) this.shine([at[0] + s * out, at[1] + t.h * up, at[2] + 0.02], 0.012, [255, 214, 120], 1);
    }
    g.globalCompositeOperation = 'source-over';
    const snow = ease(300, 380, night.min);
    if (snow > 0) {
      g.fillStyle = `rgba(214,222,240,${0.5 * snow})`;
      for (let i = 0; i < 70; i++) {
        const s = rand(i + 200);
        const t = (rand(i) + (this.comfort.still ? 0 : this.time) * (0.05 + 0.05 * s)) % 1;
        const go = t * (1.2 + 2.6 * rand(i + 300));
        const [x, y, z] = this.at([(rand(i + 400) - 0.5) * (1 + go) + Math.sin(this.time * 0.6 + i) * 0.1, 2.6 - t * 2.6, FAR + 0.1 + go]);
        if (z > 0.2) g.fillRect(x, y, (this.f * (0.008 + 0.008 * s)) / z, (this.f * (0.008 + 0.008 * s)) / z);
      }
    }
  }

  private clock(min: number): void {
    const at: V3 = [1.13, 0.695, -0.57];
    const [x, y, z] = this.at(at);
    if (z < 0.2) return;
    const g = this.g;
    const r = (this.f * 0.058) / z;
    for (const s of [-1, 1]) {
      g.fillStyle = '#b8923f';
      g.beginPath();
      g.arc(x + s * r * 0.6, y - r * 0.95, r * 0.34, 0, 7);
      g.fill();
    }
    g.fillStyle = '#c9a24a';
    g.beginPath();
    g.arc(x, y, r * 1.12, 0, 7);
    g.fill();
    g.fillStyle = '#efe6cd';
    g.beginPath();
    g.arc(x, y, r * 0.88, 0, 7);
    g.fill();
    g.strokeStyle = INK;
    const h = 22 + min / 60;
    for (const [a, l, w] of [[h / 12, 0.45, 0.14], [h, 0.72, 0.08]] as const) {
      g.lineWidth = r * w;
      g.beginPath();
      g.moveTo(x, y);
      g.lineTo(x + Math.sin(a * 6.28318) * r * l, y - Math.cos(a * 6.28318) * r * l);
      g.stroke();
    }
  }

  private room(night: Night): void {
    const g = this.g;
    const hit = wall(LAMP_POINT, this.beam).at;
    const tree = (1 - ease(112, 122, night.min)) * this.fairy;
    this.outside(night.min);
    this.walls();
    this.shadows(hit);
    const jobs: [number, () => void][] = [-4.95, -3.3, -1.65, 0].map((z) => [Math.abs(z - EYE[2]) + 0.7, () => this.rafter(z)]);
    for (const t of this.order) {
      jobs.push([across(t), () => {
        for (const b of FURNITURE[t.id] ?? []) this.box(b);
        if (t.id === 'globe') this.clock(night.min);
        if (t.id === 'stocking') this.lines([[[t.x, 2.5, t.z], [t.x, t.y + t.h, t.z]]], '#d8b0a0', this.ink(1));
        if (this.loose?.t.id === t.id) return;
        this.figure(t);
        if (t.id === 'presents' && this.name) this.label();
      }]);
    }
    const l = this.loose;
    if (l) jobs.push([Math.max(0.3, Math.hypot(l.at[0] - EYE[0], l.at[2] - EYE[2])), () => {
      this.flesh(l.arms);
      this.figure(l.t, l.at, l.turn);
    }]);
    jobs.push([1.25, () => this.bed()]);
    for (const [, draw] of jobs.sort((a, b) => b[0] - a[0])) draw();
    this.hand();
    this.shade(hit, tree, night);
    this.lamps(tree, night);
    g.globalAlpha = 1;
  }

  /** To whom the presents are. */
  private label(): void {
    const t = thing('presents');
    const g = this.g;
    const tag = { at: [-0.24, 0.07, 0.04, 0.07, 0.04, 0.2, -0.24, 0.2], fill: '#efe4c8', ink: true, glow: 0 };
    const q = this.stand(t, tag, null).map((p) => this.at(p));
    if (q.some((p) => p[2] < 0.2)) return;
    this.face(this.stand(t, tag, null), tag.fill, this.ink(across(t)));
    g.save();
    g.translate((q[0]![0] + q[2]![0]) / 2, (q[0]![1] + q[2]![1]) / 2);
    g.rotate(Math.atan2(q[1]![1] - q[0]![1], q[1]![0] - q[0]![0]));
    g.fillStyle = '#2a1a14';
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.font = `italic ${((this.f * 0.1) / q[0]![2]).toFixed(1)}px 'IM Fell English', Georgia, serif`;
    g.fillText(this.name, 0, 0, Math.hypot(q[1]![0] - q[0]![0], q[1]![1] - q[0]![1]) * 0.9);
    g.restore();
  }

  // Behind your lids --------------------------------------------------------------------------------------------------

  private asleep(): void {
    const g = this.g;
    const { w, h } = this;
    const glow = g.createRadialGradient(w / 2, h * 0.45, 0, w / 2, h * 0.45, Math.hypot(w, h) * 0.6);
    const warm = 0.35 * this.power + 0.65 * this.near;
    glow.addColorStop(0, rgb(mix(mix([30, 14, 24], [12, 8, 16], this.depth), [120, 34, 24], warm * 0.75)));
    glow.addColorStop(1, '#0a070e');
    g.fillStyle = glow;
    g.fillRect(0, 0, w, h);
    const drift = this.comfort.still ? 0 : this.time;
    for (let i = 0; i < 7; i++) {
      const x = w * (0.5 + 0.46 * Math.sin(drift * 0.05 * (1 + rand(i)) + i * 2.4));
      const y = h * (0.45 + 0.36 * Math.sin(drift * 0.04 * (1 + rand(i + 9)) + i * 1.7));
      g.fillStyle = rgb([[120, 60, 110], [60, 66, 140], [130, 70, 50]][i % 3]!, 1, 0.13);
      g.beginPath();
      g.arc(x, y, Math.min(w, h) * (0.05 + rand(i + 3) * 0.05), 0, 7);
      g.fill();
    }
    for (const r of this.rings) {
      const life = r.it ? 1.9 : 1.2;
      if (r.age > life) continue;
      const k = r.age / life;
      const x = w / 2 + (r.x * h) / 2;
      const y = h / 2 - (r.y * h) / 2;
      for (const [lag, size] of r.it ? ([[0, 1], [0.14, 0.72]] as const) : ([[0, 0.7]] as const)) {
        const t = Math.max(0, k - lag);
        const radius = h * (this.comfort.still ? 0.13 : 0.06 + 0.24 * Math.sqrt(t)) * size;
        g.strokeStyle = rgb(r.it ? [226, 122, 84] : [120, 140, 200], 1, 0.85 * (1 - k) ** 1.2);
        g.lineWidth = h * (r.it ? 0.016 : 0.006);
        g.beginPath();
        for (let i = 0; i <= 40; i++) {
          const a = (i / 40) * Math.PI * 2;
          const wob = 1 + 0.035 * Math.sin(a * 3 + r.x * 20) + 0.02 * Math.sin(a * 7 + lag * 9);
          g.lineTo(x + Math.cos(a) * radius * wob * 1.08, y + Math.sin(a) * radius * wob);
        }
        g.stroke();
      }
    }
  }

  /** Two lids that meet a little below the middle. */
  private lids(k: number): void {
    const g = this.g;
    const { w, h } = this;
    const meet = h * 0.56;
    g.fillStyle = '#0d080d';
    for (const s of [-1, 1]) {
      const edge = meet + s * (1 - k) * h * 0.62;
      const bend = s * (1 - k) * h * 0.34;
      g.beginPath();
      g.moveTo(-2, edge - bend);
      g.quadraticCurveTo(w / 2, edge + bend, w + 2, edge - bend);
      g.lineTo(w + 2, s < 0 ? -2 : h + 2);
      g.lineTo(-2, s < 0 ? -2 : h + 2);
      g.fill();
    }
  }

  ripple(yaw: number, dist: number, it: boolean): void {
    const r = this.rings.reduce((a, b) => (b.age > a.age ? b : a));
    r.x = Math.max(-1, Math.min(1, (yaw - this.yaw) / 1.25)) * Math.min(1.35, (this.w / this.h) * 0.8);
    r.y = 0.1 - (AWAY - dist) * 0.12 + (it ? 0 : 0.2);
    r.age = 0;
    r.it = it;
  }

  // Scenes ------------------------------------------------------------------------------------------------------------

  found(id: ThingId, done: () => void): void {
    const t = thing(id);
    const calm = this.comfort.soft || this.comfort.still;
    const home: V3 = [t.x, t.y, t.z];
    this.play = {
      time: 0,
      done,
      run: (s) => {
        if (calm) {
          // The arms come out for a moment, get embarrassed and go back in.
          const k = ease(0, 0.35, s) * (1 - ease(0.8, 1.4, s));
          this.loose = { t, at: home, turn: 0, arms: k > 0.02 ? limbs(t, 0.25 + 0.75 * k, 2, Math.sin(s * 9)) : [], eyes: false };
          this.hold = [yawOf(t), pitchOf(t) * 0.8, yawOf(t), pitchOf(t)];
          return s > 1.5;
        }
        // Up on its hands, across the wall, and out of the window.
        const u = ease(0.6, 2.2, s);
        const lift = 0.3 * ease(0, 0.4, s);
        const over: V3 = [t.x * 0.75, Math.min(1.5, KNEE + 0.2), Math.max(FAR + 0.5, t.z - 0.8)];
        const at = mix(mix(home, over, u), mix(over, [0, 1.7, FAR + 0.15], u), u);
        at[1] += lift * (1 - u) + Math.abs(Math.sin(s * 11)) * 0.06 * ease(0.5, 0.7, s);
        const turn = Math.sin(s * 11) * 0.16 * ease(0.4, 0.7, s) - Math.sign(t.x || 1) * u * 0.9;
        const body: V3 = [at[0], at[1] + t.h / 2, at[2]];
        this.loose = { t, at, turn, arms: this.crawl(body, s, t.h), eyes: false };
        const [y, p] = [Math.atan2(at[0], EYE[2] - at[2]), Math.atan2(body[1] - EYE[1], Math.hypot(at[0], at[2] - EYE[2]))];
        this.hold = [y * 0.92, p * 0.8, y, p];
        return s > 2.35;
      },
    };
  }

  /** Four arms that hold on to whatever is there. */
  private crawl(from: V3, s: number, h: number): Limb[] {
    return [[-1, -1], [1, -1], [-1, 1], [1, 1]].map(([x, y], i) => {
      const step = Math.floor(s * 5.5 + i * 0.5) * 0.7 + i;
      const dir = norm([x! * (0.8 + 0.4 * Math.sin(step)), y! * 0.7 - 0.25, -0.5 + 0.3 * Math.cos(step)]);
      const reach = wall(from, dir);
      const hand = add(from, dir, Math.min(0.95, reach.t - 0.03));
      const shoulder = add(from, [x! * 0.08, y! * h * 0.15, 0]);
      const bone = Math.max(0.2, Math.hypot(...sub(hand, shoulder)) * 0.62);
      const joint = elbow(shoulder, hand, bone, [x! * 0.4, 1, 0.5]);
      const fingers = [-1, -0.33, 0.33, 1].map((a): V3[] => {
        const q = Math.atan2(dir[1], dir[0]) + a * 0.7;
        return [0, 0.08, 0.16, 0.21].map((l) => add(hand, [Math.cos(q), Math.sin(q), 0.1], l));
      });
      return { arm: [shoulder, joint, hand], fingers, thick: 0.032 };
    });
  }

  caught(id: ThingId, done: () => void): void {
    const t = thing(id);
    const front: V3 = [0, 1.2, 3];
    const calm = this.comfort.soft || this.comfort.still;
    this.play = {
      time: 0,
      done,
      run: (s) => {
        this.fairy = 1 - ease(0.1, 0.9, s);
        const u = ease(0.2, 2.2, s);
        const v = calm ? 0 : ease(2.35, 2.72, s);
        const close = EYE[2] - Math.min(0.8, Math.max(0.3, t.h * 0.95));
        const at = mix(mix([0, 2.35 - t.h / 2, -2.3], [0, 1.95 - t.h / 2, -1.3], u), [0, EYE[1] - t.h * (t.h > 0.9 ? EYES[id][0] : 0.5), close], v);
        const wave = calm ? 0 : Math.sin(this.time * 5);
        const body = { x: at[0], y: at[1], z: at[2], w: t.w, h: t.h };
        this.loose = { t, at, turn: wave * 0.05 * u, arms: [...limbs(body, 0.6 + 0.4 * u, 2, wave, front), ...limbs(body, 1, 3, -wave, front)], eyes: true };
        const p = Math.atan2(at[1] + t.h / 2 - EYE[1], EYE[2] - at[2]);
        this.hold = [0, Math.min(0.5, p * 0.8), 0, p];
        return s > (calm ? 2.8 : 2.72);
      },
    };
  }

  dark(done: () => void): void {
    this.play = { time: 0, done, run: (s) => ((this.dimmed = 1 - ease(0, 1.6, s)), s > 2.6) };
  }

  dawn(done: () => void): void {
    this.arms = [];
    this.loose = null;
    this.morning = 0;
    this.play = { time: 0, done, run: (s) => s > 7.4 };
  }

  /** The sun is up. Your shadow does what you do, and then it does something else. */
  private wake(dt: number): void {
    const s = (this.morning! += dt);
    this.day = ease(0, 3, s);
    const lean = Math.max(-1, Math.min(1, this.aim[0]));
    this.hold = [-0.06 + lean * 0.12, 0.04, 0, 0];
    this.sway = damp(this.sway, lean * 0.3, 5, dt);
    const out = ease(3.6, 6.2, s);
    if (out > 0) this.arms = limbs({ x: this.sway, y: 0.55, z: 0.32, w: 0.2, h: 0.72 }, 0.35 + 0.65 * out, 2, this.comfort.still ? 0 : Math.sin(s * 2.2), [0, 1.6, 11.5]);
  }

  begin(): void {
    this.play = null;
    this.morning = null;
    this.day = 0;
    this.dimmed = this.fairy = 1;
    this.tidy();
  }

  private tidy(): void {
    this.loose = null;
    this.hold = null;
    this.arms = [];
    this.shown = '';
  }

  dedicate(name: string): void {
    this.name = name;
  }

  frame(night: Night, dt: number, lids: number, stare: number): void {
    this.time += dt;
    const closed = lids > 0.97;
    let scene = this.play;
    if (scene) {
      scene.time += dt;
      if (scene.run(scene.time)) {
        this.play = null;
        scene.done();
        scene = null;
      }
    }
    if (closed && !scene && this.loose) this.tidy();
    if (this.morning !== null) this.wake(dt);
    // IT only ever moves while you cannot see.
    else if (!scene && !this.loose) {
      this.stir = damp(this.stir, stare, 6, dt);
      const h = night.over ? null : night.host;
      const key = `${h ?? '-'} ${night.pose} ${night.reach.toFixed(2)}`;
      const change = key !== this.shown && (closed || !this.shown);
      if (change) this.shown = key;
      if (change || (h && key === this.shown && this.stir > 0.01)) this.arms = h ? limbs(thing(h), night.reach, night.pose, this.stir * (0.6 + 0.4 * Math.sin(this.time * 3))) : [];
    }

    const [wy, wp, ay, ap] = this.hold ?? [...this.want, ...this.aim];
    this.yaw = damp(this.yaw, wy, 10, dt);
    this.pitch = damp(this.pitch, wp, 10, dt);
    this.c = [Math.cos(this.yaw), Math.sin(this.yaw), Math.cos(this.pitch), Math.sin(this.pitch)];
    this.power = damp(this.power, (night.open || scene) && night.over !== 'dawn' ? 1 : 0, 14, dt);
    this.beam = norm(mix(aimed(ay, ap), this.beam, Math.exp(-20 * dt)));
    this.depth = damp(this.depth, night.depth, 2.5, dt);
    this.near = damp(this.near, !night.over && night.dist === 1 ? 1 : 0, 2, dt);
    for (const r of this.rings) r.age += dt;

    if (lids >= 1) this.asleep();
    else {
      this.room(night);
      if (lids > 0) this.lids(lids);
    }
  }

  shot(w: number, h: number): HTMLCanvasElement {
    const c = document.createElement('canvas');
    c.width = w;
    c.height = h;
    const k = Math.max(w / this.w, h / this.h);
    c.getContext('2d')!.drawImage(this.canvas, (w - this.w * k) / 2, (h - this.h * k) / 2, this.w * k, this.h * k);
    return c;
  }

  dispose(): void {
    this.canvas.remove();
  }
}
