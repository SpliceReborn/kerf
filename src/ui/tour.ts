// The guided tour: eight cards that walk a new player through the first order (words from
// e2e/game/plan.md, section 5). Where the player is decides the step, not a counter, so going
// back (closing the bench, undoing every cut) takes the tour back too. Progress is kept in the
// save, in `state.coached`, as the flags below.
import { clients, type Order } from '../game/orders.ts';
import { materials } from '../game/parts.ts';
import type { GameState } from '../game/state.ts';
import { element } from './dom.ts';
import { grams, millimetres } from './format.ts';

const flags = {
  /** Followed by the deliveries made when the tour began: `tour-start:0`. */
  start: 'tour-start:',
  welcomed: 'tour-welcomed',
  wallsRead: 'tour-walls',
  /** A line started an order while the tour ran. */
  made: 'tour-made',
  /** "Got it" on step 7: quiet until the client pays. */
  waiting: 'tour-waiting',
  done: 'tour-done',
};

/** True from the start of the tour until it is skipped or finished. */
export function tourIsRunning(state: GameState): boolean {
  return state.coached.some((flag) => flag.startsWith(flags.start)) && !state.coached.includes(flags.done);
}

/** What the tour needs to know about the bench while it is open. */
export interface BenchProgress {
  order: Order;
  cuts: number;
  /** Sculta's latest weight, or null before the first measurement. */
  weight: number | null;
  makeLabel: string;
  weightGauge: HTMLElement;
  wallGauge: HTMLElement;
  makeButton: HTMLElement;
  /** Why "Make" cannot be clicked: a wall too thin, or the bench's own words for anything else. Null when it can. */
  blocked: { thinWall: boolean; reason: string } | null;
  /** Where the card sits on the bench: under the plate on a laptop, in the side panel on a phone. */
  dock(phone: boolean): HTMLElement;
}

export interface TourSurroundings {
  state(): GameState;
  bench(): BenchProgress | null;
  orderCard(orderId: string): HTMLElement | null;
  board: HTMLElement;
  controls: HTMLElement;
  speedButtons: HTMLElement;
  shopButton: HTMLElement;
  /** Where the card sits over the factory floor. */
  floor: HTMLElement;
  /** A new card came up. */
  cardShown(): void;
}

type Dock = 'board' | 'controls' | 'bench';

interface Card {
  step: number;
  title: string;
  text: string;
  buttons: Array<{ label: string; primary?: boolean; act(): void }>;
  target: HTMLElement | null;
  dock: Dock;
}

const stepCount = 8;
const phoneLayout = window.matchMedia('(max-width: 760px)');

export class Tour {
  private surroundings: TourSurroundings;
  private root = element('section', { class: 'tour', 'aria-label': 'Tour', tabindex: '-1', hidden: true });
  private count = element('p', { class: 'tour-count' });
  private title = element('h2', { class: 'tour-title' });
  private text = element('p', { class: 'tour-text' });
  private buttons = element('div', { class: 'tour-buttons' });
  private shownKey = '';
  private ringed: HTMLElement | null = null;

  constructor(surroundings: TourSurroundings) {
    this.surroundings = surroundings;
    // The live region announces each new step to screen readers without moving the focus.
    this.root.append(element('div', { 'aria-live': 'polite' }, this.count, this.title, this.text), this.buttons);
    this.root.addEventListener('keydown', (event) => {
      if (event.key !== 'Escape') return;
      // Escape inside the card skips the tour; elsewhere it keeps closing the bench.
      event.stopPropagation();
      this.skip();
    });
    surroundings.floor.append(this.root);
  }

  /** Starts the tour again from the welcome, for the "Show the tour" button. */
  restart(): void {
    const state = this.surroundings.state();
    state.coached = state.coached.filter((flag) => !flag.startsWith('tour-'));
    state.coached.push(`${flags.start}${state.completedOrders}`);
    this.update();
    this.root.focus();
  }

  skip(): void {
    this.setFlag(flags.done);
  }

  /** A line started an order: the tour moves on to watching it. */
  orderStarted(): void {
    if (tourIsRunning(this.surroundings.state())) this.setFlag(flags.made);
  }

  /** The shop opened: on the last step, that ends the tour. */
  shopOpened(): void {
    if (this.currentCard()?.step === stepCount) this.setFlag(flags.done);
  }

  /** Works out the step from where the player is and shows its card. Cheap to call often. */
  update(): void {
    const state = this.surroundings.state();
    // A first visit starts the tour; a shop that has delivered an order only gets it when asked.
    if (state.completedOrders === 0 && !state.coached.some((flag) => flag.startsWith('tour-'))) state.coached.push(`${flags.start}0`);
    const card = this.currentCard();
    this.ring(card?.target ?? null);
    if (!card) {
      this.shownKey = '';
      this.root.hidden = true;
      return;
    }
    const key = JSON.stringify([card.step, card.title, card.text, card.buttons.map((b) => b.label), card.dock, phoneLayout.matches]);
    const changed = key !== this.shownKey;
    if (changed) {
      const hadFocus = this.root.contains(document.activeElement);
      this.shownKey = key;
      this.show(card);
      this.surroundings.cardShown();
      if (hadFocus) this.root.focus();
    }
    this.place(card.dock);
    // On a phone the bench card sits in the side panel: bring each new step into view, once
    // the panel has been laid out.
    if (changed && card.dock === 'bench' && phoneLayout.matches) requestAnimationFrame(() => this.root.scrollIntoView({ block: 'start' }));
  }

  private setFlag(flag: string): void {
    const state = this.surroundings.state();
    if (!state.coached.includes(flag)) state.coached.push(flag);
    this.update();
  }

  private currentCard(): Card | null {
    const state = this.surroundings.state();
    if (!tourIsRunning(state)) return null;
    const has = (flag: string) => state.coached.includes(flag);
    const skip = { label: 'Skip tour', act: () => this.skip() };
    if (!has(flags.welcomed)) {
      return {
        step: 1,
        title: 'Welcome to Kerf',
        text: 'Clients send a metal blank and a weight limit. You drill it lighter, your line makes every copy, and the client pays. This tour takes you through your first order.',
        buttons: [{ label: 'Start the tour', primary: true, act: () => this.setFlag(flags.welcomed) }, skip],
        target: null,
        dock: 'board',
      };
    }
    const startedWith = Number(state.coached.find((flag) => flag.startsWith(flags.start))!.slice(flags.start.length));
    if (has(flags.made) && state.completedOrders > startedWith) {
      return {
        step: 8,
        title: 'Paid: now grow the shop',
        text: 'Spend your cash in the Shop on bigger drills, faster machines and more lines. Deliver on time to reach the next level.',
        buttons: [skip],
        target: this.surroundings.shopButton,
        dock: 'controls',
      };
    }
    if (has(flags.made)) {
      if (has(flags.waiting)) return null;
      const line = state.lines.find((l) => l.job);
      const job = line?.job;
      return {
        step: 7,
        title: 'Watch your line',
        text: `Line ${(line?.index ?? 0) + 1} saws, drills, checks and packs each ${job?.order.shape ?? 'part'}, then a truck delivers them. To wait less, click “Four times speed”.`,
        buttons: [{ label: 'Got it', primary: true, act: () => this.setFlag(flags.waiting) }, skip],
        target: this.surroundings.speedButtons,
        dock: 'controls',
      };
    }
    const bench = this.surroundings.bench();
    if (!bench) {
      const order = state.board.find((o) => o.id === 'order-first') ?? state.board[0];
      return {
        step: 2,
        title: order && state.completedOrders === 0 ? 'Open your first order' : 'Open an order',
        text: order
          ? `${clients[order.clientIndex]!.name} wants ${order.quantity} ${order.shape}s, each under ${grams(order.weightLimit)}. Click the order to put a ${order.shape} on the bench.`
          : 'New orders arrive every half minute. Click one to put its part on the bench.',
        buttons: [skip],
        target: order ? this.surroundings.orderCard(order.id) : null,
        dock: 'board',
      };
    }
    const order = bench.order;
    const limit = grams(order.weightLimit);
    if (bench.cuts === 0) {
      const weighs = bench.weight !== null && bench.weight > order.weightLimit ? `The ${order.shape} weighs ${grams(bench.weight, true)}, ${grams(bench.weight - order.weightLimit)} too heavy. ` : '';
      return {
        step: 3,
        title: `Drill the ${order.shape}`,
        text: `${weighs}Click the ${order.shape} to drill a 10 mm hole. Keep clear of the dashed rings: the client’s bolts go there.`,
        buttons: [skip],
        target: null,
        dock: 'bench',
      };
    }
    if (bench.weight === null || bench.weight > order.weightLimit) {
      return {
        step: 4,
        title: 'Get under the limit',
        text: `Sculta cut the hole and weighed the part. Keep drilling until the weight is under ${limit}.`,
        buttons: [skip],
        target: bench.weightGauge,
        dock: 'bench',
      };
    }
    // "Make" is greyed out: say what to fix instead of pointing at a button that does nothing.
    if (bench.blocked?.thinWall) {
      return {
        step: 5,
        title: 'Keep the walls strong',
        text: `The red line marks a wall thinner than ${millimetres(order.minimumWall)}, and the client refuses that. Choose “Erase”, click a hole next to the red line, then drill it further away.`,
        buttons: [skip],
        target: bench.wallGauge,
        dock: 'bench',
      };
    }
    if (!has(flags.wallsRead)) {
      return {
        step: 5,
        title: 'Keep the walls strong',
        text: `Holes too close together leave a thin wall, and the client refuses it. Keep the thinnest wall at ${millimetres(order.minimumWall)} or more.`,
        buttons: [{ label: 'Next', primary: true, act: () => this.setFlag(flags.wallsRead) }, skip],
        target: null,
        dock: 'bench',
      };
    }
    if (bench.blocked) {
      return {
        step: 5,
        title: 'Not ready to make yet',
        text: `${bench.blocked.reason}. “${bench.makeLabel}” can be clicked once that is solved.`,
        buttons: [skip],
        target: null,
        dock: 'bench',
      };
    }
    const line = /Line (\d)/.exec(bench.makeLabel)?.[1];
    return {
      step: 6,
      title: 'Send it to the line',
      text: `Click “${bench.makeLabel}”. The shop buys the ${materials[order.blank.material].label.toLowerCase()}${line ? ` and Line ${line} starts cutting` : ' and a free line starts cutting'}.`,
      buttons: [skip],
      target: bench.makeButton,
      dock: 'bench',
    };
  }

  private show(card: Card): void {
    this.count.textContent = `Step ${card.step} of ${stepCount}`;
    this.title.textContent = card.title;
    this.text.textContent = card.text;
    this.buttons.replaceChildren(
      ...card.buttons.map((button) => {
        const node = element('button', { type: 'button', class: button.primary ? 'tour-primary' : 'tour-quiet' }, button.label);
        node.addEventListener('click', () => button.act());
        return node;
      }),
    );
    this.root.hidden = false;
  }

  /** Puts the card in its dock, clear of everything the player needs to click. */
  private place(dock: Dock): void {
    const phone = phoneLayout.matches;
    const bench = this.surroundings.bench();
    const parent = dock === 'bench' && bench ? bench.dock(phone) : this.surroundings.floor;
    if (this.root.parentElement !== parent) parent.append(this.root);
    // On a phone the messages drop in under the controls, so the card waits above the board.
    const shownAt = phone && dock === 'controls' ? 'board' : dock;
    this.root.dataset.dock = shownAt;
    const style = this.root.style;
    style.top = style.bottom = style.left = style.right = '';
    if (shownAt === 'board') {
      const board = this.surroundings.board.getBoundingClientRect();
      style.left = `${board.left}px`;
      style.bottom = `${window.innerHeight - board.top + 12}px`;
    } else if (shownAt === 'controls') {
      const controls = this.surroundings.controls.getBoundingClientRect();
      style.top = `${controls.bottom + 10}px`;
      style.right = `${window.innerWidth - controls.right}px`;
    }
  }

  /** Marks what the step is about; the mark follows the element if the page rebuilds it. */
  private ring(target: HTMLElement | null): void {
    if (this.ringed === target) {
      if (target && !target.hasAttribute('data-tour-ring')) target.setAttribute('data-tour-ring', '');
      return;
    }
    this.ringed?.removeAttribute('data-tour-ring');
    this.ringed = target;
    target?.setAttribute('data-tour-ring', '');
  }
}
