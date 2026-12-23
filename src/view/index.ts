// The attic with real light in it. The one thing this file must never do is lie about a shadow.
import {
  AmbientLight, BackSide, BufferAttribute, BufferGeometry, CanvasTexture, Color, Euler, Group, HemisphereLight, Mesh, MeshBasicMaterial, PCFShadowMap, PMREMGenerator,
  PerspectiveCamera, PlaneGeometry, PointLight, Points, Quaternion, SRGBColorSpace, Scene, ShaderMaterial, Shape, Path, ShapeGeometry, SphereGeometry, SpotLight, Vector2, Vector3, WebGLRenderer,
  type Object3D,
} from 'three';
import { aimed, limbs, mix, norm, sub, wall, type V3 } from '../arms.ts';
import { AWAY, EYE, LAMP, ROOM, thing, type ThingId } from '../rules.ts';
import { Rng } from '../rng.ts';
import type { Night } from '../sim.ts';
import { moonLight, moonPhase } from '../moon.ts';
import type { Comfort, Spot, View } from './api.ts';
import { It, escape, looming } from './it.ts';
import { BRASS, KNIT, Kit, PAINT } from './kit.ts';
import { Lens, type Beam } from './post.ts';
import { buildRoom, type Room } from './room.ts';
import { NOISE, world } from './shared.ts';
import { buildThings, dispose, tag, type Prop } from './things.ts';

const ease = (a: number, b: number, x: number): number => {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};
const damp = (a: number, b: number, k: number, dt: number): number => b + (a - b) * Math.exp(-k * dt);
const dirOf = (yaw: number, pitch: number): V3 => [Math.sin(yaw) * Math.cos(pitch), Math.sin(pitch), -Math.cos(yaw) * Math.cos(pitch)];

/** What the reflector and the scratched glass of an old flashlight do to the light. */
function cookie(): CanvasTexture {
  const c = document.createElement('canvas');
  c.width = c.height = 512;
  const x = c.getContext('2d')!;
  x.fillStyle = '#000';
  x.fillRect(0, 0, 512, 512);
  const g = x.createRadialGradient(256, 256, 0, 256, 256, 256);
  for (const [o, l] of [[0, 1], [0.2, 0.97], [0.42, 0.86], [0.62, 0.78], [0.72, 0.86], [0.8, 0.72], [0.9, 0.34], [1, 0]] as const) g.addColorStop(o, `rgb(${255 * l},${250 * l},${240 * l})`);
  x.fillStyle = g;
  x.fillRect(0, 0, 512, 512);
  const r = new Rng(5);
  x.globalCompositeOperation = 'multiply';
  for (let i = 0; i < 26; i++) {
    x.strokeStyle = `rgba(0,0,0,${r.range(0.02, 0.07)})`;
    x.lineWidth = r.range(1, 7);
    x.beginPath();
    x.arc(256 + r.range(-8, 8), 256 + r.range(-8, 8), r.range(30, 230), r.range(0, 6.3), r.range(6.4, 9));
    x.stroke();
  }
  const t = new CanvasTexture(c);
  t.colorSpace = SRGBColorSpace;
  return t;
}

/** A few warm and cold patches for brass and glass to reflect. */
function surroundings(gl: WebGLRenderer): PMREMGenerator['fromScene'] extends (...a: never[]) => infer R ? R : never {
  const s = new Scene();
  const put = (c: number, k: number, at: V3, size: number): void => {
    const m = new Mesh(new PlaneGeometry(size, size), new MeshBasicMaterial({ color: new Color(c).multiplyScalar(k), side: 2 }));
    m.position.set(...at);
    m.lookAt(0, 0, 0);
    s.add(m);
  };
  s.add(new Mesh(new SphereGeometry(20, 16, 12), new MeshBasicMaterial({ color: 0x0a0a0e, side: BackSide })));
  put(0xffd9a0, 5, [0, 0.4, -6], 4);
  put(0x6f8fd0, 2.5, [0, 3, -7], 1.6);
  put(0x54402c, 1, [-6, -1, 0], 7);
  put(0x54402c, 1, [6, -1, 0], 7);
  put(0x2a1c12, 1, [0, -5, 0], 9);
  const p = new PMREMGenerator(gl);
  const t = p.fromScene(s, 0.04);
  p.dispose();
  dispose(s);
  return t;
}

const lampUniforms = { uTime: world.uTime, uLampPos: world.uLampPos, uLampDir: world.uLampDir, uLampOn: world.uLampOn, uSnow: world.uSnow, uDawn: world.uDawn, uScale: { value: 900 } };
function cloud(n: number, seed: number, vertexShader: string): Points {
  const r = new Rng(seed);
  const a = new Float32Array(n * 3);
  for (let i = 0; i < a.length; i++) a[i] = r.next();
  const g = new BufferGeometry();
  g.setAttribute('position', new BufferAttribute(a, 3));
  const p = new Points(
    g,
    new ShaderMaterial({
      transparent: true, depthWrite: false, uniforms: lampUniforms,
      vertexShader: `uniform float uTime, uScale, uLampOn, uSnow, uDawn; uniform vec3 uLampPos, uLampDir; varying vec4 vC; ${NOISE}
        float beam(vec3 w){ vec3 l = w - uLampPos; float d = length(l); return smoothstep(.885, .96, dot(l / d, uLampDir)) * uLampOn / (.4 + d * .35); }
        void put(vec3 w, float size, vec4 c){ vec4 mv = viewMatrix * vec4(w, 1.); gl_Position = projectionMatrix * mv; float s = uScale * size / max(.05, -mv.z); vC = c; vC.a *= min(1., s) * smoothstep(.12, .5, -mv.z); gl_PointSize = clamp(s, 1., 26.); }
        ${vertexShader}`,
      fragmentShader: 'varying vec4 vC; void main(){ float d = length(gl_PointCoord - .5) * 2.; float a = smoothstep(1., .1, d) * vC.a; if (a < .004) discard; gl_FragColor = vec4(vC.rgb, a); }',
    }),
  );
  p.frustumCulled = false;
  p.renderOrder = 5;
  return p;
}

interface Scenelet {
  time: number;
  run(t: number, dt: number): boolean;
  done: () => void;
}

export interface Options {
  low: boolean;
  phase?: number;
}

export class Attic implements View {
  readonly kind = '3d';
  readonly canvas: HTMLCanvasElement;
  comfort: Comfort = { soft: false, still: false };
  onLost: () => void = () => undefined;
  onSlow: () => void = () => undefined;

  private readonly gl: WebGLRenderer;
  private readonly scene = new Scene();
  private readonly camera = new PerspectiveCamera(58, 1, 0.05, 30);
  private readonly lens: Lens;
  private readonly room: Room;
  private readonly props: Prop[];
  readonly it = new It();
  private readonly lamp: SpotLight;
  private readonly moon: SpotLight;
  private readonly bounce = new PointLight(0xffd9a8, 0, 7, 1.6);
  private readonly fairy = new PointLight(0xffa860, 0, 6, 1.8);
  private readonly sky = new HemisphereLight(0x53668a, 0x1a1410, 0.35);
  private readonly fill = new AmbientLight(0xffe2c0, 0);
  private readonly torch = new Group();
  private readonly you = new Group();
  private readonly beams: [Beam, Beam];
  private readonly low: boolean;
  private readonly moonPower: number;
  private name: Mesh | null = null;

  private time = 0;
  private scale = 1;
  private slow = 0;
  private yaw = 0;
  private pitch = -0.1;
  private want: [number, number] = [0, -0.1];
  private aim: [number, number] = [0, -0.1];
  private beam: V3 = [0, 0, -1];
  private power = 0;
  private shown = '';
  private stir = 0;
  private dawnTime = 0;
  /** Seconds of morning so far, or null while it is night. */
  private morning: number | null = null;
  private untidy: Prop | null = null;
  private play: Scenelet | null = null;
  private hold: [number, number, number, number] | null = null;
  private dimmed = 1;
  private sway = 0;

  constructor(host: HTMLElement, options: Options) {
    this.low = options.low;
    this.gl = new WebGLRenderer({ antialias: false, powerPreference: 'high-performance' });
    if (!this.gl.capabilities.isWebGL2) throw new Error('no WebGL 2');
    this.gl.shadowMap.enabled = true;
    this.gl.shadowMap.type = PCFShadowMap;
    this.gl.shadowMap.autoUpdate = true;
    this.gl.autoClear = true;
    this.gl.setClearColor(0x000000);
    this.canvas = this.gl.domElement;
    host.append(this.canvas);
    this.canvas.addEventListener('webglcontextlost', (e) => {
      e.preventDefault();
      this.onLost();
    });

    this.camera.position.set(...EYE);
    this.camera.rotation.order = 'YXZ';
    this.room = buildRoom();
    const phase = options.phase ?? moonPhase(new Date());
    this.moonPower = moonLight(phase);
    this.room.phase(phase);
    this.props = buildThings({ needles: this.low ? 5200 : 12000, fur: this.low ? 9 : 16 });
    this.scene.add(this.room.group, ...this.props.map((p) => p.group), this.it.group);
    this.scene.environment = surroundings(this.gl).texture;

    const size = this.low ? 1024 : 2048;
    this.lamp = new SpotLight(0xffe4b8, 0, 14, 0.5, 0.45, 1.05);
    this.lamp.position.set(...LAMP);
    this.lamp.castShadow = true;
    this.lamp.shadow.mapSize.set(size, size);
    this.lamp.shadow.camera.near = 0.12;
    this.lamp.shadow.camera.far = 9;
    this.lamp.shadow.bias = -0.0006;
    this.lamp.shadow.normalBias = 0.012;
    this.lamp.shadow.radius = 2.4;
    this.lamp.map = cookie();

    this.moon = new SpotLight(0x8fb0ff, 0, 0, 0.16, 0.2, 0);
    this.moon.castShadow = true;
    this.moon.shadow.mapSize.set(1024, 1024);
    this.moon.shadow.bias = -0.0008;
    this.moon.shadow.normalBias = 0.02;
    this.moon.shadow.radius = 3;
    this.moon.shadow.autoUpdate = false;
    this.fairy.position.set(-1.4, 1.0, -3.8);
    this.scene.add(this.lamp, this.lamp.target, this.moon, this.moon.target, this.bounce, this.fairy, this.sky, this.fill);
    this.beams = [{ light: this.lamp, dust: 0.016 }, { light: this.moon, dust: 0.05 }];

    this.torch.add(torch());
    this.scene.add(this.torch);
    this.buildYou();
    this.scene.add(
      cloud(this.low ? 380 : 900, 77, `void main(){ vec3 p = position; float s = hash13(p * 91.); vec3 w = vec3((p.x - .5) * 5.4, .1 + p.y * 2.8, -4.9 + p.z * 4.9);
        w += vec3(sin(uTime * .11 + s * 40.), sin(uTime * .07 + s * 77.) * .7, cos(uTime * .09 + s * 23.)) * .28; float b = beam(w); put(w, .0022 + .0035 * s * s, vec4(vec3(1.,.86,.66) * (b * 1.5 + uDawn * .35), clamp(b * 1.3 + uDawn * .5, 0., .75))); }`),
      cloud(this.low ? 260 : 620, 78, `void main(){ vec3 p = position; float s = hash13(p * 31.); float t = fract(p.y + uTime * (.05 + .05 * s)); float go = t * (1.2 + 2.6 * p.z);
        vec3 w = vec3((p.x - .5) * (1. + go * .9) + sin(uTime * .6 + s * 50.) * .12, 2.6 - t * 2.6 - (1. - s) * .3, -5.15 + go); float b = beam(w);
        put(w, .007 + .007 * s, vec4(vec3(.16,.2,.3) + vec3(1.2,1.05,.85) * b, uSnow * step(.02, w.y) * .9 * smoothstep(0., .06, t))); }`),
    );
    this.lens = new Lens(4, this.low ? 14 : 26);
    this.setMoon(0);
    this.resize();
    // Compile now, not on the first scare.
    this.it.draw(limbs(thing('coat'), 1, 0), true);
    this.it.group.children[0]!.receiveShadow = true;
    this.gl.compile(this.scene, this.camera);
    this.it.gone();
  }

  /** Only a shadow, and only in the morning. */
  private buildYou(): void {
    const k = new Kit();
    k.ball(0.135, 0, PAINT, { at: [0, 1.24, 0.32], size: [0.9, 1.1, 1] }).rod(0.06, 0.07, 0.14, 0, PAINT, { at: [0, 1.07, 0.32] });
    k.pill(0.11, 0.26, 0, PAINT, { at: [0, 0.97, 0.32], turn: [0, 0, Math.PI / 2] }).box(0.44, 0.5, 0.2, 0, PAINT, { at: [0, 0.74, 0.32] });
    // The nightcap.
    k.rope([[0, 1.3, 0.32], [0.02, 1.4, 0.32], [0.12, 1.49, 0.32], [0.25, 1.4, 0.32]], 0.075, 0, KNIT).ball(0.05, 0, KNIT, { at: [0.27, 1.33, 0.32] });
    const body = k.mesh();
    const ghost = new MeshBasicMaterial({ colorWrite: false, depthWrite: false });
    body.material = ghost;
    // The sun comes in through a small window behind you.
    const wallShape = new Shape().moveTo(-4, -1).lineTo(4, -1).lineTo(4, 4.5).lineTo(-4, 4.5).closePath();
    for (const [a, b, c, d] of [[-1.45, 1.45, 0.3, 2.3]] as const) wallShape.holes.push(new Path().moveTo(a, c).lineTo(a, d).lineTo(b, d).lineTo(b, c).closePath());
    const frame = new Mesh(new ShapeGeometry(wallShape), new MeshBasicMaterial({ colorWrite: false, depthWrite: false, side: 2 }));
    frame.position.z = ROOM.back + 0.1;
    frame.castShadow = true;
    this.you.add(body, frame);
    this.you.visible = false;
    this.scene.add(this.you);
  }

  /** The same light is the moon all night, and the sun for ten seconds. */
  private setMoon(dawn: number): void {
    const m = this.moon;
    if (dawn > 0) {
      m.position.set(0.9, 1.75, 11.5);
      m.target.position.set(-0.15, 1.05, -2);
      m.angle = 0.3;
      m.shadow.camera.near = 6;
      m.shadow.camera.far = 20;
      m.color.set(0xff9a4a);
      m.intensity = 4.6 * dawn;
      m.shadow.radius = 1.4;
      this.beams[1].dust = 0.018;
    } else {
      m.position.set(1.5, 7.4, -13.4);
      m.target.position.set(-0.05, 1.7, -4.6);
      m.angle = 0.2;
      m.shadow.camera.near = 4;
      m.shadow.camera.far = 18;
      m.color.set(0x8fb0ff);
      m.intensity = 1.15 * this.moonPower;
      m.shadow.radius = 3;
      this.beams[1].dust = 0.22;
    }
    m.updateMatrixWorld();
    m.target.updateMatrixWorld();
    m.shadow.needsUpdate = true;
  }

  resize(): void {
    const box = this.canvas.parentElement!.getBoundingClientRect();
    const w = Math.max(2, box.width);
    const h = Math.max(2, box.height);
    const ratio = Math.min(window.devicePixelRatio || 1, this.low ? 1.35 : 1.5) * this.scale;
    this.gl.setPixelRatio(ratio);
    this.gl.setSize(w, h);
    const px = this.gl.getDrawingBufferSize(new Vector2());
    this.lens.resize(px.x, px.y);
    this.camera.aspect = w / h;
    this.camera.fov = w > h ? 60 : 76;
    this.camera.updateProjectionMatrix();
    lampUniforms.uScale.value = px.y / 2 / Math.tan((this.camera.fov * Math.PI) / 360);
  }

  span(): [number, number] {
    const v = (this.camera.fov * Math.PI) / 360;
    return [Math.atan(Math.tan(v) * this.camera.aspect), v];
  }

  dirAt(x: number, y: number): [number, number] {
    const b = this.canvas.getBoundingClientRect();
    const v = new Vector3(((x - b.left) / b.width) * 2 - 1, 1 - ((y - b.top) / b.height) * 2, 0.5);
    this.camera.updateMatrixWorld();
    v.unproject(this.camera).sub(this.camera.position).normalize();
    return [Math.atan2(v.x, -v.z), Math.asin(Math.max(-1, Math.min(1, v.y)))];
  }

  spot(id: ThingId): Spot | null {
    const t = thing(id);
    const v = new Vector3(t.x, t.y + t.h, t.z).project(this.camera);
    if (v.z > 1) return null;
    const foot = new Vector3(t.x, t.y, t.z).project(this.camera);
    const b = this.canvas.getBoundingClientRect();
    return { x: ((v.x + 1) / 2) * b.width, top: ((1 - v.y) / 2) * b.height, foot: ((1 - foot.y) / 2) * b.height };
  }

  look(yaw: number, pitch: number, aimYaw: number, aimPitch: number): void {
    this.want = [yaw, pitch];
    this.aim = [aimYaw, aimPitch];
  }

  ripple(yaw: number, dist: number, it: boolean): void {
    let old = this.lens.ripples[0]!;
    for (const r of this.lens.ripples) if (r.z > old.z) old = r;
    const x = Math.max(-1, Math.min(1, (yaw - this.yaw) / 1.25)) * Math.min(1.35, this.camera.aspect * 0.8);
    old.set(x, 0.1 - (AWAY - dist) * 0.12 + (it ? 0 : 0.2), 0, it ? 1 : 0);
  }

  private prop(id: ThingId): Prop {
    return this.props.find((p) => p.thing.id === id)!;
  }

  private home(p: Prop): void {
    p.group.position.copy(p.home);
    p.group.quaternion.setFromEuler(new Euler(0, p.turn, 0));
    p.group.scale.setScalar(1);
  }

  private faceTo(at: Object3D | Vector3, top = 1.15): [number, number] {
    const v = (at instanceof Vector3 ? at : at.position).clone().sub(this.camera.position);
    return [Math.atan2(v.x, -v.z), Math.min(top, Math.atan2(v.y, Math.hypot(v.x, v.z)))];
  }

  found(id: ThingId, done: () => void): void {
    const p = this.prop(id);
    const t = p.thing;
    const calm = this.comfort.still || this.comfort.soft;
    const length = calm ? 1.5 : 2.5;
    this.play = {
      time: 0,
      done,
      run: (s) => {
        if (calm) {
          // The arms come out for a moment, get embarrassed and go back in.
          const k = ease(0, 0.35, s) * (1 - ease(0.8, 1.4, s));
          this.it.draw(limbs(t, 0.25 + 0.75 * k, 2, Math.sin(s * 9)), k > 0.02, 0.4 + 0.6 * k);
          const f = this.faceTo(new Vector3(t.x, t.y + t.h * 0.7, t.z));
          this.hold = [f[0], f[1], f[0], f[1]];
        } else {
          const u = ease(0, 0.5, s) * 0.09 + 0.91 * Math.max(0, (s - 0.62) / 1.75) ** 1.15;
          const o = escape(t, new Quaternion().setFromEuler(new Euler(0, p.turn, 0)), Math.min(1.08, u));
          p.group.position.copy(o.at);
          p.group.quaternion.copy(o.turn);
          this.it.draw(o.limbs, true);
          const f = this.faceTo(o.at);
          this.hold = [f[0] * 0.92, f[1] * 0.85, f[0], f[1]];
        }
        this.untidy = p;
        return s > length;
      },
    };
  }

  caught(id: ThingId, done: () => void): void {
    const p = this.prop(id);
    const calm = this.comfort.soft || this.comfort.still;
    this.play = {
      time: 0,
      done,
      run: (s) => {
        const u = ease(0.2, 2.2, s);
        const v = calm ? 0 : ease(2.35, 2.75, s);
        const o = looming(p.thing, EYE as V3, u, v, calm ? 0 : this.time);
        p.group.position.copy(o.at);
        p.group.quaternion.copy(o.turn);
        this.it.draw(o.limbs, true);
        const f = this.faceTo(o.at, 0.75);
        this.hold = [0, Math.min(0.62, f[1] * 0.85), f[0], f[1]];
        this.untidy = p;
        return s > (calm ? 2.8 : 2.72);
      },
    };
  }

  dark(done: () => void): void {
    this.play = {
      time: 0,
      done,
      run: (s) => {
        // An old battery: it browns out, it does not strobe.
        this.dimmed = Math.max(0, 1 - ease(0, 1.6, s)) * (1 - 0.25 * ease(0.2, 0.5, s) * (1 - ease(0.5, 0.8, s)));
        return s > 2.6;
      },
    };
  }

  dawn(done: () => void): void {
    this.you.visible = true;
    this.it.gone();
    this.morning = 0;
    this.play = { time: 0, done, run: (s) => s > 7.4 };
  }

  /** The sun is up. Your shadow does what you do, and then it does something else. */
  private wake(dt: number): void {
    const s = (this.morning! += dt);
    this.dawnTime = ease(0, 3, s);
    const lean = Math.max(-1, Math.min(1, this.aim[0]));
    this.hold = [-0.06 + lean * 0.12, 0.04, 0, 0];
    this.sway = damp(this.sway, lean * 0.3, 5, dt);
    this.you.position.x = this.sway;
    const out = ease(3.6, 6.2, s);
    const wave = this.comfort.still ? 0 : Math.sin(s * 2.2);
    if (out > 0) this.it.draw(limbs({ x: this.sway, y: 0.55, z: 0.32, w: 0.2, h: 0.72 }, 0.35 + 0.65 * out, 2, wave, [0, 1.6, 11.5]), false, 0.5 + 1.1 * out);
    this.moon.shadow.needsUpdate = true;
  }

  begin(): void {
    this.play = null;
    this.hold = null;
    this.morning = null;
    this.dawnTime = 0;
    this.dimmed = 1;
    this.shown = '';
    this.you.visible = false;
    this.setMoon(0);
    this.tidy();
  }

  private tidy(): void {
    if (this.untidy) this.home(this.untidy);
    this.untidy = null;
    this.it.gone();
    this.shown = '';
    this.hold = null;
  }

  dedicate(name: string): void {
    const p = this.prop('presents');
    if (this.name) {
      p.group.remove(this.name);
      dispose(this.name);
      this.name = null;
    }
    if (name) {
      this.name = tag(name);
      this.name.position.set(-0.06, 0.13, 0.155);
      this.name.rotation.set(-0.04, 0.12, 0.05);
      p.group.add(this.name);
    }
  }

  frame(night: Night, dt: number, lids: number, stare: number): void {
    this.time += dt;
    world.uTime.value = this.time;
    const closed = lids > 0.97;
    let scene = this.play;
    if (scene) {
      scene.time += dt;
      if (scene.run(scene.time, dt)) {
        this.play = null;
        scene.done();
        scene = null;
      }
    }
    if (closed && !scene && this.untidy) this.tidy();
    if (this.morning !== null) this.wake(dt);
    // IT only ever moves while you cannot see.
    else if (!scene && !this.untidy) {
      this.stir = damp(this.stir, stare, 6, dt);
      const h = night.over ? null : night.host;
      const key = `${h ?? '-'} ${night.pose} ${night.reach.toFixed(2)}`;
      const change = key !== this.shown && (closed || !this.shown);
      if (change) this.shown = key;
      if (change || (h && key === this.shown && this.stir > 0.01)) {
        if (h) this.it.hide(thing(h), night.reach, night.pose, this.stir * (0.6 + 0.4 * Math.sin(this.time * 3)));
        else this.it.gone();
        this.moon.shadow.needsUpdate = true;
      }
    }

    // Head and hand.
    const [wy, wp, ay, ap] = this.hold ?? [...this.want, ...this.aim];
    const quick = this.hold ? 9 : 11;
    this.yaw = damp(this.yaw, wy, quick, dt);
    this.pitch = damp(this.pitch, wp, quick, dt);
    const breath = this.comfort.still ? 0 : Math.sin(this.time * 1.5) * 0.006;
    this.camera.position.set(EYE[0], EYE[1] + breath, EYE[2]);
    this.camera.rotation.set(this.pitch, -this.yaw, 0);
    this.camera.updateMatrixWorld();

    // Flashlight.
    const alive = night.over === 'dawn' ? 0 : 1;
    this.power = damp(this.power, night.open || scene ? alive : 0, 14, dt);
    const old = 0.72 + 0.28 * Math.min(1, night.battery / 30);
    const on = this.power * old * this.dimmed;
    const to = this.hold ? norm(sub(wall(EYE as V3, dirOf(ay, ap)).at, LAMP as V3)) : aimed(ay, ap);
    this.beam = norm(mix(to, this.beam, Math.exp(-20 * dt)));
    const dir = this.beam;
    const hit = wall(LAMP as V3, dir);
    this.lamp.target.position.set(...hit.at);
    this.lamp.target.updateMatrixWorld();
    this.lamp.intensity = 8.5 * on;
    world.uLampPos.value = [...LAMP] as V3;
    world.uLampDir.value = dir;
    world.uLampOn.value = on;
    this.torch.position.set(...LAMP);
    this.torch.lookAt(...hit.at);
    this.bounce.position.set(hit.at[0] + hit.n[0] * 0.5, hit.at[1] + hit.n[1] * 0.5, hit.at[2] + hit.n[2] * 0.5);
    this.bounce.intensity = 0.62 * on;
    this.bounce.color.set(hit.n[1] > 0.9 ? 0xc98a58 : 0xffdcb0);

    // The night outside.
    const late = night.min;
    const tree = 1 - ease(112, 122, late);
    world.uTree.value = tree;
    this.fairy.intensity = 1.5 * tree * (0.94 + 0.06 * Math.sin(this.time * 1.3));
    const open = ease(300, 312, late);
    world.uSnow.value = ease(300, 380, late);
    this.room.window(open);
    this.room.clock(late);
    const d = this.dawnTime;
    world.uDawn.value = d;
    if (d > 0) this.setMoon(d);
    this.sky.intensity = 0.22 + 0.24 * d;
    this.sky.color.set(0x53668a).lerp(new Color(0xffc89a), d);
    this.fill.intensity = 0.1 * on + 0.06 * d;
    this.scene.environmentIntensity = 0.1 + 0.55 * on + 0.22 * d;

    this.lens.lids = lids;
    this.lens.depth = damp(this.lens.depth, night.depth, 2.5, dt);
    this.lens.near = damp(this.lens.near, !night.over && night.dist === 1 ? 1 : 0, 2, dt);
    this.lens.glowThrough = this.power * 0.9;
    this.lens.exposure = 1.0 - 0.1 * d;
    for (const r of this.lens.ripples) r.z += dt;
    this.lens.render(this.gl, this.scene, this.camera, this.time, this.beams[0], this.beams[1]);
    this.pace(dt, lids);
  }

  /** Slower computers get fewer pixels, not fewer frames. */
  private pace(dt: number, lids: number): void {
    if (lids > 0.5 || dt <= 0) return;
    this.slow = this.slow * 0.96 + dt * 0.04;
    if (this.time < 2) this.slow = 0.016;
    if (this.slow > 0.055 && this.scale <= 0.5) {
      this.slow = -9;
      this.onSlow();
    } else if (this.slow > 0.03 && this.scale > 0.5) {
      this.scale *= 0.82;
      this.slow = 0.018;
      this.resize();
    }
  }

  shot(w: number, h: number): HTMLCanvasElement {
    const c = document.createElement('canvas');
    c.width = w;
    c.height = h;
    this.lens.render(this.gl, this.scene, this.camera, this.time, this.beams[0], this.beams[1]);
    const s = this.canvas;
    const k = Math.max(w / s.width, h / s.height);
    c.getContext('2d')!.drawImage(s, (w - s.width * k) / 2, (h - s.height * k) / 2, s.width * k, s.height * k);
    return c;
  }

  dispose(): void {
    dispose(this.scene);
    this.it.dispose();
    this.lens.dispose();
    this.scene.environment?.dispose();
    this.lamp.map?.dispose();
    this.lamp.dispose();
    this.moon.dispose();
    this.gl.dispose();
    this.gl.forceContextLoss();
    this.canvas.remove();
  }
}

/** The flashlight, and the mitten that holds it. It points along +z. */
function torch(): Group {
  const k = new Kit();
  const q: [number, number, number] = [Math.PI / 2, 0, 0];
  k.turned([[0, -0.2], [0.021, -0.2], [0.022, -0.05], [0.024, -0.03], [0.038, 0.0], [0.04, 0.03], [0.036, 0.034], [0.034, 0.012], [0, 0.0]], 0x8d1f1c, PAINT, { turn: q, rough: 0.3 });
  k.ring(0.038, 0.004, 0xc9a24a, BRASS, { at: [0, 0, 0.03] }).ring(0.0235, 0.003, 0xc9a24a, BRASS, { at: [0, 0, -0.05] });
  k.ball(0.052, 0x274a63, KNIT, { at: [0, -0.012, -0.12], size: [1, 0.95, 1.5] }).ball(0.022, 0x274a63, KNIT, { at: [-0.03, 0.025, -0.09], size: [1, 1, 1.9] });
  k.rod(0.04, 0.05, 0.14, 0xd8cdb8, KNIT, { at: [0.02, -0.06, -0.24], turn: [1.2, 0, -0.1] });
  const g = new Group();
  const m = k.mesh();
  m.castShadow = false;
  g.add(m);
  return g;
}
