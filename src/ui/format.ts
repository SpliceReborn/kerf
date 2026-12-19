export function money(amount: number, cents = false): string {
  const sign = amount < 0 ? '−' : '';
  const value = Math.abs(amount);
  return `${sign}$${value.toLocaleString('en-GB', { minimumFractionDigits: cents ? 2 : 0, maximumFractionDigits: cents ? 2 : 0 })}`;
}

/** One decimal place, dropped when it is zero: 68 g, 68.5 g. */
function short(value: number): string {
  const rounded = Math.round(value * 10) / 10;
  return Number.isInteger(rounded) ? String(rounded) : rounded.toFixed(1);
}

export function grams(value: number, exact = false): string {
  return `${exact ? value.toFixed(1) : short(value)} g`;
}

export function millimetres(value: number, exact = false): string {
  return `${exact ? value.toFixed(1) : short(value)} mm`;
}

export function duration(seconds: number): string {
  const total = Math.max(0, Math.round(seconds));
  const minutes = Math.floor(total / 60);
  const rest = total % 60;
  return minutes > 0 ? `${minutes}:${String(rest).padStart(2, '0')}` : `${rest} s`;
}

export function plural(count: number, word: string): string {
  return `${count} ${word}${count === 1 ? '' : 's'}`;
}
