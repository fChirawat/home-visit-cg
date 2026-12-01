import { zonedParts } from './thai';

/** ISO instant for a wall-clock time in a time zone (no external deps). */
export function zonedToIso(y: number, m: number, d: number, hh: number, mm: number, tz = process.env['APP' + '_TZ'] || 'Asia/Bangkok') {
  const guess = Date.UTC(y, m, d, hh, mm);
  const p = zonedParts(new Date(guess), tz);
  const asUtc = Date.UTC(p.y, p.m, p.d, p.hh, p.mm);
  const offset = asUtc - guess;
  return new Date(guess - offset).toISOString();
}
