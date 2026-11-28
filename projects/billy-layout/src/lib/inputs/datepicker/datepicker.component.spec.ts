import { Component, signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { FormControl, ReactiveFormsModule } from '@angular/forms';
import { DatepickerComponent } from './datepicker.component';

@Component({
  imports: [ReactiveFormsModule, DatepickerComponent],
  template: `<billy-datepicker [formControl]="ctrl" [min]="min()" [max]="max()" [invalid]="invalid()" />`,
})
class HostComponent {
  readonly ctrl = new FormControl<string | null>('2026-07-15');
  readonly min = signal<string | Date | null>(null);
  readonly max = signal<string | Date | null>(null);
  readonly invalid = signal(false);
}

describe('DatepickerComponent', () => {

  let fixture: ComponentFixture<HostComponent>;
  let host: HostComponent;

  const field = (): HTMLInputElement => fixture.nativeElement.querySelector('.dp-input');
  const wrapper = (): HTMLElement => fixture.nativeElement.querySelector('.dp');
  const picker = (): DatepickerComponent =>
    fixture.debugElement.children[0].componentInstance as DatepickerComponent;

  const type = (text: string): void => {
    field().value = text;
    field().dispatchEvent(new Event('input'));
    fixture.detectChanges();
  };

  beforeEach(async () => {
    // jsdom has no matchMedia: the picker asks it whether to open as a bottom sheet.
    window.matchMedia ??= ((query: string) => ({ matches: false, media: query }) as MediaQueryList);

    await TestBed.configureTestingModule({ imports: [HostComponent] }).compileComponents();
    fixture = TestBed.createComponent(HostComponent);
    host = fixture.componentInstance;
  });

  describe('without bounds (behavior unchanged)', () => {

    it('reports no error and emits no extra valueChanges while binding', () => {
      const emitted: unknown[] = [];
      host.ctrl.valueChanges.subscribe(v => emitted.push(v));
      fixture.detectChanges();

      expect(host.ctrl.errors).toBeNull();
      expect(emitted).toEqual([]);
      expect(field().value).toBe('15/07/2026');
      expect(field().hasAttribute('aria-invalid')).toBe(false);
    });

    it('typed entries keep their model: valid → yyyy-MM-dd, invalid → null', () => {
      fixture.detectChanges();
      type('03/02/2027');
      expect(host.ctrl.value).toBe('2027-02-03');
      type('31/02/2027');
      expect(host.ctrl.value).toBeNull();
      expect(host.ctrl.errors).toBeNull();
    });

    it('the invalid input still drives the error state', () => {
      host.invalid.set(true);
      fixture.detectChanges();
      expect(wrapper().classList.contains('dp--invalid')).toBe(true);
      expect(field().getAttribute('aria-invalid')).toBe('true');
    });
  });

  describe('[min] / [max]', () => {

    it('flags a model before min with billyDatepickerMin, and shows the error', () => {
      host.min.set('2026-08-01');
      fixture.detectChanges();

      expect(host.ctrl.errors).toEqual({ billyDatepickerMin: { min: '2026-08-01', actual: '2026-07-15' } });
      expect(wrapper().classList.contains('dp--invalid')).toBe(true);
      expect(field().getAttribute('aria-invalid')).toBe('true');
      // the value is kept, not cleared
      expect(host.ctrl.value).toBe('2026-07-15');
      expect(field().value).toBe('15/07/2026');
    });

    it('flags a model after max with billyDatepickerMax', () => {
      host.max.set(new Date(2026, 6, 1));
      fixture.detectChanges();
      expect(host.ctrl.errors).toEqual({ billyDatepickerMax: { max: '2026-07-01', actual: '2026-07-15' } });
    });

    it('both bounds are inclusive', () => {
      host.min.set('2026-07-15');
      host.max.set('2026-07-15');
      fixture.detectChanges();
      expect(host.ctrl.errors).toBeNull();
    });

    it('re-validates when a bound changes after the first binding', () => {
      host.min.set('2026-07-01');
      fixture.detectChanges();
      expect(host.ctrl.valid).toBe(true);

      host.min.set('2026-07-20');
      fixture.detectChanges();
      expect(host.ctrl.hasError('billyDatepickerMin')).toBe(true);

      host.min.set(null);
      fixture.detectChanges();
      expect(host.ctrl.valid).toBe(true);
    });

    it('a typed date outside the bounds reaches the model and is flagged', () => {
      host.max.set('2026-12-31');
      fixture.detectChanges();
      type('05/01/2027');

      expect(host.ctrl.value).toBe('2027-01-05');
      expect(host.ctrl.hasError('billyDatepickerMax')).toBe(true);
      expect(picker().outOfRange()).toBe(true);
    });

    it('an empty model is valid (left to Validators.required)', () => {
      host.min.set('2026-08-01');
      host.ctrl.setValue(null);
      fixture.detectChanges();
      expect(host.ctrl.errors).toBeNull();
    });

    it('forwards the bounds to the calendar', () => {
      host.min.set('2026-07-10');
      host.max.set('2026-07-20');
      fixture.detectChanges();
      picker().open();
      fixture.detectChanges();

      const day = (n: number) => Array.from((fixture.nativeElement as HTMLElement).querySelectorAll<HTMLButtonElement>('.dpc-day:not(.dpc-day--out)'))
        .find(b => b.textContent!.trim() === '' + n)!;
      expect(day(9).getAttribute('aria-disabled')).toBe('true');
      expect(day(10).hasAttribute('aria-disabled')).toBe(false);
      expect(day(21).getAttribute('aria-disabled')).toBe('true');
    });
  });

  it('Escape in the field closes the calendar without reaching an enclosing dialog', () => {
    fixture.detectChanges();
    picker().open();
    fixture.detectChanges();

    const outer = vi.fn();
    document.addEventListener('keydown', outer);
    field().dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
    document.removeEventListener('keydown', outer);

    expect(picker().isOpen()).toBe(false);
    expect(outer).not.toHaveBeenCalled();
  });

});
