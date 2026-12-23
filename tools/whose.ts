// Whose arms are these? How much closer the shadow of each hand is to its own thing than to anything else, in degrees.
import { limbs, outline, seen, shadow, type V3 } from '../src/arms.ts';
import { THINGS, type Thing } from '../src/rules.ts';

type Point = [number, number];
type Box = [number, number, number, number];
const box = (ps: V3[]): Box => {
  const a = ps.map(seen);
  const x = a.map((p) => p[0]);
  const y = a.map((p) => p[1]);
  return [Math.min(...x), Math.max(...x), Math.min(...y), Math.max(...y)];
};
const gap = (p: Point, b: Box): number => Math.hypot(Math.max(0, b[0] - p[0], p[0] - b[1]), Math.max(0, b[2] - p[1], p[1] - b[3]));
/** A thing and its own honest shadow, as you see them from the pillow. */
const boxes = new Map(THINGS.map((t) => [t.id, [box(outline(t)), box(outline(t).map((p) => shadow(p)))]]));
const near = (p: Point, t: Thing): number => Math.min(...boxes.get(t.id)!.map((b) => gap(p, b)));

/** One number per hand. Below zero means that the hand waves next to somebody else. */
export const margins = (t: Thing, s: number, pose: number): number[] =>
  limbs(t, s, pose).map((l) => {
    const p = seen(shadow(l.arm[2]!));
    return ((Math.min(...THINGS.filter((x) => x !== t).map((x) => near(p, x))) - near(p, t)) * 180) / Math.PI;
  });
