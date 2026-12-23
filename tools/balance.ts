// node tools/balance.ts: how each of them sleeps.
import { blinker, counter, detective, guesser, human, newcomer, odds, sleeper, starer } from './bots.ts';

const all = { sleeper, guesser, blinker, 'counter, 3 away': counter(3), 'counter, 2 away': counter(2), 'counter, 1 away': counter(1), starer, human, newcomer, detective };
for (const [name, bot] of Object.entries(all)) {
  const o = odds(bot, 2000);
  const p = (x: number): string => `${(x * 100).toFixed(1)}%`.padStart(6);
  console.log(`${name.padEnd(16)} dawn ${p(o.won)}  caught ${p(o.caught)}  dark ${p(o.dark)}  ${o.seconds.toFixed(0)} s, found ${o.found.toFixed(1)}, battery left ${o.battery.toFixed(0)}`);
}
