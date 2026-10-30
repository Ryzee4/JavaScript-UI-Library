/**
 * toast.js — Toast notification preset.
 *
 * A 4D-style non-blocking notification that animates in from a corner of
 * the viewport, stays for a configurable duration, then animates out.
 * Multiple toasts stack in a single container per position.
 *
 * Toasts do NOT trap focus, do NOT lock scroll, and are not part of the
 * dialog stack — they coexist with dialogs and never steal interaction.
 *
 * Usage:
 *   toast('Saved.');
 *   toast('Network error', { type: 'error', duration: 6000 });
 *   const t = toast('Working...', { type: 'info', duration: 0 });  // sticky
 *   t.dismiss();
 *
 * Types: 'info' (default), 'success', 'warning', 'error'.
 * Positions: 'top-right' (default), 'top-left', 'bottom-right', 'bottom-left',
 *            'top-center', 'bottom-center'.
 */

import { createElement, appendChildren } from '../dialog/dom.js';

// ---------------------------------------------------------------------------
// Defaults
// ---------------------------------------------------------------------------

const TOAST_DEFAULTS = {
  type:        'info',
  duration:    3500,           // ms; 0 or negative = sticky (must be dismissed manually)
  position:    'top-right',
  dismissible: true,           // show a close (×) button
  title:       '',             // optional bold header line
};

const VALID_TYPES = new Set(['info', 'success', 'warning', 'error']);
const VALID_POSITIONS = new Set([
  'top-right', 'top-left', 'bottom-right', 'bottom-left', 'top-center', 'bottom-center',
]);

// ---------------------------------------------------------------------------
// Container per position (lazy)
// ---------------------------------------------------------------------------

/** @type {Map<string, HTMLElement>} position → container element */
const containers = new Map();

/**
 * Returns (or creates) the toast container element for the given position.
 *
 * @param {string} position
 * @returns {HTMLElement}
 */
function getContainer(position) {
  let el = containers.get(position);
  if (el && document.body.contains(el)) return el;

  el = createElement('div', { 'aria-live': 'polite', 'aria-atomic': 'false' }, [
    'dialog-toast-container',
    `dialog-toast-container--${position}`,
  ]);
  document.body.appendChild(el);
  containers.set(position, el);
  return el;
}

// ---------------------------------------------------------------------------
// Live toast registry (id → dismiss)
// ---------------------------------------------------------------------------

/**
 * Every toast on screen, keyed by id. dismissAllToasts() calls these
 * directly, so non-dismissible toasts animate out and clear their timers
 * exactly like dismissible ones.
 *
 * @type {Map<string, () => void>}
 */
const liveToasts = new Map();

// ---------------------------------------------------------------------------
// Toast element
// ---------------------------------------------------------------------------

let _toastCounter = 0;
function generateToastId() {
  _toastCounter += 1;
  return `toast-${_toastCounter}`;
}

/**
 * Builds a single toast element.
 *
 * @param {string} id
 * @param {string} type
 * @param {string} title
 * @param {string} message
 * @param {boolean} dismissible
 * @returns {{ root: HTMLElement, closeBtn: HTMLButtonElement|null }}
 */
function buildToast(id, type, title, message, dismissible) {
  const root = createElement(
    'div',
    { role: type === 'error' || type === 'warning' ? 'alert' : 'status', 'data-toast-id': id },
    ['dialog-toast', `dialog-toast--${type}`],
  );

  const body = createElement('div', {}, ['dialog-toast-body']);

  if (title) {
    const titleEl = createElement('div', {}, ['dialog-toast-title']);
    titleEl.textContent = title;
    body.appendChild(titleEl);
  }

  const msgEl = createElement('div', {}, ['dialog-toast-message']);
  msgEl.textContent = message;
  body.appendChild(msgEl);

  root.appendChild(body);

  let closeBtn = null;
  if (dismissible) {
    closeBtn = /** @type {HTMLButtonElement} */ (createElement(
      'button',
      { type: 'button', 'aria-label': 'Dismiss notification' },
      ['dialog-toast-close'],
    ));
    closeBtn.textContent = '×';
    root.appendChild(closeBtn);
  }

  return { root, closeBtn };
}

// ---------------------------------------------------------------------------
// Public API
// ---------------------------------------------------------------------------

/**
 * @typedef {object} ToastOptions
 * @property {'info'|'success'|'warning'|'error'} [type]   Severity / color. Default: 'info'.
 * @property {number}  [duration]    Auto-dismiss timeout in ms. <=0 keeps it sticky. Default: 3500.
 * @property {string}  [position]    Corner anchor. Default: 'top-right'.
 * @property {boolean} [dismissible] Show a × close button. Default: true.
 * @property {string}  [title]       Optional bold title line.
 */

/**
 * @typedef {object} ToastHandle
 * @property {string}   id
 * @property {() => void} dismiss
 */

/**
 * Show a toast notification.
 *
 * @param {string} message
 * @param {ToastOptions} [opts]
 * @returns {ToastHandle}
 */
function toast(message, opts = {}) {
  const options = Object.assign({}, TOAST_DEFAULTS, opts);

  const type = VALID_TYPES.has(options.type) ? options.type : 'info';
  const position = VALID_POSITIONS.has(options.position) ? options.position : 'top-right';

  const id = generateToastId();
  const { root, closeBtn } = buildToast(id, type, options.title, message != null ? String(message) : '', options.dismissible);

  const container = getContainer(position);

  // For bottom positions, prepend so newest is closest to the edge — matches 4D.
  if (position.startsWith('bottom-')) {
    container.insertBefore(root, container.firstChild);
  } else {
    container.appendChild(root);
  }

  // Trigger entrance animation on next frame.
  requestAnimationFrame(() => {
    root.classList.add('dialog-toast--open');
  });

  let dismissed = false;
  let timeoutId = null;

  function dismiss() {
    if (dismissed) return;
    dismissed = true;
    liveToasts.delete(id);

    if (timeoutId !== null) {
      clearTimeout(timeoutId);
      timeoutId = null;
    }

    root.classList.remove('dialog-toast--open');
    root.classList.add('dialog-toast--closing');

    function cleanup(event) {
      if (event && event.target !== root) return;
      root.removeEventListener('transitionend', cleanup);
      if (root.parentNode) root.parentNode.removeChild(root);

      // If container empty, remove from DOM so it doesn't intercept clicks.
      if (container.childElementCount === 0 && container.parentNode) {
        container.parentNode.removeChild(container);
        containers.delete(position);
      }
    }

    root.addEventListener('transitionend', cleanup);
    // Fallback in case no transition fires
    setTimeout(() => cleanup({ target: root }), 400);
  }

  if (closeBtn) closeBtn.addEventListener('click', dismiss);

  // Pause-on-hover for non-sticky toasts so users can read long messages.
  if (options.duration > 0) {
    let remaining = options.duration;
    let startedAt = Date.now();

    function startTimer() {
      if (dismissed) return;
      startedAt = Date.now();
      timeoutId = setTimeout(dismiss, remaining);
    }

    function pauseTimer() {
      if (timeoutId === null) return;
      clearTimeout(timeoutId);
      timeoutId = null;
      remaining -= Date.now() - startedAt;
      if (remaining < 0) remaining = 0;
    }

    root.addEventListener('mouseenter', pauseTimer);
    root.addEventListener('mouseleave', startTimer);

    startTimer();
  }

  liveToasts.set(id, dismiss);

  return { id, dismiss };
}

/**
 * Dismiss every toast currently on screen, dismissible or not. Each one
 * animates out and has its auto-dismiss timer cleared.
 */
function dismissAllToasts() {
  // Snapshot: dismiss() removes its own entry.
  for (const dismiss of Array.from(liveToasts.values())) {
    dismiss();
  }
}

export { toast, dismissAllToasts };
