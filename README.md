# popups

A promise-based, procedural popup library — dialogs, progress, and toasts — with a clean split between infrastructure and workflow semantics.

---

## Architecture

```
src/
├── index.js                  ← Public barrel export
│
├── dialog/                   ← Dialog Runtime (infrastructure)
│   ├── dialog.js             ← Orchestration entry point
│   ├── dom.js                ← Explicit DOM composition
│   ├── lifecycle.js          ← Mount / unmount / animation / focus trap
│   ├── buttons.js            ← Button orchestration
│   ├── promise.js            ← Deferred Promise factory
│   ├── stack.js              ← Z-index stack management
│   └── movable.js            ← Header-drag behavior
│
├── presets/                  ← Workflow Presets
│   ├── alert.js
│   ├── confirm.js
│   └── prompt.js
│
└── dialog.css                ← All styles via CSS custom properties
```

### Layering rules

| Layer | Knows about |
|---|---|
| `dom.js` | Nothing external — pure DOM factories |
| `stack.js` | Nothing external — pure data structure |
| `movable.js` | Only the DOM elements it receives |
| `buttons.js` | Only the DOM elements it receives |
| `promise.js` | Nothing external — pure Promise utilities |
| `lifecycle.js` | DOM elements, focus utilities |
| `dialog.js` | All sub-modules — wires them together |
| Presets | Only `dialog.js` via `openDialog()` |

---

## Installation

Link the stylesheet and import the ES module:

```html
<link rel="stylesheet" href="src/dialog.css" />
<script type="module">
  import { alert, confirm, prompt, openDialog } from './src/index.js';
</script>
```

---

## API

### `alert(opts?)`

Acknowledgement-only dialog. Resolves with `undefined` when dismissed.

```js
await alert({ message: 'File saved successfully.' });

await alert({
  title:    'Session Expiring',
  message:  'You will be logged out in 2 minutes.',
  okLabel:  'Got it',
});
```

**Options**

| Option | Type | Default | Description |
|---|---|---|---|
| `title` | string | `'Alert'` | Dialog title |
| `message` | string | `''` | Body text |
| `okLabel` | string | `'OK'` | OK button label |
| `okVariant` | string | `'primary'` | OK button variant |
| `movable` | boolean | `true` | Enable drag |
| `closeOnOverlay` | boolean | `false` | Close on overlay click |

---

### `confirm(opts?)`

Yes/no dialog. Resolves with a `ConfirmResult`.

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

**Result**

```ts
{
  confirmed: boolean;   // true if user clicked the confirm button
  action:    string;    // 'confirm' | 'cancel' | 'close' | 'escape'
}
```

---

### `prompt(opts?)`

Text-input dialog. Resolves with a `PromptResult`.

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

**Result**

```ts
{
  confirmed: boolean;       // true if user clicked submit
  value:     string | null; // input value, or null if cancelled
  action:    string;        // 'submit' | 'cancel' | 'close' | 'escape'
}
```

---

### `openDialog(opts)`

The runtime primitive. All presets delegate to this. Use it for custom multi-button dialogs.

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

console.log(result.action); // 'discard' | 'draft' | 'publish' | 'close' | 'escape'
```

**Result**

```ts
{
  action:      string;           // button value, or 'close' / 'escape'
  inputValue:  string | undefined;
  confirmed:   boolean;          // false when action is 'close' or 'escape'
}
```

---

### `closeDialog(id)` / `closeAllDialogs()`

Programmatic dismissal from outside the dialog.

```js
import { closeAllDialogs } from './src/index.js';

// e.g. on route change
closeAllDialogs();
```

---

## Theming

Override CSS custom properties on `:root` or any ancestor:

```css
:root {
  --dialog-bg:              #1a1a2e;
  --dialog-body-color:      #e0e0e0;
  --dialog-header-bg:       #16213e;
  --dialog-title-color:     #ffffff;
  --dialog-btn-primary-bg:  #e94560;
  --dialog-radius:          12px;
  --dialog-shadow:          0 16px 48px rgba(0,0,0,0.5);
}
```

---

## Design principles

- **Procedural** — no classes, no prototypes. Every unit is a function.
- **No HTML injection** — all DOM is built with `document.createElement` and explicit composition.
- **Promise-based** — every dialog returns a single Promise that resolves exactly once.
- **Layered** — presets know nothing about DOM; the runtime knows nothing about workflow semantics.
- **Accessible** — ARIA roles, focus trapping, Escape key, and focus restoration are built into the runtime.
- **Stackable** — multiple dialogs can be open simultaneously with correct z-index management.
- **Movable** — header-drag via Pointer Events API; works on touch and mouse.
