// One night. No pictures and no sounds in here, only who is where and what time it is.
import {
  AWAY, DRAIN, EAR_BLUR, FOUND, MISS_COST, NIGHT, POSES, SLEEP_RAMP, SLEEP_RATE, STARE, THINGS, creaks, hideouts, pace, posesOf, reach, thing, yawOf,
  type ThingId,
} from './rules.ts';
import { Rng } from './rng.ts';

export type Ending = 'dawn' | 'caught' | 'dark';
/** `t` is real seconds since bedtime. */
export type NightEvent = { t: number } & (
  /** IT moved. `heard` is roughly where the sound came from, `creak` is the house joining in from somewhere else. */
  | { kind: 'step'; min: number; dist: number; host: ThingId; heard: number; creak: number | null }
  | { kind: 'found'; min: number; host: ThingId; dist: number }
  | { kind: 'miss'; min: number; at: ThingId }
  | { kind: 'open' | 'close'; min: number }
  | { kind: 'end'; min: number; how: Ending }
);
type Plain<T> = T extends unknown ? Omit<T, 't'> : never;

/** One sample of the sleep chart, four times a second. */
export interface Sample {
  open: boolean;
  depth: number;
  dist: number;
  min: number;
}

export const SAMPLE = 0.25;
const FIRST: readonly ThingId[] = ['coat', 'nutcracker', 'horse'];

export class Night {
  readonly seed: number;
  min = 0;
  open = true;
  /** 0 is awake, 1 is fast asleep. */
  depth = 0;
  battery = 100;
  dist = AWAY;
  host: ThingId | null = null;
  /** Which way IT holds its arms. */
  pose = 0;
  over: Ending | null = null;
  /** Real seconds since bedtime, with eyes open and closed. */
  awake = 0;
  asleep = 0;
  steps = 0;
  found = 0;
  misses = 0;
  /** The closest IT got. */
  nearest = AWAY;
  readonly gaze = Object.fromEntries(THINGS.map((t) => [t.id, 0])) as Record<ThingId, number>;
  readonly events: NightEvent[] = [];
  readonly trace: Sample[] = [];

  private readonly rng: Rng;
  private left = 3.2;
  private last: ThingId | null = null;

  constructor(seed: number) {
    this.seed = seed >>> 0;
    this.rng = new Rng(this.seed);
    this.sample();
  }

  get reach(): number {
    return reach(this.min);
  }

  eyes(open: boolean): void {
    if (this.over || open === this.open) return;
    this.open = open;
    if (open) this.depth = 0;
    this.log({ kind: open ? 'open' : 'close', min: this.min });
  }

  /** `looking` is what the flashlight is on. */
  tick(dt: number, looking: ThingId | null = null): void {
    if (this.over) return;
    if (this.open) {
      this.awake += dt;
      if (looking) this.gaze[looking] += dt;
      // The battery is fresh until you have seen what you are looking for.
      if (this.found > 0) this.spend(DRAIN * dt);
    } else {
      this.asleep += dt;
      this.depth = Math.min(1, this.depth + dt / SLEEP_RAMP);
      this.min = Math.min(NIGHT, this.min + this.depth * SLEEP_RATE * dt);
      // The next step does not start over when you open your eyes. Blinking stops the night, not IT.
      this.left -= dt;
      if (this.min >= NIGHT) this.end('dawn');
      else if (this.left <= 0) this.step();
    }
    if (this.awake + this.asleep >= this.trace.length * SAMPLE) this.sample();
  }

  /** You point at a thing and say: that one. */
  accuse(id: ThingId): 'found' | 'miss' | null {
    if (this.over || !this.open) return null;
    if (id === this.host) {
      this.found++;
      this.log({ kind: 'found', min: this.min, host: id, dist: this.dist });
      this.dist = AWAY;
      this.last = this.host;
      this.host = null;
      this.battery = Math.min(100, this.battery + FOUND);
      this.left = this.gap() + 1;
      return 'found';
    }
    this.misses++;
    this.log({ kind: 'miss', min: this.min, at: id });
    // You blink with embarrassment. That is enough.
    this.step();
    if (!this.over) this.spend(MISS_COST);
    return 'miss';
  }

  private log(e: Plain<NightEvent>): void {
    this.events.push({ ...e, t: this.awake + this.asleep } as NightEvent);
  }

  private gap(): number {
    return this.rng.range(...pace(this.min));
  }

  private spend(n: number): void {
    this.battery = Math.max(0, this.battery - n);
    if (this.battery === 0) this.end('dark');
  }

  private step(): void {
    this.steps++;
    this.dist--;
    this.nearest = Math.min(this.nearest, this.dist);
    if (this.dist <= 0) {
      this.end('caught');
      return;
    }
    const first = this.steps === 1;
    const rooms = first ? FIRST.map(thing) : hideouts(this.dist).filter((t) => t.id !== this.host && t.id !== this.last);
    // IT prefers what you did not look at, but it does not only do what you expect.
    this.host = rooms[this.rng.weighted(rooms.map((t) => 0.5 + (1 - Math.min(STARE, this.gaze[t.id]) / STARE)))]!.id;
    this.last = null;
    const poses = posesOf(this.host);
    this.pose = first ? POSES - 1 : poses[this.rng.int(poses.length)]!;
    this.left = this.gap();
    const heard = yawOf(thing(this.host)) + this.rng.range(-EAR_BLUR, EAR_BLUR);
    const creak = this.rng.chance(creaks(this.min)) ? this.rng.range(-1.2, 1.2) : null;
    this.log({ kind: 'step', min: this.min, dist: this.dist, host: this.host, heard, creak });
  }

  private end(how: Ending): void {
    this.over = how;
    this.log({ kind: 'end', min: this.min, how });
    this.sample();
  }

  private sample(): void {
    this.trace.push({ open: this.open, depth: this.depth, dist: this.dist, min: this.min });
  }
}
