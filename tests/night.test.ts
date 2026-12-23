import assert from 'node:assert/strict';
import { test } from 'node:test';
import { AWAY, MISS_COST, NIGHT, STARE, THINGS, clock, hideouts } from '../src/rules.ts';
import { Night, SAMPLE, type NightEvent } from '../src/sim.ts';

const run = (n: Night, s: number): void => {
  for (let i = 0; i < s * 20 && !n.over; i++) n.tick(0.05);
};
const steps = (n: Night): Extract<NightEvent, { kind: 'step' }>[] => n.events.filter((e) => e.kind === 'step');

test('the same seed and the same moves give the same night', () => {
  const play = (): Night => {
    const n = new Night(42);
    for (let i = 0; i < 9 && !n.over; i++) {
      n.eyes(false);
      run(n, 6);
      n.eyes(true);
      run(n, 1);
      if (n.host) n.accuse(i % 4 === 3 ? 'tree' : n.host);
    }
    return n;
  };
  assert.deepEqual(play().events, play().events);
});

test('while your eyes are open the clock stands still and nothing walks', () => {
  const n = new Night(7);
  n.eyes(false);
  run(n, 4);
  n.eyes(true);
  const { min, dist, host, steps: walked } = n;
  run(n, 30);
  assert.deepEqual([n.min, n.dist, n.host, n.steps], [min, dist, host, walked]);
});

test('blinking stops the night but not IT', () => {
  const n = new Night(3);
  while (!n.over) {
    n.eyes(false);
    run(n, 0.2);
    n.eyes(true);
  }
  assert.equal(n.over, 'caught');
  assert.ok(n.min < 30, clock(n.min));
});

test('a right answer always sends IT away, a wrong one always brings it one step closer and costs battery', () => {
  for (let seed = 1; seed < 200; seed++) {
    const n = new Night(seed);
    n.eyes(false);
    while (n.dist > 3) n.tick(0.05);
    n.eyes(true);
    const before = { dist: n.dist, battery: n.battery };
    const innocent = THINGS.find((t) => t.id !== n.host)!.id;
    assert.equal(n.accuse(innocent), 'miss');
    assert.equal(n.dist, before.dist - 1);
    assert.equal(n.battery, before.battery - MISS_COST);
    assert.equal(n.accuse(n.host!), 'found');
    assert.equal(n.dist, AWAY);
    assert.equal(n.host, null);
  }
});

test('you cannot accuse anybody with your eyes closed', () => {
  const n = new Night(5);
  n.eyes(false);
  run(n, 4);
  assert.equal(n.accuse(n.host!), null);
});

test('IT hides in the ring it has reached, or one ring off, never twice in a row, and there are always five suspects', () => {
  for (const d of [1, 2, 3, 4]) assert.ok(hideouts(d).length >= 5);
  for (let seed = 1; seed < 300; seed++) {
    const n = new Night(seed);
    n.eyes(false);
    run(n, 60);
    const s = steps(n);
    s.forEach((e, i) => {
      assert.ok(hideouts(e.dist).some((t) => t.id === e.host));
      if (i > 0) assert.notEqual(e.host, s[i - 1]!.host);
    });
  }
});

test('IT prefers what you ignored, but staring cannot steer it', () => {
  let ignored = 0;
  const nights = 3000;
  for (let seed = 0; seed < nights; seed++) {
    const n = new Night(seed * 31 + 1);
    for (const t of THINGS) if (t.id !== 'teddy') n.gaze[t.id] = 60;
    n.eyes(false);
    while (n.dist > 3) n.tick(0.05);
    if (n.host === 'teddy') ignored++;
  }
  const share = ignored / nights;
  // Eight or nine suspects. Fair would be about 12%.
  assert.ok(share > 0.2 && share < 0.4, `${(share * 100).toFixed(1)}% after ignoring it for ${STARE} s`);
});

test('the sleep chart adds up', () => {
  const n = new Night(11);
  while (!n.over) {
    n.eyes(false);
    run(n, 7);
    n.eyes(true);
    run(n, 1.5);
    if (n.host) n.accuse(n.host);
  }
  assert.equal(n.over, 'dawn');
  assert.equal(n.min, NIGHT);
  const seconds = n.awake + n.asleep;
  assert.ok(Math.abs(n.trace.length * SAMPLE - seconds) <= 3 * SAMPLE);
  const open = n.trace.filter((s) => s.open).length * SAMPLE;
  assert.ok(Math.abs(open - n.awake) < seconds * 0.05);
  assert.equal(n.nearest, Math.min(...n.trace.map((s) => s.dist)));
});
