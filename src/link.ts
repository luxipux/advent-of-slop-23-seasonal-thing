// A night to give away. Everything travels after the #, so it never reaches a server.
export const NAME = 20;

/** One line, no control characters, twenty letters at most. */
export function cleanName(raw: string): string {
  const s = raw.normalize('NFC').replace(/[\p{C}\p{Z}\s]+/gu, ' ').trim();
  return [...s].slice(0, NAME).join('').trim();
}

export interface Gift {
  to: string;
  seed: number | null;
}

export function readGift(hash: string): Gift {
  const q = new URLSearchParams(hash.replace(/^#/, ''));
  const n = q.get('n') ?? '';
  return { to: cleanName(q.get('to') ?? ''), seed: /^\d{1,10}$/.test(n) && Number(n) <= 0xffffffff ? Number(n) : null };
}

export function giftHash(to: string, seed: number): string {
  const q = new URLSearchParams();
  const name = cleanName(to);
  if (name) q.set('to', name);
  q.set('n', String(seed >>> 0));
  return `#${q}`;
}
