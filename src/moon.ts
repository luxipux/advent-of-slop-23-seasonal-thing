// Tonight's moon, from the date alone. Mean lunar month, so it can be off by about half a day.
const MONTH = 29.530588853;
const NEW_MOON = Date.UTC(2000, 0, 6, 18, 14);

/** 0 is a new moon, 0.5 is a full moon. */
export function moonPhase(at: Date): number {
  const days = (at.getTime() - NEW_MOON) / 86400000;
  return (((days / MONTH) % 1) + 1) % 1;
}
/** How much of the disc is lit, 0 to 1. */
export const moonLight = (phase: number): number => (1 - Math.cos(phase * 2 * Math.PI)) / 2;
export const moonName = (phase: number): string =>
  ['new moon', 'waxing crescent', 'first quarter', 'waxing gibbous moon', 'full moon', 'waning gibbous moon', 'last quarter', 'waning crescent'][
    Math.round(phase * 8) % 8
  ]!;
