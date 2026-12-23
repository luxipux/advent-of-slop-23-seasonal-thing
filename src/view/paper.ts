// The twelve suspects again, cut out of paper. Every figure is a pile of flat shapes: x to the right, y up from what it stands on, in metres.
import type { ThingId } from '../rules.ts';

export interface Part {
  /** x and y of every corner. */
  at: number[];
  fill: string;
  /** Has an outline. */
  ink: boolean;
  /** Not a shape but a little light, this big. */
  glow: number;
}

const RED = '#b32a26';
const GREEN = '#2b6e44';
const GOLD = '#d5a53a';
const CREAM = '#e9dcbd';
const BLACK = '#26201f';
const OAK = '#80543a';

class Cut {
  readonly parts: Part[] = [];

  poly(fill: string, at: number[], ink = true): this {
    this.parts.push({ at, fill, ink, glow: 0 });
    return this;
  }
  /** The same shape on both sides. */
  twin(fill: string, at: number[], ink = true): this {
    return this.poly(fill, at, ink).poly(fill, at.map((v, i) => (i % 2 ? v : -v)), ink);
  }
  box(fill: string, x: number, y: number, w: number, h: number, ink = true): this {
    return this.poly(fill, [x, y, x + w, y, x + w, y + h, x, y + h], ink);
  }
  ball(fill: string, x: number, y: number, r: number, tall = 1, turn = 0, ink = true): this {
    const at: number[] = [];
    const n = r > 0.03 ? 18 : 9;
    for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI * 2;
      const [u, v] = [Math.cos(a) * r, Math.sin(a) * r * tall];
      at.push(x + u * Math.cos(turn) - v * Math.sin(turn), y + u * Math.sin(turn) + v * Math.cos(turn));
    }
    return this.poly(fill, at, ink);
  }
  /** A strip that follows a line. */
  rope(fill: string, width: number, line: number[], ink = true): this {
    const left: number[] = [];
    const right: number[] = [];
    for (let i = 0; i < line.length; i += 2) {
      const a = Math.max(0, i - 2);
      const b = Math.min(line.length - 2, i + 2);
      const [dx, dy] = [line[b]! - line[a]!, line[b + 1]! - line[a + 1]!];
      const k = width / 2 / (Math.hypot(dx, dy) || 1);
      left.push(line[i]! - dy * k, line[i + 1]! + dx * k);
      right.unshift(line[i]! + dy * k, line[i + 1]! - dx * k);
    }
    return this.poly(fill, [...left, ...right], ink);
  }
  light(x: number, y: number, size: number): this {
    this.parts.push({ at: [x, y], fill: '', ink: false, glow: size });
    return this;
  }
}

const tree = new Cut().box('#5b3b28', -0.045, 0.14, 0.09, 0.25).poly(RED, [-0.2, 0.18, -0.16, 0, 0.16, 0, 0.2, 0.18]);
for (let i = 0; i < 5; i++) {
  const y = 0.26 + i * 0.32;
  const w = 0.62 * (1 - i / 5.6);
  const at = [0, y + 0.56];
  const n = 5;
  for (let j = 0; j <= n * 2; j++) at.push(w * (1 - j / n) + 0.02 * (j % 2 ? 1 : 0), y + (j % 2 ? 0.07 : 0) + 0.05 * Math.abs(1 - j / n));
  tree.poly(['#245c3a', '#2a6641', '#2f7048', '#35794e', '#3b8255'][i]!, at);
}
for (let i = 0; i < 13; i++) {
  const t = i / 13;
  const x = Math.sin(i * 2.3) * 0.5 * (1 - t);
  tree.ball([RED, GOLD, '#3b62a8', CREAM][i % 4]!, x, 0.36 + t * 1.45, 0.034);
}
for (let i = 0; i < 30; i++) {
  const t = i / 30;
  tree.light(Math.sin(i * 1.9) * 0.58 * (1 - t) ** 0.9, 0.3 + t * 1.55, 0.013);
}
const star: number[] = [];
for (let i = 0; i < 10; i++) star.push(Math.sin((i * Math.PI) / 5) * (i % 2 ? 0.04 : 0.1), 1.98 + Math.cos((i * Math.PI) / 5) * (i % 2 ? 0.04 : 0.1));
tree.poly('#f1c659', star);

const HIDE = '#dccba4';
const MANE = '#4a3020';
const rocker: number[] = [];
for (let i = -6; i <= 6; i++) rocker.push(i * 0.07, 0.022 + (i / 6) ** 2 * 0.13);
const horse = new Cut()
  .rope(MANE, 0.075, [0.29, 0.62, 0.37, 0.6, 0.41, 0.46, 0.375, 0.29])
  .rope(HIDE, 0.052, [0.17, 0.5, 0.235, 0.13]).rope(HIDE, 0.052, [-0.14, 0.5, -0.2, 0.13])
  .rope(HIDE, 0.06, [0.2, 0.5, 0.29, 0.13]).rope(HIDE, 0.06, [-0.17, 0.5, -0.26, 0.13])
  .rope(RED, 0.042, rocker)
  .poly(HIDE, [-0.42, 0.75, -0.4, 0.71, -0.33, 0.73, -0.27, 0.74, -0.27, 0.62, -0.23, 0.5, -0.1, 0.45, 0.12, 0.45, 0.26, 0.49, 0.31, 0.58, 0.28, 0.67, 0.1, 0.68, -0.08, 0.68, -0.17, 0.78, -0.22, 0.88, -0.28, 0.9, -0.36, 0.83])
  .poly(HIDE, [-0.3, 0.88, -0.265, 0.98, -0.235, 0.88])
  .poly(MANE, [-0.255, 0.94, -0.2, 0.92, -0.14, 0.84, -0.07, 0.7, -0.12, 0.66, -0.17, 0.72, -0.2, 0.8, -0.24, 0.86])
  .poly(RED, [-0.09, 0.7, 0.12, 0.7, 0.14, 0.62, 0.12, 0.55, -0.08, 0.55, -0.11, 0.62])
  .rope('#7a3a20', 0.014, [-0.4, 0.78, -0.27, 0.72, -0.08, 0.68], false)
  .ball(BLACK, -0.315, 0.835, 0.014, 1, 0, false).ball(BLACK, -0.4, 0.75, 0.007, 1, 0, false);

const CLOTH = '#465066';
const coat = new Cut()
  .rope(OAK, 0.035, [0, 0.22, -0.13, 0.16, -0.24, 0.012]).rope(OAK, 0.035, [0, 0.22, 0.13, 0.16, 0.24, 0.012]).box(OAK, -0.02, 0, 0.04, 1.74)
  .twin(CLOTH, [0.14, 1.44, 0.24, 1.38, 0.34, 1.12, 0.35, 0.8, 0.24, 0.78, 0.2, 1.1])
  .poly(CLOTH, [-0.07, 1.5, 0.07, 1.5, 0.19, 1.42, 0.24, 1.05, 0.3, 0.5, 0.2, 0.46, 0.1, 0.5, 0, 0.46, -0.1, 0.5, -0.2, 0.46, -0.3, 0.5, -0.24, 1.05, -0.19, 1.42])
  .rope('#2f3646', 0.012, [0, 1.42, 0.01, 0.9, 0, 0.48], false).rope('#2f3646', 0.01, [-0.13, 1.1, -0.18, 0.5], false).rope('#2f3646', 0.01, [0.14, 1.1, 0.19, 0.5], false)
  .twin('#38415a', [0.02, 1.42, 0.13, 1.45, 0.16, 1.32, 0.05, 1.2])
  .poly(RED, [0.02, 1.48, 0.1, 1.48, 0.12, 1.06, 0.05, 1.06]).poly(RED, [-0.12, 1.55, 0.12, 1.55, 0.13, 1.46, 0, 1.42, -0.13, 1.46])
  .poly('#33343c', [-0.11, 1.64, 0.11, 1.64, 0.105, 1.78, 0, 1.76, -0.105, 1.78]).box(RED, -0.112, 1.64, 0.224, 0.035).ball('#33343c', 0, 1.63, 0.2, 0.09);
for (let i = 0; i < 3; i++) coat.ball(GOLD, -0.04, 1.14 - i * 0.17, 0.016, 1, 0, false);

const presents = new Cut();
for (const [x, y, w, h, paper, ribbon] of [[-0.3, 0, 0.48, 0.3, '#a12b29', '#e0ba52'], [-0.25, 0.3, 0.34, 0.24, '#2d6c4b', '#ece2cc'], [-0.16, 0.54, 0.2, 0.15, '#cdb676', '#a62a28'], [0.15, 0, 0.25, 0.2, '#3a5290', '#e0ba52']] as const) {
  const m = x + w / 2;
  presents.box(paper, x, y, w, h).box(ribbon, m - 0.018, y, 0.036, h, false).box(ribbon, x, y + h / 2 - 0.016, w, 0.032, false);
  presents.poly(ribbon, [m, y + h, m - 0.07, y + h + 0.045, m - 0.075, y + h + 0.005]).poly(ribbon, [m, y + h, m + 0.07, y + h + 0.045, m + 0.075, y + h + 0.005]);
}

const SKIN = '#e3b78f';
const nutcracker = new Cut()
  .box('#3b5a3f', -0.13, 0, 0.26, 0.05)
  .twin(BLACK, [0.012, 0.05, 0.11, 0.05, 0.09, 0.25, 0.012, 0.25]).twin(CREAM, [0.012, 0.25, 0.09, 0.25, 0.095, 0.41, 0.012, 0.41])
  .twin(RED, [0.1, 0.64, 0.155, 0.62, 0.18, 0.36, 0.125, 0.36]).twin(SKIN, [0.125, 0.36, 0.18, 0.36, 0.175, 0.31, 0.135, 0.31])
  .poly(RED, [-0.095, 0.4, 0.095, 0.4, 0.108, 0.6, 0.08, 0.67, -0.08, 0.67, -0.108, 0.6]).box(BLACK, -0.1, 0.425, 0.2, 0.034).box(GOLD, -0.022, 0.424, 0.044, 0.036)
  .twin(GOLD, [0.08, 0.63, 0.175, 0.63, 0.165, 0.67, 0.09, 0.675])
  .box(SKIN, -0.08, 0.67, 0.16, 0.2).poly('#f0ebe0', [-0.06, 0.76, 0.06, 0.76, 0.05, 0.63, 0, 0.6, -0.05, 0.63]).box('#fbf8f0', -0.034, 0.7, 0.068, 0.04).box(BLACK, -0.034, 0.718, 0.068, 0.005, false)
  .twin('#f0ebe0', [0, 0.765, 0.04, 0.775, 0.08, 0.79, 0.07, 0.755, 0.03, 0.742])
  .twin('#fbf8f0', [0.02, 0.785, 0.052, 0.785, 0.052, 0.815, 0.02, 0.815]).twin(BLACK, [0.03, 0.788, 0.044, 0.788, 0.044, 0.806, 0.03, 0.806], false).twin(BLACK, [0.014, 0.83, 0.058, 0.845, 0.058, 0.832, 0.014, 0.818], false)
  .poly('#d08a66', [-0.014, 0.768, 0.014, 0.768, 0, 0.81], false)
  .poly(BLACK, [-0.09, 0.85, 0.09, 0.85, 0.078, 0.9, 0.09, 1.07, 0.05, 1.095, -0.05, 1.095, -0.09, 1.07, -0.078, 0.9]).poly(GOLD, [0, 0.925, 0.042, 0.98, 0, 1.035, -0.042, 0.98]).ball(RED, 0, 1.1, 0.022);
for (let i = 0; i < 3; i++) nutcracker.ball(GOLD, 0, 0.49 + i * 0.05, 0.011, 1, 0, false);

const sled = new Cut();
for (const y of [0.22, 0.55, 0.88]) sled.box(OAK, -0.2, y - 0.018, 0.4, 0.036);
for (let i = -2; i <= 2; i++) sled.box(i % 2 ? RED : '#c08a50', i * 0.078 - 0.033, 0.08, 0.066, 0.98);
sled.twin('#6a645e', [0.158, 0, 0.184, 0, 0.184, 1.02, 0.15, 1.2, 0.1, 1.17, 0.118, 1.15, 0.142, 1.16, 0.158, 1.02]);
sled.rope('#cbb482', 0.014, [-0.13, 1.14, -0.14, 0.92, 0, 0.72, 0.14, 0.92, 0.13, 1.14], false);

const FUR = '#a87342';
const teddy = new Cut()
  .ball(FUR, -0.09, 0.51, 0.045).ball(FUR, 0.09, 0.51, 0.045).ball('#c79a62', -0.09, 0.508, 0.024, 1, 0, false).ball('#c79a62', 0.09, 0.508, 0.024, 1, 0, false)
  .ball(FUR, 0, 0.17, 0.135, 1.12).ball('#bd8a55', 0, 0.16, 0.085, 1.15, 0, false)
  .ball(FUR, -0.16, 0.22, 0.05, 1.8, -0.55).ball(FUR, 0.16, 0.22, 0.05, 1.8, 0.55)
  .ball(FUR, -0.14, 0.07, 0.066, 1.1).ball(FUR, 0.14, 0.07, 0.066, 1.1).ball('#c79a62', -0.14, 0.07, 0.038, 1.1, 0, false).ball('#c79a62', 0.14, 0.07, 0.038, 1.1, 0, false)
  .ball(FUR, 0, 0.405, 0.118, 0.95).ball('#d0a670', 0, 0.37, 0.052, 0.82).ball(BLACK, 0, 0.395, 0.018, 0.75, 0, false).rope(BLACK, 0.006, [-0.022, 0.352, 0, 0.36, 0.022, 0.35], false)
  .ball(BLACK, -0.046, 0.435, 0.014, 1, 0, false).ball('#8e2c20', 0.046, 0.435, 0.021)
  .twin(RED, [0, 0.292, 0.085, 0.33, 0.085, 0.252]).ball(RED, 0, 0.292, 0.018);

const CAKE = '#a8652f';
const ICE = '#f4efe4';
const gingerbread = new Cut()
  .ball(ICE, 0, 0.01, 0.245, 0.09).box(CAKE, -0.14, 0.015, 0.28, 0.17).poly(CAKE, [-0.14, 0.18, 0.14, 0.18, 0, 0.34])
  .box(CAKE, 0.068, 0.27, 0.045, 0.13).box(ICE, 0.062, 0.395, 0.057, 0.018)
  .twin('#8a4e22', [0, 0.36, 0.19, 0.175, 0.172, 0.158, 0, 0.325]).rope(ICE, 0.018, [-0.188, 0.166, -0.15, 0.206, -0.1, 0.24, -0.05, 0.3, 0, 0.352, 0.05, 0.3, 0.1, 0.24, 0.15, 0.206, 0.188, 0.166], false)
  .box('#5e3216', -0.03, 0.015, 0.06, 0.1).ball(GOLD, 0.017, 0.064, 0.007, 1, 0, false)
  .box('#ffb552', -0.113, 0.09, 0.05, 0.05).box('#ffb552', 0.063, 0.09, 0.05, 0.05)
  .twin(RED, [0.186, 0.012, 0.202, 0.012, 0.202, 0.11, 0.17, 0.135, 0.142, 0.115, 0.156, 0.103, 0.172, 0.117, 0.186, 0.105])
  .light(-0.088, 0.115, 0.012).light(0.088, 0.115, 0.012).light(-0.088, 0.115, 0.012);
for (let i = 0; i < 5; i++) gingerbread.ball([RED, GOLD, GREEN, RED, GOLD][i]!, (i - 2) * 0.052, 0.255 - Math.abs(i - 2) * 0.03, 0.013, 1, 0, false);

const horn: number[] = [];
for (let i = 0; i < 18; i++) {
  const a = (i / 18) * Math.PI * 2;
  const r = i % 2 ? 0.2 : 0.176;
  horn.push(-0.05 + Math.cos(a) * r, 0.43 + Math.sin(a) * r * 0.88);
}
const gramophone = new Cut()
  .box('#5d3320', -0.2, 0, 0.4, 0.025).box('#87512f', -0.18, 0.02, 0.36, 0.125).box('#5d3320', -0.19, 0.138, 0.38, 0.018).twin('#6d3f25', [0.03, 0.04, 0.15, 0.04, 0.15, 0.12, 0.03, 0.12], false)
  .ball(BLACK, 0, 0.162, 0.135, 0.09).ball(RED, 0, 0.163, 0.045, 0.1, 0, false).rope('#a8843c', 0.014, [0.18, 0.08, 0.235, 0.08, 0.24, 0.125]).ball(BLACK, 0.24, 0.135, 0.014)
  .rope(GOLD, 0.032, [0.12, 0.15, 0.13, 0.26, 0.08, 0.34]).poly('#c69636', [0.09, 0.28, 0.12, 0.31, 0.1, 0.52, -0.05, 0.43])
  .poly('#d3a441', horn).ball('#8e2a24', -0.05, 0.43, 0.15, 0.88, 0, false).ball('#4a1512', -0.03, 0.42, 0.06, 0.88, 0, false);
gramophone.parts.slice(-3).forEach((p) => (p.at = p.at.map((v, i) => (i % 2 ? Math.min(0.6, v) : v))));

const coil: number[] = [];
for (let i = 0; i <= 8; i++) coil.push(i % 2 ? 0.05 : -0.05, 0.19 + i * 0.014);
const jack = new Cut()
  .poly('#e0bd66', [-0.12, 0.2, 0.12, 0.2, 0.125, 0.42, -0.125, 0.42]).box('#a42c2a', -0.12, 0, 0.24, 0.2).box('#e0bd66', -0.1, 0.02, 0.2, 0.16, false).poly('#345d92', [0, 0.038, 0.062, 0.1, 0, 0.162, -0.062, 0.1], false)
  .rope('#a8936a', 0.012, [0.12, 0.09, 0.16, 0.09, 0.165, 0.05]).ball(RED, 0.165, 0.042, 0.014).rope('#b7b7ae', 0.012, coil, false)
  .poly('#2f7a57', [-0.085, 0.28, 0.085, 0.28, 0.035, 0.335, -0.035, 0.335]).rope(GOLD, 0.03, [-0.08, 0.3, -0.04, 0.32, 0, 0.31, 0.04, 0.32, 0.08, 0.3])
  .poly(RED, [-0.045, 0.43, 0, 0.45, -0.04, 0.5, -0.1, 0.48, -0.125, 0.4, -0.095, 0.41]).poly('#2f7a57', [0.045, 0.43, 0, 0.45, 0.04, 0.5, 0.1, 0.48, 0.125, 0.4, 0.095, 0.41])
  .ball('#efe5d2', 0, 0.385, 0.064, 1.06).ball(GOLD, -0.118, 0.392, 0.015).ball(GOLD, 0.118, 0.392, 0.015).ball(RED, 0, 0.38, 0.016)
  .ball(BLACK, -0.024, 0.405, 0.011, 1.3, 0, false).ball(BLACK, 0.024, 0.405, 0.011, 1.3, 0, false).rope(RED, 0.009, [-0.036, 0.362, -0.015, 0.345, 0.015, 0.345, 0.036, 0.362], false);

const globe = new Cut()
  .ball('#c3d4e6', 0, 0.175, 0.112).poly('#eef2f8', [-0.1, 0.13, 0.1, 0.13, 0.08, 0.095, -0.08, 0.095], false)
  .box('#a9977c', -0.036, 0.12, 0.072, 0.045).poly('#4a5160', [-0.048, 0.163, 0.048, 0.163, 0, 0.215]).box('#ffc060', -0.009, 0.133, 0.018, 0.02, false)
  .poly('#6d4229', [-0.108, 0, 0.108, 0, 0.1, 0.035, 0.08, 0.082, -0.08, 0.082, -0.1, 0.035]).box(GOLD, -0.095, 0.03, 0.19, 0.013, false).light(0, 0.143, 0.005);
for (const [x, y] of [[-0.06, 0.23], [0.05, 0.25], [0.07, 0.18], [-0.075, 0.17], [-0.01, 0.26]] as const) globe.ball('#ffffff', x, y, 0.006, 1, 0, false);

const stocking = new Cut()
  .poly(RED, [-0.06, 0.4, 0.075, 0.4, 0.07, 0.2, 0.065, 0.08, 0.02, 0.01, -0.07, 0, -0.125, 0.035, -0.12, 0.085, -0.06, 0.13])
  .poly(CREAM, [-0.125, 0.035, -0.07, 0, -0.06, 0.05, -0.08, 0.1, -0.12, 0.085]).poly(CREAM, [0.065, 0.08, 0.02, 0.01, -0.005, 0.045, 0.02, 0.09])
  .poly('#f3ecdd', [-0.08, 0.36, 0.09, 0.36, 0.092, 0.45, -0.082, 0.45]).poly(GREEN, [0, 0.2, 0.026, 0.25, 0, 0.3, -0.026, 0.25], false);

export const ART: Record<ThingId, Part[]> = {
  tree: tree.parts,
  horse: horse.parts,
  coat: coat.parts,
  presents: presents.parts,
  nutcracker: nutcracker.parts,
  sled: sled.parts,
  teddy: teddy.parts,
  gingerbread: gingerbread.parts,
  gramophone: gramophone.parts,
  jack: jack.parts,
  globe: globe.parts,
  stocking: stocking.parts,
};

/** You, sitting up in bed in your nightcap. Only ever seen as a shadow. */
export const YOU: Part[] = new Cut()
  .poly(BLACK, [-0.3, 0.5, 0.3, 0.5, 0.27, 0.84, 0.2, 0.94, 0.06, 0.98, -0.06, 0.98, -0.2, 0.94, -0.27, 0.84])
  .box(BLACK, -0.05, 0.94, 0.1, 0.12).ball(BLACK, 0, 1.12, 0.1, 1.22)
  .poly(BLACK, [-0.115, 1.16, 0.115, 1.16, 0.1, 1.27, 0.13, 1.34, 0.24, 1.3, 0.27, 1.21, 0.23, 1.22, 0.19, 1.25, 0.1, 1.24, -0.04, 1.3])
  .ball(BLACK, 0.255, 1.19, 0.036).parts;
