// The first night explains itself. One line at a time, and only until you have thrown IT out once.
export type Hand = 'mouse' | 'touch' | 'keys';

export interface Situation {
  closed: boolean;
  /** Something is wearing one of your things right now. */
  guest: boolean;
  found: number;
  misses: number;
  /** What the flashlight is on. */
  on: string | null;
}

type Step = 'look' | 'shadows' | 'close' | 'sleep' | 'moved' | 'find' | 'back' | 'remind' | 'done';

const LINES: Record<Step, string | Record<Hand, string>> = {
  look: {
    mouse: 'Move the flashlight around. These are your things.',
    touch: 'Drag to move the flashlight. These are your things.',
    keys: 'The arrow keys move the flashlight. These are your things.',
  },
  shadows: 'Every thing has one ordinary shadow. Remember what they look like.',
  close: {
    mouse: 'Now close your eyes. Hold Space, or hold the button.',
    touch: 'Now close your eyes. Hold the button.',
    keys: 'Now close your eyes. Hold Space.',
  },
  sleep: 'The night only passes while you sleep. Listen.',
  moved: 'Something moved. Open your eyes.',
  find: {
    mouse: 'One of your things has arms now. Only its shadow shows them. Click the thing that throws it.',
    touch: 'One of your things has arms now. Only its shadow shows them. Point the light at the thing and tap it.',
    keys: 'One of your things has arms now. Only its shadow shows them. Point at the thing and press Enter.',
  },
  back: 'Gone. It will be back, and from now on looking costs battery. Sleep until 06:00.',
  remind: { mouse: 'Hold Space to close your eyes.', touch: 'Hold the button to close your eyes.', keys: 'Hold Space to close your eyes.' },
  done: '',
};
const AGAIN = 'It moves again while your eyes are closed. Open them when you hear it.';
const WRONG = 'That one was innocent. A wrong guess costs battery and lets IT come closer. Look for the arms.';

export class Coach {
  private step: Step;
  private time = 0;
  private closed = false;
  private wrong = false;
  private readonly met = new Set<string>();

  constructor(known: boolean) {
    this.step = known ? 'remind' : 'look';
  }

  private go(step: Step): void {
    if (step === this.step) return;
    this.step = step;
    this.time = 0;
  }

  update(dt: number, s: Situation): void {
    this.time += dt;
    this.closed = s.closed;
    this.wrong = s.misses > 0;
    if (s.on) this.met.add(s.on);
    const early = this.step === 'look' || this.step === 'shadows' || this.step === 'close';
    if (this.step === 'remind') {
      if (s.closed) this.go('done');
    } else if (this.step === 'back') {
      if (this.time > 7) this.go('done');
    } else if (this.step === 'done') return;
    else if (s.found > 0) this.go('back');
    else if (s.guest) this.go(s.closed && (early || this.step === 'sleep' || this.step === 'moved') ? 'moved' : 'find');
    else if (s.closed) this.go('sleep');
    else if (this.step === 'sleep') this.go('close');
    else if (this.step === 'look' && ((this.met.size >= 4 && this.time > 3.5) || this.time > 9)) this.go('shadows');
    else if (this.step === 'shadows' && this.time > 4.5) this.go('close');
  }

  line(hand: Hand): string {
    if (this.step === 'find' && this.closed) return AGAIN;
    if (this.step === 'find' && this.wrong) return WRONG;
    const l = LINES[this.step];
    return typeof l === 'string' ? l : l[hand];
  }
}
