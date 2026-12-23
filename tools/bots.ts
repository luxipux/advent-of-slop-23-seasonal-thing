// Eight people who sleep in the attic. They show whether the rules are fair.
import { EAR_BLUR, hideouts, reach, thing, yawOf, type ThingId } from '../src/rules.ts';
import { Rng } from '../src/rng.ts';
import { Night, type NightEvent } from '../src/sim.ts';

export type Bot = (n: Night, r: Rng) => void;
const DT = 0.05;

function wait(n: Night, seconds: number, at: ThingId | null = null): void {
  for (let t = 0; t < seconds && !n.over; t += DT) n.tick(DT, at);
}
const steps = (n: Night): Extract<NightEvent, { kind: 'step' }>[] => n.events.filter((e) => e.kind === 'step');

/** Closes the eyes and hopes. */
export const sleeper: Bot = (n) => {
  n.eyes(false);
  while (!n.over) n.tick(DT);
};

/** Opens the eyes now and then and points at anything. */
export const guesser: Bot = (n, r) => {
  while (!n.over) {
    n.eyes(false);
    wait(n, r.range(5, 14));
    n.eyes(true);
    wait(n, 0.4);
    n.accuse(hideouts(Math.min(4, Math.max(1, n.dist)))[r.int(5)]!.id);
  }
};

/** Never lets the eyes stay closed for long. */
export const blinker: Bot = (n) => {
  while (!n.over) {
    n.eyes(false);
    wait(n, 0.3);
    n.eyes(true);
    wait(n, 0.15);
  }
};

/** Counts footsteps, remembers the direction, and never looks at a single shadow. */
export const counter = (at: number): Bot => (n, r) => {
  let caught = 0;
  while (!n.over) {
    n.eyes(false);
    while (!n.over && (n.host === null || n.dist > at)) n.tick(DT);
    n.eyes(true);
    while (!n.over && n.host !== null && n.found === caught) {
      wait(n, 0.4);
      const heard = steps(n).at(-1)!.heard;
      const near = hideouts(n.dist).filter((t) => Math.abs(yawOf(t) - heard) <= EAR_BLUR);
      if (near.length === 0 || n.over) break;
      n.accuse(near[r.int(near.length)]!.id);
    }
    caught = n.found;
  }
};

/** Stares at everything but one thing, then points at that one. */
export const starer: Bot = (n, r) => {
  const bait: ThingId = 'nutcracker';
  while (!n.over) {
    for (const t of hideouts(3)) if (t.id !== bait && n.gaze[t.id] < 3) wait(n, Math.min(1, 3 - n.gaze[t.id]), t.id);
    n.eyes(false);
    while (!n.over && (n.host === null || n.dist > 2)) n.tick(DT);
    n.eyes(true);
    wait(n, 0.4);
    n.accuse(n.dist >= 2 ? bait : hideouts(1)[r.int(5)]!.id);
  }
};

/** Sees every shadow at once. */
export const detective: Bot = (n) => {
  while (!n.over) {
    n.eyes(false);
    while (!n.over && (n.host === null || n.dist > 2)) n.tick(DT);
    n.eyes(true);
    wait(n, 1);
    if (n.host) n.accuse(n.host);
  }
};

/** Loses count, looks around at a human speed, overlooks folded arms and sometimes sees arms that are not there. */
export const human: Bot = (n, r) => {
  let tired = 0;
  while (!n.over) {
    n.eyes(false);
    const nerve = r.range(1.6, 3.4);
    const patience = r.range(9, 15);
    const from = n.asleep;
    while (!n.over && n.asleep - from < patience && (n.host === null || n.dist > nerve)) n.tick(DT);
    n.eyes(true);
    wait(n, r.range(0.7, 1.2));
    if (n.over) return;
    const heard = steps(n).at(-1)?.heard ?? 0;
    const order = [...hideouts(Math.min(4, n.dist))].sort(
      (a, b) => Math.abs(yawOf(a) - heard) + r.range(0, 0.35) - Math.abs(yawOf(b) - heard) - r.range(0, 0.35),
    );
    let done = false;
    for (let pass = 0; pass < 2 && !done && !n.over; pass++) {
      for (const t of order.slice(0, 6)) {
        wait(n, r.range(0.6, 1.2), t.id);
        if (n.over) return;
        const sure = t.id === n.host ? 0.4 + 0.5 * reach(n.min) : 0.035;
        if (!r.chance(sure)) continue;
        done = n.accuse(t.id) === 'found';
        wait(n, 0.5);
        break;
      }
      if (n.host === null) done = true;
    }
    tired++;
    if (tired > 200) return;
  }
};

/** Has never played before: fifteen seconds for the first search, slow ones after that, and every fifth answer is wrong. */
export const newcomer: Bot = (n, r) => {
  let first = true;
  while (!n.over) {
    n.eyes(false);
    const nerve = r.range(1.4, 3.6);
    const patience = r.range(7, 14);
    const from = n.asleep;
    while (!n.over && n.asleep - from < patience && (n.host === null || n.dist > nerve)) n.tick(DT);
    n.eyes(true);
    if (n.host === null) {
      wait(n, r.range(1.5, 4));
      continue;
    }
    for (let i = 0; i < 4 && n.host !== null && !n.over; i++) {
      wait(n, first ? r.range(11, 19) : r.range(3, 7));
      if (n.over) return;
      if (r.chance(0.2)) n.accuse(hideouts(n.dist).filter((t) => t.id !== n.host)[r.int(4)]!.id);
      else n.accuse(n.host);
    }
    first = false;
  }
};

/** One night with one player. */
export function play(seed: number, bot: Bot): Night {
  const n = new Night(5000 + seed * 13);
  bot(n, new Rng(77 + seed));
  return n;
}

export function odds(bot: Bot, nights: number): { won: number; caught: number; dark: number; seconds: number; found: number; battery: number } {
  const out = { won: 0, caught: 0, dark: 0, seconds: 0, found: 0, battery: 0 };
  for (let i = 0; i < nights; i++) {
    const n = play(i, bot);
    if (n.over === 'dawn') {
      out.won += 1 / nights;
      out.battery += n.battery;
    } else if (n.over === 'caught') out.caught += 1 / nights;
    else out.dark += 1 / nights;
    out.seconds += (n.awake + n.asleep) / nights;
    out.found += n.found / nights;
  }
  if (out.won > 0) out.battery /= out.won * nights;
  return out;
}
