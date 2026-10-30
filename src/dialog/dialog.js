/**
 * dialog.js — Dialog Runtime.
 *
 * This is the infrastructure layer. It wires together:
 *   - DOM composition  (dom.js)
 *   - Modal lifecycle  (lifecycle.js)
 *   - Button orchestration (buttons.js)
 *   - Promise orchestration (promise.js)
 *   - Stack management (stack.js)
 *   - Movable dialogs  (movable.js)
 *   - Resizable dialogs (resizable.js)
 *   - Field validation (validation.js)
 *
 * Workflow presets (alert, confirm, prompt, form) consume openDialog() and treat
 * this module as a black-box runtime. Infrastructure concerns such as z-index,
 * focus trapping, animations, and DOM teardown are never repeated in presets.
 *
 * Usage:
 *   const result = await openDialog({ ... });
 */

import { composeDialog }                   from './dom.js';
import { mountDialog, unmountDialog, applyZIndex } from './lifecycle.js';
import { orchestrateButtons, focusInitial } from './buttons.js';
import { createDeferred, buildResult }     from './promise.js';
import { validateFields, attachErrorClearing } from './validation.js';
import { stackPush, stackPop, stackPromote } from './stack.js';
import { attachMovable }                   from './movable.js';
import { attachResizable }                 from './resizable.js';

// ---------------------------------------------------------------------------
// ID generation
// ---------------------------------------------------------------------------

let _idCounter = 0;

/**
 * Generates a unique dialog ID.
 *
 * @returns {string}
 */
function generateId() {
  _idCounter += 1;
  return `dialog-${_idCounter}`;
}

// ---------------------------------------------------------------------------
// Active dialog registry (id → { overlay?, close })
// ---------------------------------------------------------------------------

/**
 * Every open dialog — openDialog() instances and progress() dialogs alike —
 * registers a `close` function here so closeDialog / closeAllDialogs can
 * reach it. `close` must route through the dialog's own single teardown path.
 *
 * @typedef {object} RegistryEntry
 * @property {(action: string) => void} close
 * @property {HTMLElement}              [overlay]   Present when the runtime should reindex it.
 */

/** @type {Map<string, RegistryEntry>} */
const registry = new Map();

/**
 * Registers an open dialog so it can be closed programmatically.
 * Used by openDialog() and by presets that manage their own lifecycle
 * (progress.js).
 *
 * @param {string}        id
 * @param {RegistryEntry} entry
 */
function registerDialog(id, entry) {
  registry.set(id, entry);
}

/**
 * Removes a dialog from the registry. Call once its teardown has begun.
 *
 * @param {string} id
 */
function unregisterDialog(id) {
  registry.delete(id);
}

// ---------------------------------------------------------------------------
// Reindex callback (used by stack on pop/promote)
// ---------------------------------------------------------------------------

/**
 * Updates the z-index of a dialog identified by id.
 *
 * @param {string} id
 * @param {number} z
 */
function reindexDialog(id, z) {
  const entry = registry.get(id);
  if (entry && entry.overlay) applyZIndex(entry.overlay, z);
}

// ---------------------------------------------------------------------------
// Core open function
// ---------------------------------------------------------------------------

/**
 * @typedef {object} DialogButton
 * @property {string}  label
 * @property {string}  value      Resolved as `result.action` when clicked.
 * @property {string}  [variant]  'primary' | 'secondary' | 'danger'. Default 'primary'.
 * @property {boolean} [submit]   The submit button: validates `fields` before
 *                                settling, and is triggered by Enter in a
 *                                single-line input. At most one per dialog.
 */

/**
 * @typedef {object} OpenDialogOptions
 * @property {string}   [title]              Dialog header title.
 * @property {string}   [message]            Body message text. `\n` renders as a line break.
 * @property {boolean}  [hasInput]           Render a text input in the body.
 * @property {string}   [inputDefault]       Pre-filled input value.
 * @property {string}   [inputPlaceholder]   Input placeholder text.
 * @property {import('./dom.js').FieldDef[]} [fields]  Form fields rendered in the body.
 * @property {boolean}  [movable]            Enable header-drag. Default: true.
 * @property {boolean}  [resizable]          Add an SE-corner resize handle. Default: false.
 * @property {boolean}  [closeOnOverlay]     Close when overlay is clicked. Default: true.
 * @property {(id: string) => void} [onOpen] Called synchronously with the dialog id once
 *                                           it is mounted, e.g. to keep it for closeDialog().
 * @property {DialogButton[]} buttons        Footer buttons. Each must have a value.
 */

/**
 * Opens a dialog and returns a Promise that resolves with a DialogResult
 * when the user dismisses it via any button, the × close button, Escape,
 * an overlay click, or closeDialog().
 *
 * @param {OpenDialogOptions} opts
 * @returns {Promise<import('./promise.js').DialogResult>}
 */
function openDialog(opts) {
  const {
    title              = '',
    message            = '',
    hasInput           = false,
    inputDefault       = '',
    inputPlaceholder   = '',
    fields             = [],
    movable            = true,
    resizable          = false,
    closeOnOverlay     = true,
    onOpen             = null,
    buttons            = [],
  } = opts;

  const id       = generateId();
  const deferred = createDeferred();

  const submitButton = buttons.find((b) => b.submit);
  const submitAction = submitButton ? submitButton.value : null;

  // 1. Compose DOM
  const nodes = composeDialog({
    id,
    title,
    message,
    hasInput,
    inputDefault,
    inputPlaceholder,
    fields,
    buttons,
  });

  const { overlay, container, header, input, fields: fieldHandles } = nodes;

  // 2. Push onto stack → get z-index
  const zIndex = stackPush(id);

  // 3. Wire button orchestration (clicks + Enter-to-submit)
  const buttonHandle  = orchestrateButtons(container, input, settle);
  const errorClearing = attachErrorClearing(fieldHandles);

  // 4. Overlay click-to-close
  function handleOverlayClick(event) {
    if (event.target === overlay) settle('close');
  }
  if (closeOnOverlay) overlay.addEventListener('click', handleOverlayClick);

  // 5. Promote to top on container pointer-down (user clicked an open dialog)
  function handleContainerPointerDown() {
    stackPromote(id, reindexDialog);
  }
  container.addEventListener('pointerdown', handleContainerPointerDown);

  // 6. Mount into DOM with keyboard trap
  const lifecycleHandle = mountDialog(id, overlay, container, zIndex, function onEscape() {
    settle('escape');
  });

  // 7. Attach movable (optional)
  let movableHandle = null;
  if (movable) {
    movableHandle = attachMovable(container, header, function onFocus() {
      stackPromote(id, reindexDialog);
    });
  }

  // 7b. Attach resizable (optional)
  let resizableHandle = null;
  if (resizable) {
    resizableHandle = attachResizable(container);
  }

  // 8. Initial focus
  focusInitial(container, input);

  // 9. Register so closeDialog / closeAllDialogs can reach this dialog
  registerDialog(id, { overlay, close: settle });

  // ---------------------------------------------------------------------------
  // Settlement — the single teardown path. Every way of closing the dialog
  // (buttons, Enter, ×, Escape, overlay, closeDialog) ends up here.
  // ---------------------------------------------------------------------------

  let settled = false;

  /**
   * @param {string}           action
   * @param {string|undefined} [inputValue]
   */
  async function settle(action, inputValue) {
    if (settled) return;

    // Only the submit action is gated by validation; dismissals and other
    // buttons always close.
    if (action === submitAction && fieldHandles.length > 0 && !validateFields(fieldHandles)) {
      return;
    }

    settled = true;

    // Snapshot values BEFORE detaching so we read live DOM state.
    let fieldValues;
    if (fieldHandles.length > 0) {
      fieldValues = {};
      for (const fh of fieldHandles) fieldValues[fh.name] = fh.get();
    }
    if (inputValue === undefined && input) inputValue = input.value;

    // Detach listeners before animation starts to prevent double-resolve
    buttonHandle.detach();
    errorClearing.detach();
    lifecycleHandle.detachKeyboard();
    overlay.removeEventListener('click', handleOverlayClick);
    container.removeEventListener('pointerdown', handleContainerPointerDown);
    if (movableHandle)   movableHandle.detach();
    if (resizableHandle) resizableHandle.detach();

    // Remove from stack; reindex remaining dialogs
    stackPop(id, reindexDialog);

    // Animate out + remove from DOM
    await unmountDialog(id, overlay, container);

    // Remove from registry
    unregisterDialog(id);

    // Resolve the caller's promise
    deferred.resolve(buildResult(action, inputValue, fieldValues));
  }

  if (typeof onOpen === 'function') onOpen(id);

  return deferred.promise;
}

// ---------------------------------------------------------------------------
// Programmatic close
// ---------------------------------------------------------------------------

/**
 * Closes a specific dialog by id. openDialog() dialogs (and the presets built
 * on it) resolve with action 'programmatic' and `confirmed: false`; progress
 * dialogs are cancelled (see presets/progress.js). Unknown or already-closing
 * ids are ignored.
 *
 * @param {string} id
 */
function closeDialog(id) {
  const entry = registry.get(id);
  if (entry) entry.close('programmatic');
}

/**
 * Closes every open dialog, including progress dialogs.
 */
function closeAllDialogs() {
  // Snapshot: entries remove themselves as they finish closing.
  for (const id of Array.from(registry.keys())) {
    closeDialog(id);
  }
}

export { openDialog, closeDialog, closeAllDialogs, registerDialog, unregisterDialog };
