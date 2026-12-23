import assert from 'node:assert/strict';
import { test } from 'node:test';
import { Coach, type Situation } from '../src/coach.ts';
import { THINGS } from '../src/rules.ts';
import { ART, YOU } from '../src/view/paper.ts';

const spread = (at: number[], axis: 0 | 1): [number, number] => {
  const v = at.filter((_, i) => i % 2 === axis);
  return [Math.min(...v), Math.max(...v)];
};

test('a paper thing is as big as the thing itself', () => {
  for (const t of THINGS) {
    const all = ART[t.id].flatMap((p) => p.at);
    const [left, right] = spread(all, 0);
    const [foot, top] = spread(all, 1);
    assert.ok(Math.max(-left, right) < t.w + 0.06, `${t.id} is too wide`);
    assert.ok(right - left > t.w, `${t.id} is too thin`);
    assert.ok(Math.abs(foot) < 0.03, `${t.id} does not stand on anything`);
    assert.ok(Math.abs(top - t.h) < 0.08, `${t.id} has the wrong height`);
  }
});

test('every paper shape can be drawn', () => {
  for (const p of [...THINGS.flatMap((t) => ART[t.id]), ...YOU]) {
    assert.ok(p.at.length % 2 === 0 && p.at.every(Number.isFinite));
    assert.ok(p.glow > 0 || p.at.length >= 6);
  }
});

const calm: Situation = { closed: false, guest: false, found: 0, misses: 0, on: null };

test('the first night explains itself, step by step', () => {
  const c = new Coach(false);
  assert.match(c.line('keys'), /arrow keys/);
  for (let i = 0; i < 20; i++) c.update(1, calm);
  assert.match(c.line('mouse'), /close your eyes/i);
  c.update(1, { ...calm, closed: true });
  assert.match(c.line('mouse'), /Listen/);
  c.update(1, { ...calm, closed: true, guest: true });
  assert.match(c.line('mouse'), /Open your eyes/);
  c.update(1, { ...calm, guest: true });
  assert.match(c.line('touch'), /shadow.*tap/);
  c.update(1, { ...calm, guest: true, misses: 1 });
  assert.match(c.line('touch'), /innocent/);
  c.update(1, { ...calm, found: 1, misses: 1 });
  assert.match(c.line('touch'), /06:00/);
  for (let i = 0; i < 9; i++) c.update(1, { ...calm, found: 1 });
  assert.equal(c.line('touch'), '');
});

test('somebody who has slept here before is left alone', () => {
  const c = new Coach(true);
  assert.notEqual(c.line('touch'), '');
  c.update(1, { ...calm, closed: true });
  assert.equal(c.line('touch'), '');
});
