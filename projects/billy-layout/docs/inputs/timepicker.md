# billy-timepicker — TimepickerComponent

> Category `inputs` · source `projects/billy-layout/src/lib/inputs/timepicker/` · standalone component (ControlValueAccessor + Validator) · *since 2.2.0*

## Purpose

Self-contained time-of-day field, the counterpart of [`<billy-datepicker>`](datepicker.md) (same look, same tokens, same popover mechanics). It combines **free entry** (`14:30`, `14h30`, `1430`…) and a **list of proposed times** every `step` minutes, opened from the clock button or with `ArrowDown`.

Its model is a 24-hour **`'HH:mm'` string** — the value format of a native `<input type="time">` — so replacing a native time input keeps the form model and the backend contract unchanged.

## API

**Selector & import**

```ts
import { TimepickerComponent } from 'billy-layout';
```

```html
<billy-timepicker formControlName="startTime" />
```

**Inputs** (signals API — `input()`)

| Input | Type | Default | Description |
|---|---|---|---|
| `invalid` | `boolean` | `false` | Error state driven by the parent (red border + `aria-invalid`). |
| `placeholder` | `string` | `'hh:mm'` | Placeholder of the text field. |
| `ariaLabel` | `string` | i18n `timepicker.ariaLabel` (EN `'Time'`, FR `'Heure'`) | `aria-label` of the field (a wrapping `billy-input-line` names it with its visible label instead). |
| `step` | `number` | `15` | Gap between two proposed times, in minutes (whole number, 1 → 720; anything else falls back to 15). Accepts a static attribute (`step="30"`). Typed entries are **not** rounded to it. |
| `min` | `string \| null` | `null` | Earliest allowed time, inclusive, `'HH:mm'`. `null`: no lower bound. |
| `max` | `string \| null` | `null` | Latest allowed time, inclusive, `'HH:mm'`. `null`: no upper bound. |

The button and list `aria-label`s come from the dictionary (`timepicker.showTimes`, `timepicker.chooseTime`) — see [i18n](../core/i18n.md).

**Outputs** — no output of its own: the value flows through the CVA.

**Public methods**

| Method | Description |
|---|---|
| `open()` / `close()` / `toggle()` | Programmatic opening/closing of the list (`open()` does nothing when disabled or when `min`/`max` leave no proposed time). |
| `pick(minutes)` | Sets the value (minutes since midnight), propagates `'HH:mm'` to the form and closes. |

Read-only exposed signals: `value` (`number | null`, minutes since midnight), `text` (displayed entry), `isOpen`, `activeIndex`, `options` (the proposed times), `isDisabled`, `outOfRange`, `panelPos`.

## ControlValueAccessor

- **Model value type**: `string | null` in **`'HH:mm'`** format (24 h, zero-padded) — `null` when the field is empty or the entry is not a time.
- `writeValue()` accepts:
  - `'HH:mm'` or `'H:mm'`,
  - the native `'HH:mm:ss'` / `'HH:mm:ss.sss'` (seconds are dropped),
  - a date-time string `'yyyy-MM-ddTHH:mm…'` (the time part is read as written, no time-zone conversion),
  - a `Date` (its local hours and minutes).

  Whatever it receives, the model it emits is always `'HH:mm'`.
- **Manual entry** (spaces ignored, case-insensitive):

  | Typed | Model |
  |---|---|
  | `14:30`, `14.30`, `14h30` | `'14:30'` |
  | `14h`, `14` | `'14:00'` |
  | `9` | `'09:00'` |
  | `930` | `'09:30'` |
  | `1430` | `'14:30'` |
  | `25`, `12:6`, `noon` | `null` |

  Blurring the field reformats a valid entry to `HH:mm`; an invalid partial entry is left as typed (model `null`), like the datepicker.
- `setDisabledState()`: disables the field and the button, and closes the list.

## Time bounds (`min` / `max`)

```html
<billy-input-line label="Start">
  <billy-timepicker formControlName="start" min="08:00" max="18:00" step="30" />
</billy-input-line>
```

- The list only proposes times inside the bounds.
- **The value is never altered**: a time typed by hand, or written by the form, outside the range is kept in the model; the field shows its error state on its own and reports a validation error through `NG_VALIDATORS`:

  | Error key | Payload (`BillyTimeRangeError`) |
  |---|---|
  | `billyTimepickerMin` | `{ min: 'HH:mm', actual: 'HH:mm' }` |
  | `billyTimepickerMax` | `{ max: 'HH:mm', actual: 'HH:mm' }` |

  An empty or unparsable model is valid for these bounds (combine with `Validators.required`). Without `min`/`max`, the component never reports an error.
- Changing `min`/`max` after the first binding re-validates the control.
- Bounds are times of day only: a range crossing midnight (`22:00` → `02:00`) is not supported.

## The list of proposed times

- Times are the multiples of `step` **counted from midnight** that fall inside `[min, max]`: with `step = 15` and `min = '08:10'`, the list starts at `08:15`.
- On opening, the active option is the current value — or the next proposed time after it — and, without a value, the next proposed time after *now*. It is scrolled to the middle of the list.
- Typing while the list is open moves the active option to the typed time.

## Accessibility & keyboard

ARIA 1.2 **editable combobox with a listbox popup** (WAI-ARIA APG pattern): the focus always stays in the text field, the field carries `role="combobox"`, `aria-expanded`, `aria-controls` (while open) and `aria-activedescendant` (the active option); options are `role="option"` with `aria-selected` on the current value.

| Key (in the field) | Effect |
|---|---|
| `ArrowDown` / `ArrowUp` | Opens the list; when open, moves the active option. |
| `PageDown` / `PageUp` | When open, moves by one hour. |
| `Enter` | When open, picks the active option (the form is **not** submitted). When closed, left to the form. |
| `Escape` | Closes the list — propagation is stopped, so an enclosing `Dialog` stays open. |
| `Tab` | Closes the list without picking, focus moves on normally. |

- The clock button is a pointer affordance (`tabindex="-1"`, as in the APG example): keyboard users open the list from the field. A **mouse** click moves the focus to the field (keyboard ready); a **tap** leaves it where it is, so the virtual keyboard does not pop up on mobile.
- Inside a [`billy-input-line`](../forms/input-line.md), the row label names the field automatically.
- [`billyAutofocus`](../core/autofocus.md) on `<billy-timepicker>` focuses the text field.

## Usage examples

Replacing a native time input (template-driven, the model keeps its `'HH:mm'` format):

```html
<!-- before -->
<input type="time" class="field" [(ngModel)]="heure" />
<!-- after -->
<billy-timepicker [(ngModel)]="heure" />
```

Date + time of an appointment, each in its own field:

```html
<div class="form-grid">
  <billy-input-line label="Date">
    <billy-datepicker formControlName="date" [min]="today" />
  </billy-input-line>
  <billy-input-line label="Time">
    <billy-timepicker formControlName="time" min="08:00" max="19:00" step="30" />
  </billy-input-line>
</div>
```

```ts
// Combine them when the API expects a single date-time:
const { date, time } = this.form.getRawValue();
const startsAt = date && time ? `${date}T${time}` : null; // 'yyyy-MM-ddTHH:mm'
```

## Styles & theming

- Same inlined field styles as the datepicker (with fallbacks): `--billy-input-bg`, `--billy-input-border(-hover)`, `--billy-input-radius`, `--billy-input-color`, `--billy-input-placeholder`, `--billy-focus-border`, `--billy-focus-ring`, `--billy-danger`, `--billy-accent(-soft/-strong)`, `--billy-surface(-border/-shadow)`. Automatic dark mode via the tokens.
- Field height customizable per instance: `--timepicker-height` (default 35 px). Digits use `tabular-nums`.
- Popover: `position: fixed`, `z-index: 2000` (the datepicker's layer), as wide as the field (min. 128 px), list up to ~246 px high, flips upward when there is not enough room below, follows the field on scroll/resize.
- ≤ 640 px: taller options (42 px) for touch.
- `prefers-reduced-motion`: transitions and animations disabled.

## Pitfalls & notes

- **24-hour clock only**: the display and the model are `HH:mm`, whatever the locale — there is no AM/PM mode.
- **No seconds**: a model with seconds is accepted but emitted back without them.
- As for the datepicker, an ancestor that keeps a `transform` (entrance animation with `animation-fill-mode: both`) becomes the containing block of the `position: fixed` popover and offsets it — prefer `animation-fill-mode: backwards`.
- **Zoneless**: all state is in signals; the global listeners (`document` click, `scroll`, `resize`) are added on opening, removed on closing and on destroy. Scrolling the active option into view goes through `afterRenderEffect` and only scrolls the list, never the page.
