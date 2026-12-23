// The house rules: how fast a night passes, how IT walks, and what stands where.

/** Minutes from 22:00 to 06:00. */
export const NIGHT = 480;
/** Minutes that pass in one second of deep sleep. */
export const SLEEP_RATE = 6;
/** Seconds of closed eyes before the sleep is deep. */
export const SLEEP_RAMP = 4;
/** Battery used in one second of looking, and by accusing an innocent thing. */
export const DRAIN = 1.4;
export const MISS_COST = 15;
/** Battery that rolls out when IT is caught. */
export const FOUND = 2;
/** How far away IT is when it is not in the room. */
export const AWAY = 5;
/** Seconds of looking at one thing that IT bothers to remember. */
export const STARE = 3;
/** How wrong your ears are, in radians, either way. */
export const EAR_BLUR = 0.55;

const lerp = (a: number, b: number, t: number): number => a + (b - a) * Math.min(1, Math.max(0, t));
/** Seconds of closed eyes between two steps, shortest and longest, at a given minute of the night. */
export const pace = (min: number): [number, number] => [lerp(4.5, 2.5, min / 420), lerp(7, 4, min / 420)];
/** How much of its arms IT lets out: 1 at bedtime, 0.45 in the morning. */
export const reach = (min: number): number => lerp(1, 0.45, min / NIGHT);
/** Chance that the house itself creaks when IT walks. */
export const creaks = (min: number): number => lerp(0.1, 0.4, min / 420);

export type ThingId =
  | 'tree' | 'horse' | 'coat' | 'presents' | 'nutcracker' | 'sled' | 'teddy' | 'gingerbread' | 'gramophone' | 'jack' | 'globe' | 'stocking';

export interface Thing {
  id: ThingId;
  name: string;
  /** 4 is across the room, 1 is next to the bed. */
  ring: 1 | 2 | 3 | 4;
  /** Where it stands: x to the right, z negative into the room, y is what it stands on. */
  x: number;
  y: number;
  z: number;
  /** Half its width and its height. */
  w: number;
  h: number;
  /** What the note on it says when you accuse it and it is innocent. */
  note: string;
}

export const THINGS: readonly Thing[] = [
  { id: 'tree', name: 'The Christmas tree', ring: 4, x: -1.78, y: 0, z: -4.35, w: 0.62, h: 2.05, note: 'I am a tree. This is the whole trick.' },
  { id: 'horse', name: 'The rocking horse', ring: 4, x: 0.14, y: 0, z: -4.5, w: 0.42, h: 0.98, note: 'I rock. I do not walk.' },
  { id: 'coat', name: 'The coat stand', ring: 4, x: 1.3, y: 0, z: -4.5, w: 0.32, h: 1.78, note: 'Just a coat. You wore me on Tuesday.' },
  { id: 'presents', name: 'The presents', ring: 3, x: -2.42, y: 0, z: -2.8, w: 0.4, h: 0.72, note: 'It is socks. It was always socks.' },
  { id: 'nutcracker', name: 'The nutcracker', ring: 3, x: 2.3, y: 0, z: -3.95, w: 0.2, h: 1.12, note: 'I only do nuts.' },
  { id: 'sled', name: 'The sled', ring: 3, x: -0.76, y: 0, z: -4.78, w: 0.24, h: 1.2, note: 'Going downhill since 1987.' },
  { id: 'teddy', name: 'The teddy bear', ring: 2, x: 2.4, y: 0.46, z: -2.75, w: 0.26, h: 0.62, note: 'It is only me. Since you were three.' },
  { id: 'gingerbread', name: 'The gingerbread house', ring: 2, x: -2.3, y: 0.62, z: -1.45, w: 0.25, h: 0.42, note: 'Nobody is home. You ate them.' },
  { id: 'gramophone', name: 'The gramophone', ring: 2, x: 2.4, y: 0.66, z: -1.5, w: 0.28, h: 0.6, note: 'Broken. So who was playing the carol?' },
  { id: 'jack', name: 'The jack-in-the-box', ring: 1, x: -1.3, y: 0.52, z: -0.42, w: 0.16, h: 0.5, note: 'I do this for a living, you know.' },
  { id: 'globe', name: 'The snow globe', ring: 1, x: 1.3, y: 0.62, z: -0.45, w: 0.13, h: 0.29, note: 'Look closer. That is your room in here.' },
  { id: 'stocking', name: 'The stocking', ring: 1, x: -1.3, y: 1.32, z: -1.65, w: 0.13, h: 0.46, note: 'Empty. Be good for once.' },
];
/** Ways to hold the arms. The last one is only for the first time: one arm up, one down. */
export const POSES = 5;
/** Poses that would drop the shadow of the hands on a neighbour. IT may cheat, the light may not. */
const CROWDED: Partial<Record<ThingId, readonly number[]>> = { tree: [3], horse: [3], sled: [1, 3] };
export const posesOf = (id: ThingId): number[] => [0, 1, 2, 3].filter((p) => !CROWDED[id]?.includes(p));
export const thing = (id: ThingId): Thing => THINGS.find((t) => t.id === id)!;

/** The attic: a knee wall on both sides, two slopes that meet at the ridge, the window at the far end. */
export const ROOM = { x: 3, far: -5.2, back: 1.25, knee: 1.35, ridge: 3.45 } as const;
export const EYE: readonly [number, number, number] = [0, 1.22, 0.15];
/** You hold the flashlight low and to the side. That is why shadows come loose from their things. */
export const LAMP: readonly [number, number, number] = [0.44, 0.74, -0.3];

/** Everything in the ring IT has reached, and one ring either way. Always at least five things. */
export const hideouts = (dist: number): Thing[] => THINGS.filter((t) => Math.abs(t.ring - dist) <= 1);

export const yawOf = (t: { x: number; z: number }): number => Math.atan2(t.x - EYE[0], EYE[2] - t.z);
export const pitchOf = (t: { x: number; y: number; z: number; h?: number }): number =>
  Math.atan2(t.y + (t.h ?? 0) / 2 - EYE[1], Math.hypot(t.x - EYE[0], t.z - EYE[2]));

export const clock = (min: number): string => {
  const m = Math.floor(22 * 60 + min) % 1440;
  return `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`;
};
