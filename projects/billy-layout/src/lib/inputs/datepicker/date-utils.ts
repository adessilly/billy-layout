// Internal helpers shared by billy-datepicker and billy-datepicker-calendar.
// Not part of the public API: every date here is a local date at midnight.

/** A bound or model value accepted from the outside: 'yyyy-MM-dd' (possibly followed by a time) or a Date. */
export type DateInput = string | Date | null | undefined;

/** Builds a local date, rejecting overflows (31/02…). */
export function buildDate(year: number, month: number, day: number): Date | null {
  const date = new Date(year, month - 1, day);
  const valid = date.getFullYear() === year && date.getMonth() === month - 1 && date.getDate() === day;
  return valid ? date : null;
}

/** 'yyyy-MM-dd' (possibly followed by a time, e.g. full ISO) or a Date → local date at midnight; null otherwise. */
export function parseDateInput(v: unknown): Date | null {
  if (v instanceof Date) {
    return isNaN(v.getTime()) ? null : new Date(v.getFullYear(), v.getMonth(), v.getDate());
  }
  if (typeof v === 'string') {
    const match = v.match(/^(\d{4})-(\d{2})-(\d{2})/);
    if (match) { return buildDate(+match[1], +match[2], +match[3]); }
  }
  return null;
}

export function toIsoDate(date: Date): string {
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}

export function pad(n: number): string {
  return ('' + n).padStart(2, '0');
}

export function isSameDay(a: Date | null, b: Date | null): boolean {
  if (a === null || b === null) { return a === b; }
  return a.getFullYear() === b.getFullYear() && a.getMonth() === b.getMonth() && a.getDate() === b.getDate();
}

/** True when the day is before `min` or after `max` (both inclusive, either may be null). */
export function isOutOfRange(date: Date, min: Date | null, max: Date | null): boolean {
  return (min !== null && date < min) || (max !== null && date > max);
}

/** The closest day to `date` inside [min, max]. */
export function clampDate(date: Date, min: Date | null, max: Date | null): Date {
  if (min !== null && date < min) { return min; }
  if (max !== null && date > max) { return max; }
  return date;
}
