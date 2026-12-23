// What IT writes down about you. All of it comes from your own night.
import { AWAY, THINGS, clock, thing, type ThingId } from './rules.ts';
import { SAMPLE, type Ending, type Night } from './sim.ts';

export const lower = (id: ThingId): string => thing(id).name.replace(/^The/, 'the');
const secs = (n: number): string => (n < 9.95 ? `${n.toFixed(1)} s` : `${Math.round(n)} s`);
const times = (n: number): string => (n === 1 ? 'once' : n === 2 ? 'twice' : `${n} times`);

export interface Nap {
  from: number;
  to: number;
}

/** Every stretch of closed eyes, in real seconds. */
export function naps(night: Night): Nap[] {
  const out: Nap[] = [];
  let from: number | null = null;
  for (const e of night.events) {
    if (e.kind === 'close') from = e.t;
    else if ((e.kind === 'open' || e.kind === 'end') && from !== null) {
      out.push({ from, to: e.t });
      from = null;
    }
  }
  return out;
}

/** How long after a step you opened your eyes, on average. Null when you never did. */
export function reaction(night: Night): number | null {
  const all: number[] = [];
  let step: number | null = null;
  for (const e of night.events) {
    if (e.kind === 'step') step = e.t;
    else if (e.kind === 'open' && step !== null) {
      all.push(e.t - step);
      step = null;
    }
  }
  return all.length ? all.reduce((a, b) => a + b, 0) / all.length : null;
}

export interface Report {
  title: string;
  lead: string;
  notes: string[];
}

const LEAD: Record<Ending, (n: Night) => string> = {
  dawn: (n) => `You slept through to 06:00 and threw IT out ${times(n.found)}. Then the sun came up and your own shadow waved.`,
  caught: (n) => `IT reached the pillow at ${clock(n.min)}.${n.host ? ` It came as ${lower(n.host)}.` : ''}`,
  dark: (n) => `The battery gave up at ${clock(n.min)}. IT has never needed a flashlight.`,
};

export function report(night: Night): Report {
  const how = night.over ?? 'dark';
  const notes: string[] = [];
  const list = naps(night);
  const longest = Math.max(0, ...list.map((n) => n.to - n.from));
  if (list.length) notes.push(`Slept ${secs(night.asleep)} in ${list.length === 1 ? 'one piece' : `${list.length} pieces`}. The longest was ${secs(longest)}.`);
  else notes.push('Never closed its eyes. Rude.');

  const r = reaction(night);
  if (r !== null) notes.push(`Opens its eyes ${secs(r)} after I step. ${r < 1 ? 'Light sleeper.' : r < 2.5 ? 'Good to know.' : 'Takes its time. So can I.'}`);

  const seen = THINGS.map((t) => ({ id: t.id, s: night.gaze[t.id] })).sort((a, b) => b.s - a.s);
  const top = seen[0]!;
  const never = seen.filter((x) => x.s < 0.15);
  if (top.s >= 0.5) {
    const blind = never.length === 0 ? 'Checked everything. Thorough.' : never.length > 6 ? `Never looked at ${never.length} of its own things.` : `Never once looked at ${lower(never[never.length - 1]!.id)}.`;
    notes.push(`Stared at ${lower(top.id)} for ${secs(top.s)}. ${blind}`);
  }

  if (night.misses) {
    const wrong = night.events.flatMap((e) => (e.kind === 'miss' ? [e.at] : []));
    notes.push(`Accused ${lower(wrong[0]!)}${night.misses > 1 ? ` and ${night.misses - 1} more` : ''}. ${night.misses > 1 ? 'They were' : 'It was'} innocent.`);
  } else if (night.found) notes.push('Accused nobody by mistake. I will have to try harder.');

  notes.push(
    how === 'caught' ? 'Got a good look at its face. Forehead creases when dreaming.'
      : night.nearest === 1 ? 'I stood right next to the bed. It was close.'
        : night.nearest < AWAY ? `Closest I got: ${night.nearest} steps from the pillow.` : 'I never got in. Cold out here.',
  );
  return { title: { dawn: 'Good morning.', caught: 'IT knows when you are sleeping.', dark: 'Lights out.' }[how], lead: LEAD[how](night), notes };
}

export interface Chart {
  /** Length of the night in real seconds. */
  length: number;
  sleep: Nap[];
  /** SVG path of how close IT was: the top edge is outside, the bottom edge is your bed. */
  line: string;
  marks: { x: number; y: number; kind: 'found' | 'miss' }[];
}

export function chart(night: Night, w: number, h: number): Chart {
  const length = Math.max(1, night.awake + night.asleep);
  const x = (t: number): number => Math.min(w, (t / length) * w);
  const y = (dist: number): number => h - (Math.max(0, dist) / AWAY) * h;
  let line = '';
  let last = NaN;
  night.trace.forEach((s, i) => {
    if (s.dist === last && i < night.trace.length - 1) return;
    line += line ? `H${x(i * SAMPLE).toFixed(1)}V${y(s.dist).toFixed(1)}` : `M0 ${y(s.dist).toFixed(1)}`;
    last = s.dist;
  });
  const marks: Chart['marks'] = [];
  let dist = AWAY;
  for (const e of night.events) {
    if (e.kind === 'step') dist = e.dist;
    else if (e.kind === 'found') {
      marks.push({ x: x(e.t), y: y(e.dist), kind: 'found' });
      dist = AWAY;
    } else if (e.kind === 'miss') marks.push({ x: x(e.t), y: y(dist), kind: 'miss' });
  }
  return { length, sleep: naps(night), line: `${line}H${w}`, marks };
}

/** What your ears tell you, in words. */
export function heard(yaw: number, dist: number | null): string {
  const side = yaw < -0.35 ? 'on the left' : yaw > 0.35 ? 'on the right' : 'straight ahead';
  if (dist === null) return `the house creaks, ${side}`;
  return `thump, drag, ${side}, ${['', 'at your bed', 'close', 'halfway', 'far away'][dist] ?? 'far away'}`;
}
