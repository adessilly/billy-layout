# Changelog

All notable changes to the `billy-layout` package are documented here.
The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.1.0/),
and this project adheres to [Semantic Versioning](https://semver.org/).

## [Unreleased]

## [2.2.0] — 2026-11-28

### Added

- **`<billy-timepicker>`** (new component, non-breaking): a time-of-day field, the
  counterpart of `<billy-datepicker>`. ControlValueAccessor whose model is a
  24-hour `'HH:mm'` string — the value format of a native `<input type="time">`,
  so swapping one in keeps the form model unchanged. Free entry (`14:30`, `14h30`,
  `1430`…) plus a list of proposed times every `step` minutes (default 15),
  optional `min` / `max` bounds reported as `billyTimepickerMin` /
  `billyTimepickerMax` validation errors (`BillyTimeRangeError`). Keyboard and
  screen readers follow the ARIA 1.2 editable-combobox pattern. New i18n group
  `timepicker` (`ariaLabel`, `showTimes`, `chooseTime`) in both built-in
  dictionaries. Details in [`docs/inputs/timepicker.md`](projects/billy-layout/docs/inputs/timepicker.md).

- **Date bounds on `<billy-datepicker>` and `<billy-datepicker-calendar>`**
  (non-breaking): new `min` / `max` inputs (`'yyyy-MM-dd'` or `Date`, inclusive,
  default `null`). Days, months, month/year navigation and the *Today* button
  outside the range are disabled, and keyboard navigation stops at the bounds. A
  value outside the range — typed, or written by the form — is kept, shown in
  error and reported through `NG_VALIDATORS` as `billyDatepickerMin` /
  `billyDatepickerMax` (`BillyDateRangeError`). Without `min`/`max`, the
  validator always returns `null` and the first binding emits no extra
  `valueChanges`: existing forms are unaffected. Details in
  [`docs/inputs/datepicker.md`](projects/billy-layout/docs/inputs/datepicker.md#date-bounds-min--max).

- **`[billyAutofocus]` on composite fields** (non-breaking): when its host
  cannot take the focus itself (a component such as `<billy-datepicker>`,
  `<billy-timepicker>`, `<billy-dropdown>` — no native focusability, no
  `tabindex`), the directive now focuses the host's first focusable descendant
  instead of calling a no-op `focus()`. A host that is focusable on its own,
  `tabindex="-1"` included, keeps the focus as before. Details in
  [`docs/core/autofocus.md`](projects/billy-layout/docs/core/autofocus.md).

### Fixed

- **`Escape` in a `<billy-datepicker>` field no longer closes the enclosing
  dialog too.** With the calendar open and the focus back in the text field,
  `Escape` closed the calendar but kept bubbling to the `Dialog` engine, which
  closed the dialog as well. The field now stops the event's propagation while
  the calendar is open (the calendar panel already did).

## [2.1.1] — 2026-08-29

### Fixed

- **A dialog destroyed by the router no longer flashes unstyled.** `billy-dialog-form`
  kept its markup under the `<body>` for the length of the exit animation, but
  Angular removes a component's `<style>` elements as soon as its last instance is
  destroyed. Closing an overlay by navigating — which the documented `askCloseDialog`
  / `closeThen` path avoids, but a router-driven close (overlay replaced or cleared)
  cannot — therefore faded out a subtree whose styles were already gone: collapsed
  layout and every inline SVG back to its `fill: black` default, i.e. large black
  glyphs flashing over the page. Measured at ~140 ms on `compte-password`, where the
  header badge grew from 42 to 319 px. `ngOnDestroy` now closes through the new
  `Dialog.hideNow()`, which tears down and notifies within the same tick: there is
  nothing left to animate for once the owner is gone. A close asked from a button
  keeps its animation, unchanged.

## [2.1.0] — 2026-08-16

### Added

- **Configurable pdf.js worker path** (non-breaking): the new `BILLY_PDF_WORKER_SRC`
  token — set with `provideBillyPdfWorker('/static/pdf/pdf.worker.min.mjs')` — tells
  `<billy-file-viewer-pdf>` where the worker lives instead of the hard-coded
  `/assets/js/pdf.worker.min.mjs` (still the default, exported as
  `BILLY_DEFAULT_PDF_WORKER_SRC`). Providing `null` leaves `window.pdfWorkerSrc`
  untouched, so an app can keep its own value or `ng2-pdf-viewer`'s CDN fallback.
  Details in [`docs/viewers/file-viewer.md`](projects/billy-layout/docs/viewers/file-viewer.md).

## [2.0.0] — 2026-08-16

### Changed (breaking)

- **`ng2-pdf-viewer` peer dependency bumped to `^10.0.0`** (was `^9.0.0`), which
  brings `pdfjs-dist` 4.x. Consuming applications must upgrade and adapt their
  worker asset: pdf.js now ships the worker as an **ES module**, so
  `<billy-file-viewer-pdf>` points `window.pdfWorkerSrc` at
  `/assets/js/pdf.worker.min.mjs`. Update the copy rule in `angular.json`
  (`"glob": "pdf.worker.min.mjs"` instead of `pdf.worker.min.js`) — otherwise the
  worker 404s and the viewer stays blank. The `ng2-pdf-viewer`,
  `pdfjs-dist/build/pdf` and `pdfjs-dist/web/pdf_viewer` entries in
  `allowedCommonJsDependencies` are no longer needed (pdfjs-dist 4.x is pure ESM)
  and can be dropped. Details in
  [`docs/viewers/file-viewer.md`](projects/billy-layout/docs/viewers/file-viewer.md#pitfalls--notes).

## [1.8.0] — 2026-08-13

### Added

- **`<billy-save-bar>` embedded variant** (non-breaking): the new `variant` input
  (`'floating' | 'embedded'`, default `'floating'` — the current sticky card)
  renders a compact transparent bar for a form that already lives inside a white
  panel: no surface, border, shadow or sticky positioning, tighter spacing and no
  128px floor on the buttons. Details in
  [`docs/forms/save-bar.md`](projects/billy-layout/docs/forms/save-bar.md).

## [1.7.1] — 2026-08-12

### Fixed

- **`<billy-input-line>` now names the field it wraps** (WCAG 4.1.2): the visible
  label is associated with the projected control (`for` + `aria-labelledby`,
  auto-detected, or targeted with the new `fieldId` input). `mandatory` is exposed
  as `aria-required` with the asterisk turned decorative, and the `info` tooltip —
  mouse-only until now — is read through `aria-describedby`, appended to any
  description the field already carries. A field that already has its own
  `<label>` is left untouched. Details in [`docs/forms/input-line.md`](projects/billy-layout/docs/forms/input-line.md#accessibility).
  1.7.0 shipped the label association; 1.7.1 completed it (a field with its own
  `<label>` left untouched, the `info` text appended to an existing description).

## [1.6.0] — 2026-08-11

### Added

- **Customizable topbar logo** (non-breaking): `BILLY_SHELL_CONFIG.logo`
  (`string | BillyShellLogo` — `src`, `alt`, `srcDark`), plus the `logo` and
  `logoTemplate` inputs on `<billy-shell>` / `<billy-topbar>` for a per-instance
  image or fully custom markup. Without any of them, the bar keeps rendering
  `assets/images/icon-384.png` with `alt="BILLy"`.

## [1.0.0] — 2026-07-21

First open-source release. 🎉

### Changed (breaking)

- **All-English public API.** Every French identifier was renamed (selectors,
  inputs/outputs, types, union values) and every user-visible default string is
  now English. The complete machine-readable migration table lives in
  [`breaking-changes.md`](breaking-changes.md). Highlights:
  - `billy-button-ajout` → `billy-add-button`, `billy-button-upload` → `billy-upload-button`
  - `billy-input-tva` → `billy-input-vat`, `billy-tva-display` → `billy-vat-display`, `TvaUtils` → `VatUtils`
  - `billy-input-prefixe-suffixe` → `billy-input-prefix-suffix` (+ all `prefixe*`/`suffixe*` inputs)
  - `billy-page-header`: `titre`/`sousTitre`/`retour*` → `title`/`subtitle`/`back*`
  - `Toastr`/`ToastrInstance`: `titre`/`icone` → `title`/`icon`
  - `BillyIconName`, `EmptyStateType`, `BillyNotifCategoryId`: French union values → English
  - French default labels (save bar, delete dialog, toastr titles, …) → English
- Documentation (47 pages), UX guidelines and the AI context (`docs/claude.md`)
  fully translated to English.

### Added

- **i18n module**: `provideBillyI18n('en' | 'fr', overrides?)` +
  `BillyI18nService` (signal-based, runtime-switchable). English by default;
  the original French copy ships as the built-in `fr` dictionary. Component
  label inputs keep precedence over the dictionary.
- MIT license, contributing guide, CI (build + unit tests) and issue templates.
- Unit tests for the value utils (VAT/IBAN/email/code formatting), the `Dialog`
  engine, `ToastrService` and CVA form fields.
- `VatUtils.countryLabel(raw, locale?)`: optional locale for country names via
  `Intl.DisplayNames` (English fallback).

## [0.1.1] — 2026

Internal releases, extracted from the BILLy application (French API).
