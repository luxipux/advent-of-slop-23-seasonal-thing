// node tools/tell.ts: what gives each thing away, at bedtime and in the morning, in all five poses.
// First how many degrees of arm shadow you can see, then how much closer the hands are to it than to its neighbours.
import { telltale } from '../src/arms.ts';
import { POSES, THINGS, type Thing } from '../src/rules.ts';
import { margins } from './whose.ts';

const row = (of: (t: Thing, s: number, pose: number) => number, t: Thing): string =>
  [1, 0.45].map((s) => Array.from({ length: POSES }, (_, p) => of(t, s, p).toFixed(0).padStart(4)).join('')).join('  |');
for (const t of THINGS) console.log(t.id.padEnd(12), row(telltale, t), '  ||', row((...a) => Math.max(...margins(...a)), t), '  ||', row((...a) => Math.min(...margins(...a)), t));
