// The "Settings" button and its panel: sound switches and volume, the tour, a new shop.
// Words from e2e/game/plan.md, section 6.
import type { SoundSettings } from '../sound/sound-settings.ts';
import { element, svg } from './dom.ts';
import { icons } from './icons.ts';

export interface SettingsHooks {
  soundSettings(): SoundSettings;
  changeSound(changes: Partial<SoundSettings>): void;
  /** Title of the music that plays, or null while the music is off. */
  musicPlaying(): string | null;
  showTour(): void;
  restart(): void;
  /** The panel opened: the shop steps aside. */
  opened(): void;
}

export class SettingsPanel {
  readonly button = element('button', { type: 'button', class: 'icon-button', 'aria-label': 'Settings', title: 'Settings', 'aria-expanded': 'false', 'aria-controls': 'settings-panel' });
  readonly root = element('section', { class: 'settings', id: 'settings-panel', role: 'dialog', 'aria-labelledby': 'settings-title', hidden: true });
  private hooks: SettingsHooks;
  private switches: Record<'sound' | 'effects' | 'music', HTMLButtonElement>;
  private volume = element('input', { type: 'range', id: 'settings-volume', min: 0, max: 100, step: 5, 'aria-label': 'Volume' });
  private volumeValue = element('output', { class: 'settings-value', for: 'settings-volume' });
  private playing = element('p', { class: 'settings-note', 'aria-live': 'polite' });
  private confirmNewShop = element('dialog', { class: 'modal-card', 'aria-labelledby': 'new-shop-title' });

  constructor(hooks: SettingsHooks) {
    this.hooks = hooks;
    this.button.append(svg(icons.settings));
    this.button.addEventListener('click', () => this.toggle());

    const makeSwitch = (key: 'sound' | 'effects' | 'music', label: string) => {
      const node = element('button', { type: 'button', role: 'switch', class: 'switch', 'aria-checked': 'false' }, element('span', { class: 'switch-label' }, label), element('span', { class: 'switch-track', 'aria-hidden': 'true' }));
      node.addEventListener('click', () => hooks.changeSound({ [key]: !hooks.soundSettings()[key] }));
      return node;
    };
    this.switches = { sound: makeSwitch('sound', 'Sound'), effects: makeSwitch('effects', 'Sound effects'), music: makeSwitch('music', 'Music') };
    this.volume.addEventListener('input', () => hooks.changeSound({ volume: Number(this.volume.value) }));

    const closeButton = element('button', { type: 'button', class: 'icon-button', 'aria-label': 'Close the settings' });
    closeButton.append(svg(icons.close));
    closeButton.addEventListener('click', () => this.toggle(false));
    const showTour = element('button', { type: 'button', class: 'quiet-button' }, svg(icons.help), 'Show the tour');
    showTour.addEventListener('click', () => {
      this.toggle(false);
      hooks.showTour();
    });
    const restart = element('button', { type: 'button', class: 'quiet-button' }, svg(icons.restart), 'Start a new shop');
    restart.addEventListener('click', () => this.confirmNewShop.showModal());
    // Asked in the page, with each button saying what it does; the safe one has the focus.
    const keep = element('button', { type: 'button', class: 'quiet-button', autofocus: true }, 'Keep this shop');
    const startNew = element('button', { type: 'button', class: 'primary danger' }, 'Start a new shop');
    keep.addEventListener('click', () => this.confirmNewShop.close());
    startNew.addEventListener('click', () => {
      this.confirmNewShop.close();
      this.toggle(false);
      hooks.restart();
    });
    this.confirmNewShop.append(
      element('h2', { id: 'new-shop-title' }, 'Start a new shop?'),
      element('p', { class: 'modal-lead' }, 'This shop, its machines and its cash are lost. Your sound choices are kept.'),
      element('div', { class: 'modal-buttons' }, keep, startNew),
    );
    document.body.append(this.confirmNewShop);

    const key = (keys: string, does: string) => element('div', { class: 'key-row' }, element('dt', {}, keys), element('dd', {}, does));
    // Closed until asked for: most players never need it, and it would double the panel's height.
    const keys = element(
      'details',
      { class: 'settings-keys' },
      element('summary', {}, 'Keys'),
      element(
        'dl',
        {},
        key('Space', 'Pause, and start again'),
        key('M', 'All sound off, and on'),
        key('Esc', 'Close the bench, the shop or a panel'),
        key('1 2 3 4', 'On the bench: the drills'),
        key('P S T Y', 'Pocket, slot, isogrid up and down'),
        key('E', 'Erase'),
        key('D', 'Move a cut'),
        key('X V', 'Mirror left to right, top to bottom'),
        key('R', 'Repeat around the centre'),
        key('G', 'Guide lines on and off (hold Alt to aim without them)'),
        key('Ctrl+Z', 'Undo; with Shift, redo'),
        key('Arrows', 'Aim on the part (Shift: 5 mm); Enter cuts'),
      ),
    );
    this.root.append(
      element('header', {}, element('h2', { id: 'settings-title' }, 'Settings'), closeButton),
      this.switches.sound,
      element('div', { class: 'settings-group' }, this.switches.effects, this.switches.music, element('div', { class: 'settings-volume' }, element('label', { for: 'settings-volume' }, 'Volume'), this.volume, this.volumeValue)),
      this.playing,
      element('p', { class: 'settings-note' }, 'Press M to turn all sound off or on'),
      keys,
      element('div', { class: 'settings-actions' }, showTour, restart),
      // The GPL asks that whoever is sent the program is told where its source is.
      element(
        'p',
        { class: 'settings-note settings-source' },
        'Kerf is free software under the GPL, version 3 or later, built on Sculta. ',
        element('a', { href: 'https://github.com/SpliceReborn/kerf', target: '_blank', rel: 'noopener' }, 'Source code'),
      ),
    );
    this.root.addEventListener('keydown', (event) => {
      if (event.key !== 'Escape') return;
      event.stopPropagation();
      this.toggle(false);
      this.button.focus();
    });
    // A click anywhere else closes it, as menus do.
    document.addEventListener('pointerdown', (event) => {
      if (this.root.hidden || !(event.target instanceof Node) || this.confirmNewShop.open) return;
      if (!this.root.contains(event.target) && !this.button.contains(event.target)) this.toggle(false);
    });
    this.refresh();
  }

  isOpen(): boolean {
    return !this.root.hidden;
  }

  toggle(open = this.root.hidden): void {
    if (open === !this.root.hidden) return;
    this.root.hidden = !open;
    this.button.setAttribute('aria-expanded', String(open));
    if (!open) return;
    this.refresh();
    this.hooks.opened();
    this.switches.sound.focus();
  }

  /** Shows the current choices: call when they change from outside (the M key). */
  refresh(): void {
    const settings = this.hooks.soundSettings();
    for (const key of ['sound', 'effects', 'music'] as const) this.switches[key].setAttribute('aria-checked', String(settings[key]));
    // With "Sound" off the rest keep their values, greyed out.
    this.switches.effects.disabled = this.switches.music.disabled = this.volume.disabled = !settings.sound;
    if (document.activeElement !== this.volume) this.volume.value = String(settings.volume);
    this.volumeValue.textContent = String(settings.volume);
    const playing = this.hooks.musicPlaying();
    this.playing.textContent = !settings.sound ? 'All sound is off' : playing ? `Playing: ${playing}` : 'Music is off';
  }
}
