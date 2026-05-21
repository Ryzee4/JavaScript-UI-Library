/**
 * busy.js — Target-attached busy mask.
 *
 * ExtJS-style LoadMask: a translucent overlay with a spinner and message
 * scoped to a specific DOM element (a card, a panel, a form) instead of
 * the whole viewport. Use this when only part of the UI is loading and
 * you don't want to take over the entire page (which is what `progress()`
 * does).
 *
 * Unlike progress/dialog presets, this:
 *   - is NOT in the dialog stack (no z-index management, no focus trap)
 *   - does NOT lock body scroll
 *   - does NOT return a Promise — it returns an imperative handle
 *
 * Usage:
 *   const m = busy(document.getElementById('user-card'), { message: 'Loading...' });
 *   await fetchUser();
 *   m.done();
 *
 *   // Update the message mid-flight:
 *   m.setMessage('Almost there...');
 *
 *   // Or cover the whole viewport:
 *   const m = busy(document.body, { message: 'Saving...' });
 */

import { createElement } from '../dialog/dom.js';

// ---------------------------------------------------------------------------
// Defaults
// ---------------------------------------------------------------------------

const BUSY_DEFAULTS = {
  message: '',     // empty = spinner only
  spinner: true,
};

// ---------------------------------------------------------------------------
// Public API
// ---------------------------------------------------------------------------

/**
 * @typedef {object} BusyOptions
 * @property {string}  [message]  Optional caption shown under the spinner.
 * @property {boolean} [spinner]  Show the spinner. Default true.
 */

/**
 * @typedef {object} BusyHandle
 * @property {(text: string) => void} setMessage   Replace the caption.
 * @property {() => void}             done         Remove the mask.
 */

/**
 * Attach a busy mask to a target element.
 *
 * @param {HTMLElement} target
 * @param {BusyOptions} [opts]
 * @returns {BusyHandle}
 */
function busy(target, opts = {}) {
  if (!target || !(target instanceof Element)) {
    throw new TypeError('busy(target, opts): target must be an Element');
  }

  const options = Object.assign({}, BUSY_DEFAULTS, opts);

  // Ensure the target can host an absolutely-positioned child.
  // We restore the original inline value on done() so we don't pollute styles.
  const priorInlinePosition = target.style.position;
  const computedPosition = getComputedStyle(target).position;
  let positionPatched = false;
  if (computedPosition === 'static') {
    target.style.position = 'relative';
    positionPatched = true;
  }

  const mask = createElement('div', { 'aria-busy': 'true', 'aria-live': 'polite' }, ['dialog-busy-mask']);

  if (options.spinner) {
    const sp = createElement('div', { 'aria-hidden': 'true' }, ['dialog-busy-spinner']);
    mask.appendChild(sp);
  }

  const msgEl = createElement('div', {}, ['dialog-busy-message']);
  if (options.message) {
    msgEl.textContent = options.message;
  } else {
    msgEl.style.display = 'none';
  }
  mask.appendChild(msgEl);

  target.appendChild(mask);

  // Animate in on next frame.
  requestAnimationFrame(() => {
    mask.classList.add('dialog-busy-mask--open');
  });

  let done = false;

  function cleanup() {
    if (mask.parentNode) mask.parentNode.removeChild(mask);
    if (positionPatched) {
      target.style.position = priorInlinePosition;
    }
  }

  return {
    setMessage(text) {
      if (done) return;
      if (text) {
        msgEl.textContent = text;
        msgEl.style.display = '';
      } else {
        msgEl.textContent = '';
        msgEl.style.display = 'none';
      }
    },
    done() {
      if (done) return;
      done = true;

      mask.classList.remove('dialog-busy-mask--open');
      mask.classList.add('dialog-busy-mask--closing');

      let cleaned = false;
      function once() {
        if (cleaned) return;
        cleaned = true;
        cleanup();
      }

      mask.addEventListener('transitionend', function onEnd(event) {
        if (event.target !== mask) return;
        mask.removeEventListener('transitionend', onEnd);
        once();
      });
      // Fallback if no transition fires (e.g. reduced motion / display:none ancestor)
      setTimeout(once, 300);
    },
  };
}

export { busy };
