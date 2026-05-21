/**
 * progress.js — Progress workflow preset.
 *
 * A 4D-style progress dialog: a modal overlay with a title, an optional
 * message line, a determinate or indeterminate progress bar, and an
 * optional Cancel button. Unlike alert/confirm/prompt, this preset does
 * NOT resolve on user interaction alone — the caller drives its lifecycle
 * with .setProgress(), .setMessage(), .done(), and may listen for cancel
 * via the returned promise.
 *
 * The promise returned alongside the handle resolves when the caller
 * invokes .done() and rejects (with reason 'cancel') if the user
 * presses Cancel or Escape — matching how a 4D progress shows during a
 * long-running task and lets the operator abort.
 *
 * Usage (determinate):
 *   const p = progress({ title: 'Importing', message: 'Reading file...', cancelable: true });
 *   for (let i = 0; i <= 100; i++) {
 *     p.setProgress(i);
 *     await tick();
 *   }
 *   p.done();
 *
 * Usage (indeterminate):
 *   const p = progress({ title: 'Working', indeterminate: true });
 *   await doWork();
 *   p.done();
 *
 * Cancel handling:
 *   p.onCancel(() => abortController.abort());
 */

import { createElement, appendChildren } from '../dialog/dom.js';
import { mountDialog, unmountDialog } from '../dialog/lifecycle.js';
import { stackPush, stackPop } from '../dialog/stack.js';
import { attachMovable } from '../dialog/movable.js';

// ---------------------------------------------------------------------------
// ID generation (separate counter from openDialog — kept private)
// ---------------------------------------------------------------------------

let _progressCounter = 0;

function generateProgressId() {
  _progressCounter += 1;
  return `progress-${_progressCounter}`;
}

// ---------------------------------------------------------------------------
// Defaults
// ---------------------------------------------------------------------------

const PROGRESS_DEFAULTS = {
  title:          'Working...',
  message:        '',
  indeterminate:  false,
  initial:        0,          // 0..100
  cancelable:     false,
  cancelLabel:    'Cancel',
  showPercent:    true,
  movable:        true,
};

// ---------------------------------------------------------------------------
// DOM composition
// ---------------------------------------------------------------------------

/**
 * Composes the progress dialog DOM. Mirrors composeDialog() from dom.js but
 * uses dialog-progress-* classes for the bar so it can be styled independently
 * while inheriting the dialog shell.
 *
 * @param {object} opts
 * @returns {{ overlay: HTMLElement, container: HTMLElement, header: HTMLElement, messageEl: HTMLElement, fillEl: HTMLElement, percentEl: HTMLElement, cancelBtn: HTMLButtonElement|null }}
 */
function composeProgress(opts) {
  const { id, title, message, indeterminate, initial, cancelable, cancelLabel, showPercent } = opts;

  const overlay = createElement('div', { role: 'presentation' }, ['dialog-overlay']);

  const container = createElement(
    'div',
    {
      role: 'dialog',
      'aria-modal': 'true',
      'aria-labelledby': `${id}-title`,
      'aria-describedby': `${id}-body`,
      tabindex: '-1',
      'data-dialog-id': id,
    },
    ['dialog-container', 'dialog-container--progress'],
  );

  // Header (no close button — caller controls dismissal)
  const header = createElement('div', { 'data-drag-handle': 'true' }, ['dialog-header']);
  const titleEl = createElement('span', { id: `${id}-title` }, ['dialog-title']);
  titleEl.textContent = title;
  header.appendChild(titleEl);

  // Body
  const body = createElement('div', { id: `${id}-body` }, ['dialog-body']);

  const messageEl = createElement('p', {}, ['dialog-message']);
  messageEl.textContent = message;
  if (!message) messageEl.style.display = 'none';

  // Progress track + fill
  const track = createElement('div', { 'aria-hidden': 'true' }, ['dialog-progress-track']);
  const fillEl = createElement(
    'div',
    { role: 'progressbar', 'aria-valuemin': '0', 'aria-valuemax': '100' },
    ['dialog-progress-fill'],
  );

  if (indeterminate) {
    track.classList.add('dialog-progress-track--indeterminate');
    fillEl.setAttribute('aria-valuetext', 'In progress');
  } else {
    const initialClamped = Math.max(0, Math.min(100, initial));
    fillEl.style.width = `${initialClamped}%`;
    fillEl.setAttribute('aria-valuenow', String(initialClamped));
  }

  track.appendChild(fillEl);

  // Percentage label
  const percentEl = createElement('div', {}, ['dialog-progress-percent']);
  if (showPercent && !indeterminate) {
    percentEl.textContent = `${Math.max(0, Math.min(100, initial))}%`;
  } else {
    percentEl.style.display = 'none';
  }

  appendChildren(body, messageEl, track, percentEl);

  // Footer (only when cancelable)
  let footer = null;
  let cancelBtn = null;
  if (cancelable) {
    footer = createElement('div', {}, ['dialog-footer']);
    cancelBtn = /** @type {HTMLButtonElement} */ (createElement(
      'button',
      { type: 'button', 'data-dialog-action': 'cancel' },
      ['dialog-btn', 'dialog-btn--secondary'],
    ));
    cancelBtn.textContent = cancelLabel;
    footer.appendChild(cancelBtn);
  }

  appendChildren(container, header, body);
  if (footer) container.appendChild(footer);
  overlay.appendChild(container);

  return { overlay, container, header, messageEl, fillEl, percentEl, cancelBtn };
}

// ---------------------------------------------------------------------------
// Public API
// ---------------------------------------------------------------------------

/**
 * @typedef {object} ProgressOptions
 * @property {string}  [title]          Header title. Default: 'Working...'.
 * @property {string}  [message]        Body message text. Default: ''.
 * @property {boolean} [indeterminate]  Render a striped/animated bar with no fixed percentage. Default: false.
 * @property {number}  [initial]        Initial percent (0..100). Default: 0.
 * @property {boolean} [cancelable]     Show a Cancel button + allow Escape to cancel. Default: false.
 * @property {string}  [cancelLabel]    Cancel button label. Default: 'Cancel'.
 * @property {boolean} [showPercent]    Show the textual percentage. Default: true.
 * @property {boolean} [movable]        Allow header drag. Default: true.
 */

/**
 * @typedef {object} ProgressHandle
 * @property {(percent: number) => void} setProgress  Update fill to 0..100. Ignored when indeterminate.
 * @property {(text: string) => void}    setMessage   Replace the body message text.
 * @property {(text: string) => void}    setTitle     Replace the header title text.
 * @property {() => void}                done         Close the dialog (resolves the promise).
 * @property {() => void}                cancel       Programmatically cancel (rejects the promise with 'cancel').
 * @property {(fn: () => void) => void}  onCancel     Register a callback fired when the user cancels.
 * @property {Promise<void>}             promise      Resolves on done(), rejects with 'cancel' on cancel/escape.
 * @property {string}                    id           The unique dialog ID.
 */

/**
 * Opens a progress dialog and returns an imperative handle.
 *
 * @param {ProgressOptions} [opts]
 * @returns {ProgressHandle}
 */
function progress(opts = {}) {
  const options = Object.assign({}, PROGRESS_DEFAULTS, opts);
  const id = generateProgressId();

  const { overlay, container, header, messageEl, fillEl, percentEl, cancelBtn } = composeProgress({
    id,
    title:         options.title,
    message:       options.message,
    indeterminate: options.indeterminate,
    initial:       options.initial,
    cancelable:    options.cancelable,
    cancelLabel:   options.cancelLabel,
    showPercent:   options.showPercent,
  });

  const zIndex = stackPush(id);

  // Promise resolves on done(), rejects on cancel().
  let resolveFn;
  let rejectFn;
  const donePromise = new Promise((res, rej) => { resolveFn = res; rejectFn = rej; });

  const cancelListeners = [];
  function fireCancelListeners() {
    for (const fn of cancelListeners) {
      try { fn(); } catch (_) { /* swallow */ }
    }
  }

  let settled = false;
  let cancelled = false;

  function reindexNoop() { /* progress isn't promoted/reindexed beyond stackPop */ }

  function teardown() {
    if (settled) return;
    settled = true;

    if (cancelBtn) cancelBtn.removeEventListener('click', handleCancelClick);
    lifecycleHandle.detachKeyboard();
    if (movableHandle) movableHandle.detach();

    stackPop(id, reindexNoop);
    unmountDialog(id, overlay, container);
  }

  function done() {
    if (settled) return;
    teardown();
    resolveFn();
  }

  function cancel() {
    if (settled) return;
    cancelled = true;
    fireCancelListeners();
    teardown();
    rejectFn(new Error('cancel'));
  }

  function handleCancelClick() { cancel(); }

  function onEscape() {
    if (options.cancelable) cancel();
    // else: ignore Escape — progress is not user-dismissable
  }

  const lifecycleHandle = mountDialog(id, overlay, container, zIndex, onEscape);

  let movableHandle = null;
  if (options.movable) {
    movableHandle = attachMovable(container, header, function noopFocus() { /* progress never reorders */ });
  }

  if (cancelBtn) {
    cancelBtn.addEventListener('click', handleCancelClick);
    cancelBtn.focus();
  } else {
    container.focus();
  }

  return {
    id,
    promise: donePromise,
    setProgress(percent) {
      if (options.indeterminate) return;
      const clamped = Math.max(0, Math.min(100, Number(percent) || 0));
      fillEl.style.width = `${clamped}%`;
      fillEl.setAttribute('aria-valuenow', String(clamped));
      if (options.showPercent) {
        percentEl.textContent = `${Math.round(clamped)}%`;
      }
    },
    setMessage(text) {
      messageEl.textContent = text || '';
      messageEl.style.display = text ? '' : 'none';
    },
    setTitle(text) {
      const titleEl = header.querySelector('.dialog-title');
      if (titleEl) titleEl.textContent = text || '';
    },
    done,
    cancel,
    onCancel(fn) {
      if (typeof fn === 'function') cancelListeners.push(fn);
    },
  };
}

export { progress };
