import assert from 'node:assert/strict';
import { test } from 'node:test';
import { cleanName, giftHash, NAME, readGift } from '../src/link.ts';
import { moonLight, moonName, moonPhase } from '../src/moon.ts';
import { pick } from '../src/arms.ts';
import { THINGS, pitchOf, yawOf } from '../src/rules.ts';
import { Night } from '../src/sim.ts';
import { chart, heard, naps, reaction, report } from '../src/story.ts';
import { detective, human, play } from '../tools/bots.ts';

test('a gift survives the trip', () => {
  for (const name of ['Ola', 'Zażółć Gęślą', "O'Brien & Sons", '<b>x</b>', 'a=b#c%20', '🎄🎄']) {
    assert.deepEqual(readGift(giftHash(name, 4294967295)), { to: name, seed: 4294967295 });
  }
  assert.deepEqual(readGift(giftHash('', 7)), { to: '', seed: 7 });
});

test('a broken link is just a normal night', () => {
  for (const h of ['', '#', '#n=', '#n=-1', '#n=1e9', '#n=99999999999', '#n=4294967296', '#to=%00%0A', '#%E0%A4%A', '#n=NaN&to=']) {
    assert.deepEqual(readGift(h), { to: '', seed: null }, h);
  }
});

test('names stay on one line and stay short', () => {
  assert.equal(cleanName('  Uncle\n\tBob\u202e\u200b  '), 'Uncle Bob');
  assert.equal([...cleanName('🎅'.repeat(50))].length, NAME);
});

test('the moon keeps its appointments', () => {
  const near = (at: number, phase: number): void => {
    const d = Math.abs(moonPhase(new Date(at)) - phase);
    assert.ok(Math.min(d, 1 - d) < 0.03, `${new Date(at).toISOString()} ${moonPhase(new Date(at))}`);
  };
  near(Date.UTC(2026, 11, 24, 1, 28), 0.5);
  near(Date.UTC(2024, 3, 8, 18, 21), 0);
  assert.equal(moonName(0.5), 'full moon');
  assert.equal(moonName(0.99), 'new moon');
  assert.ok(moonLight(0.5) > 0.999 && moonLight(0) < 0.001);
});

test('you can point at every thing', () => {
  for (const t of THINGS) assert.equal(pick(yawOf(t), pitchOf(t))?.id, t.id);
  assert.equal(pick(0, 1.2), null);
});

test('the report is made of your own night', () => {
  for (let seed = 1; seed < 60; seed++) {
    const n = play(seed, seed % 2 ? human : detective);
    const list = naps(n);
    assert.ok(Math.abs(list.reduce((s, x) => s + x.to - x.from, 0) - n.asleep) < 0.3, `seed ${seed}`);
    const r = report(n);
    assert.ok(r.notes.length >= 3 && r.title && r.lead);
    assert.ok(![r.title, r.lead, ...r.notes].some((s) => /undefined|NaN|Infinity/.test(s)), JSON.stringify(r));
    const c = chart(n, 600, 100);
    assert.ok(!/NaN|undefined/.test(c.line));
    assert.equal(c.marks.filter((m) => m.kind === 'found').length, n.found);
    assert.equal(c.marks.filter((m) => m.kind === 'miss').length, n.misses);
    const last = c.line.match(/V([\d.]+)H600$/);
    if (n.over === 'caught') assert.equal(Number(last?.[1]), 100);
  }
});

test('reaction time counts from the step to the open eyes', () => {
  const n = new Night(5);
  n.eyes(false);
  while (n.steps === 0) n.tick(0.05);
  for (let i = 0; i < 10; i++) n.tick(0.05);
  n.eyes(true);
  assert.ok(Math.abs(reaction(n)! - 0.5) < 0.051);
  assert.equal(reaction(new Night(5)), null);
});

test('a night without sleep still gets a report', () => {
  const n = new Night(1);
  while (!n.over) n.accuse('sled');
  assert.match(report(n).notes[0]!, /Never closed/);
});

test('sounds have words', () => {
  assert.equal(heard(-0.8, 2), 'thump, drag, on the left, close');
  assert.equal(heard(0.8, null), 'the house creaks, on the right');
});
