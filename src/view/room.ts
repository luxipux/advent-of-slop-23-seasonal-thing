// The attic: floor, walls, roof, the window with the weather behind it, and the bed you are sitting in.
import {
  BufferAttribute, BufferGeometry, Color, DoubleSide, Float32BufferAttribute, Group, Mesh, MeshBasicMaterial, MeshStandardMaterial, Path, PlaneGeometry, ShaderMaterial, Shape,
  ShapeGeometry, type Material, type Object3D,
} from 'three';
import { ROOM, THINGS, type Thing, type ThingId } from '../rules.ts';
import { BRASS, GLOW, KNIT, Kit, PAINT, SUGAR, WOOD } from './kit.ts';
import { NOISE, patch, world } from './shared.ts';

export const WINDOW = { x: 0, y: 2.05, w: 1.1, h: 1.36 } as const;
const OAK = 0x6b4326;
const DARK = 0x3a2416;
const PALE = 0xd8cdb8;

const floorMat = patch(new MeshStandardMaterial({ color: 0x8c6038 }), {
  key: 'floor',
  fragmentHead: `
    vec4 plank(vec2 p){ float w = .17; float i = floor(p.x / w); float z = p.y + hash12(vec2(i, 3.)) * 5.; float j = floor(z / 1.7);
      vec2 f = vec2(fract(p.x / w) * w, fract(z / 1.7) * 1.7); float e = min(min(f.x, w - f.x), min(f.y, 1.7 - f.y)); return vec4(hash12(vec2(i, j)), e, i, j); }
    float woodline(vec2 p, float id){ return fbm2(vec2(p.x * 42. + fbm2(p * vec2(6., 1.3) + id * 31.) * 5., p.y * 2.1 + id * 17.)); }`,
  color: `vec4 pl = plank(vW.xz); float wl = woodline(vW.xz, pl.x);
    diffuseColor.rgb *= (.42 + .5 * pl.x * .7 + .75 * wl) * mix(.18, 1., smoothstep(.0, .005, pl.y));
    diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.72,.76,.84), uSnow * smoothstep(.45, .8, fbm2(vW.xz * 3.)) * smoothstep(2.4, .4, length(vW.xz - vec2(0., -4.6))));`,
  roughness: 'roughnessFactor = clamp(.42 + .5 * wl + .25 * (1. - smoothstep(0., .006, pl.y)), .1, 1.);',
  height: 'hgt = (woodline(vW.xz, pl.x) * .0016 + smoothstep(0., .006, pl.y) * .003) * smoothstep(7., 1., length(vViewPosition));',
});

/** Old wallpaper: light on purpose, because shadows have to be read on it. */
const paperMat = patch(new MeshStandardMaterial({ color: 0xc9bfa6, roughness: 0.88, side: DoubleSide }), {
  key: 'paper',
  fragmentHead: `
    float motif(vec2 p){ vec2 c = vec2(.32, .4); vec2 q = p / c; q.x += step(1., mod(q.y, 2.)) * .5; vec2 f = (fract(q) - .5) * c;
      float r = length(f), a = atan(f.y, f.x); float star = smoothstep(.006, .0, r - .055 * (.45 + .55 * pow(abs(cos(a * 3.)), 5.)));
      float stem = smoothstep(.004, .0, abs(abs(f.x) - .1 - .012 * sin(f.y * 34.)));
      return max(star, stem * .55); }`,
  color: `vec2 wp = abs(vN2.x) > .5 ? vW.zy : vW.xy; float mo = motif(wp);
    diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * vec3(.62,.74,.7), mo * .55);
    float damp = fbm2(wp * 1.7 + 4.); diffuseColor.rgb *= .74 + .42 * damp;
    diffuseColor.rgb *= mix(vec3(1.), vec3(.72,.62,.5), smoothstep(.56, .74, fbm2(wp * 1.1 + 9.)) * .6);
    diffuseColor.rgb *= 1. - .5 * smoothstep(.2, .0, wp.y);`,
  height: 'hgt = fbm2(wp * 30.) * .0009 + mo * .0006 + fbm2(wp * 4.) * .004;',
});

/** Painted boards under the roof. */
const boardMat = patch(new MeshStandardMaterial({ color: 0xc2b8a4, roughness: 0.7, side: DoubleSide }), {
  key: 'boards',
  color: `float bz = vW.y / .13; float bi = floor(bz); float bf = abs(fract(bz) - .5) * 2.; float bg = fbm2(vec2(vW.z * 1.6 + bi * 13., vW.y * 46.));
    diffuseColor.rgb *= (.78 + .1 * hash12(vec2(bi, 1.)) + .22 * bg) * mix(1., .3, smoothstep(.93, 1., bf));
    diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.3,.2,.12), smoothstep(.62, .72, fbm2(vec2(vW.z * 5. + bi * 7., vW.y * 22.))) * .5);`,
  height: 'hgt = (1. - smoothstep(.88, 1., bf)) * .005 + bg * .0012;',
});

const quiltMat = patch(new MeshStandardMaterial({ roughness: 0.96, side: DoubleSide }), {
  key: 'quilt',
  color: `vec2 qp = vO.xz / .2; vec2 qi = floor(qp), qf = fract(qp); float qh = hash12(qi + 7.);
    vec3 qc = qh < .2 ? vec3(.36,.05,.05) : qh < .4 ? vec3(.07,.17,.12) : qh < .58 ? vec3(.52,.44,.31) : qh < .78 ? vec3(.09,.11,.2) : vec3(.42,.24,.08);
    float qk = hash12(qi + 31.); float qm = qk < .3 ? step(.5, fract((qf.x + qf.y) * 4.)) : qk < .6 ? step(length(fract(qf * 4.) - .5), .24) : qk < .8 ? step(.5, fract(qf.x * 6.)) : 0.;
    qc = mix(qc, qc * 1.9 + .03, qm * .55); float qe = min(min(qf.x, 1. - qf.x), min(qf.y, 1. - qf.y));
    diffuseColor.rgb = qc * (.8 + .4 * vnoise(vO.xz * 240.)) * mix(.45, 1., smoothstep(.0, .05, qe));`,
  height: `hgt = smoothstep(0., .35, qe) * .012 + vnoise(vO.xz * 300.) * .0006 + fbm2(vO.xz * 14.) * .004;`,
});

const rugMat = patch(new MeshStandardMaterial({ roughness: 1 }), {
  key: 'rug',
  color: `float rr = length(vO.xy * vec2(1., 1.45)); float rb = floor(rr * 13.); float ra = atan(vO.y * 1.45, vO.x);
    vec3 rc = mod(rb, 4.) < 1. ? vec3(.3,.05,.05) : mod(rb, 4.) < 2. ? vec3(.45,.37,.26) : mod(rb, 4.) < 3. ? vec3(.06,.13,.11) : vec3(.35,.28,.2);
    float rw = sin(ra * rr * 150. + mod(rb, 2.) * 3.14); diffuseColor.rgb = rc * (.65 + .35 * rw); if (rr > 1.) discard;`,
  height: 'hgt = abs(sin(rr * 13. * 3.14159)) * .006 + rw * .0015;',
});

/** Everything outside: sky, moon, the village and the snow. */
const outsideMat = new ShaderMaterial({
  uniforms: { uTime: world.uTime, uDawn: world.uDawn, uPhase: { value: 0.5 } },
  vertexShader: 'varying vec2 vP; void main(){ vP = position.xy; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }',
  fragmentShader: `uniform float uTime, uDawn, uPhase; varying vec2 vP; ${NOISE}
    float ridge(float x, float s, float a){ return fbm2(vec2(x * s, 3.)) * a; }
    void main(){
      vec2 p = vP;
      vec3 night = mix(vec3(.018,.03,.062), vec3(.004,.008,.022), smoothstep(-.6, 1.6, p.y));
      vec3 morning = mix(vec3(1.5,.62,.2), vec3(.28,.34,.62), smoothstep(-.4, 1.3, p.y));
      vec3 c = mix(night, morning, uDawn);
      vec2 st = p * 26.; vec2 si = floor(st); float sh = hash12(si); c += (1. - uDawn) * step(.965, sh) * smoothstep(.12, .0, length(fract(st) - .5)) * (.35 + .25 * sin(uTime * (1. + sh * 2.) + sh * 90.));
      vec2 m = (p - vec2(.3, .72)) / .2; float r = length(m);
      float z = sqrt(max(0., 1. - r * r)); float ang = uPhase * 6.28318; float lit = smoothstep(-.06, .1, dot(vec3(m, z), vec3(sin(ang), 0., -cos(ang))));
      float crater = fbm2(m * 2.2 + 5.) * .6 + fbm2(m * 6. + 1.) * .3; vec3 mc = vec3(1.5,1.55,1.6) * (.55 + .8 * smoothstep(.2, .7, crater)) * lit + vec3(.012,.016,.024);
      float full = (1. - cos(ang)) * .5; float disc = smoothstep(1., .96, r);
      c = mix(c, mc * (1. - uDawn * .8), disc * (1. - uDawn * .7)); c += vec3(.2,.27,.4) * full * (1. - uDawn) * exp(-max(0., r - 1.) * 1.1) * .5 * (1. - disc);
      float h1 = -.62 + ridge(p.x + 9., 1.1, .8); c = mix(c, mix(vec3(.012,.02,.036), vec3(.5,.3,.36), uDawn), smoothstep(.02, 0., p.y - h1));
      float px = p.x * 5.; float pi1 = floor(px); float ph = hash12(vec2(pi1, 8.)); float tri = abs(fract(px) - .5) * 2.; float top = -.72 + ph * .5; float pine = top - tri * (.4 + ph * .4) - .05 * abs(fract((p.y - top) * 9.) - .5);
      c = mix(c, mix(vec3(.004,.008,.014), vec3(.12,.1,.14), uDawn), smoothstep(.01, -.01, p.y - pine));
      vec2 hs = p - vec2(-.55, -.86); float roof = step(abs(hs.x), .3) * step(hs.y, .1 + max(0., .2 - abs(hs.x) * .9)); c = mix(c, mix(vec3(.008,.011,.018), vec3(.16,.12,.14), uDawn), roof);
      float snowcap = step(abs(hs.x), .3) * step(hs.y, .1 + max(0., .2 - abs(hs.x) * .9)) * step(.07 + max(0., .2 - abs(hs.x) * .9), hs.y); c = mix(c, mix(vec3(.05,.07,.11), vec3(1.,.72,.6), uDawn), snowcap);
      vec2 wv = abs(hs - vec2(.1, .02)) - vec2(.03, .035); c += step(max(wv.x, wv.y), 0.) * vec3(1.6,.75,.2) * (1. - uDawn);
      for (float i = 1.; i < 5.; i++) { float s = 5. + i * 4.; vec2 q = p * s + vec2(sin(uTime * .3 + i) * .6 + uTime * .25 * i * .3, uTime * (1.1 + i * .22)); vec2 id = floor(q); vec2 o = hash22(id + i * 17.); vec2 f = fract(q) - .2 - o * .6;
        c += smoothstep(.09, .0, length(f)) * step(.45, o.x) * mix(vec3(.2,.26,.36), vec3(1.,.8,.7), uDawn) * (.75 - i * .1); }
      gl_FragColor = vec4(c, 1.); }`,
});

/** Frost grows from the edges of the glass. */
const frostMat = new ShaderMaterial({
  transparent: true,
  depthWrite: false,
  uniforms: { uTime: world.uTime, uDawn: world.uDawn, uLampPos: world.uLampPos, uLampDir: world.uLampDir, uLampOn: world.uLampOn, uSize: { value: [1, 1] } },
  vertexShader: 'varying vec2 vP; varying vec3 vW; void main(){ vP = uv; vec4 w = modelMatrix * vec4(position, 1.); vW = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }',
  fragmentShader: `uniform vec3 uLampPos, uLampDir; uniform float uLampOn, uDawn; varying vec2 vP; varying vec3 vW; ${NOISE}
    float fern(vec2 p){ float d = 1.; for (int i = -1; i <= 1; i++) for (int j = -1; j <= 1; j++) { vec2 g = floor(p) + vec2(i, j); vec2 o = hash22(g); vec2 q = p - g - o; float a = hash12(g + 3.) * 6.28; q = mat2(cos(a), -sin(a), sin(a), cos(a)) * q;
        float s = abs(q.y) - .02 * (1. - q.x); float br = abs(fract(q.x * 7. - abs(q.y) * 5.) - .5) * .16; if (abs(q.x) < .75) d = min(d, min(s, max(br - .02, abs(q.y) - .3 * (.75 - abs(q.x))))); } return smoothstep(.045, .0, d); }
    void main(){ vec2 e = min(vP, 1. - vP); float edge = min(e.x * 1.3, e.y); float grow = smoothstep(.36, .0, edge + (fbm2(vP * 7.) - .5) * .4);
      float f = fern(vP * vec2(5., 8.)) * .7 + fern(vP * vec2(11., 17.) + 3.) * .4; float a = clamp(grow * (.4 + .8 * f), 0., .94);
      vec3 l = vW - uLampPos; float d = length(l); float spot = smoothstep(.93, .985, dot(l / d, uLampDir)) * uLampOn / (d * .3 + .4);
      vec3 c = mix(vec3(.05,.075,.12), vec3(1.2,.75,.45), uDawn) * (.5 + f) + vec3(1.,.9,.72) * spot * (.25 + f * .5);
      gl_FragColor = vec4(c, a * .9 + .03); }`,
});

function plane(points: [number, number, number][], material: Material): Mesh {
  const g = new BufferGeometry();
  const p = [0, 1, 2, 0, 2, 3].flatMap((i) => points[i]!);
  g.setAttribute('position', new Float32BufferAttribute(p, 3));
  g.computeVertexNormals();
  const m = new Mesh(g, material);
  m.receiveShadow = true;
  return m;
}

/** The quilt, with your legs under it. */
function quilt(): Mesh {
  const w = 1.34;
  const l = 2.05;
  const g = new PlaneGeometry(w, l, 66, 90).rotateX(-Math.PI / 2);
  const p = g.getAttribute('position') as BufferAttribute;
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i);
    const z = p.getZ(i) - 0.72;
    let y = 0.535;
    for (const s of [-1, 1]) {
      const lx = s * (0.12 + 0.03 * Math.max(0, -z - 0.4));
      const d = (x - lx) / 0.11;
      const along = Math.min(1, Math.max(0, (z + 1.52) / 0.1)) * Math.min(1, Math.max(0, (0.2 - z) / 0.2));
      const knee = 0.075 + 0.035 * Math.exp(-(((z + 0.62) / 0.16) ** 2)) + 0.06 * Math.exp(-(((z + 1.4) / 0.09) ** 2));
      y += knee * Math.exp(-d * d) * along;
    }
    y += Math.sin(x * 21 + z * 5) * 0.004 + Math.sin(z * 17 - x * 9) * 0.004;
    const over = Math.abs(x) - 0.56;
    let px = x;
    if (over > 0) {
      y -= over * 2.6;
      px = Math.sign(x) * (0.56 + over * 0.35 + Math.sin(z * 12) * 0.008);
    }
    p.setXYZ(i, px, y, z);
  }
  g.computeVertexNormals();
  const m = new Mesh(g, quiltMat);
  m.castShadow = m.receiveShadow = true;
  return m;
}

export interface Room {
  group: Group;
  /** Opens the window, 0 to 1. */
  window(open: number): void;
  clock(min: number): void;
  phase(p: number): void;
}

export function buildRoom(): Room {
  const group = new Group();
  const { x: X, far, back, knee, ridge } = ROOM;
  const add = <T extends Object3D>(o: T): T => (group.add(o), o);

  add(plane([[-X, 0, back], [X, 0, back], [X, 0, far], [-X, 0, far]], floorMat));
  const gable = new Shape();
  gable.moveTo(-X, 0).lineTo(X, 0).lineTo(X, knee).lineTo(0, ridge).lineTo(-X, knee).closePath();
  const hole = new Path();
  const [wl, wr, wb, wt] = [WINDOW.x - WINDOW.w / 2, WINDOW.x + WINDOW.w / 2, WINDOW.y - WINDOW.h / 2, WINDOW.y + WINDOW.h / 2];
  hole.moveTo(wl, wb).lineTo(wl, wt).lineTo(wr, wt).lineTo(wr, wb).closePath();
  gable.holes.push(hole);
  const front = add(new Mesh(new ShapeGeometry(gable), paperMat));
  front.position.z = far;
  front.receiveShadow = front.castShadow = true;
  for (const s of [-1, 1]) {
    add(plane([[s * X, 0, far], [s * X, 0, back], [s * X, knee, back], [s * X, knee, far]], paperMat));
    add(plane([[s * X, knee, far], [s * X, knee, back], [0, ridge, back], [0, ridge, far]], boardMat));
  }
  add(plane([[-X, 0, back], [X, 0, back], [X, ridge, back], [-X, ridge, back]], paperMat));
  // The outside of the roof. It keeps the moon out, everywhere but at the window.
  const o = 0.16;
  const tiles = new MeshBasicMaterial({ colorWrite: false, depthWrite: false, side: DoubleSide });
  for (const s of [-1, 1]) {
    for (const p of [
      [[s * (X + o), -1, far], [s * (X + o), -1, back], [s * (X + o), knee + o, back], [s * (X + o), knee + o, far]],
      [[s * (X + o), knee + o, far], [s * (X + o), knee + o, back], [0, ridge + o, back], [0, ridge + o, far]],
      [[s * (X + 3), -1, far - 0.03], [s * X, -1, far - 0.03], [0, ridge, far - 0.03], [s * (X + 3), ridge + 3, far - 0.03]],
    ] as [number, number, number][][]) {
      const m = add(plane(p, tiles));
      m.castShadow = true;
      m.receiveShadow = false;
    }
  }

  // Beams, skirting boards, the garland and the furniture.
  const k = new Kit();
  const tilt = Math.atan2(ridge - knee, X);
  const slopeLength = Math.hypot(ridge - knee, X);
  for (const z of [-4.95, -3.3, -1.65, 0]) {
    for (const s of [-1, 1]) {
      k.box(slopeLength, 0.1, 0.09, DARK, WOOD, { at: [(s * X) / 2, (ridge + knee) / 2 - 0.04, z], turn: [0, 0, -s * tilt] });
    }
  }
  k.box(0.13, 0.15, back - far, DARK, WOOD, { at: [0, ridge - 0.08, (back + far) / 2] });
  for (const s of [-1, 1]) {
    k.box(0.05, 0.13, back - far, PALE, PAINT, { at: [s * (X - 0.025), 0.065, (back + far) / 2], rough: 0.6 });
    k.box(0.07, 0.06, back - far, OAK, WOOD, { at: [s * (X - 0.03), knee, (back + far) / 2] });
  }
  k.box(2 * X, 0.13, 0.05, PALE, PAINT, { at: [0, 0.065, far + 0.025], rough: 0.6 });
  // Window frame and sill.
  k.box(0.09, WINDOW.h + 0.18, 0.12, PALE, WOOD, { at: [wl - 0.045, WINDOW.y, far + 0.02] });
  k.box(0.09, WINDOW.h + 0.18, 0.12, PALE, WOOD, { at: [wr + 0.045, WINDOW.y, far + 0.02] });
  k.box(WINDOW.w + 0.18, 0.09, 0.12, PALE, WOOD, { at: [WINDOW.x, wt + 0.045, far + 0.02] });
  k.box(WINDOW.w + 0.34, 0.05, 0.22, PALE, WOOD, { at: [WINDOW.x, wb - 0.025, far + 0.08] });
  k.box(WINDOW.w - 0.02, 0.035, 0.1, 0xe8eef8, SUGAR, { at: [WINDOW.x, wb + 0.012, far - 0.08] });
  // Bed.
  for (const s of [-1, 1]) {
    k.rod(0.032, 0.028, 0.66, OAK, WOOD, { at: [s * 0.62, 0.33, -1.82] }).ball(0.044, OAK, WOOD, { at: [s * 0.62, 0.685, -1.82] });
    k.box(0.04, 0.2, 2.6, OAK, WOOD, { at: [s * 0.63, 0.36, -0.55] });
  }
  // A candy cane on a string holds the stocking.
  const { stocking: sock, globe, jack, gingerbread, gramophone, teddy } = Object.fromEntries(THINGS.map((t) => [t.id, t])) as Record<ThingId, Thing>;
  const hook = sock.x - 0.012;
  k.rope([[hook, 2.5, sock.z], [hook, 2.35, sock.z], [hook, 2.2, sock.z]], 0.004, 0xb8a070, KNIT);
  for (let i = 0; i < 20; i++) {
    const cane = (t: number): [number, number, number] =>
      t < 0.7 ? [hook, 2.21 - t * 0.48, sock.z] : [hook - 0.034 + Math.cos((t - 0.7) * 11) * 0.034, 1.874 - Math.sin((t - 0.7) * 11) * 0.04, sock.z];
    k.rope([cane(i / 20), cane((i + 0.5) / 20), cane((i + 1.04) / 20)], 0.011, i % 2 ? 0xe9e2d4 : 0xa31d1c, PAINT, { rough: 0.15 });
  }
  k.box(1.24, 0.34, 0.045, OAK, WOOD, { at: [0, 0.42, -1.82] }).box(1.28, 0.05, 0.07, DARK, WOOD, { at: [0, 0.6, -1.82] });
  k.box(1.18, 0.22, 2.5, PALE, PAINT, { at: [0, 0.4, -0.5], rough: 0.95 });
  // What the small things stand on.
  const night: [number, number, number] = [globe.x, 0, globe.z];
  const by = (o: [number, number, number], x: number, y: number, z: number): [number, number, number] => [o[0] + x, o[1] + y, o[2] + z];
  k.box(0.5, 0.05, 0.42, OAK, WOOD, { at: by(night, 0, 0.595, 0) }).box(0.44, 0.2, 0.36, DARK, WOOD, { at: by(night, 0, 0.47, 0) }).ball(0.018, 0xc9a24a, BRASS, { at: by(night, 0, 0.47, -0.2) });
  for (const [x, z] of [[-0.2, 0.16], [0.2, 0.16], [-0.2, -0.16], [0.2, -0.16]] as const) k.rod(0.016, 0.024, 0.4, DARK, WOOD, { at: by(night, x, 0.2, z) });
  const chest: [number, number, number] = [jack.x, 0, jack.z];
  k.box(0.62, 0.4, 0.44, 0x3d2a1c, WOOD, { at: by(chest, 0, 0.22, 0) }).box(0.66, 0.1, 0.48, 0x4a3322, WOOD, { at: by(chest, 0, 0.47, 0) });
  for (const x of [-0.2, 0.2]) k.box(0.05, 0.49, 0.5, 0x8a6b35, BRASS, { at: by(chest, x, 0.265, 0) });
  const stool: [number, number, number] = [gingerbread.x, 0, gingerbread.z];
  k.rod(0.2, 0.2, 0.05, OAK, WOOD, { at: by(stool, 0, 0.595, 0) });
  for (let i = 0; i < 3; i++) k.rod(0.026, 0.02, 0.6, DARK, WOOD, { at: by(stool, Math.cos(i * 2.1) * 0.14, 0.29, Math.sin(i * 2.1) * 0.14), turn: [Math.sin(i * 2.1) * 0.12, 0, -Math.cos(i * 2.1) * 0.12] });
  const stand: [number, number, number] = [gramophone.x, 0, gramophone.z];
  k.rod(0.3, 0.3, 0.04, OAK, WOOD, { at: by(stand, 0, 0.64, 0) }).rod(0.03, 0.045, 0.6, DARK, WOOD, { at: by(stand, 0, 0.32, 0) }).rod(0.2, 0.05, 0.05, DARK, WOOD, { at: by(stand, 0, 0.025, 0) });
  // The chair of the bear.
  const chair: [number, number, number] = [teddy.x, 0, teddy.z];
  k.box(0.46, 0.05, 0.44, OAK, WOOD, { at: by(chair, 0, 0.435, 0), turn: [0, -0.7, 0] });
  for (const [a, b] of [[-0.19, -0.18], [0.19, -0.18], [-0.19, 0.18], [0.19, 0.18]] as const) {
    const c = Math.cos(-0.7);
    const s = Math.sin(-0.7);
    const tall = b < 0;
    k.rod(0.02, 0.02, tall ? 1.02 : 0.42, OAK, WOOD, { at: by(chair, a * c + b * s, tall ? 0.51 : 0.21, -a * s + b * c) });
  }
  for (const y of [0.68, 0.82, 0.95]) k.box(0.4, 0.06, 0.02, OAK, WOOD, { at: by(chair, -0.18 * Math.sin(-0.7), y, -0.18 * Math.cos(-0.7)), turn: [0, -0.7, 0] });
  // Garland and an old photograph.
  const vine: [number, number, number][] = [];
  for (let i = 0; i <= 12; i++) {
    const t = i / 12;
    const gx = -2.55 + t * 5.1;
    vine.push([gx, 1.35 + (1 - Math.abs(gx) / 3) * 2.1 - 0.24 - Math.abs(Math.sin(t * Math.PI * 4)) * 0.13, far + 0.07]);
  }
  k.rope(vine, 0.035, 0x1d3a22, KNIT);
  const picture = (x: number, y: number, z: number, turn: number, w: number, h: number, c: number): void => {
    k.box(w, h, 0.03, 0x7a5a2a, BRASS, { at: [x, y, z], turn: [0, turn, 0] });
    k.box(w * 0.8, h * 0.82, 0.034, c, PAINT, { at: [x, y, z], turn: [0, turn, 0], rough: 0.25 });
  };
  picture(-2.96, 0.95, -2.2, Math.PI / 2, 0.34, 0.42, 0x2a2119);
  picture(2.96, 0.98, -3.4, Math.PI / 2, 0.3, 0.38, 0x35291c);
  // Alarm clock.
  const bell = by(night, -0.17, 0.685, -0.12);
  k.rod(0.055, 0.055, 0.04, 0xb8923f, BRASS, { at: bell, turn: [Math.PI / 2, 0, 0.9] }).ball(0.02, 0xb8923f, BRASS, { at: by(bell, -0.03, 0.065, 0.02) }).ball(0.02, 0xb8923f, BRASS, { at: by(bell, 0.03, 0.065, -0.02) });
  k.rod(0.046, 0.046, 0.042, 0xe9dfc6, PAINT, { at: bell, turn: [Math.PI / 2, 0, 0.9], rough: 0.5 });
  add(k.mesh());

  // Fairy lights on the garland share the switch with the tree, so they are a separate mesh.
  const bulbs = new Kit();
  for (let i = 0; i < 26; i++) {
    const t = i / 25;
    const f = t * 12;
    const a = vine[Math.floor(f)]!;
    const b = vine[Math.min(12, Math.floor(f) + 1)]!;
    const q = f % 1;
    bulbs.ball(0.016, [0xff5a28, 0xffb038, 0x46c46a, 0x4a7cff][i % 4]!, GLOW, { at: [a[0] + (b[0] - a[0]) * q, a[1] + (b[1] - a[1]) * q - 0.05, far + 0.12] });
  }
  const lights = bulbs.mesh();
  lights.material = fairyMat;
  lights.castShadow = false;
  add(lights);

  add(quilt());
  const rug = add(new Mesh(new PlaneGeometry(2, 1.4), rugMat));
  rug.scale.set(1.25, 1.25, 1);
  rug.rotation.x = -Math.PI / 2;
  rug.position.set(0.5, 0.006, -2.95);
  rug.receiveShadow = true;

  const outside = add(new Mesh(new PlaneGeometry(4.4, 3.6), outsideMat));
  outside.position.set(0, 2.1, -7.2);

  // Two casements with a cross each.
  const wings = [-1, 1].map((s) => {
    const wing = add(new Group());
    wing.position.set(s * (WINDOW.w / 2), WINDOW.y, far - 0.01);
    const w = WINDOW.w / 2;
    const f = new Kit();
    for (const x of [0.02, w - 0.02]) f.box(0.04, WINDOW.h, 0.045, PALE, WOOD, { at: [-s * x, 0, 0] });
    for (const y of [-WINDOW.h / 2 + 0.02, -0.02, WINDOW.h / 2 - 0.02]) f.box(w, 0.04, 0.045, PALE, WOOD, { at: [(-s * w) / 2, y, 0] });
    wing.add(f.mesh());
    const glass = new Mesh(new PlaneGeometry(w, WINDOW.h), frostMat);
    glass.position.x = (-s * w) / 2;
    glass.renderOrder = 2;
    wing.add(glass);
    return wing;
  });

  const hands = [0.022, 0.034].map((l, i) => {
    const h = new Mesh(new PlaneGeometry(0.005 - i * 0.002, l).translate(0, l / 2, 0), new MeshStandardMaterial({ color: new Color(0x080604), side: DoubleSide }));
    h.position.set(bell[0] - Math.sin(0.9) * 0.022, bell[1], bell[2] + Math.cos(0.9) * 0.022);
    h.rotation.order = 'YXZ';
    h.rotation.y = -0.9;
    return add(h);
  });

  return {
    group,
    window(open) {
      wings.forEach((w, i) => (w.rotation.y = (i ? 1 : -1) * open * 1.25));
    },
    clock(min) {
      const h = 22 + min / 60;
      hands[0]!.rotation.z = -(h / 12) * Math.PI * 2;
      hands[1]!.rotation.z = -h * Math.PI * 2;
    },
    phase(p) {
      outsideMat.uniforms['uPhase']!.value = p;
    },
  };
}

/** Bulbs that all go out at midnight. */
export const fairyMat = patch(new MeshStandardMaterial({ vertexColors: true, roughness: 0.3 }), {
  key: 'fairy',
  emissive: `float tw = .75 + .25 * sin(uTime * 1.3 + vW.x * 9. + vW.y * 7.); totalEmissiveRadiance += vColor.rgb * uTree * tw * 5.;`,
});
