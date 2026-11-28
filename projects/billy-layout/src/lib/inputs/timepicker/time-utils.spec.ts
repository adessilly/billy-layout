import { formatTime, nearestSlotIndex, parseTimeModel, parseTimeText, sanitizeStep, timeSlots } from './time-utils';

describe('time-utils', () => {

  it('formatTime pads to HH:mm', () => {
    expect(formatTime(0)).toBe('00:00');
    expect(formatTime(9 * 60 + 5)).toBe('09:05');
    expect(formatTime(23 * 60 + 59)).toBe('23:59');
  });

  describe('parseTimeModel', () => {
    it('reads HH:mm and the native HH:mm:ss(.sss) format', () => {
      expect(parseTimeModel('14:30')).toBe(870);
      expect(parseTimeModel('9:05')).toBe(545);
      expect(parseTimeModel('14:30:59')).toBe(870);
      expect(parseTimeModel('14:30:59.123')).toBe(870);
    });

    it('reads the time part of a date-time string, and the local time of a Date', () => {
      expect(parseTimeModel('2026-07-15T08:45:00')).toBe(525);
      expect(parseTimeModel('2026-07-15 08:45')).toBe(525);
      expect(parseTimeModel(new Date(2026, 6, 15, 18, 20))).toBe(1100);
    });

    it('rejects anything else', () => {
      for (const value of [null, undefined, '', '24:00', '12:60', 'noon', 1430, new Date(NaN)]) {
        expect(parseTimeModel(value)).toBeNull();
      }
    });
  });

  describe('parseTimeText', () => {
    it.each([
      ['14:30', 870], ['14.30', 870], ['14h30', 870], ['14H30', 870], [' 14 h 30 ', 870],
      ['14h', 840], ['9', 540], ['09', 540], ['14', 840], ['930', 570], ['1430', 870], ['0:00', 0],
    ])('%s → %i minutes', (text, minutes) => {
      expect(parseTimeText(text)).toBe(minutes);
    });

    it.each(['', '24', '2400', '12:6', '12:', '12:345', '25h', 'abc', '14:30:00'])('rejects "%s"', text => {
      expect(parseTimeText(text)).toBeNull();
    });
  });

  it('sanitizeStep falls back to 15 for unusable steps', () => {
    expect(sanitizeStep(30)).toBe(30);
    expect(sanitizeStep(0)).toBe(15);
    expect(sanitizeStep(-5)).toBe(15);
    expect(sanitizeStep(7.5)).toBe(15);
    expect(sanitizeStep(NaN)).toBe(15);
    expect(sanitizeStep(1000)).toBe(15);
  });

  describe('timeSlots', () => {
    it('covers the whole day every step minutes', () => {
      const slots = timeSlots(30, null, null);
      expect(slots.length).toBe(48);
      expect(slots[0]).toBe(0);
      expect(slots.at(-1)).toBe(23 * 60 + 30);
    });

    it('stays inside [min, max], aligned on multiples of the step from midnight', () => {
      expect(timeSlots(15, 8 * 60 + 10, 9 * 60).map(formatTime)).toEqual(['08:15', '08:30', '08:45', '09:00']);
      expect(timeSlots(60, 22 * 60, null).map(formatTime)).toEqual(['22:00', '23:00']);
      expect(timeSlots(15, 10 * 60, 9 * 60)).toEqual([]);
    });
  });

  it('nearestSlotIndex picks the first slot at or after the time', () => {
    const slots = [480, 510, 540];
    expect(nearestSlotIndex(slots, 480)).toBe(0);
    expect(nearestSlotIndex(slots, 500)).toBe(1);
    expect(nearestSlotIndex(slots, 600)).toBe(2);
    expect(nearestSlotIndex([], 600)).toBe(-1);
  });

});
