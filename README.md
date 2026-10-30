# popups

A promise-based, procedural popup library — dialogs, forms, progress, toasts, busy masks and context menus — with a clean split between infrastructure and workflow semantics. Mobile-first: dialogs fit short screens, inputs never trigger iOS zoom, touch targets are 44px on touch devices, and a dark theme is built in.

---

## Architecture

```
src/
├── index.js                  ← Public barrel export
│
├── dialog/                   ← Dialog Runtime (infrastructure)
│   ├── dialog.js             ← Orchestration entry point + open-dialog registry
│   ├── dom.js                ← Explicit DOM composition (shell, fields, buttons)
│   ├── lifecycle.js          ← Mount / unmount / animation / focus trap / scroll lock
│   ├── buttons.js            ← Button orchestration + Enter-to-submit
│   ├── validation.js         ← Form field validation + inline error display
│   ├── promise.js            ← Deferred Promise factory + result shape
│   ├── stack.js              ← Z-index stack management
│   ├── movable.js            ← Header-drag behavior
│   └── resizable.js          ← SE-corner resize behavior
│
├── presets/                  ← Workflow Presets
│   ├── alert.js              ← acknowledgement dialog
│   ├── confirm.js            ← yes/no dialog
│   ├── prompt.js             ← single-input dialog
│   ├── form.js               ← multi-field dialog with validation
│   ├── progress.js           ← caller-driven progress dialog
│   ├── toast.js              ← transient corner notification
│   ├── busy.js               ← element-scoped loading mask
│   └── contextMenu.js        ← popup menu at a point or anchored to an element
│
└── dialog.css                ← All styles via CSS custom properties (incl. dark theme)
```

### Layering rules

| Layer | Knows about |
|---|---|
| `dom.js` | Nothing external — pure DOM factories |
| `stack.js` | Nothing external — pure data structure |
| `promise.js` | Nothing external — pure Promise utilities |
| `movable.js`, `resizable.js` | Only the DOM elements they receive |
| `buttons.js`, `validation.js` | Only the DOM elements / field handles they receive |
| `lifecycle.js` | DOM elements, focus utilities |
| `dialog.js` | All sub-modules — wires them together |
| `alert`, `confirm`, `prompt`, `form` | Only `dialog.js` via `openDialog()` |
| `progress` | Runtime modules directly (custom body), registers with `dialog.js` |
| `toast`, `busy`, `contextMenu` | Only `dom.js` — not modal, not in the dialog stack |

---

## Installation

Link the stylesheet and import the ES module:

```html
<meta name="viewport" content="width=device-width, initial-scale=1" />
<link rel="stylesheet" href="src/dialog.css" />
<script type="module">
  import { alert, confirm, prompt, form, openDialog } from './src/index.js';
</script>
```

Add `viewport-fit=cover` to the viewport meta if your app draws under the notch; dialogs and toasts then respect the safe-area insets.

---

## Dialog results and closing

Every dialog preset resolves exactly once. The `action` tells you how it closed:

| `action` | Cause | `confirmed` |
|---|---|---|
| a button's `value` | user clicked that button (or pressed Enter for the submit button) | `true`* |
| `'close'` | user clicked × or the overlay | `false` |
| `'escape'` | user pressed Escape | `false` |
| `'programmatic'` | your code called `closeDialog()` / `closeAllDialogs()` | `false` |

\* at the `openDialog` level. Presets reshape this: `confirm` is `confirmed` only for its confirm button, `prompt` / `form` only for submit.

### Overlay-click defaults

`openDialog()` defaults to `closeOnOverlay: true`. **Every preset (`alert`, `confirm`, `prompt`, `form`) defaults to `closeOnOverlay: false`**, because they ask for an explicit answer. Pass `closeOnOverlay` to override either way. Progress dialogs never close on overlay click.

### Getting a dialog's id: `onOpen`

`openDialog` and all presets built on it accept `onOpen(id)`, called synchronously once the dialog is mounted. Keep the id to close that dialog later:

```js
let id;
const pending = confirm({ message: 'Still there?', onOpen: (x) => { id = x; } });

setTimeout(() => closeDialog(id), 30_000);   // auto-dismiss after 30 s
const { action } = await pending;            // 'confirm' | 'cancel' | ... | 'programmatic'
```

A callback was chosen over attaching `id` to the returned promise because the presets return `openDialog(...).then(...)` — and so would your own wrappers — which silently drops any property on the original promise. A callback survives any amount of wrapping. `progress()` returns its id directly as `handle.id`.

---

## API

### `alert(opts?)`

Acknowledgement-only dialog. Resolves with `undefined` when dismissed.

```js
await alert({ message: 'File saved successfully.' });

await alert({
  title:    'Session Expiring',
  message:  'You will be logged out in 2 minutes.\nSave your work.',   // \n renders as a line break
  okLabel:  'Got it',
});
```

| Option | Type | Default | Description |
|---|---|---|---|
| `title` | string | `'Alert'` | Dialog title |
| `message` | string | `''` | Body text (`\n` = line break) |
| `okLabel` | string | `'OK'` | OK button label |
| `okVariant` | string | `'primary'` | OK button variant |
| `movable` | boolean | `true` | Enable header drag |
| `closeOnOverlay` | boolean | `false` | Close on overlay click |
| `onOpen` | `(id) => void` | — | Receives the dialog id |

---

### `confirm(opts?)`

Yes/no dialog.

```js
const { confirmed } = await confirm({ message: 'Delete this item?' });

const result = await confirm({
  title:          'Destructive Action',
  message:        'This cannot be undone.',
  confirmLabel:   'Delete',
  confirmVariant: 'danger',
  cancelLabel:    'Keep',
});
```

| Option | Type | Default |
|---|---|---|
| `title` | string | `'Confirm'` |
| `message` | string | `''` |
| `confirmLabel` / `confirmVariant` | string | `'OK'` / `'primary'` |
| `cancelLabel` / `cancelVariant` | string | `'Cancel'` / `'secondary'` |
| `movable` | boolean | `true` |
| `closeOnOverlay` | boolean | `false` |
| `onOpen` | `(id) => void` | — |

```ts
{
  confirmed: boolean;   // true only if the confirm button was clicked
  action:    string;    // 'confirm' | 'cancel' | 'close' | 'escape' | 'programmatic'
}
```

---

### `prompt(opts?)`

Single text-input dialog. **Enter in the input submits.**

```js
const { confirmed, value } = await prompt({ message: 'Enter your name:' });
if (confirmed) console.log(value);

const result = await prompt({
  title:        'Rename File',
  message:      'New file name:',
  defaultValue: 'report.pdf',
  placeholder:  'filename.ext',
  submitLabel:  'Rename',
});
```

| Option | Type | Default |
|---|---|---|
| `title` | string | `'Input'` |
| `message` | string | `''` |
| `defaultValue` | string | `''` |
| `placeholder` | string | `''` |
| `submitLabel` / `submitVariant` | string | `'OK'` / `'primary'` |
| `cancelLabel` / `cancelVariant` | string | `'Cancel'` / `'secondary'` |
| `movable` | boolean | `true` |
| `closeOnOverlay` | boolean | `false` |
| `onOpen` | `(id) => void` | — |

```ts
{
  confirmed: boolean;       // true if submitted (button or Enter)
  value:     string | null; // input value, or null if not submitted
  action:    string;        // 'submit' | 'cancel' | 'close' | 'escape' | 'programmatic'
}
```

---

### `form(opts)`

Multi-field dialog. Resolves with a values object keyed by field `name`.

```js
const result = await form({
  title: 'Edit User',
  submitLabel: 'Save',
  fields: [
    { name: 'firstName', label: 'First name', required: true, autocomplete: 'given-name' },
    { name: 'email',     label: 'Email',      type: 'email', required: true },
    { name: 'age',       label: 'Age',        type: 'number', min: 0, max: 120, step: 1 },
    { name: 'role',      label: 'Role',       type: 'select', required: true,
      options: [{ value: '', label: 'Choose…' }, { value: 'admin', label: 'Admin' }, { value: 'user', label: 'User' }] },
    { name: 'active',    label: 'Active',     type: 'checkbox', defaultValue: true },
    { name: 'notes',     label: 'Notes',      type: 'textarea', rows: 4 },
  ],
});

if (result.confirmed) save(result.values);   // { firstName, email, age, role, active, notes }
```

**Options**

| Option | Type | Default |
|---|---|---|
| `title` | string | `'Form'` |
| `message` | string | `''` |
| `fields` | `FieldDef[]` | `[]` |
| `submitLabel` / `submitVariant` | string | `'OK'` / `'primary'` |
| `cancelLabel` / `cancelVariant` | string | `'Cancel'` / `'secondary'` |
| `movable` | boolean | `true` |
| `resizable` | boolean | `false` |
| `closeOnOverlay` | boolean | `false` |
| `onOpen` | `(id) => void` | — |

**`FieldDef`**

| Property | Type | Notes |
|---|---|---|
| `name` | string | Key in `values`. Required. |
| `label` | string | Visible label (linked to the control). |
| `type` | `'text' \| 'number' \| 'password' \| 'email' \| 'textarea' \| 'checkbox' \| 'select'` | Default `'text'`. |
| `defaultValue` | any | |
| `placeholder` | string | |
| `required` | boolean | Validated on submit (see below). |
| `autofocus` | boolean | Defaults to the first non-checkbox field. |
| `autocomplete` | string | Passed through (e.g. `'email'`, `'off'`). |
| `options` | `{ value, label }[]` | `select` only. An option with `value: ''` acts as a placeholder. |
| `rows` | number | `textarea` only. Default 3. |
| `min` / `max` / `step` | number | `number` only. Validated on submit. |

Values: checkboxes → `boolean`, numbers → `number | null` (empty), everything else → `string`.

**Validation.** When Submit is clicked, or Enter is pressed in a single-line field, every field is checked:

- `required`: text-like fields must not be empty or whitespace-only. A select must not be on a `value: ''` option. A checkbox must be checked.
- `number`: must parse, and must respect `min`, `max` and `step`.
- `email`: must be a valid address.

If anything fails, the dialog stays open. Each invalid field gets `aria-invalid="true"` and a visible message, linked to the control with `aria-describedby`. The first invalid field is focused and scrolled into view. Editing a field clears its message.

Cancel, ×, Escape, the overlay and `closeDialog()` always close without validating.

**Enter.** Enter in a single-line input (text, password, email, number…) submits through the same validation. Enter in a textarea inserts a newline, and Enter during IME composition does nothing. Inputs carry `enterkeyhint="done"`, so mobile keyboards label the key accordingly.

```ts
{
  confirmed: boolean;                  // true if submitted and valid
  values:    Record<string, any> | null;  // null unless confirmed
  action:    string;                   // 'submit' | 'cancel' | 'close' | 'escape' | 'programmatic'
}
```

---

### `openDialog(opts)`

The runtime primitive. All dialog presets delegate to this. Use it for custom multi-button dialogs.

```js
const result = await openDialog({
  title:   'Save Changes?',
  message: 'You have unsaved changes.',
  buttons: [
    { label: 'Discard',    variant: 'danger',    value: 'discard' },
    { label: 'Save Draft', variant: 'secondary', value: 'draft'   },
    { label: 'Publish',    variant: 'primary',   value: 'publish' },
  ],
});

console.log(result.action); // 'discard' | 'draft' | 'publish' | 'close' | 'escape' | 'programmatic'
```

| Option | Type | Default | Description |
|---|---|---|---|
| `title` | string | `''` | Header title |
| `message` | string | `''` | Body text (`\n` = line break) |
| `hasInput` | boolean | `false` | Render a single text input |
| `inputDefault` / `inputPlaceholder` | string | `''` | For `hasInput` |
| `fields` | `FieldDef[]` | `[]` | Form fields (see `form`) |
| `buttons` | `DialogButton[]` | `[]` | Footer buttons |
| `movable` | boolean | `true` | Header drag (mouse and touch) |
| `resizable` | boolean | `false` | SE-corner resize handle |
| `closeOnOverlay` | boolean | **`true`** | Close on overlay click (presets default to `false`) |
| `onOpen` | `(id) => void` | — | Receives the dialog id |

`DialogButton`: `{ label, value, variant?: 'primary' | 'secondary' | 'danger', submit?: boolean }`. Mark at most one button `submit: true`: it validates `fields` before settling and is triggered by Enter in single-line inputs. Without a submit button there's no validation and no Enter-to-submit.

```ts
{
  action:      string;                       // button value or a dismissal action
  inputValue:  string | undefined;           // when hasInput
  fieldValues: Record<string, any> | undefined;  // when fields were given
  confirmed:   boolean;                      // false for 'close' / 'escape' / 'programmatic'
}
```

**Resizable.** With `resizable: true` the dialog gets a bottom-right handle. On first drag it switches to fixed positioning. It can then grow past `--dialog-max-width` but is clamped to the visible viewport, so the header and footer stay reachable. Works together with `movable`.

---

### `closeDialog(id)` / `closeAllDialogs()`

Programmatic dismissal from outside the dialog — e.g. on route change.

```js
import { closeAllDialogs, dismissAllToasts } from './src/index.js';

router.on('navigate', () => {
  closeAllDialogs();
  dismissAllToasts();
});
```

- Dialogs from `openDialog` and the presets resolve with `action: 'programmatic'` and `confirmed: false`. This goes through the same teardown path as every other close, so you get the same animation, focus restoration and field snapshot.
- `closeAllDialogs()` closes **progress dialogs too**, and so does `closeDialog(p.id)`. This counts as a cancellation, even when the dialog isn't `cancelable`, because the work it reports on should stop with it. Its `onCancel` listeners fire first, then the dialog closes. Finally `p.promise` rejects with `Error('cancel')` whose `.action` is `'programmatic'`.
- Unknown or already-closing ids are ignored.

---

### `progress(opts?)`

A caller-driven progress dialog. Returns a handle immediately, not a promise.

```js
const p = progress({ title: 'Importing', message: 'Reading file...', cancelable: true });
p.onCancel(() => controller.abort());

for (let i = 0; i <= 100; i++) {
  p.setProgress(i);
  await step();
}
p.done();

// Indeterminate:
const q = progress({ title: 'Connecting', indeterminate: true });
await connect();
q.done();
```

| Option | Type | Default |
|---|---|---|
| `title` | string | `'Working...'` |
| `message` | string | `''` |
| `indeterminate` | boolean | `false` |
| `initial` | number (0–100) | `0` |
| `cancelable` | boolean | `false` — shows Cancel, enables Escape |
| `cancelLabel` | string | `'Cancel'` |
| `showPercent` | boolean | `true` |
| `movable` | boolean | `true` |

**Handle:** `id`, `setProgress(percent)`, `setMessage(text)`, `setTitle(text)`, `done()`, `cancel()`, `onCancel(fn)`, `promise`. Setters are no-ops once the dialog has closed.

`promise` resolves on `done()`. It rejects with `Error('cancel')` on any cancellation, and `err.action` tells you which one: `'cancel'` (the Cancel button or `.cancel()`), `'escape'` or `'programmatic'`. You don't have to handle it, because an unobserved cancellation never shows up as an unhandled rejection.

---

### `toast(message, opts?)` / `dismissAllToasts()`

Non-blocking corner notification. Toasts never trap focus, never lock scroll, and are not in the dialog stack.

```js
toast('Saved.');
toast('Network error', { type: 'error', title: 'Offline', duration: 6000 });

const t = toast('Syncing…', { duration: 0 });   // sticky
t.dismiss();

dismissAllToasts();
```

| Option | Type | Default |
|---|---|---|
| `type` | `'info' \| 'success' \| 'warning' \| 'error'` | `'info'` |
| `duration` | ms; `<= 0` = sticky | `3500` |
| `position` | `'top-right' \| 'top-left' \| 'bottom-right' \| 'bottom-left' \| 'top-center' \| 'bottom-center'` | `'top-right'` |
| `dismissible` | boolean — show × | `true` |
| `title` | string | `''` |

Returns `{ id, dismiss }`. Hovering pauses the auto-dismiss timer. `dismissAllToasts()` dismisses every visible toast through its own `dismiss()`, including `dismissible: false` ones. Each animates out and has its timer cleared. Toasts respect safe-area insets, and `\n` in a message renders as a line break.

---

### `busy(target, opts?)`

An ExtJS-style LoadMask: a translucent spinner overlay scoped to one element instead of the whole page. It isn't modal, doesn't lock scroll, and returns a handle rather than a promise.

```js
const m = busy(document.getElementById('user-card'), { message: 'Loading…' });
m.setMessage('Almost there…');
m.done();

busy(document.body, { message: 'Saving…' });   // whole page
```

| Option | Type | Default |
|---|---|---|
| `message` | string | `''` (spinner only) |
| `spinner` | boolean | `true` |

A `position: static` target is temporarily made `relative` and restored on `done()`.

---

### `contextMenu(opts)` / `attachContextMenu(target, getItems, onChoose?)`

A popup menu that resolves with the chosen item's `value`, or `null` if dismissed. Only one is open at a time.

```js
// At a point (right-click):
const choice = await contextMenu({ x: event.clientX, y: event.clientY, items });

// Anchored to a button ("⋯", "Sort ▾"):
moreBtn.addEventListener('click', async () => {
  const choice = await contextMenu({ anchor: moreBtn, items });
  if (choice) run(choice);
});

const items = [
  { label: 'Open',   value: 'open' },
  { label: 'Rename', value: 'rename', disabled: true },
  { separator: true },
  { label: 'Delete', value: 'delete', variant: 'danger' },
];
```

| Option | Type | Description |
|---|---|---|
| `items` | `ContextMenuItem[]` | `{ label, value, disabled?, variant?: 'danger' }` or `{ separator: true }` |
| `x`, `y` | number | Viewport point. Required unless `anchor` is given. The menu flips to stay on screen. |
| `anchor` | Element | Open below the element, left-aligned. It flips above when there's no room below, and right-aligns near the right edge. `anchor` wins over `x`/`y`. |

With `anchor`:

- The element gets `aria-expanded` (and `aria-haspopup="menu"` if absent) while the menu is open.
- Pressing the anchor again closes the menu instead of reopening it.
- Escape or choosing an item returns focus to the anchor.

The menu closes on:

- an outside press (pointerdown, so a touch closes it on contact)
- Escape
- window blur
- a page scroll, or any scroll that moves the anchor
- a viewport *width* change (rotation)

Height-only resizes from mobile URL bars and keyboards are ignored. Long menus scroll.

Keyboard: ↑/↓, Home/End, Enter/Space, Escape.

> Window blur stays on purpose. It's how the menu closes when the user clicks outside a page that is itself inside an iframe, because those clicks never reach the page's own listeners. Right-clicking inside an unfocused iframe does not trigger it. The iframe receives `focus`, not `blur`, and that was verified in Chromium.

`attachContextMenu` binds a menu to an element's `contextmenu` event and returns `{ detach }`. `getItems(event)` may return the items or a promise of them, and `onChoose` is called only for a non-null choice.

On touch screens it also opens on a **500 ms long-press**, because iOS Safari never fires `contextmenu` for touch. Android fires it as well, and whichever comes first wins. Lifting the finger never selects an item by accident. To keep iOS from also showing its text-selection callout, style the target:

```css
#file-list { -webkit-touch-callout: none; user-select: none; }
```

---

## Mobile behavior

- **Short screens.** A dialog is never taller than the viewport (`100dvh` minus `--dialog-viewport-margin`). The header and footer stay put while the body scrolls, and scrolling doesn't chain to the page behind. This applies to resizable dialogs and the ≤540px layout too.
- **No zoom-on-focus.** On screens ≤540px wide or with coarse pointers, inputs use at least `--dialog-input-min-font-size` (16px), so iOS Safari doesn't zoom the page. Desktop keeps `--dialog-input-font-size`.
- **Touch targets.** Under `@media (pointer: coarse)`, the × close button, footer buttons, menu items, checkbox rows and toast × are at least `--dialog-touch-target` (44px) tall. The × and toast × grow into the surrounding padding, so headers don't get taller.
- **≤540px layout.** Dialogs go full-width minus margins, and footer buttons stack full-width with the primary action on top.
- **Touch dragging.** The header uses `touch-action: none`, so `movable` works with a finger.
- **Safe areas.** The overlay and toasts are padded by `env(safe-area-inset-*)`.

---

## Theming

All colors, sizes and timings are `--dialog-*` custom properties. The defaults are declared on `:where(:root)`, which has zero specificity, so a plain `:root` override always wins, even if your stylesheet loads first:

```css
:root {
  --dialog-bg:              #1a1a2e;
  --dialog-body-color:      #e0e0e0;
  --dialog-header-bg:       #16213e;
  --dialog-title-color:     #ffffff;
  --dialog-btn-primary-bg:  #e94560;
  --dialog-radius:          12px;
}
```

Variables added in this version:

| Variable | Default | Used by |
|---|---|---|
| `--dialog-input-bg` | `#ffffff` | `.dialog-input`, `.dialog-form-control` |
| `--dialog-close-color` / `-hover-color` / `-hover-bg` | `#666666` / `#111111` / `rgba(0,0,0,.08)` | × button |
| `--dialog-select-arrow-color` | `#666` | select arrow |
| `--dialog-menu-separator-color` | `rgba(0,0,0,.08)` | menu separator |
| `--dialog-toast-close-hover-bg` | `rgba(255,255,255,.10)` | toast × hover |
| `--dialog-busy-spinner-track` | `rgba(0,0,0,.10)` | busy spinner ring |
| `--dialog-error-color`, `--dialog-error-font-size` | `#d32f2f`, `0.8125rem` | field error text |
| `--dialog-input-invalid-border` / `-shadow` | `#d32f2f` / red focus ring | invalid fields |
| `--dialog-color-scheme` | `normal` | native control rendering (`color-scheme`) |
| `--dialog-viewport-margin` | `1rem` | space around a max-height dialog, ≤540px margin |
| `--dialog-input-min-font-size` | `16px` | iOS zoom guard |
| `--dialog-touch-target` | `44px` | coarse-pointer minimum size |

### Dark mode

`dialog.css` ships a dark palette that applies automatically under `prefers-color-scheme: dark`. It only reassigns variables.

```html
<html data-dialog-theme="light">   <!-- opt out: always light -->
<html data-dialog-theme="dark">    <!-- force dark, e.g. from your app's theme toggle -->
```

Your own `:root { --dialog-…: … }` overrides beat the dark palette too. To theme dark mode yourself, wrap your overrides in your own `@media (prefers-color-scheme: dark)` block. To remove the built-in palette entirely, delete the "Dark theme" section at the end of `dialog.css`.

---

## Design principles

- **Procedural.** No classes, no prototypes. Every unit is a function.
- **No HTML injection.** All DOM is built with `document.createElement`, and text is always set via `textContent`.
- **Promise-based.** Every dialog returns a single Promise that resolves exactly once, through a single teardown path.
- **Layered.** Presets know nothing about DOM, and the runtime knows nothing about workflow semantics.
- **Accessible.**
  - ARIA roles, focus trapping, Escape and focus restoration are built in.
  - Labels are linked to their controls.
  - Validation errors use `aria-invalid` and `aria-describedby`.
  - The progress bar is exposed to assistive tech.
- **Stackable.** Multiple dialogs can be open at once, with correct z-index management.
- **Mobile-first.** Pointer Events throughout, touch-sized targets, viewport-aware sizing and safe areas.
