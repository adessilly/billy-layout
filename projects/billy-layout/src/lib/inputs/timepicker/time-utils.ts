// Internal helpers of billy-timepicker. Not part of the public API.
// A time is handled as a number of minutes since midnight (0 → 1439).

const LAST_MINUTE = 23 * 60 + 59;
/** Default gap between two proposed times, in minutes. */
export const DEFAULT_TIME_STEP = 15;

function toMinutes(hours: number, minutes: number): number | null {
  return hours >= 0 && hours <= 23 && minutes >= 0 && minutes <= 59 ? hours * 60 + minutes : null;
}

/** Minutes since midnight → 'HH:mm'. */
export function formatTime(minutes: number): string {
  const h = Math.floor(minutes / 60);
  const m = minutes % 60;
  return `${('' + h).padStart(2, '0')}:${('' + m).padStart(2, '0')}`;
}

/**
 * Model value → minutes since midnight, or null:
 * - 'HH:mm' or 'HH:mm:ss(.sss)' (the format of a native `<input type="time">`),
 * - a date-time string 'yyyy-MM-ddTHH:mm…' (the time part is read as is),
 * - a Date (its local hours and minutes).
 * Seconds are dropped.
 */
export function parseTimeModel(v: unknown): number | null {
  if (v instanceof Date) {
    return isNaN(v.getTime()) ? null : v.getHours() * 60 + v.getMinutes();
  }
  if (typeof v !== 'string') { return null; }
  const time = v.trim().match(/^(\d{1,2}):(\d{2})(?::\d{2}(?:\.\d+)?)?$/)
    ?? v.trim().match(/^\d{4}-\d{2}-\d{2}[T ](\d{2}):(\d{2})/);
  return time ? toMinutes(+time[1], +time[2]) : null;
}

/**
 * Typed text → minutes since midnight, or null. Accepts, spaces ignored:
 * '14:30', '14.30', '14h30', '14h', '9' (09:00), '14' (14:00), '930' (09:30), '1430' (14:30).
 */
export function parseTimeText(raw: string): number | null {
  const text = raw.trim().toLowerCase().replace(/\s+/g, '');
  let match = text.match(/^(\d{1,2})(?:[:.](\d{2})|h(\d{2})?)$/);
  if (match) { return toMinutes(+match[1], +(match[2] ?? match[3] ?? 0)); }
  match = text.match(/^(\d{1,2})$/);
  if (match) { return toMinutes(+match[1], 0); }
  match = text.match(/^(\d{1,2})(\d{2})$/);
  if (match) { return toMinutes(+match[1], +match[2]); }
  return null;
}

/** A usable step: a whole number of minutes between 1 and 720, else the default. */
export function sanitizeStep(step: number): number {
  return Number.isInteger(step) && step >= 1 && step <= 720 ? step : DEFAULT_TIME_STEP;
}

/**
 * The proposed times: multiples of `step` counted from midnight, kept inside
 * [min, max] (inclusive, each optional).
 */
export function timeSlots(step: number, min: number | null, max: number | null): number[] {
  const gap = sanitizeStep(step);
  const from = min ?? 0;
  const to = max ?? LAST_MINUTE;
  const slots: number[] = [];
  for (let t = Math.ceil(from / gap) * gap; t <= to && t <= LAST_MINUTE; t += gap) {
    slots.push(t);
  }
  return slots;
}

/** Index of the first slot at or after `minutes` (the last slot when every slot is earlier); -1 when empty. */
export function nearestSlotIndex(slots: readonly number[], minutes: number): number {
  if (!slots.length) { return -1; }
  const index = slots.findIndex(slot => slot >= minutes);
  return index === -1 ? slots.length - 1 : index;
}
