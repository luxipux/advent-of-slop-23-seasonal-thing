// The twelve suspects. Everything is built from code, nothing is downloaded.
import {
  BufferAttribute, BufferGeometry, CanvasTexture, ConeGeometry, DoubleSide, ExtrudeGeometry, Group, InstancedMesh, LatheGeometry, Matrix4, Mesh,
  MeshBasicMaterial, MeshPhysicalMaterial, MeshStandardMaterial, PlaneGeometry, Points, Quaternion, SRGBColorSpace, ShaderMaterial, Shape, SphereGeometry, TorusGeometry, Vector2,
  Vector3, type Object3D,
} from 'three';
import { EYE, THINGS, type Thing, type ThingId } from '../rules.ts';
import { Rng } from '../rng.ts';
import { BRASS, GLOW, KNIT, Kit, PAINT, PAPER, PLUSH, SUGAR, WOOD, kitMaterial } from './kit.ts';
import { fairyMat } from './room.ts';
import { NOISE, patch, world } from './shared.ts';

const RED = 0x9c1f1c;
const GREEN = 0x1f5a34;
const GOLD = 0xc9982f;
const CREAM = 0xe6d8b8;
const BLACK = 0x14110f;
type Build = (g: Group, q: Quality) => void;
export interface Quality {
  needles: number;
  fur: number;
}

const needleMat = patch(new MeshStandardMaterial({ color: 0x2c5a33, roughness: 0.75, side: DoubleSide }), {
  key: 'needles',
  color: 'diffuseColor.rgb *= .45 + 1.1 * hash13(floor(vW * 40.));',
});

function tree(g: Group, q: Quality): void {
  const r = new Rng(24);
  const H = 2.0;
  const k = new Kit();
  k.rod(0.05, 0.015, 1.9, 0x4a3320, WOOD, { at: [0, 0.95, 0] });
  k.turned([[0, 0], [0.17, 0], [0.2, 0.16], [0.18, 0.18], [0, 0.18]], RED, PAINT, { rough: 0.35 });
  const lights = new Kit();
  const spots: Matrix4[] = [];
  const branches: { a: Vector3; b: Vector3 }[] = [];
  const tiers = 15;
  for (let i = 0; i < tiers; i++) {
    const t = i / (tiers - 1);
    const y = 0.3 + t * 1.56;
    const reach = 0.6 * (1 - t) ** 0.85 + 0.05;
    const n = Math.round(13 - t * 7);
    for (let j = 0; j < n; j++) {
      const a = ((j + (i % 2) * 0.5 + r.range(-0.15, 0.15)) / n) * Math.PI * 2;
      const l = reach * r.range(0.86, 1.06);
      const from = new Vector3(0, y + 0.05, 0);
      const to = new Vector3(Math.cos(a) * l, y - l * 0.3 + r.range(-0.02, 0.02), Math.sin(a) * l);
      branches.push({ a: from, b: to });
      k.rope([from.toArray(), from.clone().lerp(to, 0.5).add(new Vector3(0, 0.02, 0)).toArray(), to.toArray()], 0.005, 0x4a3320, WOOD);
      if (r.chance(0.42)) {
        const c = [RED, GOLD, 0x2a4a8a, CREAM][r.int(4)]!;
        const s = r.range(0.026, 0.04);
        const at: [number, number, number] = [to.x * 0.94, to.y - s - 0.025, to.z * 0.94];
        k.ball(s, c, PAINT, { at, rough: 0.12, metal: 0.75 }).rod(0.008, 0.008, 0.016, GOLD, BRASS, { at: [at[0], at[1] + s, at[2]] });
      }
    }
  }
  const total = branches.reduce((s, b) => s + b.a.distanceTo(b.b), 0);
  const up = new Vector3(0, 1, 0);
  for (const b of branches) {
    const d = b.b.clone().sub(b.a);
    const l = d.length();
    d.normalize();
    const n = Math.round((l / total) * q.needles);
    const side = d.clone().cross(up).normalize();
    for (let i = 0; i < n; i++) {
      const t = 0.12 + 0.9 * Math.sqrt(r.next());
      const at = b.a.clone().lerp(b.b, t);
      const a = r.range(-0.4, Math.PI + 0.4);
      const dir = side.clone().multiplyScalar(Math.cos(a)).addScaledVector(up, Math.sin(a) * 0.75).addScaledVector(d, 0.75).normalize();
      spots.push(new Matrix4().compose(at, new Quaternion().setFromUnitVectors(up, dir), new Vector3(1, r.range(0.7, 1.35), 1)));
    }
  }
  const blade = new ConeGeometry(0.0042 * Math.sqrt(12000 / q.needles), 0.07, 3, 1, true).translate(0, 0.035, 0);
  const needles = new InstancedMesh(blade, needleMat, spots.length);
  spots.forEach((m, i) => needles.setMatrixAt(i, m));
  needles.castShadow = needles.receiveShadow = true;
  needles.frustumCulled = false;
  // Lights wind around the tree.
  for (let i = 0; i < 64; i++) {
    const t = i / 64;
    const a = t * Math.PI * 14;
    const rad = 0.6 * (1 - t) ** 0.85 + 0.03;
    lights.ball(0.014, [0xff5a28, 0xffb038, 0x46c46a, 0x4a7cff][i % 4]!, GLOW, { at: [Math.cos(a) * rad, 0.24 + t * 1.6 - rad * 0.14, Math.sin(a) * rad] });
  }
  // Star.
  const star = new Shape();
  for (let i = 0; i < 10; i++) star[i ? 'lineTo' : 'moveTo'](Math.sin((i * Math.PI) / 5) * (i % 2 ? 0.035 : 0.085), Math.cos((i * Math.PI) / 5) * (i % 2 ? 0.035 : 0.085));
  k.add(new ExtrudeGeometry(star, { depth: 0.015, bevelSize: 0.006, bevelThickness: 0.006, bevelSegments: 2 }), GOLD, BRASS, { at: [0, H - 0.02, -0.008] });
  const bulbs = lights.mesh();
  bulbs.material = fairyMat;
  bulbs.castShadow = false;
  g.add(k.mesh(), needles, bulbs);
}

const horse: Build = (g) => {
  const k = new Kit();
  const W = 0xd9c9a4;
  // Seen from the side: the nose points left.
  k.pill(0.115, 0.34, W, PAINT, { at: [0.02, 0.56, 0], turn: [0, 0, Math.PI / 2], rough: 0.4 });
  k.pill(0.075, 0.2, W, PAINT, { at: [-0.225, 0.7, 0], turn: [0, 0, 0.62], rough: 0.4 });
  k.pill(0.058, 0.14, W, PAINT, { at: [-0.335, 0.815, 0], turn: [0, 0, -1.05], rough: 0.4 });
  for (const s of [-1, 1]) {
    k.add(new ConeGeometry(0.02, 0.07, 8), W, PAINT, { at: [-0.27, 0.91, s * 0.03], turn: [s * 0.2, 0, 0.1] });
    k.ball(0.011, BLACK, PAINT, { at: [-0.33, 0.845, s * 0.052], rough: 0.08 });
    k.rod(0.02, 0.034, 0.36, W, PAINT, { at: [-0.19, 0.34, s * 0.09], turn: [s * 0.1, 0, -0.18], rough: 0.4 });
    k.rod(0.02, 0.036, 0.36, W, PAINT, { at: [0.215, 0.34, s * 0.09], turn: [s * 0.1, 0, 0.22], rough: 0.4 });
    const arc: [number, number, number][] = [];
    for (let i = -6; i <= 6; i++) arc.push([i * 0.07, 0.022 + (i / 6) ** 2 * 0.13, s * 0.12]);
    k.rope(arc, 0.019, RED, PAINT, { rough: 0.35 });
    k.ring(0.012, 0.004, GOLD, BRASS, { at: [-0.37, 0.79, s * 0.055] });
  }
  for (const x of [-0.24, 0.24]) k.rod(0.013, 0.013, 0.26, OAKISH, WOOD, { at: [x, 0.14, 0], turn: [Math.PI / 2, 0, 0] });
  for (let i = 0; i < 9; i++) {
    const t = i / 8;
    const p: [number, number, number] = [-0.29 + t * 0.17, 0.9 - t * 0.22, 0];
    for (const s of [-1, 0, 1]) k.rope([p, [p[0] + 0.05, p[1] - 0.02, s * 0.05], [p[0] + 0.055, p[1] - 0.1, s * 0.085]], 0.009, 0x3a2517, KNIT);
  }
  for (let i = 0; i < 7; i++) k.rope([[0.29, 0.62, 0], [0.38, 0.6, (i - 3) * 0.012], [0.4 + (i % 3) * 0.012, 0.42, (i - 3) * 0.02], [0.37, 0.3 - (i % 2) * 0.04, (i - 3) * 0.024]], 0.011, 0x3a2517, KNIT);
  k.pill(0.075, 0.12, RED, KNIT, { at: [0.02, 0.655, 0], turn: [0, 0, Math.PI / 2], size: [1, 1, 1.35] });
  k.rope([[-0.4, 0.78, 0.045], [-0.2, 0.74, 0.12], [-0.02, 0.68, 0.1]], 0.006, 0x5a2a16, PAINT);
  g.add(k.mesh());
};
const OAKISH = 0x7a4f2c;

const coat: Build = (g) => {
  const k = new Kit();
  k.rod(0.022, 0.018, 1.72, OAKISH, WOOD, { at: [0, 0.86, 0] }).ball(0.032, OAKISH, WOOD, { at: [0, 1.74, 0] });
  for (let i = 0; i < 3; i++) {
    const a = i * 2.094 + 0.5;
    k.rope([[0, 0.24, 0], [Math.cos(a) * 0.14, 0.17, Math.sin(a) * 0.14], [Math.cos(a) * 0.24, 0.015, Math.sin(a) * 0.24]], 0.016, OAKISH, WOOD);
    k.rope([[0, 1.55, 0], [Math.cos(a) * 0.1, 1.53, Math.sin(a) * 0.1], [Math.cos(a) * 0.16, 1.63, Math.sin(a) * 0.16]], 0.011, OAKISH, WOOD);
  }
  // The coat: a tube of cloth with deep folds, open at the front.
  const rows = 30;
  const cols = 72;
  const pos: number[] = [];
  const idx: number[] = [];
  for (let i = 0; i <= rows; i++) {
    const t = i / rows;
    const y = 1.5 - t * 1.02;
    const r = t < 0.12 ? 0.06 + 0.13 * Math.sqrt(t / 0.12) : 0.19 + 0.05 * t;
    for (let j = 0; j <= cols; j++) {
      const a = (j / cols) * (Math.PI * 2 - 0.12) + 0.06 + Math.PI / 2;
      const fold = 1 + Math.min(1, t * 1.6) * 0.13 * Math.sin(a * 9 + Math.sin(t * 5) * 0.8);
      pos.push(Math.cos(a) * r * 1.32 * fold, y - Math.sin(a * 9) * 0.008 * t, Math.sin(a) * r * 0.72 * fold);
      if (i < rows && j < cols) {
        const c = i * (cols + 1) + j;
        idx.push(c, c + 1, c + cols + 1, c + 1, c + cols + 2, c + cols + 1);
      }
    }
  }
  const cloth = new BufferGeometry();
  cloth.setAttribute('position', new BufferAttribute(new Float32Array(pos), 3));
  cloth.setIndex(idx);
  cloth.computeVertexNormals();
  k.add(cloth, 0x2b3038, KNIT);
  for (const s of [-1, 1]) {
    k.rope([[s * 0.2, 1.42, 0], [s * 0.285, 1.2, 0.02], [s * 0.29, 0.95, 0.045], [s * 0.27, 0.78, 0.06]], 0.062, 0x2b3038, KNIT);
    k.box(0.1, 0.17, 0.02, 0x23272e, KNIT, { at: [s * 0.075, 1.36, 0.135], turn: [-0.2, s * 0.3, s * -0.35] });
  }
  for (let i = 0; i < 4; i++) k.rod(0.016, 0.016, 0.01, 0x9a7a35, BRASS, { at: [0.045, 1.2 - i * 0.16, 0.165 + i * 0.005], turn: [Math.PI / 2, 0, 0] });
  k.rope([[-0.09, 1.52, 0.07], [0, 1.47, 0.13], [0.09, 1.52, 0.07], [0.06, 1.55, -0.07], [-0.06, 1.55, -0.07]], 0.036, RED, KNIT, {}, true);
  k.rope([[0.05, 1.48, 0.13], [0.075, 1.32, 0.165], [0.07, 1.1, 0.185]], 0.034, RED, KNIT);
  k.turned([[0, 1.77], [0.08, 1.768], [0.105, 1.74], [0.112, 1.65], [0.115, 1.635], [0.2, 1.625], [0.205, 1.618], [0.11, 1.62], [0, 1.62]], 0x1c1d21, KNIT);
  k.turned([[0.114, 1.638], [0.117, 1.64], [0.115, 1.67], [0.112, 1.67]], RED, KNIT);
  g.add(k.mesh());
};

/** A name tag, drawn on a canvas so that the name is only ever text. */
export function tag(name: string): Mesh {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 288;
  const x = c.getContext('2d')!;
  x.fillStyle = '#e9dcc0';
  x.fillRect(0, 0, 512, 288);
  x.strokeStyle = '#9c1f1c';
  x.lineWidth = 8;
  x.strokeRect(14, 14, 484, 260);
  x.fillStyle = '#3a2416';
  x.textAlign = 'center';
  x.font = 'italic 44px Georgia, serif';
  x.fillText('To', 256, 84);
  let size = 96;
  do x.font = `italic bold ${size}px Georgia, serif`;
  while (x.measureText(name).width > 440 && (size -= 4) > 20);
  x.fillText(name, 256, 178);
  x.font = 'italic 34px Georgia, serif';
  x.fillText('from somebody who sleeps better now', 256, 240, 450);
  const map = new CanvasTexture(c);
  map.colorSpace = SRGBColorSpace;
  map.anisotropy = 8;
  const m = new Mesh(new PlaneGeometry(0.24, 0.135), new MeshStandardMaterial({ map, roughness: 0.8, side: DoubleSide }));
  m.castShadow = true;
  return m;
}

function present(k: Kit, w: number, h: number, d: number, at: [number, number, number], turn: number, paper: number, ribbon: number): void {
  const old = k.base.clone();
  k.base = new Matrix4().makeRotationY(turn).setPosition(...at);
  k.box(w, h, d, paper, PAPER, { at: [0, h / 2, 0] });
  k.box(w * 1.012, h * 1.012, 0.035, ribbon, PAINT, { at: [0, h / 2, 0], rough: 0.3 }).box(0.035, h * 1.012, d * 1.012, ribbon, PAINT, { at: [0, h / 2, 0], rough: 0.3 });
  for (const s of [-1, 1]) {
    k.ring(0.035, 0.012, ribbon, PAINT, { at: [s * 0.036, h + 0.026, 0], turn: [0.5, 0, s * 0.5], size: [1, 0.7, 1.2], rough: 0.3 });
    k.box(0.09, 0.005, 0.026, ribbon, PAINT, { at: [s * 0.05, h + 0.008, 0.03], turn: [0, s * 0.7, 0], rough: 0.3 });
  }
  k.base = old;
}

const presents: Build = (g) => {
  const k = new Kit();
  present(k, 0.48, 0.3, 0.36, [-0.06, 0, -0.04], 0.12, 0x7d1a1a, 0xd8b24a);
  present(k, 0.34, 0.24, 0.3, [-0.08, 0.3, -0.03], -0.25, 0x1c4a33, 0xe6dcc6);
  present(k, 0.2, 0.15, 0.2, [-0.06, 0.54, -0.02], 0.5, 0xb9a36a, 0x8a1c1c);
  present(k, 0.24, 0.2, 0.22, [0.27, 0, 0.1], 0.5, 0x25345c, 0xd8b24a);
  g.add(k.mesh());
};

const nutcracker: Build = (g) => {
  const k = new Kit();
  k.box(0.26, 0.05, 0.2, 0x2a3f2c, PAINT, { at: [0, 0.025, 0] });
  for (const s of [-1, 1]) {
    k.rod(0.04, 0.034, 0.2, BLACK, PAINT, { at: [s * 0.05, 0.15, 0], rough: 0.18 }).ball(0.044, BLACK, PAINT, { at: [s * 0.05, 0.07, 0.03], size: [1, 0.6, 1.5], rough: 0.18 });
    k.rod(0.036, 0.042, 0.16, CREAM, PAINT, { at: [s * 0.05, 0.33, 0], rough: 0.35 });
    k.rod(0.026, 0.032, 0.17, RED, PAINT, { at: [s * 0.137, 0.55, 0.0], turn: [0, 0, s * 0.12], rough: 0.3 });
    k.rod(0.022, 0.026, 0.15, RED, PAINT, { at: [s * 0.148, 0.42, 0.03], turn: [-0.35, 0, 0], rough: 0.3 });
    k.ball(0.03, 0xe0b48c, PAINT, { at: [s * 0.148, 0.34, 0.055], rough: 0.4 });
    k.ball(0.045, GOLD, BRASS, { at: [s * 0.125, 0.645, 0], size: [1.1, 0.5, 1] });
    k.ball(0.017, 0xf4f0e6, PAINT, { at: [s * 0.036, 0.79, 0.075], rough: 0.15 }).ball(0.009, 0x10203a, PAINT, { at: [s * 0.036, 0.79, 0.089], rough: 0.05 });
    k.box(0.04, 0.012, 0.012, BLACK, PAINT, { at: [s * 0.036, 0.817, 0.082], turn: [0, 0, s * 0.35] });
    k.rope([[0, 0.752, 0.092], [s * 0.035, 0.745, 0.095], [s * 0.066, 0.762, 0.075]], 0.011, 0xe8e2d6, KNIT);
  }
  k.turned([[0, 0.4], [0.094, 0.4], [0.1, 0.42], [0.106, 0.6], [0.09, 0.655], [0.05, 0.67], [0, 0.67]], RED, PAINT, { rough: 0.28 });
  k.rod(0.106, 0.106, 0.03, BLACK, PAINT, { at: [0, 0.44, 0], rough: 0.2 }).box(0.04, 0.036, 0.01, GOLD, BRASS, { at: [0, 0.44, 0.105] });
  for (let i = 0; i < 3; i++) k.ball(0.011, GOLD, BRASS, { at: [0, 0.5 + i * 0.05, 0.102] });
  k.turned([[0, 0.67], [0.07, 0.675], [0.078, 0.72], [0.08, 0.84], [0.07, 0.87], [0, 0.875]], 0xe0b48c, PAINT, { rough: 0.35 });
  k.box(0.062, 0.05, 0.03, 0xf4f0e6, PAINT, { at: [0, 0.715, 0.074], rough: 0.2 });
  for (let i = -2; i <= 2; i++) k.box(0.002, 0.05, 0.002, BLACK, PAINT, { at: [i * 0.011, 0.715, 0.09] });
  k.ball(0.014, 0xd08a66, PAINT, { at: [0, 0.775, 0.088], size: [1, 1.2, 1.2] });
  k.box(0.07, 0.09, 0.03, 0xe8e2d6, KNIT, { at: [0, 0.655, 0.07], turn: [0.1, 0, 0] });
  k.turned([[0.082, 0.845], [0.09, 0.85], [0.088, 0.88], [0.075, 0.9], [0.088, 1.07], [0.08, 1.085], [0, 1.09]], BLACK, PAINT, { rough: 0.2 });
  k.box(0.07, 0.08, 0.012, GOLD, BRASS, { at: [0, 0.98, 0.08], turn: [-0.06, 0, Math.PI / 4], size: [0.8, 0.8, 1] });
  k.ball(0.022, RED, PAINT, { at: [0, 1.1, 0.02] });
  g.add(k.mesh());
};

const sled: Build = (g) => {
  const k = new Kit();
  // Stands on its tail against the wall.
  k.base = new Matrix4().makeRotationX(-0.27).setPosition(0, 0, 0.02);
  for (const s of [-1, 1]) {
    k.rope([[s * 0.17, 0.0, 0.05], [s * 0.17, 0.5, 0.05], [s * 0.17, 0.95, 0.055], [s * 0.165, 1.13, 0.0], [s * 0.15, 1.2, -0.08], [s * 0.14, 1.15, -0.13]], 0.014, 0x3f3a36, BRASS, { rough: 0.5 });
    for (const y of [0.22, 0.55, 0.88]) k.rod(0.012, 0.012, 0.1, OAKISH, WOOD, { at: [s * 0.17, y, 0.0], turn: [Math.PI / 2, 0, 0] });
  }
  for (const y of [0.22, 0.55, 0.88]) k.box(0.4, 0.035, 0.02, OAKISH, WOOD, { at: [0, y, -0.045] });
  for (let i = -2; i <= 2; i++) k.box(0.066, 0.98, 0.018, i % 2 ? RED : 0xa8743c, WOOD, { at: [i * 0.078, 0.56, 0.068] });
  k.rope([[-0.13, 1.14, -0.1], [-0.16, 0.95, 0.12], [0, 0.72, 0.15], [0.16, 0.95, 0.12], [0.13, 1.14, -0.1]], 0.008, 0xb8a070, KNIT);
  g.add(k.mesh());
};

/** Fur as a stack of thin shells, each one a little further out and a little more bald. */
function fur(base: BufferGeometry, layers: number, color: number, length: number): InstancedMesh {
  const m = patch(new MeshStandardMaterial({ color, roughness: 1, alphaTest: 0.5, transparent: false }), {
    key: `fur${layers}`,
    vertexHead: 'varying float vShell;',
    vertex: `vShell = (float(gl_InstanceID) + 1.) / ${layers.toFixed(1)}; vec3 comb = normalize(normal + vec3(.25 * sin(position.y * 40.), -.55, .1)); transformed += mix(normal, comb, vShell) * ${length.toFixed(4)} * vShell;`,
    fragmentHead: 'varying float vShell;',
    color: `vec3 hp = vO * 260.; float hair = vnoise3(hp); float patchy = .75 + .5 * vnoise3(vO * 24.);
      diffuseColor.a = step(vShell * .95, hair * patchy + .12); diffuseColor.rgb *= (.28 + .95 * vShell) * (.8 + .4 * vnoise3(vO * 50.));`,
  });
  const mesh = new InstancedMesh(base, m, layers);
  for (let i = 0; i < layers; i++) mesh.setMatrixAt(i, new Matrix4());
  mesh.receiveShadow = true;
  mesh.castShadow = false;
  return mesh;
}

const teddy: Build = (g, q) => {
  const k = new Kit();
  const B = 0x8a5a30;
  const limbs = (add: (r: number, at: [number, number, number], size?: [number, number, number], turn?: [number, number, number]) => void): void => {
    add(0.13, [0, 0.16, 0], [1, 1.12, 0.92]);
    add(0.108, [0, 0.4, 0.015], [1.08, 0.98, 1]);
    for (const s of [-1, 1]) {
      add(0.042, [s * 0.088, 0.495, 0], [1, 1, 0.55]);
      add(0.05, [s * 0.15, 0.22, 0.05], [0.9, 1.75, 0.9], [-0.5, 0, s * 0.55]);
      add(0.056, [s * 0.1, 0.055, 0.15], [0.95, 0.95, 2], [0, s * 0.35, 0]);
      add(0.056, [s * 0.135, 0.075, 0.25], [1, 1.2, 0.7], [0, s * 0.35, 0]);
    }
  };
  const soft = new Kit();
  limbs((r, at, size, turn) => {
    k.ball(r * 0.985, B, PLUSH, { at, size: size ?? 1, turn: turn ?? [0, 0, 0] });
    soft.ball(r, B, PLUSH, { at, size: size ?? 1, turn: turn ?? [0, 0, 0] });
  });
  k.ball(0.052, 0xc79a62, PLUSH, { at: [0, 0.375, 0.1], size: [1.05, 0.85, 0.9] });
  k.ball(0.017, BLACK, PAINT, { at: [0, 0.4, 0.148], size: [1.3, 0.9, 0.8], rough: 0.12 });
  k.rope([[0, 0.385, 0.151], [0, 0.365, 0.15], [0.02, 0.355, 0.144]], 0.003, BLACK, PAINT);
  // One eye is a button.
  k.ball(0.014, BLACK, PAINT, { at: [-0.045, 0.43, 0.108], rough: 0.04 });
  k.rod(0.02, 0.02, 0.008, 0x7a2418, PAINT, { at: [0.045, 0.43, 0.112], turn: [Math.PI / 2 - 0.2, 0, -0.35], rough: 0.25 });
  for (const s of [-1, 1]) k.ball(0.034, RED, KNIT, { at: [s * 0.045, 0.292, 0.118], size: [1.35, 0.85, 0.5], turn: [0, 0, s * 0.25] });
  k.ball(0.016, RED, KNIT, { at: [0, 0.292, 0.13] });
  g.add(k.mesh());
  if (q.fur > 0) g.add(fur(soft.mesh().geometry, q.fur, 0xa06a38, 0.024));
};

const gingerbread: Build = (g) => {
  const k = new Kit();
  const C = 0x8a4f22;
  const ICE = 0xf2ede2;
  k.rod(0.24, 0.24, 0.014, ICE, SUGAR, { at: [0, 0.007, 0] });
  k.box(0.28, 0.17, 0.2, C, SUGAR, { at: [0, 0.1, 0] });
  const gable = new Shape().moveTo(-0.14, 0).lineTo(0.14, 0).lineTo(0, 0.15).closePath();
  for (const z of [-0.1, 0.088]) k.add(new ExtrudeGeometry(gable, { depth: 0.012, bevelEnabled: false }), C, SUGAR, { at: [0, 0.18, z] });
  const a = Math.atan2(0.15, 0.14);
  for (const s of [-1, 1]) {
    k.box(0.25, 0.018, 0.27, 0x74401b, SUGAR, { at: [s * 0.088, 0.262, 0], turn: [0, 0, -s * a] });
    for (let i = 0; i < 4; i++) for (let j = 0; j < 5; j++) k.ball(0.015, [RED, ICE, GREEN, GOLD][(i + j) % 4]!, PAINT, { at: [s * (0.03 + i * 0.045), 0.338 - i * 0.048, -0.1 + j * 0.05], size: [1, 0.6, 1], rough: 0.15 });
    const drip: [number, number, number][] = [];
    for (let i = 0; i <= 10; i++) drip.push([s * 0.17, 0.176 - (i % 2) * 0.024, -0.13 + i * 0.026]);
    k.rope(drip, 0.012, ICE, SUGAR);
    k.rope([[0, 0.345, 0.136], [s * 0.09, 0.262, 0.138], [s * 0.175, 0.17, 0.136]], 0.011, ICE, SUGAR);
    k.box(0.05, 0.05, 0.008, 0xffa93a, GLOW, { at: [s * 0.088, 0.115, 0.1], size: [1, 1, 1] });
    k.box(0.06, 0.008, 0.012, ICE, SUGAR, { at: [s * 0.088, 0.145, 0.104] }).box(0.06, 0.008, 0.012, ICE, SUGAR, { at: [s * 0.088, 0.086, 0.104] });
    k.rope([[s * 0.19, 0.015, 0.13], [s * 0.19, 0.1, 0.13], [s * 0.165, 0.125, 0.13], [s * 0.145, 0.105, 0.13]], 0.009, RED, PAINT, { rough: 0.15 });
  }
  k.rope([[-0.012, 0.35, -0.13], [0.004, 0.353, -0.04], [-0.004, 0.353, 0.05], [0, 0.35, 0.138]], 0.016, ICE, SUGAR);
  k.box(0.06, 0.1, 0.012, 0x4a2611, SUGAR, { at: [0, 0.064, 0.102] }).ball(0.007, GOLD, PAINT, { at: [0.018, 0.064, 0.11], rough: 0.1 });
  k.box(0.045, 0.11, 0.045, C, SUGAR, { at: [0.09, 0.345, -0.03] }).box(0.055, 0.016, 0.055, ICE, SUGAR, { at: [0.09, 0.402, -0.03] });
  g.add(k.mesh());
};

const gramophone: Build = (g) => {
  const k = new Kit();
  k.box(0.36, 0.13, 0.32, 0x5a2f18, WOOD, { at: [0, 0.075, 0] }).box(0.4, 0.02, 0.36, 0x3a1c0e, WOOD, { at: [0, 0.012, 0] }).box(0.38, 0.016, 0.34, 0x3a1c0e, WOOD, { at: [0, 0.143, 0] });
  k.rod(0.13, 0.13, 0.008, BLACK, PAINT, { at: [0, 0.158, 0.02], rough: 0.2 }).rod(0.045, 0.045, 0.01, RED, PAINT, { at: [0, 0.159, 0.02] }).ball(0.007, GOLD, BRASS, { at: [0, 0.166, 0.02] });
  k.rope([[0.19, 0.08, 0], [0.24, 0.08, 0], [0.245, 0.12, 0]], 0.007, 0x8a6a30, BRASS).ball(0.013, BLACK, PAINT, { at: [0.245, 0.13, 0] });
  k.rope([[0.12, 0.15, -0.13], [0.12, 0.27, -0.14], [0.09, 0.31, -0.13]], 0.014, GOLD, BRASS);
  k.rope([[0.12, 0.2, -0.13], [0.1, 0.205, -0.05], [0.05, 0.18, 0.05]], 0.008, GOLD, BRASS);
  const profile: Vector2[] = [];
  for (let i = 0; i <= 26; i++) {
    const t = i / 26;
    profile.push(new Vector2(0.014 + 0.2 * t ** 3.4 + 0.035 * t, t * 0.42));
  }
  const horn = new LatheGeometry(profile, 56);
  const p = horn.getAttribute('position') as BufferAttribute;
  for (let i = 0; i < p.count; i++) {
    const t = p.getY(i) / 0.42;
    const a = Math.atan2(p.getZ(i), p.getX(i));
    const s = 1 + 0.07 * t ** 4 * Math.cos(a * 9);
    p.setXYZ(i, p.getX(i) * s, p.getY(i), p.getZ(i) * s);
  }
  horn.computeVertexNormals();
  const back = horn.clone();
  k.add(horn, 0xb98a2e, BRASS, { at: [0.09, 0.3, -0.13], turn: [0.95, 0, 0.42] });
  k.add(back, 0x7d1f18, PAINT, { at: [0.09, 0.3, -0.13], turn: [0.95, 0, 0.42], size: [-0.985, 0.995, 0.985], rough: 0.3 });
  const m = k.mesh();
  g.add(m);
};

const jack: Build = (g) => {
  const k = new Kit();
  k.box(0.24, 0.2, 0.24, 0x7a1d1d, PAINT, { at: [0, 0.1, 0], rough: 0.35 });
  for (const [x, z, t] of [[0, 0.121, 0], [0.121, 0, Math.PI / 2], [-0.121, 0, Math.PI / 2]] as const) {
    k.box(0.2, 0.16, 0.004, 0xd9b45a, PAINT, { at: [x, 0.1, z], turn: [0, t, 0], rough: 0.35 });
    k.box(0.09, 0.09, 0.008, 0x1d3f6a, PAINT, { at: [x, 0.1, z], turn: [0, t, Math.PI / 4], rough: 0.35 });
  }
  k.box(0.24, 0.014, 0.24, 0xd9b45a, PAINT, { at: [0, 0.3, -0.15], turn: [Math.PI / 2 - 0.35, 0, 0], rough: 0.35 });
  k.rope([[0.12, 0.09, 0], [0.16, 0.09, 0], [0.165, 0.05, 0]], 0.006, 0x8a7a50, BRASS).ball(0.013, RED, PAINT, { at: [0.165, 0.042, 0] });
  const coil: [number, number, number][] = [];
  for (let i = 0; i <= 40; i++) coil.push([Math.cos(i * 0.9) * 0.05, 0.18 + i * 0.0032, Math.sin(i * 0.9) * 0.05]);
  k.rope(coil, 0.005, 0x9a9a92, BRASS);
  k.turned([[0, 0.29], [0.075, 0.285], [0.05, 0.315], [0.03, 0.34], [0, 0.34]], 0x1d5a40, KNIT);
  for (let i = 0; i < 8; i++) k.ball(0.022, i % 2 ? RED : GOLD, KNIT, { at: [Math.cos(i * 0.785) * 0.06, 0.312, Math.sin(i * 0.785) * 0.06], size: [1.2, 0.5, 1.2] });
  k.ball(0.062, 0xeadfcb, PAINT, { at: [0, 0.385, 0], size: [1, 1.08, 0.95], rough: 0.25 });
  k.ball(0.016, RED, PAINT, { at: [0, 0.38, 0.063], rough: 0.1 });
  for (const s of [-1, 1]) {
    k.ball(0.011, BLACK, PAINT, { at: [s * 0.022, 0.402, 0.052], rough: 0.05 }).ball(0.012, 0xc25a48, PAINT, { at: [s * 0.038, 0.368, 0.045], size: [1, 1, 0.4] });
    k.rope([[s * 0.02, 0.43, 0], [s * 0.06, 0.47, 0], [s * 0.105, 0.445, 0], [s * 0.115, 0.405, 0.01]], 0.018, s < 0 ? RED : 0x1d5a40, KNIT).ball(0.014, GOLD, BRASS, { at: [s * 0.116, 0.39, 0.012] });
  }
  k.rope([[-0.035, 0.36, 0.05], [-0.015, 0.346, 0.057], [0.015, 0.346, 0.057], [0.035, 0.36, 0.05]], 0.004, RED, PAINT);
  k.ball(0.05, GOLD, KNIT, { at: [0, 0.43, -0.005], size: [1.1, 0.7, 1] });
  g.add(k.mesh());
};

const globe: Build = (g) => {
  const k = new Kit();
  k.turned([[0, 0], [0.105, 0], [0.108, 0.025], [0.09, 0.045], [0.082, 0.07], [0.075, 0.082], [0, 0.082]], 0x4a2a18, WOOD);
  k.rod(0.0935, 0.0935, 0.012, GOLD, BRASS, { at: [0, 0.036, 0] });
  // A very small attic with a very small bed.
  k.rod(0.07, 0.07, 0.01, 0xf2f5fa, SUGAR, { at: [0, 0.088, 0] });
  k.box(0.07, 0.03, 0.05, 0x8a7a62, PAINT, { at: [0, 0.108, 0] });
  const roof = new Shape().moveTo(-0.045, 0).lineTo(0.045, 0).lineTo(0, 0.05).closePath();
  k.add(new ExtrudeGeometry(roof, { depth: 0.055, bevelEnabled: false }), 0x3a3f4a, PAINT, { at: [0, 0.123, -0.0275] });
  k.box(0.014, 0.018, 0.004, 0xffb84a, GLOW, { at: [0, 0.139, 0.028] });
  g.add(k.mesh());
  const glass = new Mesh(
    new SphereGeometry(0.098, 40, 28),
    patch(new MeshPhysicalMaterial({ color: 0xffffff, roughness: 0.03, metalness: 0, transparent: true, opacity: 1, depthWrite: false, clearcoat: 1, clearcoatRoughness: 0.02 }), {
      key: 'glass',
      color: 'float fr = pow(1. - abs(dot(normalize(vNormal), normalize(vViewPosition))), 2.6); diffuseColor = vec4(.55, .68, .85, .05 + .5 * fr);',
    }),
  );
  glass.position.y = 0.178;
  glass.renderOrder = 3;
  g.add(glass);
  // Glass lets the light through and still draws a dark ring on the wall. The ring faces the flashlight.
  const rim = new Mesh(new TorusGeometry(0.092, 0.006, 8, 48), new MeshBasicMaterial({ colorWrite: false, depthWrite: false }));
  rim.position.y = 0.178;
  rim.rotation.y = -0.26;
  rim.castShadow = true;
  g.add(rim);
  // The snow inside never settles.
  const n = 90;
  const seeds = new Float32Array(n * 3);
  const r = new Rng(9);
  for (let i = 0; i < n * 3; i++) seeds[i] = r.next();
  const geo = new BufferGeometry();
  geo.setAttribute('position', new BufferAttribute(seeds, 3));
  const flakes = new Points(
    geo,
    new ShaderMaterial({
      transparent: true, depthWrite: false, uniforms: { uTime: world.uTime, uScale: { value: 900 }, uLampPos: world.uLampPos, uLampDir: world.uLampDir, uLampOn: world.uLampOn },
      vertexShader: `uniform float uTime, uScale, uLampOn; uniform vec3 uLampPos, uLampDir; varying float vA; ${NOISE}
        void main(){ float a = position.x * 6.283 + uTime * (.2 + position.z * .35); float y = 1. - fract(position.y + uTime * .05 * (1. + position.z)) * 1.75; float r = sqrt(max(0., .92 - y * y)) * sqrt(position.z) * .96;
          vec3 p = vec3(cos(a) * r, y, sin(a) * r) * .094 + vec3(0., .178, 0.); vec4 w = modelMatrix * vec4(p, 1.); vec3 l = w.xyz - uLampPos; float d = length(l);
          vA = .16 + 1.4 * uLampOn * smoothstep(.9, .98, dot(l / d, uLampDir)); vec4 mv = viewMatrix * w; gl_Position = projectionMatrix * mv; gl_PointSize = uScale * .0042 / -mv.z; }`,
      fragmentShader: 'varying float vA; void main(){ float d = length(gl_PointCoord - .5); if (d > .5) discard; gl_FragColor = vec4(vec3(1.) * vA, .9); }',
    }),
  );
  flakes.frustumCulled = false;
  flakes.renderOrder = 2;
  g.add(flakes);
};

const stocking: Build = (g) => {
  const k = new Kit();
  const s = new Shape();
  s.moveTo(-0.062, 0.44).lineTo(0.062, 0.44).lineTo(0.058, 0.2).bezierCurveTo(0.06, 0.13, 0.13, 0.12, 0.13, 0.06).bezierCurveTo(0.13, 0.0, 0.06, 0.0, 0.0, 0.03).bezierCurveTo(-0.05, 0.06, -0.066, 0.12, -0.066, 0.2).closePath();
  k.add(new ExtrudeGeometry(s, { depth: 0.03, bevelEnabled: true, bevelSize: 0.012, bevelThickness: 0.018, bevelSegments: 4, curveSegments: 10 }), RED, KNIT, { at: [0, 0, 0.012] });
  k.pill(0.036, 0.11, 0xe9e2d4, PLUSH, { at: [0, 0.425, 0.027], turn: [0, 0, Math.PI / 2], size: [1.25, 1, 1.05] });
  k.ball(0.04, 0xe9e2d4, KNIT, { at: [0.115, 0.055, 0.027], size: [0.75, 1.1, 0.95] });
  k.rope([[-0.05, 0.44, 0.02], [-0.06, 0.5, 0.0], [-0.045, 0.52, -0.02]], 0.005, 0xb8a070, KNIT);
  g.add(k.mesh());
};

const BUILD: Record<ThingId, Build> = { tree, horse, coat, presents, nutcracker, sled, teddy, gingerbread, gramophone, jack, globe, stocking };

export interface Prop {
  thing: Thing;
  group: Group;
  /** Where it belongs. IT always puts things back. */
  home: Vector3;
  turn: number;
}

export function buildThings(q: Quality): Prop[] {
  return THINGS.map((t) => {
    const group = new Group();
    BUILD[t.id](group, q);
    const home = new Vector3(t.x, t.y, t.z);
    const turn = t.id === 'stocking' ? 0.15 : t.id === 'sled' ? 0.12 : Math.atan2(EYE[0] - t.x, EYE[2] - t.z);
    group.position.copy(home);
    group.rotation.y = turn;
    return { thing: t, group, home, turn };
  });
}

export function dispose(root: Object3D): void {
  root.traverse((o) => {
    const m = o as Mesh;
    m.geometry?.dispose();
    for (const x of Array.isArray(m.material) ? m.material : m.material ? [m.material] : []) if (x !== kitMaterial) x.dispose();
  });
}
