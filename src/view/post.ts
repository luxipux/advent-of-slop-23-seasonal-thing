// Everything between the attic and your brain: dusty air, dark corners, glow, film, and two eyelids.
import {
  Color, DepthTexture, HalfFloatType, LinearFilter, Matrix4, NearestFilter, NoBlending, ShaderMaterial, UnsignedIntType, Vector2, Vector3, Vector4, WebGLRenderTarget,
  type PerspectiveCamera, type Scene, type SpotLight, type WebGLRenderer,
} from 'three';
import { FullScreenQuad } from 'three/addons/postprocessing/Pass.js';

const VERT = 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0., 1.); }';
const pass = (fragmentShader: string, uniforms: Record<string, unknown>, defines: Record<string, number> = {}): ShaderMaterial =>
  new ShaderMaterial({
    vertexShader: VERT, fragmentShader: `precision highp sampler2DShadow;\nvarying vec2 vUv;\n${fragmentShader}`, depthTest: false, depthWrite: false, blending: NoBlending, defines,
    uniforms: Object.fromEntries(Object.entries(uniforms).map(([k, value]) => [k, { value }])),
  });

const LEVELS = 6;
export const RIPPLES = 6;

export interface Beam {
  light: SpotLight;
  /** Brightness of the dust in it. */
  dust: number;
}

export class Lens {
  exposure = 1;
  /** 0 open, 1 closed. */
  lids = 0;
  /** How deep you sleep, how close IT is, and how much light gets through your eyelids. */
  depth = 0;
  near = 0;
  glowThrough = 0;
  /** x and y on the eyelids, age in seconds, 1 for IT and 0 for the house. */
  readonly ripples = Array.from({ length: RIPPLES }, () => new Vector4(0, 0, 99, 0));

  private readonly scene: WebGLRenderTarget;
  private readonly fog: WebGLRenderTarget;
  private readonly calm: WebGLRenderTarget;
  private readonly mix: WebGLRenderTarget;
  private readonly mips: WebGLRenderTarget[] = [];
  private readonly ups: WebGLRenderTarget[] = [];
  private readonly quad = new FullScreenQuad();
  private readonly air: ShaderMaterial;

  private readonly blur = pass(
    `uniform sampler2D tMap, tDepth; uniform vec2 uTexel; uniform float uNear, uFar;
     float dist(vec2 uv){ float z = texture2D(tDepth, uv).r; return uNear * uFar / (uFar - z * (uFar - uNear)); }
     void main(){ float d0 = dist(vUv); vec4 c = vec4(0.); float w = 0.;
       for (int i = 0; i < 4; i++) for (int j = 0; j < 4; j++) { vec2 o = vUv + (vec2(i, j) - 1.5) * uTexel; float k = 1. / (.02 + abs(dist(o) - d0) / d0); c += texture2D(tMap, o) * k; w += k; }
       gl_FragColor = c / w; }`,
    { tMap: null, tDepth: null, uTexel: new Vector2(), uNear: 1, uFar: 1 },
  );
  private readonly blend = pass(
    `uniform sampler2D tScene, tAir; void main(){ vec4 a = texture2D(tAir, vUv); gl_FragColor = vec4(min(texture2D(tScene, vUv).rgb, vec3(40.)) * a.a + a.rgb, 1.); }`,
    { tScene: null, tAir: null },
  );
  private readonly down = pass(
    `uniform sampler2D tMap; uniform vec2 uTexel; uniform bool uFirst;
     vec3 at(vec2 o){ return texture2D(tMap, vUv + o * uTexel).rgb; }
     void main(){ vec3 c = at(vec2(0.)) * .25 + (at(vec2(-1.,-1.)) + at(vec2(1.,-1.)) + at(vec2(-1.,1.)) + at(vec2(1.,1.))) * .125
       + (at(vec2(-2.,0.)) + at(vec2(2.,0.)) + at(vec2(0.,-2.)) + at(vec2(0.,2.))) * .0625;
       if (uFirst) { float l = max(c.r, max(c.g, c.b)); c *= smoothstep(.7, 2.2, l); c = min(c, vec3(9.)); }
       gl_FragColor = vec4(c, 1.); }`,
    { tMap: null, uTexel: new Vector2(), uFirst: false },
  );
  private readonly up = pass(
    `uniform sampler2D tMap, tBase; uniform vec2 uTexel;
     vec3 at(vec2 o){ return texture2D(tMap, vUv + o * uTexel).rgb; }
     void main(){ vec3 c = (at(vec2(-1.,-1.)) + at(vec2(1.,-1.)) + at(vec2(-1.,1.)) + at(vec2(1.,1.))) * .0625
       + (at(vec2(-1.,0.)) + at(vec2(1.,0.)) + at(vec2(0.,-1.)) + at(vec2(0.,1.))) * .125 + at(vec2(0.)) * .25;
       gl_FragColor = vec4(c * .9 + texture2D(tBase, vUv).rgb, 1.); }`,
    { tMap: null, tBase: null, uTexel: new Vector2() },
  );
  private readonly film = pass(
    `uniform sampler2D tMap, tGlow; uniform float uTime, uExposure, uLids, uDepth, uClose, uThrough; uniform vec2 uSize; uniform vec4 uRip[${RIPPLES}];
     vec3 aces(vec3 x){ const mat3 a = mat3(.59719,.07600,.02840,.35458,.90834,.13383,.04823,.01566,.83777); const mat3 b = mat3(1.60475,-.10208,-.00327,-.53108,1.10813,-.07276,-.07367,-.00605,1.07602);
       x = a * x; x = (x * (x + .0245786) - .000090537) / (x * (.983729 * x + .4329510) + .238081); return clamp(b * x, 0., 1.); }
     float hash(vec2 p){ vec3 q = fract(vec3(p.xyx) * .1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
     float noise(vec2 p){ vec2 i = floor(p), f = fract(p); f = f*f*(3.-2.*f); return mix(mix(hash(i), hash(i+vec2(1,0)), f.x), mix(hash(i+vec2(0,1)), hash(i+vec2(1,1)), f.x), f.y); }
     float fbm(vec2 p){ return noise(p) * .5 + noise(p * 2.03 + 7.) * .25 + noise(p * 4.1 + 3.) * .125; }
     // The inside of your eyelids: blood, sparks, sugar plums, and what your ears draw there.
     vec3 inner(vec2 p){
       float breath = .5 + .5 * sin(uTime * mix(1.5, .85, uDepth));
       vec3 c = vec3(.028, .010, .012) * (.6 + .9 * fbm(p * 2.2 + uTime * .05)) * (1. - uDepth * .35);
       c += vec3(.30, .10, .045) * uThrough * exp(-dot(p, p) * .9);
       for (float i = 0.; i < 7.; i++) {
         float a = i * 2.4 + uTime * (.05 + .013 * i); float r = .25 + .62 * fract(i * .618 + .1);
         vec2 q = p - vec2(cos(a) * r * 1.5, sin(a * .8 + i) * r * .8); float s = .10 + .09 * fract(i * .37);
         float d = length(q) / s; vec3 plum = i < 2. ? vec3(.30,.07,.24) : i < 4. ? vec3(.10,.13,.36) : i < 6. ? vec3(.34,.13,.06) : vec3(.08,.24,.17);
         c += plum * (exp(-d * d * 1.5) * .22 + smoothstep(.16, .0, abs(d - .8)) * .05) * uDepth * (.6 + .4 * breath); }
       float sp = hash(floor((p + vec2(uTime * .01, -uTime * .02)) * 46.)); c += vec3(.22,.24,.3) * step(.991, sp) * smoothstep(.6, .0, length(fract((p + vec2(uTime * .01, -uTime * .02)) * 46.) - .5)) * uDepth * .5;
       float dread = uClose * (.62 + .38 * sin(uTime * 5.4) * sin(uTime * 2.7)); c = mix(c, c * .16, uClose * smoothstep(.1, 1.2, length(p))); c += vec3(.12, .0, .004) * dread * exp(-dot(p, p) * .5);
       for (int i = 0; i < ${RIPPLES}; i++) { vec4 r = uRip[i]; if (r.z > 2.6) continue;
         float d = length((p - r.xy) * vec2(1., 1.12)) + (fbm(p * 5. + r.z) - .4) * .05; float R = .05 + r.z * .46; float fade = exp(-r.z * 1.45);
         float w = .016 + r.z * .016; float ring = exp(-pow((d - R) / w, 2.));
         if (r.w > .5) ring += exp(-pow((d - R * .68) / w, 2.)) * .85 + exp(-d * d * 60.) * exp(-r.z * 4.) * 1.3;
         c += (r.w > .5 ? vec3(1.15,.42,.24) : vec3(.20,.24,.30)) * ring * fade * .85; }
       return c; }
     void main(){
       vec2 d = vUv - .5; float r2 = dot(d, d); vec2 p = d * 2. * vec2(uSize.x / uSize.y, 1.);
       vec3 c = vec3(0.); float shut = 1.;
       if (uLids < .995) {
         c.g = texture2D(tMap, vUv).g; c.r = texture2D(tMap, vUv - d * r2 * .006).r; c.b = texture2D(tMap, vUv + d * r2 * .006).b;
         c += texture2D(tGlow, vUv).rgb * .14;
         c *= uExposure * (1. - smoothstep(.1, .62, r2 * 1.2) * .66);
         float bow = 1. - 4. * d.x * d.x; float e = uLids * uLids * (3. - 2. * uLids);
         float upper = mix(1.32, .40, e) + bow * .16 * (1. - e) - bow * .05 * e; float lower = mix(-.42, .40, e) - bow * .10 * (1. - e) - bow * .05 * e;
         float soft = .05 + .05 * (1. - e); shut = max(smoothstep(upper - soft, upper + soft * .4, vUv.y), smoothstep(lower + soft, lower - soft * .4, vUv.y)); shut = max(shut, smoothstep(.93, 1., e));
         c *= 1. - .55 * e; }
       if (shut > 0.) c = mix(c, inner(p), shut);
       c = aces(c * 1.35);
       float l = dot(c, vec3(.2126,.7152,.0722)); c = mix(vec3(l), c, 1.06);
       c = mix(c, c * vec3(1.05, 1.0, .93) + vec3(.003, .003, .009), .8);
       c = mix(c * 12.92, 1.055 * pow(max(c, vec3(0.)), vec3(1. / 2.4)) - .055, step(.0031308, c));
       c += (hash(vUv * uSize + fract(uTime) * 91.) - .5) * mix(.034, .014, smoothstep(0., .4, l));
       gl_FragColor = vec4(c, 1.); }`,
    {
      tMap: null, tGlow: null, uTime: 0, uExposure: 1, uLids: 0, uDepth: 0, uClose: 0, uThrough: 0, uSize: new Vector2(), uRip: this.ripples,
    },
  );

  constructor(samples: number, steps: number) {
    const o = { type: HalfFloatType, minFilter: LinearFilter, magFilter: LinearFilter, depthBuffer: false } as const;
    this.scene = new WebGLRenderTarget(4, 4, { ...o, depthBuffer: true, samples });
    this.scene.depthTexture = new DepthTexture(4, 4, UnsignedIntType);
    this.fog = new WebGLRenderTarget(4, 4, { ...o, minFilter: NearestFilter, magFilter: NearestFilter });
    this.calm = new WebGLRenderTarget(4, 4, o);
    this.mix = new WebGLRenderTarget(4, 4, o);
    for (let i = 0; i < LEVELS; i++) {
      this.mips.push(new WebGLRenderTarget(4, 4, o));
      this.ups.push(new WebGLRenderTarget(4, 4, o));
    }
    // Walks from the eye to the wall and asks at every step whether the flashlight, or the moon, can see this bit of dust.
    this.air = pass(
      `uniform sampler2D tDepth; uniform sampler2DShadow tLamp, tMoon; uniform mat4 uInv, uLampM, uMoonM; uniform vec3 uEye, uLampPos, uLampDir, uLampCol, uMoonPos, uMoonDir, uMoonCol; uniform vec2 uLampCone, uMoonCone, uTexel; uniform float uTime;
       float hash13(vec3 p){ p = fract(p * .1031); p += dot(p, p.zyx + 31.32); return fract((p.x + p.y) * p.z); }
       float n3(vec3 p){ vec3 i = floor(p), f = fract(p); f = f*f*(3.-2.*f);
         return mix(mix(mix(hash13(i), hash13(i+vec3(1,0,0)), f.x), mix(hash13(i+vec3(0,1,0)), hash13(i+vec3(1,1,0)), f.x), f.y), mix(mix(hash13(i+vec3(0,0,1)), hash13(i+vec3(1,0,1)), f.x), mix(hash13(i+vec3(0,1,1)), hash13(i+vec3(1,1,1)), f.x), f.y), f.z); }
       vec3 world(vec2 uv){ vec4 q = uInv * vec4(uv * 2. - 1., texture2D(tDepth, uv).r * 2. - 1., 1.); return q.xyz / q.w; }
       float lit(sampler2DShadow m, mat4 M, vec3 x){ vec4 s = M * vec4(x, 1.); s.xyz /= s.w; if (any(greaterThan(abs(s.xy - .5), vec2(.5)))) return 0.; return texture(m, vec3(s.xy, s.z - .0006)); }
       float hg(float c, float g){ return (1. - g * g) / pow(1. + g * g - 2. * g * c, 1.5) * .25; }
       void main(){
         vec3 P = world(vUv); vec3 ray = P - uEye; float len = length(ray); ray /= len; len = min(len, 9.);
         vec2 px = floor(gl_FragCoord.xy); float dither = fract((mod(px.x, 4.) * 4. + mod(px.y * 7. + px.x * 2., 16.)) / 16. + .03);
         vec3 sum = vec3(0.); float dt = len / float(STEPS);
         for (int i = 0; i < STEPS; i++) {
           vec3 x = uEye + ray * (float(i) + dither) * dt; float haze = .55 + .9 * n3(x * 2.3 + vec3(uTime * .06, -uTime * .035, uTime * .02));
           vec3 L = x - uLampPos; float d = length(L); L /= d; float c = dot(L, uLampDir);
           float cone = smoothstep(uLampCone.x, uLampCone.y, c);
           if (cone > 0.) sum += uLampCol * cone * lit(tLamp, uLampM, x) * haze * hg(dot(ray, L), .35) / (.35 + d * .7) * dt;
           vec3 N = x - uMoonPos; N = normalize(N); float k = smoothstep(uMoonCone.x, uMoonCone.y, dot(N, uMoonDir));
           if (k > 0. && x.z > -5.2) sum += uMoonCol * k * lit(tMoon, uMoonM, x) * haze * hg(dot(ray, N), .3) * dt; }
         vec3 ex = world(vUv + vec2(uTexel.x, 0.)) - P, ex2 = P - world(vUv - vec2(uTexel.x, 0.)); vec3 ey = world(vUv + vec2(0., uTexel.y)) - P, ey2 = P - world(vUv - vec2(0., uTexel.y));
         vec3 n = normalize(cross(dot(ex, ex) < dot(ex2, ex2) ? ex : ex2, dot(ey, ey) < dot(ey2, ey2) ? ey : ey2));
         float ao = 0.; float R = clamp(.32 / len, .02, .25); vec2 asp = vec2(uTexel.x / uTexel.y, 1.);
         for (int i = 0; i < 10; i++) { float a = float(i) * 2.39996 + dither * 6.283; float r = sqrt((float(i) + .5) / 10.) * R;
           vec3 v = world(vUv + vec2(cos(a), sin(a)) * r * asp) - P; float vv = dot(v, v); ao += max(0., dot(v, n) - .012 * len * .4) / (vv + .012) * smoothstep(.35, .1, vv); }
         gl_FragColor = vec4(sum, clamp(1. - ao * .055, .25, 1.)); }`,
      {
        tDepth: null, tLamp: null, tMoon: null, uInv: new Matrix4(), uLampM: new Matrix4(), uMoonM: new Matrix4(), uEye: new Vector3(), uLampPos: new Vector3(), uLampDir: new Vector3(),
        uLampCol: new Color(), uMoonPos: new Vector3(), uMoonDir: new Vector3(), uMoonCol: new Color(), uLampCone: new Vector2(), uMoonCone: new Vector2(), uTexel: new Vector2(), uTime: 0,
      },
      { STEPS: steps },
    );
  }

  resize(w: number, h: number): void {
    this.scene.setSize(w, h);
    this.mix.setSize(w, h);
    const hw = Math.max(2, w >> 1);
    const hh = Math.max(2, h >> 1);
    this.fog.setSize(hw, hh);
    this.calm.setSize(hw, hh);
    for (let i = 0; i < LEVELS; i++) {
      const a = Math.max(2, w >> (i + 1));
      const b = Math.max(2, h >> (i + 1));
      this.mips[i]!.setSize(a, b);
      this.ups[i]!.setSize(a, b);
    }
  }

  private run(gl: WebGLRenderer, m: ShaderMaterial, to: WebGLRenderTarget | null, set: Record<string, unknown>): void {
    for (const k in set) m.uniforms[k]!.value = set[k];
    this.quad.material = m;
    gl.setRenderTarget(to);
    this.quad.render(gl);
  }

  private aim(which: 'Lamp' | 'Moon', { light, dust }: Beam): void {
    const u = this.air.uniforms;
    const pos = u[`u${which}Pos`]!.value as Vector3;
    light.getWorldPosition(pos);
    light.target.getWorldPosition(u[`u${which}Dir`]!.value as Vector3).sub(pos).normalize();
    (u[`u${which}Col`]!.value as Color).copy(light.color).multiplyScalar(light.intensity * dust);
    (u[`u${which}Cone`]!.value as Vector2).set(Math.cos(light.angle), Math.cos(light.angle * (1 - light.penumbra)));
    u[`u${which}M`]!.value = light.shadow.matrix;
    u[`t${which}`]!.value = light.shadow.map?.depthTexture ?? null;
  }

  render(gl: WebGLRenderer, scene: Scene, camera: PerspectiveCamera, time: number, lamp: Beam, moon: Beam): void {
    const w = this.scene.width;
    const h = this.scene.height;
    let glow = this.mips[0]!;
    if (this.lids < 0.995) {
      gl.setRenderTarget(this.scene);
      gl.clear();
      gl.render(scene, camera);
      const hp = new Vector2(1 / this.fog.width, 1 / this.fog.height);
      const u = this.air.uniforms;
      (u['uInv']!.value as Matrix4).multiplyMatrices(camera.matrixWorld, camera.projectionMatrixInverse);
      camera.getWorldPosition(u['uEye']!.value as Vector3);
      this.aim('Lamp', lamp);
      this.aim('Moon', moon);
      this.run(gl, this.air, this.fog, { tDepth: this.scene.depthTexture, uTexel: hp, uTime: time });
      this.run(gl, this.blur, this.calm, { tMap: this.fog.texture, tDepth: this.scene.depthTexture, uTexel: hp, uNear: camera.near, uFar: camera.far });
      this.run(gl, this.blend, this.mix, { tScene: this.scene.texture, tAir: this.calm.texture });
      let from = this.mix;
      for (let i = 0; i < LEVELS; i++) {
        this.run(gl, this.down, this.mips[i]!, { tMap: from.texture, uTexel: new Vector2(1 / from.width, 1 / from.height), uFirst: i === 0 });
        from = this.mips[i]!;
      }
      for (let i = LEVELS - 2; i >= 0; i--) {
        this.run(gl, this.up, this.ups[i]!, { tMap: from.texture, tBase: this.mips[i]!.texture, uTexel: new Vector2(1 / from.width, 1 / from.height) });
        from = this.ups[i]!;
      }
      glow = from;
    }
    this.run(gl, this.film, null, {
      tMap: this.mix.texture, tGlow: glow.texture, uTime: time % 1000, uExposure: this.exposure, uLids: this.lids, uDepth: this.depth, uClose: this.near, uThrough: this.glowThrough,
      uSize: new Vector2(w, h),
    });
  }

  dispose(): void {
    for (const t of [this.scene, this.fog, this.calm, this.mix, ...this.mips, ...this.ups]) t.dispose();
    for (const m of [this.air, this.blur, this.blend, this.down, this.up, this.film]) m.dispose();
    this.quad.dispose();
  }
}
