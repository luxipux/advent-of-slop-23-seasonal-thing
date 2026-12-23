import assert from 'node:assert/strict';
import { test } from 'node:test';
import { PLANES, bones, dot, len, limbs, sub, telltale, wall, type V3 } from '../src/arms.ts';
import { LAMP, NIGHT, POSES, ROOM, THINGS, posesOf, reach } from '../src/rules.ts';
import { margins } from '../tools/whose.ts';

const out = (p: V3): number => Math.min(...PLANES.map((pl) => dot(pl.n, p) + pl.d));

test('the room is closed: a ray in any direction meets a wall', () => {
  for (let i = 0; i < 2000; i++) {
    const a = i * 2.399963;
    const y = 1 - (2 * (i + 0.5)) / 2000;
    const r = Math.sqrt(1 - y * y);
    const { at, t } = wall(LAMP as V3, [Math.cos(a) * r, y, Math.sin(a) * r]);
    assert.ok(t > 0 && t < 9);
    assert.ok(Math.abs(out(at)) < 1e-6);
  }
  assert.ok(Math.abs(wall([0, 1, 0], [0, 1, 0]).at[1] - ROOM.ridge) < 1e-6);
});

test('the arms never poke through a wall, at any hour and in any pose', () => {
  for (const t of THINGS) {
    for (let p = 0; p < POSES; p++) {
      for (const s of [1, 0.7, 0.45]) {
        for (const l of limbs(t, s, p)) for (const b of bones(l)) assert.ok(out(b.a) > 0.01 && out(b.b) > 0.01, `${t.id} pose ${p}`);
      }
    }
  }
});

test('both halves of an arm are the same length', () => {
  for (const t of THINGS) {
    const [a, b, c] = limbs(t, 1, 2)[0]!.arm as [V3, V3, V3];
    assert.ok(Math.abs(len(sub(a, b)) - len(sub(b, c))) < 0.12, t.id);
  }
});

test('every shadow gives IT away: plenty at bedtime, enough in the morning', () => {
  for (const t of THINGS) {
    for (let p = 0; p < POSES; p++) {
      assert.ok(telltale(t, reach(0), p) > 20, `${t.id}, pose ${p}, bedtime`);
      assert.ok(telltale(t, reach(NIGHT), p) > 13, `${t.id}, pose ${p}, morning`);
    }
  }
});

test('you can tell whose arms they are', () => {
  for (const t of THINGS) {
    for (const p of [...posesOf(t.id), POSES - 1]) {
      for (const min of [0, NIGHT]) {
        const m = margins(t, reach(min), p);
        assert.ok(Math.max(...m) > 1, `${t.id}, pose ${p}: ${m}`);
        assert.ok(Math.min(...m) > -3.5, `${t.id}, pose ${p}: ${m}`);
      }
    }
  }
});
