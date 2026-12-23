// A box of building blocks. A thing is put together from many small parts and leaves here as one mesh.
import {
  BoxGeometry, BufferAttribute, BufferGeometry, CapsuleGeometry, CatmullRomCurve3, Color, CylinderGeometry, Euler, LatheGeometry, Matrix4, Mesh,
  MeshStandardMaterial, Quaternion, SphereGeometry, TorusGeometry, TubeGeometry, Vector2, Vector3,
} from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { patch } from './shared.ts';

/** What a part is made of. The shader draws the grain, the stitches and the sugar. */
export const PAINT = 0;
export const WOOD = 1;
export const KNIT = 2;
export const PLUSH = 3;
export const SUGAR = 4;
export const PAPER = 5;
export const GLOW = 6;
export const BRASS = 7;

type Triple = [number, number, number];
export interface Put {
  at?: Triple;
  turn?: Triple;
  size?: Triple | number;
  rough?: number;
  metal?: number;
}

const surface = patch(new MeshStandardMaterial({ vertexColors: true }), {
  key: 'kit',
  vertexHead: 'attribute vec3 aSurf; varying vec3 vSurf;',
  vertex: 'vSurf = aSurf;',
  fragmentHead: `varying vec3 vSurf;
    bool kind(float k){ return abs(vSurf.z - k) < .5; }
    float grain(vec3 p){ return fbm2(vec2(p.x * 9. + p.z * 7., p.y * 1.6 + p.z * .7) * vec2(5., 1.)) ; }
    vec2 flat2(vec3 p, vec3 n){ vec3 a = abs(n); return a.y > a.x && a.y > a.z ? p.xz : a.x > a.z ? p.zy : p.xy; }`,
  color: `vec2 fp = flat2(vO, vN2);
    if (kind(1.)) { float g = grain(vO); diffuseColor.rgb *= .55 + .8 * g; diffuseColor.rgb *= 1. - .35 * smoothstep(.62, .7, fbm2(fp * 3.)); }
    else if (kind(2.)) { vec2 k = fp * vec2(95., 60.); float v = abs(fract(k.x) - .5); float r = fract(k.y + v * 1.2); diffuseColor.rgb *= .5 + .65 * smoothstep(.0, .35, r) * smoothstep(.5, .1, v * .8); }
    else if (kind(3.)) { diffuseColor.rgb *= .55 + .75 * vnoise3(vO * 190.); }
    else if (kind(4.)) { diffuseColor.rgb *= .72 + .45 * fbm3(vO * 60.); }
    else if (kind(5.)) { vec2 k = fp * 15.; float s = step(.5, fract(k.x + k.y)); diffuseColor.rgb *= mix(.62, 1.12, s) * (.85 + .25 * vnoise(fp * 50.)); }
    else diffuseColor.rgb *= .86 + .26 * fbm3(vO * 22.);`,
  roughness: 'roughnessFactor = vSurf.x; if (kind(0.)) roughnessFactor = clamp(roughnessFactor + (fbm3(vO * 30.) - .45) * .4, .08, 1.); if (kind(7.)) roughnessFactor = clamp(.16 + .7 * fbm3(vO * 24.), .1, .8);',
  metalness: 'metalnessFactor = vSurf.y;',
  height: `if (kind(1.)) hgt = grain(vO) * .0035;
    else if (kind(2.)) { vec2 k = flat2(vO, vN2) * vec2(95., 60.); hgt = (1. - abs(fract(k.x) - .5) * 2.) * .0022 + abs(sin(k.y * 3.14)) * .0012; }
    else if (kind(3.)) hgt = vnoise3(vO * 160.) * .004;
    else if (kind(4.)) hgt = fbm3(vO * 70.) * .003;
    else if (kind(5.)) hgt = fbm2(flat2(vO, vN2) * 24.) * .0015;
    else hgt = fbm3(vO * 14.) * .0008;`,
  emissive: 'if (kind(6.)) totalEmissiveRadiance += vColor.rgb * 2.6;',
});
surface.envMapIntensity = 0.5;
export const kitMaterial = surface;

const v = (t: Triple): Vector3 => new Vector3(...t);

export class Kit {
  private readonly parts: BufferGeometry[] = [];
  /** Applied to every part from now on. */
  base = new Matrix4();

  add(g: BufferGeometry, color: number, kind = PAINT, put: Put = {}): this {
    let q = g.index ? g.toNonIndexed() : g.clone();
    const size = typeof put.size === 'number' ? new Vector3(put.size, put.size, put.size) : v(put.size ?? [1, 1, 1]);
    q.applyMatrix4(new Matrix4().compose(v(put.at ?? [0, 0, 0]), new Quaternion().setFromEuler(new Euler(...(put.turn ?? [0, 0, 0]))), size));
    q.applyMatrix4(this.base);
    if (size.x * size.y * size.z < 0) q = flip(q);
    const n = q.getAttribute('position').count;
    const c = new Color(color);
    const rough = put.rough ?? [0.5, 0.62, 0.95, 1, 0.55, 0.45, 0.5, 0.3][kind]!;
    const metal = put.metal ?? (kind === BRASS ? 1 : 0);
    const colors = new Float32Array(n * 3);
    const surf = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) {
      colors.set([c.r, c.g, c.b], i * 3);
      surf.set([rough, metal, kind], i * 3);
    }
    const out = new BufferGeometry();
    out.setAttribute('position', q.getAttribute('position'));
    out.setAttribute('normal', q.getAttribute('normal'));
    out.setAttribute('color', new BufferAttribute(colors, 3));
    out.setAttribute('aSurf', new BufferAttribute(surf, 3));
    this.parts.push(out);
    return this;
  }

  box(w: number, h: number, d: number, color: number, kind?: number, put?: Put): this {
    return this.add(softBox(w, h, d), color, kind, put);
  }
  ball(r: number, color: number, kind?: number, put?: Put): this {
    return this.add(new SphereGeometry(r, 24, 16), color, kind, put);
  }
  rod(r0: number, r1: number, h: number, color: number, kind?: number, put?: Put): this {
    return this.add(new CylinderGeometry(r1, r0, h, 20, 1), color, kind, put);
  }
  pill(r: number, h: number, color: number, kind?: number, put?: Put): this {
    return this.add(new CapsuleGeometry(r, h, 6, 16), color, kind, put);
  }
  ring(r: number, tube: number, color: number, kind?: number, put?: Put): this {
    return this.add(new TorusGeometry(r, tube, 10, 32), color, kind, put);
  }
  /** Turned on a lathe: pairs of radius and height. */
  turned(profile: [number, number][], color: number, kind?: number, put?: Put, sides = 28): this {
    return this.add(new LatheGeometry(profile.map(([r, y]) => new Vector2(r, y)), sides), color, kind, put);
  }
  rope(points: Triple[], r: number, color: number, kind?: number, put?: Put, closed = false): this {
    return this.add(new TubeGeometry(new CatmullRomCurve3(points.map(v), closed), points.length * 8, r, 8, closed), color, kind, put);
  }

  mesh(): Mesh {
    const m = new Mesh(mergeGeometries(this.parts), surface);
    m.castShadow = m.receiveShadow = true;
    return m;
  }
}

function flip(g: BufferGeometry): BufferGeometry {
  for (const name of ['position', 'normal']) {
    const a = g.getAttribute(name) as BufferAttribute;
    for (let i = 0; i < a.count; i += 3) {
      const b = [a.getX(i + 1), a.getY(i + 1), a.getZ(i + 1)] as Triple;
      a.setXYZ(i + 1, a.getX(i + 2), a.getY(i + 2), a.getZ(i + 2));
      a.setXYZ(i + 2, ...b);
    }
  }
  return g;
}

/** A box whose edges catch the light. */
export function softBox(w: number, h: number, d: number, r = Math.min(w, h, d) * 0.12): BufferGeometry {
  const g = new BoxGeometry(w, h, d, 3, 3, 3);
  const p = g.getAttribute('position') as BufferAttribute;
  const n = g.getAttribute('normal') as BufferAttribute;
  const half = [w / 2, h / 2, d / 2];
  const a = new Vector3();
  const core = new Vector3();
  for (let i = 0; i < p.count; i++) {
    a.fromBufferAttribute(p, i);
    // The inner rows of the grid move out to where the rounding starts.
    a.fromArray(a.toArray().map((x, k) => (Math.abs(x) > half[k]! - 1e-6 ? x : Math.sign(x) * (half[k]! - r))));
    core.fromArray(a.toArray().map((x, k) => Math.sign(x) * Math.min(Math.abs(x), half[k]! - r)));
    const out = a.clone().sub(core);
    const hit = out.toArray().filter((x) => Math.abs(x) > 1e-6).length;
    if (hit > 1) {
      out.normalize();
      n.setXYZ(i, out.x, out.y, out.z);
      out.multiplyScalar(r).add(core);
      p.setXYZ(i, out.x, out.y, out.z);
    }
  }
  return g;
}
