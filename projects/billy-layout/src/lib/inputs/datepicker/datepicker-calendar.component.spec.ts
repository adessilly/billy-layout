import { ComponentFixture, TestBed } from '@angular/core/testing';
import { DatepickerCalendarComponent } from './datepicker-calendar.component';

describe('DatepickerCalendarComponent', () => {

  let fixture: ComponentFixture<DatepickerCalendarComponent>;
  let calendar: DatepickerCalendarComponent;
  let picked: Date[];

  const days = (): HTMLButtonElement[] =>
    Array.from((fixture.nativeElement as HTMLElement).querySelectorAll<HTMLButtonElement>('.dpc-day:not(.dpc-day--out)'));
  const day = (n: number): HTMLButtonElement => days().find(b => b.textContent!.trim() === '' + n)!;
  const navButtons = (): HTMLButtonElement[] => Array.from((fixture.nativeElement as HTMLElement).querySelectorAll<HTMLButtonElement>('.dpc-nav'));
  const todayButton = (): HTMLButtonElement => fixture.nativeElement.querySelector('.dpc-today-btn');
  const focusTarget = (): HTMLButtonElement => fixture.nativeElement.querySelector('.dpc-day[tabindex="0"]');

  const render = (inputs: Record<string, unknown>): void => {
    for (const [name, value] of Object.entries(inputs)) {
      fixture.componentRef.setInput(name, value);
    }
    fixture.detectChanges();
  };

  beforeEach(async () => {
    await TestBed.configureTestingModule({ imports: [DatepickerCalendarComponent] }).compileComponents();
    fixture = TestBed.createComponent(DatepickerCalendarComponent);
    calendar = fixture.componentInstance;
    picked = [];
    calendar.datePicked.subscribe(d => picked.push(d));
  });

  it('without bounds, nothing is disabled (behavior unchanged)', () => {
    render({ selected: new Date(2026, 6, 15) });

    expect(days().some(b => b.hasAttribute('aria-disabled'))).toBe(false);
    expect(navButtons().every(b => !b.disabled)).toBe(true);
    expect(todayButton().disabled).toBe(false);

    day(3).click();
    expect(picked).toEqual([new Date(2026, 6, 3)]);
  });

  it('days outside [min, max] are aria-disabled and cannot be picked', () => {
    render({ selected: new Date(2026, 6, 15), min: '2026-07-10', max: new Date(2026, 6, 20) });

    expect(day(9).getAttribute('aria-disabled')).toBe('true');
    expect(day(9).classList.contains('dpc-day--disabled')).toBe(true);
    expect(day(10).hasAttribute('aria-disabled')).toBe(false);
    expect(day(20).hasAttribute('aria-disabled')).toBe(false);
    expect(day(21).getAttribute('aria-disabled')).toBe('true');

    day(9).click();
    day(21).click();
    expect(picked).toEqual([]);
    day(10).click();
    expect(picked).toEqual([new Date(2026, 6, 10)]);
  });

  it('month navigation stops at the bounds', () => {
    render({ selected: new Date(2026, 6, 15), min: '2026-07-10', max: '2026-07-20' });
    const [prev, next] = navButtons();
    expect(prev.disabled).toBe(true);
    expect(next.disabled).toBe(true);

    calendar.goPrev();
    calendar.goNext();
    fixture.detectChanges();
    expect(calendar.viewMonth()).toEqual({ year: 2026, month: 6 });
  });

  it('a bound inside the previous month keeps it reachable', () => {
    render({ selected: new Date(2026, 6, 15), min: '2026-06-30' });
    expect(navButtons()[0].disabled).toBe(false);
  });

  it('"Today" is disabled when today is outside the bounds', () => {
    render({ min: '2000-01-01', max: '2000-12-31' });
    expect(todayButton().disabled).toBe(true);
    calendar.pickToday();
    expect(picked).toEqual([]);
  });

  it('without a selection, opens on the month of the nearest bound, focused on the first pickable day', () => {
    render({ min: '2000-03-05', max: '2000-12-31' });
    expect(calendar.viewMonth()).toEqual({ year: 2000, month: 11 });

    render({ min: '2999-03-05', max: null });
    expect(calendar.viewMonth()).toEqual({ year: 2999, month: 2 });
    expect(focusTarget().textContent!.trim()).toBe('5');
  });

  it('keyboard navigation never leaves [min, max]', () => {
    render({ selected: new Date(2026, 6, 10), min: '2026-07-10', max: '2026-07-20' });
    const grid: HTMLElement = fixture.nativeElement.querySelector('tbody');

    grid.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowLeft', bubbles: true }));
    fixture.detectChanges();
    expect(focusTarget().textContent!.trim()).toBe('10');

    grid.dispatchEvent(new KeyboardEvent('keydown', { key: 'PageDown', bubbles: true }));
    fixture.detectChanges();
    expect(calendar.viewMonth()).toEqual({ year: 2026, month: 6 });
    expect(focusTarget().textContent!.trim()).toBe('20');
  });

  it('months view: months without any pickable day are disabled', () => {
    render({ selected: new Date(2026, 6, 15), min: '2026-03-31', max: '2026-09-01' });
    calendar.toggleView();
    fixture.detectChanges();

    const months: HTMLButtonElement[] = Array.from((fixture.nativeElement as HTMLElement).querySelectorAll<HTMLButtonElement>('.dpc-month'));
    const disabled = months.map(m => m.getAttribute('aria-disabled') === 'true');
    expect(disabled).toEqual([true, true, false, false, false, false, false, false, false, true, true, true]);

    calendar.pickMonth(0);
    expect(calendar.viewMonth()).toEqual({ year: 2026, month: 6 });
    // year navigation is blocked on both sides too
    expect(navButtons().every(b => b.disabled)).toBe(true);
  });

});
