// What the page needs from a picture of the attic. There are two: the lit room, and a flat drawing for browsers without WebGL.
import type { Night } from '../sim.ts';
import type { ThingId } from '../rules.ts';

export interface Comfort {
  /** Nothing jumps at you. */
  soft: boolean;
  /** Fewer things that move. */
  still: boolean;
}

/** In CSS pixels: the middle, the top and the foot of a thing. */
export interface Spot {
  x: number;
  top: number;
  foot: number;
}

export interface View {
  readonly kind: '3d' | 'flat';
  readonly canvas: HTMLCanvasElement;
  comfort: Comfort;
  /** The graphics driver gave up. */
  onLost: () => void;
  /** It is as rough as it gets and still too slow. */
  onSlow: () => void;
  /** Forgets how the last night ended. */
  begin(): void;
  resize(): void;
  /** Half the width and half the height of the picture, in radians. */
  span(): [number, number];
  /** Yaw and pitch under a point of the page, in CSS pixels. */
  dirAt(x: number, y: number): [number, number];
  /** Where a thing is on the page, for its label. */
  spot(id: ThingId): Spot | null;
  /** Turns the head and the flashlight. All in radians. */
  look(yaw: number, pitch: number, aimYaw: number, aimPitch: number): void;
  /** Draws one picture. `lids` is 0 for open and 1 for closed. */
  frame(night: Night, dt: number, lids: number, stare: number): void;
  /** Something made a sound. `it` tells IT from the house. */
  ripple(yaw: number, dist: number, it: boolean): void;
  /** These four play a scene and then call back. The thing goes back to its place the next time the lids are closed. */
  found(id: ThingId, done: () => void): void;
  caught(id: ThingId, done: () => void): void;
  dawn(done: () => void): void;
  dark(done: () => void): void;
  /** Writes a name on the presents. */
  dedicate(name: string): void;
  shot(w: number, h: number): HTMLCanvasElement;
  dispose(): void;
}
