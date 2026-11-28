import { Component, DestroyRef, ElementRef, OnChanges, SimpleChanges, computed, forwardRef, inject, input, signal, viewChild } from '@angular/core';
import { AbstractControl, ControlValueAccessor, NG_VALIDATORS, NG_VALUE_ACCESSOR, ValidationErrors, Validator } from '@angular/forms';
import { BillyI18nService } from '../../core/i18n/billy-i18n';
import { DatepickerCalendarComponent } from './datepicker-calendar.component';
import { DateInput, buildDate, isOutOfRange, isSameDay, pad, parseDateInput, toIsoDate } from './date-utils';

/** Payload of the `billyDatepickerMin` / `billyDatepickerMax` validation errors ('yyyy-MM-dd'). */
export interface BillyDateRangeError {
  /** The bound that is not respected. */
  min?: string;
  max?: string;
  /** The model value. */
  actual: string;
}

interface PanelPosition {
  top: number;
  bottom: number;
  left: number;
  openUp: boolean;
}

/**
 * Standalone date field (no bootstrap, no application dependency):
 * - ControlValueAccessor → [ngModel] / formControlName; the model is a
 *   'yyyy-MM-dd' string (or null when empty/invalid), like the legacy
 *   app-input-datepicker based on bsDatepicker.
 * - manual dd/mm/yyyy input + calendar (billy-datepicker-calendar).
 * - optional [min]/[max] bounds: days outside are not pickable in the calendar,
 *   and a value outside (typed or written) is kept, shown in error and reported
 *   as `billyDatepickerMin` / `billyDatepickerMax` (NG_VALIDATORS).
 * - desktop: popover anchored in position: fixed (escapes overflow parents);
 *   mobile ≤640px: full-width bottom sheet with a dimmed backdrop.
 */
@Component({
  selector: 'billy-datepicker',
  imports: [DatepickerCalendarComponent],
  providers: [{
    provide: NG_VALUE_ACCESSOR,
    useExisting: forwardRef(() => DatepickerComponent),
    multi: true
  }, {
    provide: NG_VALIDATORS,
    useExisting: forwardRef(() => DatepickerComponent),
    multi: true
  }],
  templateUrl: './datepicker.component.html',
  styleUrls: ['./datepicker.component.scss']
})
export class DatepickerComponent implements ControlValueAccessor, Validator, OnChanges {

  protected readonly i18n = inject(BillyI18nService);

  readonly invalid = input(false);
  readonly placeholder = input('dd/mm/yyyy');
  readonly ariaLabel = input<string>();
  readonly locale = input<string>();
  /** First allowed day (inclusive): 'yyyy-MM-dd' or Date. Null (default): no lower bound. */
  readonly min = input<DateInput>(null);
  /** Last allowed day (inclusive): 'yyyy-MM-dd' or Date. Null (default): no upper bound. */
  readonly max = input<DateInput>(null);

  /** The input always wins; otherwise the dictionary of the active locale. */
  protected readonly ariaLabelText = computed(() => this.ariaLabel() ?? this.i18n.strings().datepicker.ariaLabel);
  protected readonly localeText = computed(() => this.locale() ?? this.i18n.strings().datepicker.dateLocale);

  /** Selected date (internal model, at local midnight). */
  readonly value = signal<Date | null>(null);
  /** Text shown in the field (may be a partial entry). */
  readonly text = signal('');
  readonly isOpen = signal(false);
  readonly isMobile = signal(false);
  readonly panelPos = signal<PanelPosition>({ top: 0, bottom: 0, left: 0, openUp: false });
  private readonly disabledFromForm = signal(false);
  readonly isDisabled = computed(() => this.disabledFromForm());

  protected readonly minDate = computed(() => parseDateInput(this.min()), { equal: isSameDay });
  protected readonly maxDate = computed(() => parseDateInput(this.max()), { equal: isSameDay });
  /** The current value is outside [min, max]. */
  readonly outOfRange = computed(() => {
    const value = this.value();
    return value !== null && isOutOfRange(value, this.minDate(), this.maxDate());
  });
  /** Error state shown by the field: driven by the parent, or a value outside the bounds. */
  protected readonly showInvalid = computed(() => this.invalid() || this.outOfRange());

  private onChangeCallback: (v: string | null) => void = () => {};
  private onTouchedCallback: () => void = () => {};
  private onValidatorChange: () => void = () => {};

  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);
  private readonly fieldEl = viewChild.required<ElementRef<HTMLInputElement>>('field');
  private readonly panelEl = viewChild<ElementRef<HTMLElement>>('panel');

  constructor() {
    inject(DestroyRef).onDestroy(() => this.removeGlobalListeners());
  }

  // ── Manual entry ────────────────────────────────────────────────────────────

  onInput(raw: string): void {
    this.text.set(raw);
    const parsed = this.parseText(raw);
    this.value.set(parsed);
    this.onChangeCallback(parsed ? this.toIso(parsed) : null);
  }

  onBlur(): void {
    const value = this.value();
    if (value) { this.text.set(this.formatDate(value)); }
    this.onTouchedCallback();
  }

  onFieldKeydown(event: KeyboardEvent): void {
    if (event.key === 'ArrowDown' && !this.isOpen()) {
      event.preventDefault();
      this.open();
    } else if (event.key === 'Escape' && this.isOpen()) {
      event.preventDefault();
      // closes the calendar only, not an enclosing dialog
      event.stopPropagation();
      this.close();
    }
  }

  // ── Opening / closing the calendar ──────────────────────────────────────────

  toggle(): void {
    this.isOpen() ? this.close(true) : this.open();
  }

  open(): void {
    if (this.isDisabled() || this.isOpen()) { return; }
    this.isMobile.set(window.matchMedia('(max-width: 640px)').matches);
    if (!this.isMobile()) {
      this.updatePanelPosition();
      window.addEventListener('scroll', this.onViewportChange, true);
      window.addEventListener('resize', this.onViewportChange);
    }
    this.isOpen.set(true);
    document.addEventListener('click', this.onDocumentClick);
  }

  close(focusField = false): void {
    if (!this.isOpen()) { return; }
    this.isOpen.set(false);
    this.removeGlobalListeners();
    this.onTouchedCallback();
    if (focusField) { this.fieldEl().nativeElement.focus(); }
  }

  onDatePicked(date: Date): void {
    this.value.set(date);
    this.text.set(this.formatDate(date));
    this.onChangeCallback(this.toIso(date));
    this.close(true);
  }

  onPanelKeydown(event: KeyboardEvent): void {
    if (event.key === 'Escape') {
      event.preventDefault();
      event.stopPropagation();
      this.close(true);
    } else if (event.key === 'Tab') {
      if (this.isMobile()) {
        this.trapFocus(event);
      } else {
        // desktop popover: Tab returns focus to the field and closes
        event.preventDefault();
        this.close(true);
      }
    }
  }

  private readonly onDocumentClick = (event: MouseEvent) => {
    if (!this.host.nativeElement.contains(event.target as Node)) {
      this.close();
    }
  };

  private removeGlobalListeners(): void {
    document.removeEventListener('click', this.onDocumentClick);
    window.removeEventListener('scroll', this.onViewportChange, true);
    window.removeEventListener('resize', this.onViewportChange);
  }

  // ── Popover positioning (desktop) ───────────────────────────────────────────

  /** The panel is position: fixed — we follow the field on scroll/resize. */
  private readonly onViewportChange = () => this.updatePanelPosition();

  private updatePanelPosition(): void {
    const rect = this.host.nativeElement.getBoundingClientRect();
    const panelWidth = 300;
    const panelMaxHeight = 380;
    const spaceBelow = window.innerHeight - rect.bottom;
    const openUp = spaceBelow < panelMaxHeight && rect.top > spaceBelow;
    const left = Math.max(8, Math.min(rect.left, window.innerWidth - panelWidth - 8));
    this.panelPos.set({
      top: rect.bottom + 6,
      bottom: window.innerHeight - rect.top + 6,
      left,
      openUp
    });
  }

  // ── Mobile sheet: focus trap ────────────────────────────────────────────────

  private trapFocus(event: KeyboardEvent): void {
    const panel = this.panelEl()?.nativeElement;
    if (!panel) { return; }
    const focusables = Array.from(
      panel.querySelectorAll<HTMLElement>('button:not([disabled]):not([tabindex="-1"])')
    );
    if (!focusables.length) { return; }
    const first = focusables[0];
    const last = focusables[focusables.length - 1];
    if (event.shiftKey && document.activeElement === first) {
      event.preventDefault();
      last.focus();
    } else if (!event.shiftKey && document.activeElement === last) {
      event.preventDefault();
      first.focus();
    }
  }

  // ── Text ↔ date conversion ──────────────────────────────────────────────────

  /** Accepts dd/mm/yyyy (separators / - .), a 2-digit year meaning 20xx. */
  private parseText(raw: string): Date | null {
    const match = raw.trim().match(/^(\d{1,2})[\/\-.](\d{1,2})[\/\-.](\d{2}|\d{4})$/);
    if (!match) { return null; }
    const year = match[3].length === 2 ? 2000 + +match[3] : +match[3];
    return this.buildDate(year, +match[2], +match[1]);
  }

  private buildDate(year: number, month: number, day: number): Date | null {
    return buildDate(year, month, day);
  }

  private formatDate(date: Date): string {
    return `${pad(date.getDate())}/${pad(date.getMonth() + 1)}/${date.getFullYear()}`;
  }

  private toIso(date: Date): string {
    return toIsoDate(date);
  }

  // ── ControlValueAccessor ────────────────────────────────────────────────────

  writeValue(v: string | Date | null): void {
    const parsed = this.parseModel(v);
    this.value.set(parsed);
    this.text.set(parsed ? this.formatDate(parsed) : '');
  }

  /** The parent provides 'yyyy-MM-dd' (possibly followed by a time) or a Date. */
  private parseModel(v: string | Date | null): Date | null {
    return parseDateInput(v);
  }

  registerOnChange(fn: any): void {
    this.onChangeCallback = fn;
  }

  registerOnTouched(fn: any): void {
    this.onTouchedCallback = fn;
  }

  setDisabledState(isDisabled: boolean): void {
    this.disabledFromForm.set(isDisabled);
    if (isDisabled) { this.close(); }
  }

  // ── Validator ([min] / [max]) ───────────────────────────────────────────────

  /**
   * `billyDatepickerMin` / `billyDatepickerMax` when the model is outside the
   * bounds; null otherwise — always null without [min]/[max]. An empty or
   * unparsable model is left to `Validators.required`.
   */
  validate(control: AbstractControl): ValidationErrors | null {
    const date = parseDateInput(control.value);
    if (date === null) { return null; }
    const min = this.minDate();
    if (min !== null && date < min) {
      return { billyDatepickerMin: { min: toIsoDate(min), actual: toIsoDate(date) } satisfies BillyDateRangeError };
    }
    const max = this.maxDate();
    if (max !== null && date > max) {
      return { billyDatepickerMax: { max: toIsoDate(max), actual: toIsoDate(date) } satisfies BillyDateRangeError };
    }
    return null;
  }

  registerOnValidatorChange(fn: () => void): void {
    this.onValidatorChange = fn;
  }

  /** Re-validates when a bound changes after the first binding (same timing as Angular's own min/max validators). */
  ngOnChanges(changes: SimpleChanges): void {
    if (['min', 'max'].some(key => changes[key] && !changes[key].firstChange)) {
      this.onValidatorChange();
    }
  }

}
