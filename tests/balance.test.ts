import assert from 'node:assert/strict';
import { test } from 'node:test';
import { blinker, counter, detective, guesser, human, newcomer, odds, sleeper, starer } from '../tools/bots.ts';

const NIGHTS = 800;
const pct = (x: number): string => `${(x * 100).toFixed(1)}%`;
const wins = (name: string, bot: Parameters<typeof odds>[0], from: number, to: number): void => {
  test(`${name} sees the morning in ${pct(from)} to ${pct(to)} of nights`, () => {
    const { won } = odds(bot, NIGHTS);
    assert.ok(won >= from && won <= to, pct(won));
  });
};
wins('somebody who never opens their eyes', sleeper, 0, 0);
wins('somebody who points at random things', guesser, 0, 0.02);
wins('somebody who only blinks', blinker, 0, 0);
wins('somebody who counts steps and guesses at 3', counter(3), 0, 0.12);
wins('somebody who counts steps and guesses at 2', counter(2), 0, 0.12);
wins('somebody who counts steps and guesses at 1', counter(1), 0, 0.12);
wins('somebody who tries to steer IT by staring', starer, 0, 0.05);
wins('somebody who plays for the first time', newcomer, 0.45, 0.75);
wins('somebody who has played before', human, 0.75, 0.92);
wins('somebody who sees every shadow', detective, 0.98, 1);

test('a night takes two to three minutes', () => {
  for (const bot of [human, newcomer]) {
    const { seconds } = odds(bot, NIGHTS);
    assert.ok(seconds > 100 && seconds < 190, `${seconds.toFixed(0)} s`);
  }
});
