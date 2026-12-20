// Line icons, 24 px, drawn in the current text colour.
const wrap = (body: string) =>
  `<svg viewBox="0 0 24 24" width="24" height="24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${body}</svg>`;

export function drillIcon(diameter: number): string {
  const radius = Math.min(9, 2.5 + diameter / 3.2);
  return wrap(`<circle cx="12" cy="12" r="${radius}"/><path d="M12 1.5v3M12 19.5v3M1.5 12h3M19.5 12h3"/>`);
}

export const icons = {
  pocket: wrap('<rect x="4" y="6" width="16" height="12" rx="3"/>'),
  slot: wrap('<rect x="3" y="9" width="18" height="6" rx="3"/>'),
  triangleUp: wrap('<path d="M12 4.5 20.5 19h-17z"/>'),
  triangleDown: wrap('<path d="M12 19.5 3.5 5h17z"/>'),
  erase: wrap('<path d="M6 6l12 12M18 6 6 18"/>'),
  mirrorX: wrap('<path d="M12 3v18" stroke-dasharray="2 2.5"/><path d="M8.5 8 4.5 12l4 4M15.5 8l4 4-4 4"/>'),
  mirrorY: wrap('<path d="M3 12h18" stroke-dasharray="2 2.5"/><path d="M8 8.5l4-4 4 4M8 15.5l4 4 4-4"/>'),
  undo: wrap('<path d="M9 5 4 10l5 5"/><path d="M4 10h11a5 5 0 0 1 0 10h-3"/>'),
  redo: wrap('<path d="m15 5 5 5-5 5"/><path d="M20 10H9a5 5 0 0 0 0 10h3"/>'),
  target: wrap('<circle cx="12" cy="12" r="6.5"/><circle cx="12" cy="12" r="1.6"/><path d="M12 2.5v3M12 18.5v3M2.5 12h3M18.5 12h3"/>'),
  clear: wrap('<path d="M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13"/>'),
  drawing: wrap('<rect x="3" y="4" width="18" height="16" rx="1"/><path d="M3 15h18M14 15v5M7 8h6M7 11h4"/>'),
  close: wrap('<path d="M6 6l12 12M18 6 6 18"/>'),
  shop: wrap('<path d="M4 9h16l-1.5 11h-13z"/><path d="M8 9V7a4 4 0 0 1 8 0v2"/>'),
  pause: wrap('<path d="M9 6v12M15 6v12"/>'),
  play: wrap('<path d="M8 5v14l11-7z"/>'),
  fast: wrap('<path d="M4 6v12l8-6zM12 6v12l8-6z"/>'),
  fastest: wrap('<path d="M2 6v12l6-6zM9 6v12l6-6zM16 6v12l6-6z"/>'),
  lock: wrap('<rect x="5" y="11" width="14" height="10" rx="2"/><path d="M8 11V8a4 4 0 0 1 8 0v3"/>'),
  line: wrap('<path d="M2 16h20M4 16v4M20 16v4"/><rect x="7" y="6" width="10" height="7" rx="1"/><path d="M12 13v3"/>'),
  mill: wrap('<rect x="7" y="3" width="10" height="9" rx="1.5"/><path d="M12 12v5M10 20h4M12 17v3"/>'),
  speed: wrap('<path d="M4 18a8 8 0 1 1 16 0"/><path d="M12 18l5-6"/>'),
  star: wrap('<path d="m12 3 2.7 5.6 6.1.9-4.4 4.3 1 6.1L12 17l-5.4 2.9 1-6.1L3.2 9.5l6.1-.9z"/>'),
  clock: wrap('<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>'),
  move: wrap('<path d="M12 3v18M3 12h18M12 3 9.5 5.5M12 3l2.5 2.5M12 21l-2.5-2.5M12 21l2.5-2.5M3 12l2.5-2.5M3 12l2.5 2.5M21 12l-2.5-2.5M21 12l-2.5 2.5"/>'),
  guides: wrap('<path d="M12 2.5v19M2.5 12h19" stroke-dasharray="2.6 2.2"/><circle cx="12" cy="12" r="3.4"/>'),
  around: wrap('<circle cx="12" cy="12" r="1"/><circle cx="20" cy="12" r="1.7"/><circle cx="16" cy="18.9" r="1.7"/><circle cx="8" cy="18.9" r="1.7"/><circle cx="4" cy="12" r="1.7"/><circle cx="8" cy="5.1" r="1.7"/><circle cx="16" cy="5.1" r="1.7"/>'),
  repeat: wrap('<path d="M4 11V9a3 3 0 0 1 3-3h12l-3-3M20 13v2a3 3 0 0 1-3 3H5l3 3"/>'),
  sales: wrap('<path d="M4 20V10l8-6 8 6v10z"/><path d="M9 20v-6h6v6"/>'),
  foreman: wrap('<circle cx="12" cy="8" r="4"/><path d="M4 21a8 8 0 0 1 16 0M8 6h8"/>'),
  belt: wrap('<rect x="2" y="9" width="20" height="6" rx="3"/><path d="M7 12h10M14 10l2 2-2 2"/>'),
  material: wrap('<path d="M12 3 21 8v8l-9 5-9-5V8z"/><path d="M3 8l9 5 9-5M12 13v8"/>'),
  help: wrap('<circle cx="12" cy="12" r="9"/><path d="M9.5 9.5a2.5 2.5 0 1 1 3.5 2.3c-.6.3-1 .8-1 1.5v.7M12 17h.01"/>'),
  restart: wrap('<path d="M4 12a8 8 0 1 0 3-6.2"/><path d="M4 4v5h5"/>'),
  settings: wrap('<circle cx="12" cy="12" r="2.6"/><circle cx="12" cy="12" r="6.6"/><path d="M12 2.6v2.8M12 18.6v2.8M2.6 12h2.8M18.6 12h2.8M5.35 5.35l1.98 1.98M16.67 16.67l1.98 1.98M5.35 18.65l1.98-1.98M16.67 7.33l1.98-1.98"/>'),
};

/** Icon for a shop upgrade, by the icon name in the catalogue. */
export function upgradeIcon(name: string): string {
  if (name === 'drill') return drillIcon(16);
  if (name === 'steel' || name === 'brass' || name === 'titanium') return icons.material;
  if (name === 'triangle') return icons.triangleUp;
  return (icons as Record<string, string>)[name] ?? icons.material;
}
