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
 *
 * Workflow presets (alert, confirm, prompt) consume openDialog() and treat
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
// Active dialog registry (id → { overlay, container, deferred })
// ---------------------------------------------------------------------------

/** @type {Map<string, { overlay: HTMLElement, container: HTMLElement, deferred: import('./promise.js').DialogDeferred, movable: { detach: () => void } | null, buttons: { detach: () => void }, keyboard: { detachKeyboard: () => void } }>} */
const registry = new Map();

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
  if (entry) applyZIndex(entry.overlay, z);
}

// ---------------------------------------------------------------------------
// Core open function
// ---------------------------------------------------------------------------

/**
 * @typedef {object} OpenDialogOptions
 * @property {string}   [title]              Dialog header title.
 * @property {string}   [message]            Body message text.
 * @property {boolean}  [hasInput]           Render a text input in the body.
 * @property {string}   [inputDefault]       Pre-filled input value.
 * @property {string}   [inputPlaceholder]   Input placeholder text.
 * @property {boolean}  [movable]            Enable header-drag. Default: true.
 * @property {boolean}  [closeOnOverlay]     Close when overlay is clicked. Default: true.
 * @property {Array<{ label: string, variant?: string, value: string }>} buttons
 *                                           Footer buttons. Each must have a value.
 */

/**
 * Opens a dialog and returns a Promise that resolves with a DialogResult
 * when the user dismisses it via any button, the × close button, or Escape.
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
    buttons            = [],
  } = opts;

  const id       = generateId();
  const deferred = createDeferred();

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

  // 3. Wire button orchestration
  const buttonHandle = orchestrateButtons(container, input, settle);

  // 4. Overlay click-to-close
  if (closeOnOverlay) {
    overlay.addEventListener('click', function handleOverlayClick(event) {
      if (event.target === overlay) settle('close');
    });
  }

  // 5. Promote to top on container pointer-down (user clicked an open dialog)
  container.addEventListener('pointerdown', function () {
    stackPromote(id, reindexDialog);
  });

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

  // 9. Register in registry
  registry.set(id, {
    overlay,
    container,
    deferred,
    movable:   movableHandle,
    resizable: resizableHandle,
    buttons:   buttonHandle,
    keyboard:  lifecycleHandle,
    fields:    fieldHandles,
  });

  // ---------------------------------------------------------------------------
  // Settlement — called once, then tears down the dialog
  // ---------------------------------------------------------------------------

  let settled = false;

  /**
   * @param {string}           action
   * @param {string|undefined} [inputValue]
   */
  async function settle(action, inputValue) {
    if (settled) return;
    settled = true;

    // Snapshot field values BEFORE detaching so we read live DOM state.
    let fieldValues;
    if (fieldHandles && fieldHandles.length > 0) {
      fieldValues = {};
      for (const fh of fieldHandles) fieldValues[fh.name] = fh.get();
    }

    // Detach listeners before animation starts to prevent double-resolve
    buttonHandle.detach();
    lifecycleHandle.detachKeyboard();
    if (movableHandle)   movableHandle.detach();
    if (resizableHandle) resizableHandle.detach();

    // Remove from stack; reindex remaining dialogs
    stackPop(id, reindexDialog);

    // Animate out + remove from DOM
    await unmountDialog(id, overlay, container);

    // Remove from registry
    registry.delete(id);

    // Resolve the caller's promise
    deferred.resolve(buildResult(action, inputValue, fieldValues));
  }

  return deferred.promise;
}

// ---------------------------------------------------------------------------
// Programmatic close
// ---------------------------------------------------------------------------

/**
 * Closes a specific dialog by id, resolving with action='close'.
 * Useful for programmatically dismissing dialogs from outside.
 *
 * @param {string} id
 */
function closeDialog(id) {
  const entry = registry.get(id);
  if (!entry) return;

  // Trigger settle via the keyboard handler pathway
  entry.keyboard.detachKeyboard();
  entry.buttons.detach();
  if (entry.movable)   entry.movable.detach();
  if (entry.resizable) entry.resizable.detach();

  // Snapshot field values for the result.
  let fieldValues;
  if (entry.fields && entry.fields.length > 0) {
    fieldValues = {};
    for (const fh of entry.fields) fieldValues[fh.name] = fh.get();
  }

  stackPop(id, reindexDialog);

  unmountDialog(id, entry.overlay, entry.container).then(() => {
    registry.delete(id);
    entry.deferred.resolve(buildResult('close', undefined, fieldValues));
  });
}

/**
 * Closes all currently open dialogs, resolving each with action='close'.
 */
function closeAllDialogs() {
  for (const id of registry.keys()) {
    closeDialog(id);
  }
}

export { openDialog, closeDialog, closeAllDialogs };
