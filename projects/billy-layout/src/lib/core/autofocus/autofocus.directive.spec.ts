import { Component, signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { DatepickerComponent } from '../../inputs/datepicker/datepicker.component';
import { TimepickerComponent } from '../../inputs/timepicker/timepicker.component';
import { AutofocusDirective } from './autofocus.directive';

type Shown = 'input' | 'datepicker' | 'timepicker' | 'container' | null;

@Component({
  imports: [AutofocusDirective, DatepickerComponent, TimepickerComponent],
  template: `
    @switch (shown()) {
      @case ('input') { <input class="native" billyAutofocus /> }
      @case ('datepicker') { <billy-datepicker billyAutofocus /> }
      @case ('timepicker') { <billy-timepicker billyAutofocus /> }
      @case ('container') {
        <div class="container" tabindex="-1" billyAutofocus><input class="inner" /></div>
      }
    }
  `,
})
class HostComponent {
  readonly shown = signal<Shown>(null);
}

describe('AutofocusDirective', () => {

  let fixture: ComponentFixture<HostComponent>;

  const show = (what: Shown): void => {
    fixture.componentInstance.shown.set(what);
    fixture.detectChanges();
  };
  const active = (): Element | null => document.activeElement;

  beforeEach(async () => {
    await TestBed.configureTestingModule({ imports: [HostComponent] }).compileComponents();
    fixture = TestBed.createComponent(HostComponent);
    fixture.detectChanges();
  });

  it('focuses a natively focusable host', () => {
    show('input');
    expect(active()).toBe(fixture.nativeElement.querySelector('.native'));
  });

  it('focuses the text field of a billy-datepicker host', () => {
    show('datepicker');
    expect(active()).toBe(fixture.nativeElement.querySelector('.dp-input'));
  });

  it('focuses the text field of a billy-timepicker host, not its tabindex="-1" button', () => {
    show('timepicker');
    expect(active()).toBe(fixture.nativeElement.querySelector('.tp-input'));
  });

  it('a host with its own tabindex keeps the focus (behavior unchanged)', () => {
    show('container');
    expect(active()).toBe(fixture.nativeElement.querySelector('.container'));
  });

});
