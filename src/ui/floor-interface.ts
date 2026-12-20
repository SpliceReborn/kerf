// Everything drawn over the factory floor: cash and level, speed, the order board, the shop,
// labels pinned to each line, and messages when money lands.
import { clients, shapesNewAtLevel, type Order } from '../game/orders.ts';
import { materials } from '../game/parts.ts';
import { levelThresholds, nextTier, reputationForNextLevel, unlockedAtLevel, upgrades } from '../game/catalog.ts';
import { buy, level, lineForRepeat, makeAgain, offerFor, stockCostFor, type AwayReport, type BuyResult, type GameState, type Purchase } from '../game/state.ts';
import type { FactoryView } from '../render/factory-view.ts';
import { element, svg } from './dom.ts';
import { icons, upgradeIcon } from './icons.ts';
import { duration, grams, longDuration, millimetres, money, plural } from './format.ts';
import { partDrawing } from './drawings.ts';
import { tourIsRunning } from './tour.ts';
import { SettingsPanel, type SettingsHooks } from './settings-panel.ts';
import type { PlayOptions } from '../sound/sound-player.ts';
import type { SoundName } from '../sound/sound-recipes.ts';

export type Speed = 0 | 1 | 2 | 4;

export interface FloorHooks {
  openOrder(order: Order): void;
  speedChanged(speed: Speed): void;
  bought(purchase: Purchase): void;
  /** A repeat order started from the board, without the bench. */
  madeAgain(lineIndex: number): void;
  /** "Reset view": put the camera back over the lines the shop owns. */
  resetView(): void;
  shopOpened(): void;
  /** Sound choices, the tour and a new shop: everything behind the "Settings" button. */
  settings: Omit<SettingsHooks, 'opened'>;
  play(sound: SoundName, options?: PlayOptions): void;
}

/** The speed buttons play one note each, rising with the speed. */
const speedNote: Record<Speed, number> = { 0: 0.75, 1: 1, 2: 1.26, 4: 1.5 };

const tierName = (tier: number) => ['', 'Mk I', 'Mk II', 'Mk III'][tier] ?? '';

const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)');

export function monogramOf(name: string): string {
  return name
    .split(' ')
    .map((word) => word[0] ?? '')
    .filter((letter) => /[A-Z]/.test(letter))
    .slice(0, 2)
    .join('');
}

export class FloorInterface {
  readonly root = element('div', { class: 'floor' });
  private state: GameState;
  private factory: FactoryView;
  private hooks: FloorHooks;
  /** The exact figure, for screen readers and the specs; `cashShown` is the one that rolls. */
  private cash = element('output', { class: 'visually-hidden', 'aria-label': 'Cash' });
  private cashShown = element('span', { class: 'cash-value', 'aria-hidden': 'true' });
  private levelButton = element('button', { type: 'button', class: 'level', 'aria-expanded': 'false', 'aria-controls': 'progress-panel' });
  private progress = element('section', { class: 'progress', id: 'progress-panel', role: 'dialog', 'aria-labelledby': 'progress-title', hidden: true });
  private progressKey = '';
  private levelNumber = element('span', {}, '1');
  /** "Level 3"; on a phone only the number shows, beside the star, to leave room for the controls. */
  private levelText = element('span', { class: 'level-text' }, element('span', { class: 'level-word' }, 'Level '), this.levelNumber);
  private levelBar = element('span', { class: 'level-fill' });
  private board = element('ol', { class: 'board-cards' });
  private shop = element('aside', { class: 'shop', 'aria-label': 'Shop', hidden: true });
  readonly shopButton = element('button', { type: 'button', class: 'shop-button', 'aria-expanded': 'false' });
  private speedButtons = new Map<Speed, HTMLButtonElement>();
  private labels = element('div', { class: 'line-labels' });
  private toasts = element('div', { class: 'toasts', role: 'status', 'aria-live': 'polite' });
  private floaters = element('div', { class: 'floaters', 'aria-hidden': 'true' });
  private boardKey = '';
  private shopKey = '';
  private labelKey = '';
  /** Writes the changing text of each line label: counts, time left, shipping. */
  private labelUpdates: Array<() => void> = [];
  private expiryBars = new Map<string, HTMLElement>();
  private orderCards = new Map<string, HTMLElement>();
  /** "Make again" under each repeat order, by order id. */
  private makeAgainButtons = new Map<string, { order: Order; button: HTMLButtonElement; label: HTMLElement }>();
  /** Shown once the player has moved the camera: one click puts the whole shop back in view. */
  private resetViewButton = element('button', { type: 'button', class: 'reset-view', hidden: true }, svg(icons.target), 'Reset view');
  /** The cash figure rolls to its new value; this is what is on screen now. */
  private shownCash: number;
  private speed: Speed = 1;
  private speedBeforePause: Speed = 1;
  /** Offers the player could afford when the shop was last open: only newer ones light the dot. */
  private offersSeen = new Set<string>();
  /** Jobs the foreman started that have already been announced, by order id. */
  private foremanJobsSeen = new Set<string>();
  private awayDialog = element('dialog', { class: 'modal-card', 'aria-labelledby': 'away-title' });
  /** Parts of the floor the tour points at or sits beside. */
  readonly controls: HTMLElement;
  readonly speeds: HTMLElement;
  readonly boardSection: HTMLElement;
  private seenDeliveries = 0;
  private lastLevel = 1;
  credit = element('p', { class: 'credit' });
  private coachTip: HTMLElement;
  readonly settings: SettingsPanel;

  constructor(state: GameState, factory: FactoryView, hooks: FloorHooks) {
    this.state = state;
    this.factory = factory;
    this.hooks = hooks;
    this.seenDeliveries = state.completedOrders;
    this.lastLevel = level(state);
    this.shownCash = state.cash;
    this.noteForemanJobs(false);

    const brand = element('div', { class: 'brand' }, element('span', { class: 'wordmark' }, 'KERF'), element('span', { class: 'tagline' }, 'machine shop'));
    const cashBlock = element('div', { class: 'cash' }, element('span', { class: 'cash-label' }, 'Cash'), this.cashShown, this.cash);
    // The level is a button: it opens what the next level needs and brings.
    this.levelButton.append(svg(icons.star), this.levelText, element('span', { class: 'level-track', 'aria-hidden': 'true' }, this.levelBar));
    this.levelButton.addEventListener('click', () => this.toggleProgress());
    const hud = element('header', { class: 'hud' }, brand, cashBlock, this.levelButton);
    this.progress.addEventListener('keydown', (event) => {
      if (event.key !== 'Escape') return;
      event.stopPropagation();
      this.toggleProgress(false);
      this.levelButton.focus();
    });
    // A click anywhere else closes it, as menus do.
    document.addEventListener('pointerdown', (event) => {
      if (this.progress.hidden || !(event.target instanceof Node)) return;
      if (!this.progress.contains(event.target) && !this.levelButton.contains(event.target)) this.toggleProgress(false);
    });

    const speeds = element('div', { class: 'speeds', role: 'radiogroup', 'aria-label': 'Speed' });
    const speedChoices: Array<[Speed, string, string]> = [
      [0, 'Pause', icons.pause],
      [1, 'Normal speed', icons.play],
      [2, 'Double speed', icons.fast],
      [4, 'Four times speed', icons.fastest],
    ];
    for (const [speed, label, icon] of speedChoices) {
      const button = element('button', { type: 'button', role: 'radio', class: 'speed', 'aria-label': label, 'aria-checked': String(speed === 1), title: label });
      button.append(svg(icon));
      button.addEventListener('click', () => this.chooseSpeed(speed));
      this.speedButtons.set(speed, button);
      speeds.append(button);
    }
    this.shopButton.append(svg(icons.shop), element('span', { class: 'shop-word' }, 'Shop'));
    this.shopButton.addEventListener('click', () => this.toggleShop());
    this.settings = new SettingsPanel({
      ...hooks.settings,
      opened: () => {
        this.toggleShop(false);
        this.toggleProgress(false);
      },
    });
    this.speeds = speeds;
    this.controls = element('div', { class: 'controls' }, speeds, this.shopButton, this.settings.button);

    this.coachTip = element('span', { class: 'coach-tip', hidden: true }, 'Start here: open this order');
    const boardSection = element('section', { class: 'board', 'aria-labelledby': 'board-title' }, element('h2', { id: 'board-title' }, 'Orders', this.coachTip), this.board);
    this.boardSection = boardSection;
    this.resetViewButton.addEventListener('click', () => {
      hooks.resetView();
      this.showResetView(false);
    });
    boardSection.append(this.resetViewButton);
    this.shop.addEventListener('keydown', (event) => {
      if (event.key !== 'Escape') return;
      event.stopPropagation();
      this.toggleShop(false);
      this.shopButton.focus();
    });
    this.root.append(this.labels, this.floaters, hud, this.controls, boardSection, this.shop, this.settings.root, this.progress, this.toasts, this.credit);
    // Outside the floor layer, which is switched off while the bench is open.
    document.body.append(this.awayDialog);
  }

  /** A new shop takes the place of the old one. */
  setState(state: GameState): void {
    this.state = state;
    this.offersSeen.clear();
    this.takeStateAsSeen();
  }

  /**
   * After a jump in time (the shop worked while the player was away): what was delivered,
   * reached or started meanwhile is not announced piece by piece. What the player had seen in
   * the shop stays seen, so the dot on "Shop" does not come back for old offers.
   */
  takeStateAsSeen(): void {
    const state = this.state;
    this.seenDeliveries = state.completedOrders;
    this.lastLevel = level(state);
    this.shownCash = state.cash;
    this.foremanJobsSeen.clear();
    this.noteForemanJobs(false);
    this.boardKey = this.shopKey = this.labelKey = '';
  }

  setSpeed(speed: Speed): void {
    if (speed !== 0) this.speedBeforePause = speed;
    this.speed = speed;
    for (const [value, button] of this.speedButtons) button.setAttribute('aria-checked', String(value === speed));
  }

  private chooseSpeed(speed: Speed): void {
    this.setSpeed(speed);
    this.hooks.speedChanged(speed);
    this.hooks.play('speed-change', { rate: speedNote[speed] });
  }

  /** The Space key: pause, and back to the speed that ran before. */
  togglePause(): void {
    this.chooseSpeed(this.speed === 0 ? this.speedBeforePause : 0);
  }

  shopIsOpen(): boolean {
    return !this.shop.hidden;
  }

  showResetView(show: boolean): void {
    this.resetViewButton.hidden = !show;
  }

  toggleShop(open?: boolean): void {
    const show = open ?? this.shop.hidden;
    this.shop.hidden = !show;
    this.shopButton.setAttribute('aria-expanded', String(show));
    this.shopKey = '';
    if (!show) return;
    // Drawn now, not at the next refresh: the panel never opens empty or with old prices.
    this.refreshShop();
    // Opening the shop is seeing its offers: the dot clears now, also for a quick open and close.
    this.refreshShopDot();
    this.settings.toggle(false);
    this.toggleProgress(false);
    this.hooks.shopOpened();
  }

  /** The card on the board for an order, for the tour to point at. */
  orderCard(orderId: string): HTMLElement | null {
    return this.orderCards.get(orderId) ?? null;
  }

  /** Text and lists: called a few times a second. */
  refresh(): void {
    const state = this.state;
    const currentLevel = level(state);
    const next = reputationForNextLevel(state.reputation);
    this.levelNumber.textContent = String(currentLevel);
    this.levelBar.style.width = next ? `${((state.reputation - next.from) / (next.to - next.from)) * 100}%` : '100%';
    this.levelButton.title = next ? `Reputation ${state.reputation} of ${next.to} for level ${currentLevel + 1}` : `Reputation ${state.reputation}`;
    this.cash.textContent = money(state.cash);
    if (!this.progress.hidden) this.refreshProgress();
    this.refreshBoard();
    if (!this.shop.hidden) this.refreshShop();
    this.refreshShopDot();
    this.announceDeliveries();
    this.noteForemanJobs(true);
    if (currentLevel > this.lastLevel) {
      // The same list the progress panel showed for this level before it was reached.
      const unlocked = unlockedAtLevel(currentLevel);
      const parts = shapesNewAtLevel(currentLevel).map((shape) => `${shape}s`);
      const brings = [unlocked.length ? `Now in the shop: ${unlocked.join(', ')}` : '', parts.length ? `New orders: ${parts.join(' and ')}` : ''].filter(Boolean);
      this.toast(`Level ${currentLevel}`, brings.length ? brings.join('. ') : 'Bigger orders are coming', 'level');
      this.lastLevel = currentLevel;
    }
  }

  private coaching(): boolean {
    const state = this.state;
    return state.completedOrders === 0 && state.board.some((o) => o.id === 'order-first') && !tourIsRunning(state);
  }

  private refreshBoard(): void {
    const state = this.state;
    // Cards are rebuilt only when the orders change, so a click never lands on a card being
    // replaced; the time left on the board is updated in place.
    const key = JSON.stringify([state.board.map((o) => [o.id, state.drafts[o.id]?.length ?? 0]), state.coached, state.completedOrders === 0]);
    if (key !== this.boardKey) {
      this.boardKey = key;
      // The tip is for a new shop without the tour, which points at the order itself.
      this.coachTip.hidden = !this.coaching();
      this.expiryBars.clear();
      this.orderCards.clear();
      this.makeAgainButtons.clear();
      if (state.board.length === 0) this.board.replaceChildren(element('li', { class: 'board-empty' }, 'New orders arrive every half minute'));
      else this.board.replaceChildren(...state.board.map((order) => element('li', {}, this.buildOrderCard(order), order.repeatCuts ? this.buildMakeAgain(order) : null)));
    }
    this.refreshMakeAgain();
    for (const order of state.board) {
      const bar = this.expiryBars.get(order.id);
      if (!bar) continue;
      const left = order.expiresAt - state.time;
      bar.style.width = `${Math.max(0, Math.min(100, (left / 360) * 100))}%`;
      // The last minute on the board: the bar turns orange.
      bar.classList.toggle('soon', left < 60);
    }
  }

  private buildOrderCard(order: Order): HTMLButtonElement {
    const client = clients[order.clientIndex]!;
    const draft = this.state.drafts[order.id] ?? order.repeatCuts ?? [];
    const card = element('button', {
      type: 'button',
      class: `order-card${order.id === 'order-first' && this.coaching() ? ' coach' : ''}`,
      'aria-label': `Order from ${client.name}: ${order.quantity} ${order.shape}s${order.repeatCuts ? ', a repeat order' : ''}`,
    });
    this.orderCards.set(order.id, card);
    const monogram = element('span', { class: 'monogram small', style: `background:${client.colour}`, 'aria-hidden': 'true' }, monogramOf(client.name));
    const head = element(
      'span',
      { class: 'card-head' },
      monogram,
      element('span', { class: 'card-client' }, client.name),
      // A sign, not the word: the client's name needs the room.
      order.repeatCuts ? element('span', { class: 'repeat-sign', role: 'img', 'aria-label': 'Repeat order', title: 'Repeat order' }, svg(icons.repeat)) : null,
      element('span', { class: 'card-quantity' }, `×${order.quantity}`),
    );
    const drawing = element('span', { class: 'card-drawing' });
    drawing.append(svg(partDrawing(order.blank, draft, 132, 74)));
    const swatch = element('span', { class: `swatch ${order.blank.material}`, 'aria-hidden': 'true' });
    const cells = element(
      'span',
      { class: 'card-cells' },
      element('span', { class: 'cell' }, element('small', {}, 'Limit'), element('b', {}, grams(order.weightLimit))),
      element('span', { class: 'cell' }, element('small', {}, 'Wall'), element('b', {}, millimetres(order.minimumWall))),
      element('span', { class: 'cell' }, element('small', {}, 'Pay'), element('b', {}, money(order.payPerPart))),
    );
    const leftOnBoard = order.expiresAt - this.state.time;
    const foot = element(
      'span',
      { class: 'card-foot' },
      swatch,
      element('span', {}, `${materials[order.blank.material].label} ${order.blank.thickness} mm`),
      element('span', { class: 'card-due' }, svg(icons.clock), duration(order.allowedSeconds)),
    );
    const expiry = leftOnBoard < 1e9 ? element('span', { class: 'card-expiry', 'aria-hidden': 'true' }) : null;
    if (expiry) this.expiryBars.set(order.id, expiry);
    card.append(head, drawing, cells, foot);
    if (expiry) card.append(expiry);
    if (draft.length && !order.repeatCuts) card.append(element('span', { class: 'badge draft' }, 'Draft'));
    card.addEventListener('click', () => this.hooks.openOrder(order));
    return card;
  }

  /** A repeat order keeps its cuts, so it can start from the board: the card itself still opens the bench. */
  private buildMakeAgain(order: Order): HTMLButtonElement {
    const label = element('span');
    const button = element('button', { type: 'button', class: 'make-again' }, svg(icons.repeat), label);
    this.makeAgainButtons.set(order.id, { order, button, label });
    button.addEventListener('click', () => {
      const result = makeAgain(this.state, order.id);
      if (!result.ok) {
        // The button was right a moment ago: say what changed instead of doing nothing.
        this.refreshMakeAgain();
        this.toast('Not started', label.textContent ?? '', 'refused');
        this.hooks.play('refusal');
        return;
      }
      const client = clients[order.clientIndex]!;
      this.toast(`Line ${result.lineIndex + 1} is cutting`, `${client.name}: ${plural(order.quantity, order.shape)}, as last time`, 'info');
      this.hooks.madeAgain(result.lineIndex);
      this.refresh();
    });
    return button;
  }

  /** Written in place, so the button under the pointer is never replaced as lines free up. */
  private refreshMakeAgain(): void {
    for (const { order, button, label } of this.makeAgainButtons.values()) {
      const check = lineForRepeat(this.state, order);
      const text = !check.ok
        ? { busy: 'Every line is busy', 'needs-mill': 'Needs a mill on a line', cash: `Stock costs ${money(stockCostFor(order))}`, missing: 'Open it on the bench' }[check.reason]
        : check.late
          ? `Late on Line ${check.line.index + 1}: paid 60%`
          : `Make again on Line ${check.line.index + 1}`;
      // Still a button when it would be late: the player may want the money anyway.
      button.classList.toggle('late', check.ok && check.late);
      if (label.textContent !== text) {
        label.textContent = text;
        const client = clients[order.clientIndex]!;
        button.setAttribute('aria-label', `${text}: ${plural(order.quantity, order.shape)} for ${client.name}`);
      }
      button.disabled = !check.ok;
    }
  }

  private buyButton(purchase: Purchase, label: string, busy = false, showLabel = false): HTMLButtonElement {
    const offer = offerFor(this.state, purchase);
    const button = element('button', { type: 'button', class: `buy${showLabel ? ' with-label' : ''}` });
    if (!offer) return button;
    const lockedLevel = level(this.state) < offer.level;
    const short = this.state.cash < offer.price;
    button.append(element('span', { class: 'buy-label' }, label), element('span', { class: 'buy-price' }, lockedLevel ? `Level ${offer.level}` : money(offer.price)));
    button.disabled = lockedLevel || busy;
    button.classList.toggle('short', short && !lockedLevel);
    if (lockedLevel) button.prepend(svg(icons.lock));
    button.setAttribute('aria-label', `${label}: ${lockedLevel ? `needs level ${offer.level}` : money(offer.price)}${busy ? ', line busy' : ''}`);
    button.addEventListener('click', () => this.attemptBuy(purchase, label, button));
    return button;
  }

  attemptBuy(purchase: Purchase, label: string, button?: HTMLElement): BuyResult {
    const result = buy(this.state, purchase);
    if (result.ok) {
      this.toast(label, 'Bought', 'bought');
      this.hooks.play('purchase');
      this.hooks.bought(purchase);
      this.shopKey = this.labelKey = '';
      this.refresh();
    } else {
      const reasons = { level: 'Not yet: needs a higher level', cash: 'Not enough cash yet', unavailable: 'Already owned', busy: 'Finish the line’s order first' };
      this.toast(label, reasons[result.reason], 'refused');
      this.hooks.play('refusal');
      button?.classList.remove('refused');
      void button?.offsetWidth;
      button?.classList.add('refused');
    }
    return result;
  }

  private refreshShop(): void {
    const state = this.state;
    const key = JSON.stringify([Math.floor(state.cash), state.owned, state.lines.map((l) => [l.hasMill, l.drillTier, l.millTier, Boolean(l.job)]), state.reputation]);
    if (key === this.shopKey) return;
    this.shopKey = key;
    const closeButton = element('button', { type: 'button', class: 'icon-button', 'aria-label': 'Close the shop' });
    closeButton.append(svg(icons.close));
    closeButton.addEventListener('click', () => this.toggleShop(false));
    const lineRows = state.lines.map((line) => {
      const busy = Boolean(line.job);
      const machines = element('div', { class: 'machines' });
      machines.append(
        element('span', { class: 'machine' }, svg(upgradeIcon('drill')), `Drill ${tierName(line.drillTier)}`),
        nextTier(line.drillTier) ? this.buyButton({ kind: 'tier', lineIndex: line.index, machine: 'drill' }, `Drill ${tierName(nextTier(line.drillTier)!)}`, busy, true) : element('span', { class: 'maxed' }, 'Fastest'),
      );
      if (line.hasMill) {
        machines.append(
          element('span', { class: 'machine' }, svg(icons.mill), `Mill ${tierName(line.millTier)}`),
          nextTier(line.millTier) ? this.buyButton({ kind: 'tier', lineIndex: line.index, machine: 'mill' }, `Mill ${tierName(nextTier(line.millTier)!)}`, busy, true) : element('span', { class: 'maxed' }, 'Fastest'),
        );
      } else {
        machines.append(element('span', { class: 'machine missing' }, svg(icons.mill), 'No mill'), this.buyButton({ kind: 'mill', lineIndex: line.index }, 'Add a mill', busy, true));
      }
      return element('li', { class: 'shop-line' }, element('h4', {}, `Line ${line.index + 1}`, busy ? element('small', {}, ' · making an order') : null), machines);
    });
    const available = upgrades.filter((u) => !state.owned.includes(u.id)).sort((a, b) => a.level - b.level || a.price - b.price);
    const upgradeRows = available.map((upgrade) =>
      element(
        'li',
        { class: `shop-item${level(state) < upgrade.level ? ' locked' : ''}` },
        svg(upgradeIcon(upgrade.icon)),
        element('span', { class: 'shop-text' }, element('b', {}, upgrade.title), element('small', {}, upgrade.effect)),
        this.buyButton({ kind: 'upgrade', id: upgrade.id }, upgrade.title),
      ),
    );
    const next = reputationForNextLevel(state.reputation);
    this.shop.replaceChildren(
      element('header', {}, element('h2', {}, 'Shop'), closeButton),
      element('p', { class: 'shop-note' }, next ? `Deliver on time to reach level ${level(state) + 1} (${state.reputation} of ${next.to}). Parts well under the limit count double.` : 'Top level reached.'),
      element('h3', {}, 'Your lines'),
      element('ul', { class: 'shop-lines' }, ...lineRows),
      element('h3', {}, 'Upgrades'),
      element('ul', { class: 'shop-items' }, ...upgradeRows),
    );
  }

  /** What can be bought right now: unlocked by level and within the cash. */
  private affordableOffers(): string[] {
    const state = this.state;
    const purchases: Purchase[] = [
      ...upgrades.map((upgrade): Purchase => ({ kind: 'upgrade', id: upgrade.id })),
      ...state.lines.flatMap((line): Purchase[] => [
        { kind: 'mill', lineIndex: line.index },
        { kind: 'tier', lineIndex: line.index, machine: 'drill' },
        { kind: 'tier', lineIndex: line.index, machine: 'mill' },
      ]),
    ];
    return purchases.flatMap((purchase) => {
      const offer = offerFor(state, purchase);
      if (!offer || level(state) < offer.level || state.cash < offer.price) return [];
      return [`${JSON.stringify(purchase)}:${offer.price}`];
    });
  }

  /**
   * A dot on "Shop" when something new can be bought. It clears when the shop opens, and stays
   * away during the tour, which points at the shop itself when the time comes.
   */
  private refreshShopDot(): void {
    const offers = this.affordableOffers();
    if (!this.shop.hidden) this.offersSeen = new Set(offers);
    const fresh = this.shop.hidden && !tourIsRunning(this.state) && offers.some((offer) => !this.offersSeen.has(offer));
    if (fresh === this.shopButton.classList.contains('has-news')) return;
    this.shopButton.classList.toggle('has-news', fresh);
    if (fresh) this.shopButton.setAttribute('aria-description', 'Something new can be bought');
    else this.shopButton.removeAttribute('aria-description');
  }

  /** Rolls the cash figure to its new value over about half a second. Call every frame. */
  private rollCash(): void {
    const target = this.state.cash;
    if (reducedMotion.matches) this.shownCash = target;
    if (this.shownCash !== target) {
      const gap = target - this.shownCash;
      // A fifth of the way each frame, and the last dollar in one step.
      this.shownCash = Math.abs(gap) < 1 ? target : this.shownCash + gap * 0.2;
    }
    const text = money(this.shownCash);
    if (this.cashShown.textContent !== text) this.cashShown.textContent = text;
  }

  /** Labels pinned to lines: what each line is making, or what it costs to build. */
  placeLabels(): void {
    const state = this.state;
    this.rollCash();
    // Rebuilt only when what the labels offer changes; counts and times are written in place.
    const key = JSON.stringify([state.lines.map((l) => [l.index, l.hasMill, l.job?.order.id]), level(state)]);
    if (key !== this.labelKey) {
      this.labelKey = key;
      this.labelUpdates = [];
      this.labels.replaceChildren(...this.buildLabels());
    }
    for (const update of this.labelUpdates) update();
    for (const label of this.labels.children as HTMLCollectionOf<HTMLElement>) {
      const line = Number(label.dataset.line);
      const station = Number(label.dataset.station);
      const view = this.factory.lines[line];
      if (!view) continue;
      const position = this.factory.screenPosition(view.anchor(station, Number(label.dataset.height)));
      label.hidden = !position;
      if (position) label.style.transform = `translate(${position.x}px, ${position.y}px) translate(-50%, -100%)`;
    }
  }

  private buildLabels(): HTMLElement[] {
    const state = this.state;
    const labels: HTMLElement[] = [];
    for (const line of state.lines) {
      const job = line.job;
      const label = element('div', { class: `line-label${job ? ' busy' : ''}`, 'data-line': line.index, 'data-station': 0, 'data-height': 150 });
      if (job) {
        const client = clients[job.order.clientIndex]!;
        const count = element('b');
        const status = element('small');
        label.append(element('span', { class: 'monogram small', style: `background:${client.colour}` }, monogramOf(client.name)), element('span', { class: 'line-progress' }, count, status));
        const setText = (node: HTMLElement, text: string) => {
          if (node.textContent !== text) node.textContent = text;
        };
        const update = () => {
          const left = job.dueAt - this.state.time;
          setText(count, `${job.packed}/${job.order.quantity}`);
          setText(status, job.shipsAt !== undefined ? 'Shipping' : left >= 0 ? `due ${duration(left)}` : 'late');
          label.classList.toggle('late', left < 0 && job.shipsAt === undefined);
          const description = `Line ${line.index + 1}: ${job.packed} of ${job.order.quantity} packed`;
          if (label.getAttribute('aria-label') !== description) label.setAttribute('aria-label', description);
        };
        update();
        this.labelUpdates.push(update);
      } else {
        label.append(element('b', {}, `Line ${line.index + 1}`), element('small', {}, 'Idle: pick an order'));
      }
      labels.push(label);
      if (!line.hasMill) {
        const mill = this.buyLabel({ kind: 'mill', lineIndex: line.index }, 'Add a mill', line.index, 2, 120, Boolean(job));
        if (mill) labels.push(mill);
      }
    }
    const nextLine = state.lines.length + 1;
    if (nextLine <= 4) {
      const label = this.buyLabel({ kind: 'upgrade', id: `line-${nextLine}` }, `Build Line ${nextLine}`, nextLine - 1, 2, 150, false);
      if (label) labels.push(label);
    }
    return labels;
  }

  private buyLabel(purchase: Purchase, text: string, line: number, station: number, height: number, busy: boolean): HTMLElement | null {
    const offer = offerFor(this.state, purchase);
    if (!offer) return null;
    const locked = level(this.state) < offer.level;
    const button = element(
      'button',
      { type: 'button', class: `line-label buy-label-3d${locked ? ' locked' : ''}`, 'data-line': line, 'data-station': station, 'data-height': height, disabled: locked || busy },
      locked ? svg(icons.lock) : null,
      element('b', {}, text),
      element('small', {}, locked ? `Level ${offer.level}` : busy ? 'after this order' : money(offer.price)),
    );
    button.addEventListener('click', () => this.attemptBuy(purchase, text, button));
    return button;
  }

  toggleProgress(open = this.progress.hidden): void {
    if (open === !this.progress.hidden) return;
    this.progress.hidden = !open;
    this.levelButton.setAttribute('aria-expanded', String(open));
    if (!open) return;
    this.toggleShop(false);
    this.settings.toggle(false);
    this.progressKey = '';
    this.refreshProgress();
    (this.progress.querySelector('button') as HTMLElement | null)?.focus();
  }

  /** What the next levels need and bring, and the last deliveries. Rebuilt only when they change. */
  private refreshProgress(): void {
    const state = this.state;
    const key = JSON.stringify([state.reputation, state.completedOrders]);
    if (key === this.progressKey) return;
    this.progressKey = key;
    const currentLevel = level(state);
    const next = reputationForNextLevel(state.reputation);
    const closeButton = element('button', { type: 'button', class: 'icon-button', 'aria-label': 'Close the progress panel' });
    closeButton.append(svg(icons.close));
    closeButton.addEventListener('click', () => this.toggleProgress(false));
    const levels = levelThresholds
      .map((reputation, index) => ({ number: index + 1, reputation }))
      .filter((entry) => entry.number > currentLevel)
      .slice(0, 3)
      .map((entry) => {
        const parts = shapesNewAtLevel(entry.number).map((shape) => `${shape}s`);
        const brings = [...unlockedAtLevel(entry.number), ...(parts.length ? [`orders for ${parts.join(' and ')}`] : [])];
        return element(
          'li',
          { class: 'progress-level' },
          element('b', {}, `Level ${entry.number}`),
          element('span', { class: 'progress-needs' }, `${entry.reputation} reputation`),
          element('small', {}, brings.length ? brings.join(', ') : 'Bigger orders that ask for more'),
        );
      });
    const deliveries = state.deliveries
      .slice(-5)
      .reverse()
      .map((delivery) => {
        const client = clients[delivery.clientIndex]!;
        return element(
          'li',
          { class: 'progress-delivery' },
          element('span', { class: 'monogram small', style: `background:${client.colour}`, 'aria-hidden': 'true' }, monogramOf(client.name)),
          element('span', { class: 'progress-client' }, client.name),
          element('small', { class: delivery.late ? 'bad' : '' }, delivery.late ? 'late' : 'on time'),
          element('b', {}, `+${money(delivery.amount)}`),
        );
      });
    const children = [
      element('header', {}, element('h2', { id: 'progress-title' }, `Level ${currentLevel}`), closeButton),
      element('p', { class: 'progress-lead' }, next ? `Reputation ${state.reputation} of ${next.to} for level ${currentLevel + 1}.` : `Reputation ${state.reputation}. This is the top level.`),
      element('p', { class: 'shop-note' }, 'An order delivered on time earns 1 reputation, or 2 when the part is at least 10% under its weight limit. A late order costs 1.'),
      ...(levels.length ? [element('h3', {}, 'Next levels'), element('ul', { class: 'progress-levels' }, ...levels)] : []),
      element('h3', {}, 'Last deliveries'),
      deliveries.length ? element('ul', { class: 'progress-deliveries' }, ...deliveries) : element('p', { class: 'shop-note' }, 'None yet. Open an order on the board to make your first.'),
    ];
    // A delivery rebuilds the panel while it is open: the focus stays inside it, or Escape
    // (heard on the panel) would stop closing it.
    const hadFocus = this.progress.contains(document.activeElement);
    this.progress.replaceChildren(...children);
    if (hadFocus) closeButton.focus();
  }

  /** A line that starts by itself needs a word: the foreman says which order it took. */
  private noteForemanJobs(announce: boolean): void {
    const running = new Set<string>();
    for (const line of this.state.lines) {
      const job = line.job;
      if (!job?.startedByForeman) continue;
      running.add(job.order.id);
      if (this.foremanJobsSeen.has(job.order.id) || !announce) continue;
      const client = clients[job.order.clientIndex]!;
      this.toast(`The foreman started Line ${line.index + 1}`, `${client.name}: ${plural(job.order.quantity, job.order.shape)}, as last time`, 'info');
    }
    this.foremanJobsSeen = running;
  }

  private announceDeliveries(): void {
    const state = this.state;
    const fresh = state.completedOrders - this.seenDeliveries;
    if (fresh <= 0) return;
    this.seenDeliveries = state.completedOrders;
    for (const delivery of state.deliveries.slice(-fresh)) {
      const client = clients[delivery.clientIndex]!;
      const stars = delivery.reputation > 0 ? `+${delivery.reputation} reputation` : `${delivery.reputation} reputation`;
      this.toast(`${client.name} paid ${money(delivery.amount)}`, delivery.late ? `Late: paid 60%. ${stars}` : `On time. ${stars}`, delivery.late ? 'late' : 'paid');
      const view = this.factory.lines[delivery.lineIndex];
      const position = view ? this.factory.screenPosition(view.anchor(4, 90)) : null;
      if (position) {
        const floater = element('span', { class: 'floater', style: `left:${position.x}px;top:${position.y}px` }, `+${money(delivery.amount)}`);
        this.floaters.append(floater);
        setTimeout(() => floater.remove(), 2600);
      }
    }
  }

  /**
   * What the shop did while the player was away, as a dialog: several deliveries at once would
   * be lost in the messages, which fade after four seconds.
   */
  showAwayReport(report: AwayReport): void {
    const row = (label: string, value: string, tone = '') => element('div', { class: 'away-row' }, element('dt', {}, label), element('dd', { class: tone }, value));
    const carryOn = element('button', { type: 'button', class: 'primary' }, 'Carry on');
    carryOn.addEventListener('click', () => this.awayDialog.close());
    const time = longDuration(report.seconds);
    this.awayDialog.replaceChildren(
      element('h2', { id: 'away-title' }, 'While you were away'),
      element('p', { class: 'modal-lead' }, report.capped ? `The shop kept working for ${time}, the longest it runs alone.` : `The shop kept working for ${time}.`),
      element(
        'dl',
        { class: 'away-rows' },
        row('Orders delivered', String(report.orders)),
        report.late > 0 ? row('Delivered late', String(report.late), 'bad') : null,
        row('Cash', `${report.cashChange >= 0 ? '+' : ''}${money(report.cashChange)}`, report.cashChange >= 0 ? 'good' : 'bad'),
        row('Reputation', `${report.reputationChange >= 0 ? '+' : ''}${report.reputationChange}`, report.reputationChange >= 0 ? 'good' : 'bad'),
        report.levelAfter > report.levelBefore ? row('Level reached', String(report.levelAfter), 'good') : null,
      ),
      carryOn,
    );
    if (!this.awayDialog.open) this.awayDialog.showModal();
    carryOn.focus();
  }

  toast(title: string, detail: string, kind: 'paid' | 'late' | 'level' | 'bought' | 'refused' | 'info'): void {
    const node = element('div', { class: `toast ${kind}` }, element('b', {}, title), element('span', {}, detail));
    this.toasts.append(node);
    setTimeout(() => node.classList.add('leaving'), 3800);
    setTimeout(() => node.remove(), 4300);
    while (this.toasts.children.length > 4) this.toasts.firstElementChild!.remove();
  }
}
