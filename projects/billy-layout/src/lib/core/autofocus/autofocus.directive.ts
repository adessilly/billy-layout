import { Directive, AfterViewInit, ElementRef } from '@angular/core';

/** What can take the focus inside a composite field (datepicker, timepicker, dropdown…). */
const FOCUSABLE_SELECTOR = [
  'input:not([type="hidden"]):not([disabled])',
  'select:not([disabled])',
  'textarea:not([disabled])',
  'button:not([disabled])',
  'a[href]',
  '[tabindex]',
].map(selector => `${selector}:not([tabindex="-1"])`).join(', ');

/**
 * Gives the focus to its host as soon as the view is initialized. When the host
 * cannot take the focus itself — a component such as `<billy-datepicker>`, no
 * native focusability and no `tabindex` — its first focusable descendant gets
 * it instead.
 */
@Directive({ selector: '[billyAutofocus]' })
export class AutofocusDirective implements AfterViewInit {

  constructor(private el: ElementRef) {}

  ngAfterViewInit() {
    const host = this.el.nativeElement as HTMLElement;
    // A host focusable on its own (tabindex="-1" included) keeps the focus, as before.
    const focusable = host.tabIndex >= 0 || host.hasAttribute('tabindex');
    const target = focusable ? host : host.querySelector<HTMLElement>(FOCUSABLE_SELECTOR);
    (target ?? host).focus();
  }

}
