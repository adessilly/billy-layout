import { Component, ElementRef, afterRenderEffect, computed, inject, input, output, signal } from '@angular/core';
import { BillyI18nService } from '../../core/i18n/billy-i18n';
import { DateInput, clampDate, isOutOfRange, isSameDay, parseDateInput } from './date-utils';

interface CalendarDay {
  date: Date;
  inMonth: boolean;
  isToday: boolean;
  isSelected: boolean;
  /** Outside [min, max]: shown, focusable by the keyboard, but not pickable. */
  isDisabled: boolean;
  ariaLabel: string;
}

/**
 * Standalone calendar grid (no application dependency): days view and
 * months view, full keyboard navigation (ARIA grid pattern, roving tabindex),
 * labels generated via Intl from the [locale] input. Optional [min]/[max]
 * bounds disable the days (and months) outside the range.
 * Themed via --billy-* CSS tokens with fallback values — usable outside the app.
 */
@Component({
  selector: 'billy-datepicker-calendar',
  templateUrl: './datepicker-calendar.component.html',
  styleUrls: ['./datepicker-calendar.component.scss']
})
export class DatepickerCalendarComponent {

  protected readonly i18n = inject(BillyI18nService);

  readonly selected = input<Date | null>(null);
  readonly locale = input<string>();
  /** First pickable day (inclusive), 'yyyy-MM-dd' or Date. Null: no lower bound. */
  readonly min = input<DateInput>(null);
  /** Last pickable day (inclusive), 'yyyy-MM-dd' or Date. Null: no upper bound. */
  readonly max = input<DateInput>(null);

  /** The input always wins; otherwise the dictionary of the active locale. */
  protected readonly localeText = computed(() => this.locale() ?? this.i18n.strings().datepicker.dateLocale);
  /** Focuses the active day on first render (calendar opened as a popup). */
  readonly autofocusDay = input(false);

  readonly datePicked = output<Date>();

  readonly view = signal<'days' | 'months'>('days');
  /** Month shown when the user has navigated; otherwise derived from selected/today. */
  private readonly navMonth = signal<{ year: number, month: number } | null>(null);
  /** Day targeted by keyboard navigation (roving tabindex). */
  private readonly focusOverride = signal<Date | null>(null);
  private readonly monthFocus = signal<number | null>(null);

  /** Incremented on each focus request; consumed after render (zoneless: no reliable setTimeout). */
  private readonly focusRequest = signal(0);

  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);
  private readonly today = this.stripTime(new Date());

  protected readonly minDate = computed(() => parseDateInput(this.min()), { equal: isSameDay });
  protected readonly maxDate = computed(() => parseDateInput(this.max()), { equal: isSameDay });

  /** False when today is outside [min, max]: the "Today" shortcut is disabled. */
  readonly todayAllowed = computed(() => !this.isDisabledDay(this.today));

  constructor() {
    afterRenderEffect(() => {
      if (this.focusRequest() === 0 && !this.autofocusDay()) { return; }
      this.host.nativeElement.querySelector<HTMLElement>('[tabindex="0"]')?.focus();
    });
  }

  readonly viewMonth = computed(() => {
    const nav = this.navMonth();
    if (nav) { return nav; }
    const base = this.selected() ?? clampDate(this.today, this.minDate(), this.maxDate());
    return { year: base.getFullYear(), month: base.getMonth() };
  });

  /** Header title: "July 2026" in days view, "2026" in months view. */
  readonly title = computed(() => {
    const { year, month } = this.viewMonth();
    if (this.view() === 'months') { return '' + year; }
    const label = new Intl.DateTimeFormat(this.localeText(), { month: 'long', year: 'numeric' })
      .format(new Date(year, month, 1));
    return label.charAt(0).toUpperCase() + label.slice(1);
  });

  /** Week starting on Monday (January 5, 2026 is a Monday). */
  readonly weekdays = computed(() => {
    const short = new Intl.DateTimeFormat(this.localeText(), { weekday: 'short' });
    const long = new Intl.DateTimeFormat(this.localeText(), { weekday: 'long' });
    return Array.from({ length: 7 }, (_, i) => {
      const day = new Date(2026, 0, 5 + i);
      return { short: short.format(day).replace('.', '').slice(0, 2), long: long.format(day) };
    });
  });

  readonly monthNames = computed(() => {
    const format = new Intl.DateTimeFormat(this.localeText(), { month: 'short' });
    return Array.from({ length: 12 }, (_, m) => format.format(new Date(2026, m, 1)).replace('.', ''));
  });

  /**
   * Day carrying tabindex 0: keyboard navigation, else selection, else today
   * (when pickable), else the first pickable day of the month, else the 1st.
   */
  readonly focusDate = computed(() => {
    const { year, month } = this.viewMonth();
    const inView = (d: Date | null) => d !== null && d.getFullYear() === year && d.getMonth() === month;
    const override = this.focusOverride();
    if (inView(override)) { return override!; }
    const selected = this.selected();
    if (inView(selected)) { return selected!; }
    if (inView(this.today) && this.todayAllowed()) { return this.today; }
    const firstPickable = clampDate(new Date(year, month, 1), this.minDate(), this.maxDate());
    if (inView(firstPickable)) { return firstPickable; }
    return new Date(year, month, 1);
  });

  /** Previous month (days view) / year (months view) still holds a pickable day. */
  readonly canGoPrev = computed(() => {
    const min = this.minDate();
    if (min === null) { return true; }
    const { year, month } = this.viewMonth();
    const lastDayBefore = this.view() === 'days' ? new Date(year, month, 0) : new Date(year, 0, 0);
    return lastDayBefore >= min;
  });

  /** Next month (days view) / year (months view) still holds a pickable day. */
  readonly canGoNext = computed(() => {
    const max = this.maxDate();
    if (max === null) { return true; }
    const { year, month } = this.viewMonth();
    const firstDayAfter = this.view() === 'days' ? new Date(year, month + 1, 1) : new Date(year + 1, 0, 1);
    return firstDayAfter <= max;
  });

  /** Months of the displayed year without any pickable day (months view). */
  readonly disabledMonths = computed(() => {
    const { year } = this.viewMonth();
    const min = this.minDate();
    const max = this.maxDate();
    return Array.from({ length: 12 }, (_, m) =>
      (min !== null && new Date(year, m + 1, 0) < min) || (max !== null && new Date(year, m, 1) > max));
  });

  readonly monthTabIndex = computed(() => this.monthFocus() ?? this.viewMonth().month);

  readonly weeks = computed<CalendarDay[][]>(() => {
    const { year, month } = this.viewMonth();
    const ariaFormat = new Intl.DateTimeFormat(this.localeText(), { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });
    const selected = this.selected();
    const firstOffset = (new Date(year, month, 1).getDay() + 6) % 7;
    const weeks: CalendarDay[][] = [];
    for (let w = 0; w < 6; w++) {
      const week: CalendarDay[] = [];
      for (let d = 0; d < 7; d++) {
        const date = new Date(year, month, 1 - firstOffset + w * 7 + d);
        week.push({
          date,
          inMonth: date.getMonth() === month,
          isToday: this.isSameDay(date, this.today),
          isSelected: selected !== null && this.isSameDay(date, selected),
          isDisabled: this.isDisabledDay(date),
          ariaLabel: ariaFormat.format(date)
        });
      }
      weeks.push(week);
    }
    return weeks;
  });

  isFocusTarget(date: Date): boolean {
    return this.isSameDay(date, this.focusDate());
  }

  /** Focuses the active element of the current view (also called by the parent on opening). */
  focusActiveDay(): void {
    this.focusRequest.update(n => n + 1);
  }

  // ── Navigation ──────────────────────────────────────────────────────────────

  goPrev(): void {
    if (!this.canGoPrev()) { return; }
    this.view() === 'days' ? this.shiftMonth(-1) : this.shiftYear(-1);
  }

  goNext(): void {
    if (!this.canGoNext()) { return; }
    this.view() === 'days' ? this.shiftMonth(1) : this.shiftYear(1);
  }

  toggleView(): void {
    this.monthFocus.set(null);
    this.view.set(this.view() === 'days' ? 'months' : 'days');
  }

  showDays(): void {
    this.view.set('days');
    this.focusActiveDay();
  }

  pickMonth(month: number): void {
    if (this.disabledMonths()[month]) { return; }
    this.navMonth.set({ year: this.viewMonth().year, month });
    this.showDays();
  }

  private shiftMonth(delta: number): void {
    const { year, month } = this.viewMonth();
    const target = new Date(year, month + delta, 1);
    this.navMonth.set({ year: target.getFullYear(), month: target.getMonth() });
  }

  private shiftYear(delta: number): void {
    const { year, month } = this.viewMonth();
    this.navMonth.set({ year: year + delta, month });
  }

  // ── Selection ───────────────────────────────────────────────────────────────

  /** Emits `datePicked`, unless the day is outside [min, max]. */
  pickDay(date: Date): void {
    const day = this.stripTime(date);
    if (this.isDisabledDay(day)) { return; }
    this.datePicked.emit(day);
  }

  pickToday(): void {
    if (!this.todayAllowed()) { return; }
    this.datePicked.emit(this.today);
  }

  /** True when the day is outside [min, max]. */
  isDisabledDay(date: Date): boolean {
    return isOutOfRange(this.stripTime(date), this.minDate(), this.maxDate());
  }

  // ── Keyboard ────────────────────────────────────────────────────────────────

  onGridKeydown(event: KeyboardEvent): void {
    const current = this.focusDate();
    let target: Date;
    switch (event.key) {
      case 'ArrowLeft': target = this.addDays(current, -1); break;
      case 'ArrowRight': target = this.addDays(current, 1); break;
      case 'ArrowUp': target = this.addDays(current, -7); break;
      case 'ArrowDown': target = this.addDays(current, 7); break;
      case 'Home': target = this.addDays(current, -((current.getDay() + 6) % 7)); break;
      case 'End': target = this.addDays(current, 6 - ((current.getDay() + 6) % 7)); break;
      case 'PageUp': target = this.addMonths(current, event.shiftKey ? -12 : -1); break;
      case 'PageDown': target = this.addMonths(current, event.shiftKey ? 12 : 1); break;
      default: return;
    }
    event.preventDefault();
    // The keyboard never leaves [min, max]: past a bound, the bound itself.
    target = clampDate(target, this.minDate(), this.maxDate());
    this.navMonth.set({ year: target.getFullYear(), month: target.getMonth() });
    this.focusOverride.set(target);
    this.focusActiveDay();
  }

  /** In months view, Escape goes back to the days instead of closing the datepicker (captured at the root). */
  onCalendarKeydown(event: KeyboardEvent): void {
    if (event.key === 'Escape' && this.view() === 'months') {
      event.preventDefault();
      event.stopPropagation();
      this.showDays();
    }
  }

  onMonthsKeydown(event: KeyboardEvent): void {
    const deltas: Record<string, number> = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -3, ArrowDown: 3 };
    const delta = deltas[event.key];
    if (delta === undefined) { return; }
    event.preventDefault();
    this.monthFocus.set(Math.min(11, Math.max(0, this.monthTabIndex() + delta)));
    this.focusActiveDay();
  }

  // ── Dates ───────────────────────────────────────────────────────────────────

  private isSameDay(a: Date, b: Date): boolean {
    return isSameDay(a, b);
  }

  private stripTime(date: Date): Date {
    return new Date(date.getFullYear(), date.getMonth(), date.getDate());
  }

  private addDays(date: Date, delta: number): Date {
    return new Date(date.getFullYear(), date.getMonth(), date.getDate() + delta);
  }

  private addMonths(date: Date, delta: number): Date {
    const lastDay = new Date(date.getFullYear(), date.getMonth() + delta + 1, 0).getDate();
    return new Date(date.getFullYear(), date.getMonth() + delta, Math.min(date.getDate(), lastDay));
  }

}
