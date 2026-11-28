import {
  Component, DestroyRef, ElementRef, OnChanges, SimpleChanges, afterRenderEffect, computed, forwardRef, inject, input,
  numberAttribute, signal, untracked, viewChild,
} from '@angular/core';
import { AbstractControl, ControlValueAccessor, NG_VALIDATORS, NG_VALUE_ACCESSOR, ValidationErrors, Validator } from '@angular/forms';
import { BillyI18nService } from '../../core/i18n/billy-i18n';
import { DEFAULT_TIME_STEP, formatTime, nearestSlotIndex, parseTimeModel, parseTimeText, sanitizeStep, timeSlots } from './time-utils';

/** Payload of the `billyTimepickerMin` / `billyTimepickerMax` validation errors ('HH:mm'). */
export interface BillyTimeRangeError {
  /** The bound that is not respected. */
  min?: string;
  max?: string;
  /** The model value. */
  actual: string;
}

interface TimeOption {
  minutes: number;
  label: string;
  id: string;
}

interface PanelPosition {
  top: number;
  bottom: number;
  left: number;
  width: number;
  openUp: boolean;
}

let nextUniqueId = 0;

/**
 * Standalone time field, the counterpart of billy-datepicker:
 * - ControlValueAccessor → [ngModel] / formControlName; the model is a 24-hour
 *   'HH:mm' string (or null when empty/invalid) — the value format of a native
 *   `<input type="time">`, so replacing one keeps the form model unchanged.
 * - free entry ('14:30', '14h30', '1430'…) + a list of proposed times every
 *   [step] minutes (editable combobox, ARIA 1.2 pattern: the focus stays in the
 *   field, the active option is exposed with aria-activedescendant).
 * - optional [min]/[max] bounds: the list only proposes times inside, and a
 *   value outside is kept, shown in error and reported as `billyTimepickerMin` /
 *   `billyTimepickerMax` (NG_VALIDATORS).
 * - popover anchored in position: fixed (escapes overflow parents), flipping
 *   upward when there is not enough room below.
 */
@Component({
  selector: 'billy-timepicker',
  providers: [{
    provide: NG_VALUE_ACCESSOR,
    useExisting: forwardRef(() => TimepickerComponent),
    multi: true
  }, {
    provide: NG_VALIDATORS,
    useExisting: forwardRef(() => TimepickerComponent),
    multi: true
  }],
  templateUrl: './timepicker.component.html',
  styleUrls: ['./timepicker.component.scss']
})
export class TimepickerComponent implements ControlValueAccessor, Validator, OnChanges {

  protected readonly i18n = inject(BillyI18nService);

  readonly invalid = input(false);
  readonly placeholder = input('hh:mm');
  readonly ariaLabel = input<string>();
  /** Gap between two proposed times, in minutes (1 → 720). Typed entries are not rounded to it. */
  readonly step = input(DEFAULT_TIME_STEP, { transform: numberAttribute });
  /** Earliest allowed time (inclusive), 'HH:mm'. Null (default): no lower bound. */
  readonly min = input<string | null>(null);
  /** Latest allowed time (inclusive), 'HH:mm'. Null (default): no upper bound. */
  readonly max = input<string | null>(null);

  /** The input always wins; otherwise the dictionary of the active locale. */
  protected readonly ariaLabelText = computed(() => this.ariaLabel() ?? this.i18n.strings().timepicker.ariaLabel);

  /** Selected time, in minutes since midnight. */
  readonly value = signal<number | null>(null);
  /** Text shown in the field (may be a partial entry). */
  readonly text = signal('');
  readonly isOpen = signal(false);
  /** Index of the highlighted option while the list is open. */
  readonly activeIndex = signal(-1);
  readonly panelPos = signal<PanelPosition>({ top: 0, bottom: 0, left: 0, width: 0, openUp: false });
  private readonly disabledFromForm = signal(false);
  readonly isDisabled = computed(() => this.disabledFromForm());

  private readonly minMinutes = computed(() => parseTimeModel(this.min()));
  private readonly maxMinutes = computed(() => parseTimeModel(this.max()));

  private readonly uid = `billy-timepicker-${nextUniqueId++}`;
  protected readonly listId = `${this.uid}-list`;

  /** The proposed times, inside [min, max]. */
  readonly options = computed<TimeOption[]>(() =>
    timeSlots(sanitizeStep(this.step()), this.minMinutes(), this.maxMinutes())
      .map((minutes, i) => ({ minutes, label: formatTime(minutes), id: `${this.uid}-opt-${i}` })));

  protected readonly activeId = computed(() =>
    this.isOpen() ? this.options()[this.activeIndex()]?.id ?? null : null);

  /** The current value is outside [min, max]. */
  readonly outOfRange = computed(() => this.rangeError(this.value()) !== null);
  /** Error state shown by the field: driven by the parent, or a value outside the bounds. */
  protected readonly showInvalid = computed(() => this.invalid() || this.outOfRange());

  private onChangeCallback: (v: string | null) => void = () => {};
  private onTouchedCallback: () => void = () => {};
  private onValidatorChange: () => void = () => {};

  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);
  private readonly fieldEl = viewChild.required<ElementRef<HTMLInputElement>>('field');
  private readonly listEl = viewChild<ElementRef<HTMLElement>>('list');

  /**
   * Incremented to bring the active option into view after render (zoneless: no
   * reliable setTimeout). Only this counter is tracked, so hovering an option
   * never scrolls the list.
   */
  private readonly scrollRequest = signal(0);
  private centerOnScroll = false;

  constructor() {
    inject(DestroyRef).onDestroy(() => this.removeGlobalListeners());

    afterRenderEffect(() => {
      if (this.scrollRequest() === 0) { return; }
      untracked(() => {
        const list = this.listEl()?.nativeElement;
        const id = this.activeId();
        const option = id ? list?.querySelector<HTMLElement>(`[id="${id}"]`) : null;
        if (list && option) { this.scrollIntoList(list, option, this.centerOnScroll); }
      });
    });
  }

  // ── Manual entry ────────────────────────────────────────────────────────────

  onInput(raw: string): void {
    this.text.set(raw);
    const parsed = parseTimeText(raw);
    this.value.set(parsed);
    this.onChangeCallback(parsed === null ? null : formatTime(parsed));
    if (this.isOpen() && parsed !== null) {
      this.activeIndex.set(nearestSlotIndex(this.options().map(o => o.minutes), parsed));
      this.requestScroll(true);
    }
  }

  onBlur(event: FocusEvent): void {
    const value = this.value();
    if (value !== null) { this.text.set(formatTime(value)); }
    if (!this.host.nativeElement.contains(event.relatedTarget as Node | null)) {
      this.close();
    }
    this.onTouchedCallback();
  }

  onFieldKeydown(event: KeyboardEvent): void {
    const open = this.isOpen();
    const pageSize = Math.max(1, Math.round(60 / sanitizeStep(this.step())));
    switch (event.key) {
      case 'ArrowDown':
      case 'ArrowUp':
        event.preventDefault();
        if (!open) { this.open(); } else { this.moveActive(event.key === 'ArrowDown' ? 1 : -1); }
        break;
      case 'PageDown':
      case 'PageUp':
        if (!open) { return; }
        event.preventDefault();
        this.moveActive(event.key === 'PageDown' ? pageSize : -pageSize);
        break;
      case 'Enter': {
        const option = this.options()[this.activeIndex()];
        if (!open || !option) { return; }
        event.preventDefault(); // picks the time instead of submitting the form
        this.pick(option.minutes);
        break;
      }
      case 'Escape':
        if (!open) { return; }
        event.preventDefault();
        event.stopPropagation(); // closes the list only, not an enclosing dialog
        this.close();
        break;
      case 'Tab':
        this.close();
        break;
    }
  }

  // ── Opening / closing the list ──────────────────────────────────────────────

  /** Toggle button: on a mouse click the focus moves to the field (keyboard ready); a tap leaves it, so no virtual keyboard pops up. */
  onToggleClick(event: MouseEvent): void {
    if (this.isOpen()) {
      this.close();
      return;
    }
    this.open();
    if ((event as PointerEvent).pointerType !== 'touch') {
      this.fieldEl().nativeElement.focus();
    }
  }

  toggle(): void {
    this.isOpen() ? this.close() : this.open();
  }

  open(): void {
    if (this.isDisabled() || this.isOpen() || !this.options().length) { return; }
    const slots = this.options().map(o => o.minutes);
    const now = new Date();
    this.activeIndex.set(nearestSlotIndex(slots, this.value() ?? now.getHours() * 60 + now.getMinutes()));
    this.updatePanelPosition();
    window.addEventListener('scroll', this.onViewportChange, true);
    window.addEventListener('resize', this.onViewportChange);
    document.addEventListener('click', this.onDocumentClick);
    this.isOpen.set(true);
    this.requestScroll(true);
  }

  close(): void {
    if (!this.isOpen()) { return; }
    this.isOpen.set(false);
    this.activeIndex.set(-1);
    this.removeGlobalListeners();
    this.onTouchedCallback();
  }

  /** Picks a time from the list: sets the value, propagates it and closes. */
  pick(minutes: number): void {
    this.value.set(minutes);
    this.text.set(formatTime(minutes));
    this.onChangeCallback(formatTime(minutes));
    this.close();
  }

  protected onOptionHover(index: number): void {
    this.activeIndex.set(index);
  }

  private moveActive(delta: number): void {
    const count = this.options().length;
    if (!count) { return; }
    const start = this.activeIndex() < 0 ? (delta > 0 ? -1 : count) : this.activeIndex();
    this.activeIndex.set(Math.max(0, Math.min(start + delta, count - 1)));
    this.requestScroll(false);
  }

  private requestScroll(center: boolean): void {
    this.centerOnScroll = center;
    this.scrollRequest.update(n => n + 1);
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

  /** Keeps the option visible by scrolling the list only (never the page). */
  private scrollIntoList(list: HTMLElement, option: HTMLElement, center: boolean): void {
    const top = option.offsetTop;
    const bottom = top + option.offsetHeight;
    if (center) {
      list.scrollTop = top - (list.clientHeight - option.offsetHeight) / 2;
    } else if (top < list.scrollTop) {
      list.scrollTop = top;
    } else if (bottom > list.scrollTop + list.clientHeight) {
      list.scrollTop = bottom - list.clientHeight;
    }
  }

  // ── Popover positioning ─────────────────────────────────────────────────────

  /** The panel is position: fixed — we follow the field on scroll/resize. */
  private readonly onViewportChange = () => this.updatePanelPosition();

  private updatePanelPosition(): void {
    const rect = this.host.nativeElement.getBoundingClientRect();
    const width = Math.max(rect.width, 128);
    const panelMaxHeight = 260;
    const spaceBelow = window.innerHeight - rect.bottom;
    const openUp = spaceBelow < panelMaxHeight && rect.top > spaceBelow;
    const left = Math.max(8, Math.min(rect.left, window.innerWidth - width - 8));
    this.panelPos.set({
      top: rect.bottom + 6,
      bottom: window.innerHeight - rect.top + 6,
      left,
      width,
      openUp
    });
  }

  // ── ControlValueAccessor ────────────────────────────────────────────────────

  /** Accepts 'HH:mm', 'HH:mm:ss', a 'yyyy-MM-ddTHH:mm…' date-time or a Date (local time). */
  writeValue(v: string | Date | null): void {
    const parsed = parseTimeModel(v);
    this.value.set(parsed);
    this.text.set(parsed === null ? '' : formatTime(parsed));
  }

  registerOnChange(fn: (v: string | null) => void): void {
    this.onChangeCallback = fn;
  }

  registerOnTouched(fn: () => void): void {
    this.onTouchedCallback = fn;
  }

  setDisabledState(isDisabled: boolean): void {
    this.disabledFromForm.set(isDisabled);
    if (isDisabled) { this.close(); }
  }

  // ── Validator ([min] / [max]) ───────────────────────────────────────────────

  /**
   * `billyTimepickerMin` / `billyTimepickerMax` when the model is outside the
   * bounds; null otherwise — always null without [min]/[max]. An empty or
   * unparsable model is left to `Validators.required`.
   */
  validate(control: AbstractControl): ValidationErrors | null {
    return this.rangeError(parseTimeModel(control.value));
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

  private rangeError(minutes: number | null): ValidationErrors | null {
    if (minutes === null) { return null; }
    const min = this.minMinutes();
    if (min !== null && minutes < min) {
      return { billyTimepickerMin: { min: formatTime(min), actual: formatTime(minutes) } satisfies BillyTimeRangeError };
    }
    const max = this.maxMinutes();
    if (max !== null && minutes > max) {
      return { billyTimepickerMax: { max: formatTime(max), actual: formatTime(minutes) } satisfies BillyTimeRangeError };
    }
    return null;
  }

}
