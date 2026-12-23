// Everything on the page that is text. It knows nothing about the night, main.ts tells it what to say.
import { AWAY, clock } from './rules.ts';
import type { Night } from './sim.ts';
import { chart, report } from './story.ts';
import { NAME } from './link.ts';
import type { Spot } from './view/api.ts';

type Kid = Node | string | null;

function h<K extends keyof HTMLElementTagNameMap>(tag: K, cls = '', ...kids: Kid[]): HTMLElementTagNameMap[K] {
  const e = document.createElement(tag);
  if (cls) e.className = cls;
  e.append(...kids.filter((k): k is Node | string => k !== null));
  return e;
}

function svg(tag: string, attrs: Record<string, string | number>, ...kids: Node[]): SVGElement {
  const e = document.createElementNS('http://www.w3.org/2000/svg', tag);
  for (const [k, v] of Object.entries(attrs)) e.setAttribute(k, String(v));
  e.append(...kids);
  return e;
}

function button(text: string, click: () => void, cls = ''): HTMLButtonElement {
  const b = h('button', cls, text);
  b.type = 'button';
  b.addEventListener('click', (e) => {
    // After a mouse click the space bar should close your eyes, not press this again.
    if (e.detail > 0) b.blur();
    click();
  });
  return b;
}

/** Digits that do not push each other around. */
class Digits {
  readonly node = h('span', 'digits');
  private text = '';

  set(text: string): void {
    if (text === this.text) return;
    this.text = text;
    while (this.node.children.length < text.length) this.node.append(h('i'));
    while (this.node.children.length > text.length) this.node.lastChild!.remove();
    [...text].forEach((c, i) => {
      const n = this.node.children[i]!;
      if (n.textContent !== c) n.textContent = c;
      n.classList.toggle('colon', c === ':');
    });
  }
}

export interface Switches {
  sound: boolean;
  soft: boolean;
  flat: boolean;
}

export interface Hooks {
  start(): void;
  toggle(what: keyof Switches): void;
  eyesDown(): void;
  eyesUp(): void;
  eyesKey(): void;
  accuse(): void;
  again(same: boolean): void;
  gift(name: string): string;
}

const LABEL: Record<keyof Switches, [string, string]> = { sound: ['Sound off', 'Sound on'], soft: ['Softer scares: off', 'Softer scares: on'], flat: ['Flat view', '3D view'] };

export class Ui {
  readonly stage = h('div', 'stage');
  private readonly hud = h('div', 'hud');
  private readonly time = new Digits();
  private readonly charge = h('b');
  private readonly battery = h('div', 'battery', h('span', '', this.charge), h('em'));
  private readonly label = h('div', 'label');
  private readonly note = h('div', 'note');
  private readonly bottom = h('div', 'bottom');
  private readonly hintLine = h('p', 'hint');
  private readonly caption = h('p', 'caption');
  private readonly accuse: HTMLButtonElement;
  private readonly eyes: HTMLButtonElement;
  private readonly eyesText = h('span');
  private readonly sleep = h('div', 'sleep');
  private readonly sleepTime = new Digits();
  private readonly sleepHow = h('p');
  private readonly title: HTMLElement;
  private readonly begin: HTMLButtonElement;
  private readonly gifted = h('p', 'gifted');
  private readonly notes = h('section', 'report');
  private readonly line = h('p', 'scene-line');
  private readonly toast = h('p', 'toast');
  private readonly switches: { what: keyof Switches; node: HTMLButtonElement }[] = [];
  private toastOut = 0;
  private noteOut = 0;
  private captionOut = 0;
  private readonly hooks: Hooks;

  constructor(app: HTMLElement, hooks: Hooks) {
    this.hooks = hooks;
    this.accuse = button('', () => hooks.accuse(), 'accuse');
    this.eyes = h('button', 'eyes', eye(), this.eyesText);
    this.eyes.type = 'button';
    this.eyes.addEventListener('pointerdown', (e) => {
      if (e.button !== 0) return;
      e.preventDefault();
      hooks.eyesDown();
      this.eyes.setPointerCapture(e.pointerId);
    });
    for (const n of ['pointerup', 'pointercancel'] as const) this.eyes.addEventListener(n, () => hooks.eyesUp());
    this.eyes.addEventListener('click', (e) => {
      if (e.detail === 0) hooks.eyesKey();
    });

    this.hud.append(h('div', 'gauges', this.time.node, this.battery), this.row());
    this.sleep.append(this.sleepTime.node, this.sleepHow);
    this.caption.setAttribute('role', 'status');
    this.hintLine.setAttribute('role', 'status');
    this.toast.setAttribute('role', 'status');
    this.line.setAttribute('role', 'status');
    this.bottom.append(this.caption, this.hintLine, this.accuse, this.eyes);

    this.begin = button('Making the bed…', () => hooks.start(), 'main');
    this.begin.disabled = true;
    const rules = h(
      'ol', 'rules',
      h('li', '', 'The night only passes while your eyes are closed.'),
      h('li', '', 'IT only moves while your eyes are closed.'),
      h('li', '', 'IT wears one of your things. The thing looks normal. ', h('strong', '', 'Its shadow has arms.')),
      h('li', '', 'Open your eyes, find that shadow and pick the thing that throws it. Do this until 06:00.'),
    );
    this.title = h(
      'section', 'title',
      this.gifted,
      h('h1', '', 'Not a Creature Was Stirring'),
      h('p', 'verse', 'Not a creature was stirring, not even a mouse.', h('br'), 'It was wearing your coat, and it lived in your house.'),
      rules,
      h('div', 'go', this.begin, h('small', '', 'Two or three minutes, best in the dark with headphones. There is a face and a loud noise in it, unless you turn on softer scares.')),
      this.row(),
    );
    this.gifted.hidden = true;
    this.notes.hidden = true;
    this.toast.hidden = true;
    this.note.setAttribute('aria-hidden', 'true');
    this.label.setAttribute('aria-hidden', 'true');
    app.append(this.stage, this.label, this.note, this.sleep, this.line, this.hud, this.bottom, this.title, this.notes, this.toast);
    this.hint('');
    this.say('');
    this.scene('');
  }

  private row(): HTMLElement {
    const row = h('div', 'switches');
    for (const what of ['sound', 'soft', 'flat'] as const) {
      const node = button(LABEL[what][0], () => this.hooks.toggle(what));
      this.switches.push({ what, node });
      row.append(node);
    }
    return row;
  }

  set(s: Switches): void {
    for (const { what, node } of this.switches) {
      node.textContent = LABEL[what][s[what] ? 1 : 0];
      if (what !== 'flat') node.setAttribute('aria-pressed', String(s[what]));
    }
  }

  mode(m: 'title' | 'night' | 'scene' | 'report'): void {
    document.documentElement.dataset.mode = m;
    this.title.hidden = m !== 'title';
    this.notes.hidden = m !== 'report';
    if (m !== 'night') this.point(null, null, false);
  }

  ready(yes: boolean): void {
    this.begin.disabled = !yes;
    this.begin.textContent = yes ? 'Get into bed' : 'Making the bed…';
  }

  gift(to: string): void {
    this.gifted.hidden = !to;
    this.gifted.textContent = `${to}, somebody left you this attic.`;
  }

  /** The clock, the battery and how closed your eyes are. */
  gauges(night: Night, lids: number, latched: boolean, touch: boolean, still: boolean): void {
    this.time.set(clock(night.min));
    this.sleepTime.set(clock(still ? Math.floor(night.min / 15) * 15 : night.min));
    this.charge.style.transform = `scaleX(${night.battery / 100})`;
    this.battery.classList.toggle('low', night.battery < 30);
    const left = Math.ceil(night.battery);
    const em = this.battery.lastElementChild!;
    const words = `Battery ${left}%`;
    if (em.textContent !== words) em.textContent = words;
    const closed = lids > 0.9;
    if (document.documentElement.dataset.eyes !== (closed ? 'closed' : 'open')) document.documentElement.dataset.eyes = closed ? 'closed' : 'open';
    const how = !closed ? '' : latched ? (touch ? 'Tap anywhere to open your eyes' : 'Press Space or click to open your eyes') : 'Let go to open your eyes';
    if (this.sleepHow.textContent !== how) this.sleepHow.textContent = how;
    const name = closed ? 'Open your eyes' : 'Close your eyes';
    if (this.eyesText.textContent !== name) this.eyesText.textContent = name;
  }

  /** What the flashlight is on. */
  point(name: string | null, at: Spot | null, big: boolean): void {
    this.label.hidden = name === null || at === null;
    if (name !== null && at) {
      if (this.label.textContent !== name) this.label.textContent = name;
      // At its feet, because the shadow you are looking for is above it.
      this.label.style.transform = `translate(clamp(8px, ${at.x.toFixed(1)}px - 50%, 100vw - 100% - 8px), ${Math.min(innerHeight * (big ? 0.66 : 0.72), at.foot + 8).toFixed(1)}px)`;
    }
    const show = big && name !== null;
    this.accuse.classList.toggle('off', !show);
    this.accuse.hidden = !big;
    this.accuse.disabled = !show;
    const text = name ? `It’s ${name.replace(/^The/, 'the')}!` : 'Point at a thing';
    if (this.accuse.textContent !== text) this.accuse.textContent = text;
  }

  /** The accused thing answers. */
  answer(text: string, at: Spot | null): void {
    this.note.textContent = text;
    const x = at ? Math.min(innerWidth - 130, Math.max(130, at.x)) : innerWidth / 2;
    const y = at ? Math.min(innerHeight - 260, Math.max(130, at.top + 40)) : innerHeight / 2;
    this.note.style.left = `${x}px`;
    this.note.style.top = `${y}px`;
    this.note.classList.add('on');
    clearTimeout(this.noteOut);
    this.noteOut = window.setTimeout(() => this.note.classList.remove('on'), 3000);
  }

  clearAnswer(): void {
    this.note.classList.remove('on');
  }

  hint(text: string): void {
    if (this.hintLine.textContent !== text) this.hintLine.textContent = text;
    this.hintLine.hidden = !text;
  }

  /** Sounds, in words. */
  say(text: string): void {
    this.caption.textContent = text;
    this.caption.hidden = !text;
    clearTimeout(this.captionOut);
    if (text) this.captionOut = window.setTimeout(() => this.say(''), 3200);
  }

  scene(text: string): void {
    this.line.textContent = text;
    this.line.hidden = !text;
  }

  tell(text: string): void {
    this.toast.textContent = text;
    this.toast.hidden = false;
    clearTimeout(this.toastOut);
    this.toastOut = window.setTimeout(() => (this.toast.hidden = true), 6000);
  }

  results(night: Night, to: string): void {
    const r = report(night);
    const how = night.over ?? 'dark';
    const head = h('h2', '', r.title);
    head.tabIndex = -1;
    const name = h('input');
    name.type = 'text';
    name.maxLength = NAME;
    name.autocomplete = 'off';
    name.placeholder = 'A first name';
    name.id = 'whom';
    const ask = h('label', '', 'With whom would you like to share it first?');
    ask.htmlFor = name.id;
    const out = h('p', 'wrapped');
    out.setAttribute('role', 'status');
    const form = h('form', 'gift', ask, h('div', '', name, h('button', '', 'Copy their link')), out);
    form.addEventListener('submit', (e) => {
      e.preventDefault();
      const link = this.hooks.gift(name.value);
      const who = name.value.trim() || 'They';
      const ok = `Copied. ${who} will get this very night${name.value.trim() ? ', with that name on the presents' : ''}.`;
      const show = (): void => {
        const field = h('input');
        field.readOnly = true;
        field.value = link;
        field.setAttribute('aria-label', 'Link to this night');
        out.replaceChildren('Copy this link: ', field);
        field.select();
      };
      if (navigator.clipboard) navigator.clipboard.writeText(link).then(() => out.replaceChildren(ok), show);
      else show();
    });
    this.notes.replaceChildren(
      h(
        'div', 'paper',
        head,
        h('p', 'lead', r.lead),
        h('h3', '', to ? `What IT wrote down about ${to}` : 'What IT wrote down about you'),
        h('ul', '', ...r.notes.map((n) => h('li', '', n))),
        graph(night),
        h('div', 'actions', button(how === 'dawn' ? 'Another night' : 'Try another night', () => this.hooks.again(false), 'main'), button('Same night again', () => this.hooks.again(true))),
        form,
      ),
    );
    this.notes.dataset.how = how;
    this.notes.scrollTop = 0;
    head.focus({ preventScroll: true });
  }
}

/** One eye. CSS closes it. */
function eye(): SVGElement {
  return svg(
    'svg', { viewBox: '0 0 48 32', width: 48, height: 32, 'aria-hidden': 'true' },
    svg('path', { class: 'open', d: 'M3 17Q24-3 45 17Q24 34 3 17Z', fill: 'none', stroke: 'currentColor', 'stroke-width': 2.4, 'stroke-linejoin': 'round' }),
    svg('circle', { class: 'open', cx: 24, cy: 16, r: 6.4, fill: 'currentColor' }),
    svg('path', { class: 'shut', d: 'M3 13Q24 31 45 13M10 19l-4 6M19 22.5l-2 7M29 22.5l2 7M38 19l4 6', fill: 'none', stroke: 'currentColor', 'stroke-width': 2.4, 'stroke-linecap': 'round' }),
  );
}

/** Your night as IT saw it: when you slept, and how far it got. */
function graph(night: Night): HTMLElement {
  const [w, hi] = [560, 120];
  const c = chart(night, w, hi);
  const x = (t: number): number => (t / c.length) * w;
  const box = svg('svg', { viewBox: `-2 -8 ${w + 4} ${hi + 16}`, role: 'img', 'aria-label': `You closed your eyes ${c.sleep.length} times. The closest IT got was ${AWAY - night.nearest} of ${AWAY} steps towards your bed.` });
  for (const s of c.sleep) box.append(svg('rect', { x: x(s.from).toFixed(1), y: -6, width: Math.max(1.5, x(s.to) - x(s.from)).toFixed(1), height: hi + 12, class: 'nap' }));
  box.append(svg('path', { d: `M0 0H${w}`, class: 'edge' }), svg('path', { d: `M0 ${hi}H${w}`, class: 'edge' }));
  box.append(svg('path', { d: c.line, class: 'way' }));
  for (const m of c.marks) {
    box.append(
      m.kind === 'found'
        ? svg('circle', { cx: m.x.toFixed(1), cy: m.y.toFixed(1), r: 5.5, class: 'found' })
        : svg('path', { d: `M${(m.x - 5).toFixed(1)} ${(m.y - 5).toFixed(1)}l10 10m0-10l-10 10`, class: 'miss' }),
    );
  }
  const key = h('figcaption', '', h('span', 'k-nap', 'eyes closed'), h('span', 'k-way', 'how close I was'));
  if (night.found) key.append(h('span', 'k-found', 'thrown out'));
  if (night.misses) key.append(h('span', 'k-miss', 'wrong guess'));
  return h('figure', '', h('div', 'graph', h('span', 'top', 'window'), h('span', 'low', 'your bed'), box), key);
}
