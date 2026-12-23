// Puts you to bed. The night counts, the view draws, the sound frightens, and this file passes notes between them.
import '@fontsource/im-fell-english/latin-400.css';
import '@fontsource/im-fell-english/latin-400-italic.css';
import './style.css';
import { pick } from './arms.ts';
import { Sound } from './audio.ts';
import { Coach, type Hand } from './coach.ts';
import { giftHash, readGift } from './link.ts';
import { THINGS, pitchOf, thing, yawOf, type Thing, type ThingId } from './rules.ts';
import { Night } from './sim.ts';
import { heard } from './story.ts';
import { Ui, type Switches } from './ui.ts';
import type { View } from './view/api.ts';

const app = document.querySelector<HTMLElement>('#app')!;
const still = matchMedia('(prefers-reduced-motion: reduce)').matches;
const query = new URLSearchParams(location.search);
const gift = readGift(location.hash);
const memory = {
  get: (k: string): string | null => {
    try {
      return localStorage.getItem(`stirring-${k}`);
    } catch {
      return null;
    }
  },
  set: (k: string, v: string): void => {
    try {
      localStorage.setItem(`stirring-${k}`, v);
    } catch {
      // A private window. You will have to choose again.
    }
  },
};
const clamp = (x: number, a: number, b: number): number => Math.min(b, Math.max(a, x));
const byYaw = [...THINGS].sort((a, b) => yawOf(a) - yawOf(b));
const newSeed = (): number => Math.floor(Math.random() * 0xffffffff);

type Mode = 'title' | 'night' | 'scene' | 'report';
type Scene = { kind: 'found' | 'caught'; id: ThingId } | { kind: 'dawn' | 'dark' };

const switches: Switches = { sound: memory.get('sound') !== 'off', soft: memory.get('soft') === 'on', flat: query.has('flat') || memory.get('view') === 'flat' };
const sound = new Sound();
sound.on = switches.sound;

let mode: Mode = 'title';
let view: View | null = null;
let loading = 0;
let scene: Scene | null = null;
let sceneTime = 0;

/** The night on the title page. Nobody sleeps in it. */
const demo = new Night(1);
demo.min = 24;
demo.dist = 3;
const CAST: readonly [ThingId, number][] = [['coat', 0], ['nutcracker', 2], ['horse', 0], ['teddy', 2], ['gramophone', 0]];
let cast = 0;
let demoTime = 0;
[demo.host, demo.pose] = CAST[0]!;

let night = demo;
let first = gift.seed;
let events = 0;
let coach = new Coach(false);
/** The night does not start before you close your eyes. */
let begun = false;

// Eyes
let lids = 1;
let holding = false;
let latched = false;
let shut = false;
let slowly = false;
let downAt = 0;
let blink: { time: number; frames: number; mid: () => void } | null = null;

// Hands
let hand: Hand = matchMedia('(pointer: coarse)').matches ? 'touch' : 'mouse';
const mouse = { x: innerWidth / 2, y: innerHeight * 0.45 };
const head = { yaw: 0, pitch: -0.08 };
let keyed: ThingId | null = null;
let on: Thing | null = null;
let aim: [number, number] = [0, -0.1];
let facing = 0;
let stared = 0;

const ui = new Ui(app, {
  start: () => bed(first ?? newSeed()),
  toggle,
  eyesDown,
  eyesUp,
  eyesKey: () => {
    if (mode === 'night') latched = !latched;
  },
  accuse: () => blame(on),
  again: (same) => bed(same ? night.seed : newSeed()),
  gift: (name) => location.origin + location.pathname + giftHash(name, night.seed),
});
ui.set(switches);
ui.gift(gift.to);
setMode('title');

function setMode(m: Mode): void {
  mode = m;
  ui.mode(m);
}

function toggle(what: keyof Switches): void {
  switches[what] = !switches[what];
  ui.set(switches);
  if (what === 'sound') {
    sound.set(switches.sound);
    memory.set('sound', switches.sound ? 'on' : 'off');
  } else if (what === 'soft') {
    memory.set('soft', switches.soft ? 'on' : 'off');
    if (view) view.comfort = { soft: switches.soft, still };
  } else {
    memory.set('view', switches.flat ? 'flat' : '3d');
    void mount();
  }
}

/** Builds the picture. The 3D code is only downloaded when somebody wants to see it. */
async function mount(): Promise<void> {
  const turn = ++loading;
  if (!view) ui.ready(false);
  const old = view;
  let next: View | null = null;
  let excuse = '';
  if (!switches.flat) {
    try {
      const { Attic } = await import('./view/index.ts');
      if (turn !== loading) return;
      old?.dispose();
      view = null;
      const weak = matchMedia('(pointer: coarse)').matches || ((navigator as { deviceMemory?: number }).deviceMemory ?? 8) <= 4 || (navigator.hardwareConcurrency || 8) <= 4;
      next = new Attic(ui.stage, { low: weak });
    } catch {
      if (turn !== loading) return;
      excuse = 'This browser could not light the 3D attic, so here is the paper one. The rules are the same.';
      ui.stage.replaceChildren();
    }
  }
  if (!next) {
    const { Paper } = await import('./view/flat.ts');
    if (turn !== loading) return;
    if (!excuse) old?.dispose();
    next = new Paper(ui.stage);
  }
  switches.flat = next.kind === 'flat';
  ui.set(switches);
  if (excuse) ui.tell(excuse);
  next.comfort = { soft: switches.soft, still };
  next.onLost = () => {
    if (view !== next) return;
    switches.flat = true;
    ui.tell('The graphics driver fell asleep first. Here is the paper attic, your night goes on.');
    void mount();
  };
  next.onSlow = () => ui.tell('The attic is heavy for this device. “Flat view” is much lighter and keeps your night.');
  if (gift.to) next.dedicate(gift.to);
  next.begin();
  view = next;
  loading = 0;
  last = performance.now();
  ui.ready(true);
  // Nobody misses the end because they changed the picture.
  if (scene) play(scene);
  else if (mode === 'report' && night.over === 'dawn') next.dawn(() => undefined);
}

function bed(seed: number): void {
  if (!view) return;
  sound.wake();
  first = null;
  night = new Night(seed);
  events = 0;
  coach = new Coach(memory.get('known') === 'yes');
  begun = holding = latched = shut = false;
  blink = null;
  scene = null;
  keyed = null;
  on = null;
  stared = 0;
  [head.yaw, head.pitch] = [0, -0.08];
  lids = 1;
  slowly = true;
  view.begin();
  ui.scene('');
  ui.say('');
  setMode('night');
  sound.play(false, 1.2);
}

// Eyes ----------------------------------------------------------------------------------------------------------------

function eyesDown(): void {
  if (mode !== 'night') return;
  if (latched) {
    latched = false;
    return;
  }
  holding = true;
  downAt = performance.now();
}

/** Hold to sleep. A short tap also works, for those who cannot hold. */
function eyesUp(): void {
  if (!holding) return;
  holding = false;
  if (performance.now() - downAt < 250) latched = true;
}

/** Eyes closed for a moment, whether you want it or not. */
function flinch(mid: () => void = () => undefined): void {
  blink = { time: 0, frames: 0, mid };
}

function moveLids(dt: number): void {
  if (blink) {
    const b = blink;
    b.time += dt;
    if (b.time < 0.12) lids = Math.max(lids, b.time / 0.12);
    else if (b.time < 0.22 || b.frames < 2) {
      lids = 1;
      // Count drawn pictures too. The attic is only tidied up when you cannot see it.
      if (b.frames++ === 1) b.mid();
    } else {
      blink = null;
      slowly = false;
    }
    return;
  }
  if (shut || (mode === 'night' && (holding || latched))) lids = Math.min(1, lids + dt / (shut ? 0.9 : 0.28));
  else lids = Math.max(0, lids - dt / (slowly ? 1 : 0.16));
  if (lids === 0) slowly = false;
}

// The night -----------------------------------------------------------------------------------------------------------

function live(dt: number): void {
  if (mode !== 'night' || blink) return;
  const wants = holding || latched;
  if (wants && lids === 1 && night.open) {
    begun = true;
    night.eyes(false);
    sound.click(false);
  } else if (!wants && !night.open) {
    night.eyes(true);
    sound.click(true);
  }
  if (begun) night.tick(dt, lids < 0.3 && on ? on.id : null);
  if (night.over) finish();
}

function listen(): void {
  for (; events < night.events.length; events++) {
    const e = night.events[events]!;
    if (e.kind !== 'step') continue;
    sound.hush();
    const from = e.heard - facing;
    sound.step(from, e.dist);
    view!.ripple(e.heard, e.dist, true);
    let words = heard(from, e.dist);
    if (e.creak !== null) {
      sound.creak(e.creak - facing, 0.9);
      view!.ripple(e.creak, 3, false);
      words += `; ${heard(e.creak - facing, null)}`;
    }
    ui.say(words);
    if (hand === 'touch' && !night.open && !still) navigator.vibrate?.([70, 90, 30]);
  }
}

function blame(t: Thing | null): void {
  if (mode !== 'night' || !t || !view || loading || blink || lids > 0.3 || !night.open || holding || latched) return;
  ui.clearAnswer();
  if (!begun) {
    ui.answer(t.note, view.spot(t.id));
    return;
  }
  stared = 0;
  const from = yawOf(t) - facing;
  if (night.accuse(t.id) === 'found') {
    memory.set('known', 'yes');
    sound.scuttle(from, switches.soft);
    play({ kind: 'found', id: t.id });
    return;
  }
  sound.wrong(from);
  ui.answer(t.note, view.spot(t.id));
  if (night.over === 'dark') finish();
  else flinch(() => night.over && finish());
}

function finish(): void {
  holding = latched = false;
  sound.hush();
  if (night.over === 'caught') {
    sound.caught(switches.soft);
    play({ kind: 'caught', id: night.host ?? 'coat' });
  } else if (night.over === 'dark') {
    sound.dying();
    play({ kind: 'dark' });
  } else {
    slowly = true;
    sound.morning();
    play({ kind: 'dawn' });
  }
}

function play(s: Scene): void {
  scene = s;
  sceneTime = 0;
  setMode('scene');
  const done = (): void => {
    scene = null;
    if (s.kind === 'found') {
      setMode('night');
      flinch();
      return;
    }
    if (s.kind === 'caught') lids = 1;
    shut = s.kind !== 'dawn';
    setMode('report');
    ui.scene('');
    ui.results(night, gift.to);
  };
  if (s.kind === 'found' || s.kind === 'caught') view![s.kind](s.id, done);
  else {
    view![s.kind](done);
  }
}

// Hands ---------------------------------------------------------------------------------------------------------------

function steer(v: View): void {
  const [wide, tall] = v.span();
  if (mode === 'title') {
    const t = thing(demo.host!);
    const sway = still ? 0 : 1;
    aim = [yawOf(t) + Math.sin(demoTime * 0.7) * 0.05 * sway, pitchOf(t) + Math.sin(demoTime * 0.43) * 0.03 * sway];
    if (innerWidth > innerHeight) v.look(yawOf(t) - Math.atan(0.46 * Math.tan(wide)), -0.1, ...aim);
    else v.look(yawOf(t) * 0.92, pitchOf(t) - Math.atan(0.45 * Math.tan(tall)), ...aim);
    return;
  }
  const room = Math.max(0, 1.3 - wide);
  let yaw = head.yaw;
  let pitch = head.pitch;
  if (keyed) {
    const t = thing(keyed);
    aim = [yawOf(t), pitchOf(t)];
    yaw = clamp(aim[0], -room, room);
    pitch = clamp(aim[1] * 0.6, -0.35, 0.1);
  } else if (hand === 'mouse') {
    aim = v.dirAt(mouse.x, mouse.y);
    yaw = clamp((mouse.x / innerWidth) * 2 - 1, -1, 1) * room;
    pitch = -0.1 - clamp((mouse.y / innerHeight) * 2 - 1, -1, 1) * 0.2;
  } else aim = [yaw, pitch];
  v.look(yaw, pitch, ...aim);
  facing = yaw;
}

function cycle(by: 1 | -1): void {
  hand = 'keys';
  const now = keyed ?? on?.id ?? null;
  let i = now ? byYaw.findIndex((t) => t.id === now) + by : byYaw.findIndex((t) => yawOf(t) > aim[0]) - (by < 0 ? 1 : 0);
  i = clamp(i < 0 && !now && by > 0 ? byYaw.length - 1 : i, 0, byYaw.length - 1);
  keyed = byYaw[i]!.id;
  head.yaw = yawOf(byYaw[i]!);
  head.pitch = pitchOf(byYaw[i]!);
}

let touch: { id: number; x: number; y: number; at: number; moved: number; yaw: number; pitch: number } | null = null;

ui.stage.addEventListener('pointerdown', (e) => {
  if (mode !== 'night' || !view || e.button !== 0) return;
  if (latched) {
    latched = false;
    return;
  }
  if (e.pointerType === 'touch') {
    hand = 'touch';
    keyed = null;
    touch = { id: e.pointerId, x: e.clientX, y: e.clientY, at: performance.now(), moved: 0, yaw: head.yaw, pitch: head.pitch };
    ui.stage.setPointerCapture(e.pointerId);
    return;
  }
  hand = 'mouse';
  keyed = null;
  [mouse.x, mouse.y] = [e.clientX, e.clientY];
  blame(pick(...view.dirAt(e.clientX, e.clientY)));
});
addEventListener('pointermove', (e) => {
  if (e.pointerType !== 'touch') {
    if (Math.hypot(e.clientX - mouse.x, e.clientY - mouse.y) < 3) return;
    [mouse.x, mouse.y] = [e.clientX, e.clientY];
    if (mode === 'night') {
      hand = 'mouse';
      keyed = null;
    }
    return;
  }
  if (!touch || touch.id !== e.pointerId || !view) return;
  const [wide] = view.span();
  const k = ((2 * wide) / innerWidth) * 1.15;
  touch.moved = Math.max(touch.moved, Math.hypot(e.clientX - touch.x, e.clientY - touch.y));
  if (touch.moved < 6) return;
  head.yaw = clamp(touch.yaw - (e.clientX - touch.x) * k, -1.25, 1.25);
  head.pitch = clamp(touch.pitch + (e.clientY - touch.y) * k, -0.4, 0.28);
});
function lift(e: PointerEvent): void {
  if (!touch || touch.id !== e.pointerId) return;
  const t = touch;
  touch = null;
  if (e.type === 'pointercancel' || !view || t.moved >= 10 || performance.now() - t.at > 350) return;
  const hit = pick(...view.dirAt(e.clientX, e.clientY), 0.09);
  if (!hit) return;
  if (hit.id === on?.id) blame(hit);
  else {
    head.yaw = clamp(yawOf(hit), -1.25, 1.25);
    head.pitch = clamp(pitchOf(hit), -0.4, 0.28);
  }
}
ui.stage.addEventListener('pointerup', lift);
ui.stage.addEventListener('pointercancel', lift);
addEventListener('contextmenu', (e) => {
  if (mode === 'night' && !(e.target instanceof HTMLInputElement)) e.preventDefault();
});

const busy = (e: KeyboardEvent): boolean => e.target instanceof HTMLInputElement || (e.target instanceof HTMLButtonElement && !e.target.classList.contains('eyes'));
addEventListener('keydown', (e) => {
  if (e.ctrlKey || e.metaKey || e.altKey) return;
  if (mode === 'title' && e.key === 'Enter') {
    hand = 'keys';
    if (e.target === document.body && !e.repeat) bed(first ?? newSeed());
    return;
  }
  if (mode !== 'night') return;
  if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') {
    e.preventDefault();
    cycle(e.key === 'ArrowRight' ? 1 : -1);
  } else if (busy(e)) return;
  else if (e.key === ' ') {
    e.preventDefault();
    if (!e.repeat) eyesDown();
  } else if (e.key === 'Enter' && !e.repeat && !(e.target instanceof HTMLButtonElement)) blame(on);
});
addEventListener('keyup', (e) => {
  if (e.key !== ' ') return;
  if (mode === 'night' && !busy(e)) e.preventDefault();
  eyesUp();
});
addEventListener('blur', () => (holding = false));
document.addEventListener('visibilitychange', () => {
  holding = false;
  sound.pause(document.hidden);
});
addEventListener('resize', () => view?.resize());
addEventListener('hashchange', () => location.reload());

// The loop ------------------------------------------------------------------------------------------------------------

let last = performance.now();
let asleep = 0;

function rehearse(dt: number): void {
  demoTime += dt;
  if (still || demoTime < 6.5 || blink) return;
  demoTime = 0;
  flinch(() => {
    cast = (cast + 1) % CAST.length;
    [demo.host, demo.pose] = CAST[cast]!;
  });
}

function frame(now: number): void {
  requestAnimationFrame(frame);
  const dt = Math.min(0.1, Math.max(0, (now - last) / 1000));
  last = now;
  if (!document.hidden) advance(dt);
}

function advance(dt: number): void {
  if (!view || loading) return;
  if (mode === 'title') rehearse(dt);
  moveLids(dt);
  live(dt);
  const shown = mode === 'title' ? demo : night;
  steer(view);
  on = mode === 'night' ? pick(...aim, hand === 'touch' ? 0.1 : 0.05) : null;
  const open = lids < 0.3;
  stared = mode === 'night' && open && on && on.id === night.host ? stared + dt : 0;
  if (mode !== 'title') listen();
  if (scene) {
    sceneTime += dt;
    if (scene.kind === 'dawn' && sceneTime > 1.8) ui.scene('That shadow is yours.');
  }

  if (mode === 'night' || mode === 'scene') ui.gauges(night, lids, latched, hand === 'touch', still);
  if (mode === 'night') {
    ui.point(open && on ? on.name : null, open && on ? view.spot(on.id) : null, hand !== 'mouse');
    coach.update(dt, { closed: !night.open, guest: night.host !== null, found: night.found, misses: night.misses, on: on?.id ?? null });
    ui.hint(blink ? '' : coach.line(hand));
  }
  sound.bed(mode === 'report' && night.over !== 'dawn' ? 0 : dt, {
    asleep: lids > 0.9, clock: yawOf({ x: -0.17, z: -0.12 }) - facing, gramophone: yawOf(thing('gramophone')) - facing,
    breath: mode === 'night' && !night.open && night.dist === 1 && night.host ? yawOf(thing(night.host)) - facing : null,
  });

  // Nothing moves behind the paper once your eyes are closed for good.
  asleep = mode === 'report' && lids === 1 ? asleep + dt : 0;
  if (asleep < 0.6) view.frame(shown, dt, lids, stared > 2 ? 1 : 0);
}

void mount();
requestAnimationFrame(frame);

if (import.meta.env.DEV) {
  Object.assign(window, { bedside: { get night() { return night; }, get view() { return view; }, get mode() { return mode; }, get lids() { return lids; }, thing, yawOf, pitchOf, mouse, coach, run: (s: number, dt = 1 / 60) => { for (let i = 0; i < s / dt; i++) advance(dt); } } });
}
