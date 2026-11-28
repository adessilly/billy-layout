import { Component, signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { FormControl, ReactiveFormsModule } from '@angular/forms';
import { TimepickerComponent } from './timepicker.component';

@Component({
  imports: [ReactiveFormsModule, TimepickerComponent],
  template: `
    <billy-timepicker [formControl]="ctrl" [step]="step()" [min]="min()" [max]="max()" [invalid]="invalid()" />
    <button type="button" class="outside">outside</button>
  `,
})
class HostComponent {
  readonly ctrl = new FormControl<string | null>(null);
  readonly step = signal(30);
  readonly min = signal<string | null>(null);
  readonly max = signal<string | null>(null);
  readonly invalid = signal(false);
}

describe('TimepickerComponent', () => {

  let fixture: ComponentFixture<HostComponent>;
  let host: HostComponent;

  const field = (): HTMLInputElement => fixture.nativeElement.querySelector('.tp-input');
  const toggle = (): HTMLButtonElement => fixture.nativeElement.querySelector('.tp-toggle');
  const options = (): HTMLElement[] => Array.from((fixture.nativeElement as HTMLElement).querySelectorAll<HTMLElement>('[role="option"]'));
  const labels = (): string[] => options().map(o => o.textContent!.trim());
  const picker = (): TimepickerComponent =>
    fixture.debugElement.children[0].componentInstance as TimepickerComponent;

  const key = (name: string): KeyboardEvent => {
    const event = new KeyboardEvent('keydown', { key: name, bubbles: true, cancelable: true });
    field().dispatchEvent(event);
    fixture.detectChanges();
    return event;
  };

  const type = (text: string): void => {
    field().value = text;
    field().dispatchEvent(new Event('input'));
    fixture.detectChanges();
  };

  beforeEach(async () => {
    await TestBed.configureTestingModule({ imports: [HostComponent] }).compileComponents();
    fixture = TestBed.createComponent(HostComponent);
    host = fixture.componentInstance;
    fixture.detectChanges();
  });

  describe('ControlValueAccessor', () => {

    it('writes HH:mm, HH:mm:ss, date-time and Date models as HH:mm', () => {
      for (const [model, shown] of [['14:30', '14:30'], ['08:05:30', '08:05'], ['2026-07-15T18:45:00', '18:45'], [null, '']] as const) {
        host.ctrl.setValue(model);
        fixture.detectChanges();
        expect(field().value).toBe(shown);
      }
      host.ctrl.setValue(new Date(2026, 6, 15, 7, 0) as unknown as string);
      fixture.detectChanges();
      expect(field().value).toBe('07:00');
    });

    it('typing propagates a normalized HH:mm, or null while the entry is not a time', () => {
      type('9h15');
      expect(host.ctrl.value).toBe('09:15');
      type('25');
      expect(host.ctrl.value).toBeNull();
      type('1430');
      expect(host.ctrl.value).toBe('14:30');
    });

    it('blur reformats a valid entry and marks the control touched', () => {
      type('930');
      field().dispatchEvent(new FocusEvent('blur'));
      fixture.detectChanges();
      expect(field().value).toBe('09:30');
      expect(host.ctrl.touched).toBe(true);
    });

    it('a disabled control disables the field and the button, and closes the list', () => {
      picker().open();
      host.ctrl.disable();
      fixture.detectChanges();
      expect(field().disabled).toBe(true);
      expect(toggle().disabled).toBe(true);
      expect(picker().isOpen()).toBe(false);
    });
  });

  describe('list of proposed times', () => {

    it('ArrowDown opens the list: every step minutes, combobox wired', () => {
      expect(field().getAttribute('role')).toBe('combobox');
      expect(field().getAttribute('aria-expanded')).toBe('false');
      expect(field().hasAttribute('aria-controls')).toBe(false);

      key('ArrowDown');
      expect(picker().isOpen()).toBe(true);
      expect(options().length).toBe(48);
      expect(labels().slice(0, 3)).toEqual(['00:00', '00:30', '01:00']);

      const listbox: HTMLElement = fixture.nativeElement.querySelector('[role="listbox"]');
      expect(field().getAttribute('aria-expanded')).toBe('true');
      expect(field().getAttribute('aria-controls')).toBe(listbox.id);
      expect(listbox.getAttribute('aria-label')).toBe('Choose a time');
      const active = field().getAttribute('aria-activedescendant')!;
      expect(fixture.nativeElement.querySelector(`[id="${active}"]`)?.classList).toContain('tp-option--active');
    });

    it('opens on the current value; arrows move, Enter picks without submitting', () => {
      host.ctrl.setValue('10:00');
      fixture.detectChanges();
      key('ArrowDown');
      expect(options()[picker().activeIndex()].textContent!.trim()).toBe('10:00');
      expect(options().find(o => o.getAttribute('aria-selected') === 'true')!.textContent!.trim()).toBe('10:00');

      key('ArrowDown');
      key('ArrowDown');
      key('ArrowUp');
      const enter = key('Enter');

      expect(enter.defaultPrevented).toBe(true);
      expect(host.ctrl.value).toBe('10:30');
      expect(field().value).toBe('10:30');
      expect(picker().isOpen()).toBe(false);
    });

    it('a value between two slots opens on the next slot', () => {
      host.ctrl.setValue('10:10');
      fixture.detectChanges();
      key('ArrowDown');
      expect(options()[picker().activeIndex()].textContent!.trim()).toBe('10:30');
    });

    it('PageDown / PageUp jump by one hour', () => {
      host.ctrl.setValue('10:00');
      fixture.detectChanges();
      key('ArrowDown');
      key('PageDown');
      expect(options()[picker().activeIndex()].textContent!.trim()).toBe('11:00');
      key('PageUp');
      key('PageUp');
      expect(options()[picker().activeIndex()].textContent!.trim()).toBe('09:00');
    });

    it('Enter while closed is left to the form (submit)', () => {
      expect(key('Enter').defaultPrevented).toBe(false);
    });

    it('Escape closes the list without reaching an enclosing dialog', () => {
      key('ArrowDown');
      const outer = vi.fn();
      document.addEventListener('keydown', outer);
      key('Escape');
      document.removeEventListener('keydown', outer);

      expect(picker().isOpen()).toBe(false);
      expect(outer).not.toHaveBeenCalled();
      expect(host.ctrl.value).toBeNull();
    });

    it('clicking an option picks it; clicking outside closes', () => {
      toggle().click();
      fixture.detectChanges();
      options().find(o => o.textContent!.trim() === '13:30')!.click();
      fixture.detectChanges();
      expect(host.ctrl.value).toBe('13:30');
      expect(picker().isOpen()).toBe(false);

      toggle().click();
      fixture.detectChanges();
      (fixture.nativeElement.querySelector('.outside') as HTMLElement).click();
      fixture.detectChanges();
      expect(picker().isOpen()).toBe(false);
    });

    it('a mouse click on the button moves the focus to the field', () => {
      toggle().click();
      fixture.detectChanges();
      expect(document.activeElement).toBe(field());
    });

    it('typing while open moves the active option to the typed time', () => {
      key('ArrowDown');
      type('17:20');
      expect(options()[picker().activeIndex()].textContent!.trim()).toBe('17:30');
    });

    it('the step input sets the gap between the proposed times', () => {
      host.step.set(15);
      fixture.detectChanges();
      key('ArrowDown');
      expect(options().length).toBe(96);
    });
  });

  describe('[min] / [max]', () => {

    it('only proposes times inside the bounds', () => {
      host.min.set('08:00');
      host.max.set('10:00');
      fixture.detectChanges();
      key('ArrowDown');
      expect(labels()).toEqual(['08:00', '08:30', '09:00', '09:30', '10:00']);
    });

    it('a value outside is kept, flagged as billyTimepickerMin / billyTimepickerMax and shown in error', () => {
      host.min.set('08:00');
      host.max.set('18:00');
      fixture.detectChanges();

      type('07:45');
      expect(host.ctrl.value).toBe('07:45');
      expect(host.ctrl.errors).toEqual({ billyTimepickerMin: { min: '08:00', actual: '07:45' } });
      expect(field().getAttribute('aria-invalid')).toBe('true');
      expect(fixture.nativeElement.querySelector('.tp').classList).toContain('tp--invalid');

      type('18:01');
      expect(host.ctrl.errors).toEqual({ billyTimepickerMax: { max: '18:00', actual: '18:01' } });

      type('18:00');
      expect(host.ctrl.errors).toBeNull();
      expect(field().hasAttribute('aria-invalid')).toBe(false);
    });

    it('re-validates when a bound changes after the first binding', () => {
      host.ctrl.setValue('09:00');
      fixture.detectChanges();
      expect(host.ctrl.valid).toBe(true);

      host.min.set('10:00');
      fixture.detectChanges();
      expect(host.ctrl.hasError('billyTimepickerMin')).toBe(true);
    });

    it('without bounds, no validation error', () => {
      type('23:59');
      expect(host.ctrl.errors).toBeNull();
    });

    it('does not open when the bounds leave no proposed time', () => {
      host.min.set('10:10');
      host.max.set('10:20');
      fixture.detectChanges();
      key('ArrowDown');
      expect(picker().isOpen()).toBe(false);
    });
  });

});
