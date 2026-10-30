/**
 * buttons.js — Button orchestration for dialog instances.
 *
 * Wires footer buttons and the close button to a resolution callback.
 * Each button carries a `data-dialog-action` attribute that is forwarded
 * as the resolved value so the Promise layer can act on it without knowing
 * DOM structure.
 *
 * Enter in a single-line text field triggers the button marked
 * `data-dialog-submit`, through the same callback a click would use.
 */

// ---------------------------------------------------------------------------
// Enter-to-submit
// ---------------------------------------------------------------------------

/** Input types where Enter means "submit", as in a native <form>. */
const SUBMITTING_INPUT_TYPES = new Set([
  'text', 'password', 'email', 'number', 'search', 'tel', 'url',
]);

/**
 * Whether an Enter keydown on this event should submit the dialog.
 * Textareas (newline), selects, checkboxes and buttons keep their own
 * Enter behavior; IME composition (e.g. confirming a Japanese candidate)
 * must not submit either.
 *
 * @param {KeyboardEvent} event
 * @returns {boolean}
 */
function isSubmitEnter(event) {
  if (event.key !== 'Enter') return false;
  if (event.isComposing || event.keyCode === 229) return false;
  if (event.shiftKey || event.altKey || event.ctrlKey || event.metaKey) return false;

  const target = event.target;
  return target instanceof HTMLInputElement && SUBMITTING_INPUT_TYPES.has(target.type);
}

// ---------------------------------------------------------------------------
// Public API
// ---------------------------------------------------------------------------

/**
 * @callback ResolveCallback
 * @param {string} action   The `data-dialog-action` value of the clicked button
 *                          (or of the submit button, on Enter), or the string
 *                          `'close'` for the × button.
 * @param {string} [inputValue]  Present only when the dialog contains an input.
 */

/**
 * Attaches click listeners to all dialog action buttons, plus the
 * Enter-to-submit keydown listener.
 * Returns a detach function to clean up listeners on teardown.
 *
 * @param {HTMLElement}        container  The dialog container element.
 * @param {HTMLInputElement|null} input   Optional input field (prompt dialogs).
 * @param {ResolveCallback}    resolve    Called with (action, inputValue?) on any button click.
 * @returns {{ detach: () => void }}
 */
function orchestrateButtons(container, input, resolve) {
  function handleClick(event) {
    const btn = event.target.closest('[data-dialog-action], [data-dialog-close]');
    if (!btn) return;

    const isClose  = btn.hasAttribute('data-dialog-close');
    const action   = isClose ? 'close' : btn.getAttribute('data-dialog-action');
    const inputVal = input ? input.value : undefined;

    resolve(action, inputVal);
  }

  function handleKeydown(event) {
    if (!isSubmitEnter(event)) return;

    const submitBtn = container.querySelector('[data-dialog-submit]');
    if (!submitBtn || submitBtn.disabled) return;

    event.preventDefault();
    resolve(submitBtn.getAttribute('data-dialog-action'), input ? input.value : undefined);
  }

  container.addEventListener('click',   handleClick);
  container.addEventListener('keydown', handleKeydown);

  function detach() {
    container.removeEventListener('click',   handleClick);
    container.removeEventListener('keydown', handleKeydown);
  }

  return { detach };
}

/**
 * Focuses the first actionable element inside the dialog container.
 * Priority:
 *   1. [data-autofocus]
 *   2. The legacy single .dialog-input (prompt preset)
 *   3. First focusable inside .dialog-body (form preset, custom bodies)
 *   4. First footer button
 *   5. The container itself
 *
 * @param {HTMLElement}        container
 * @param {HTMLInputElement|null} input
 */
function focusInitial(container, input) {
  const autofocus = container.querySelector('[data-autofocus]');

  if (autofocus) {
    autofocus.focus();
    if (typeof autofocus.select === 'function') {
      try { autofocus.select(); } catch (_) { /* not all inputs support select */ }
    }
    return;
  }

  if (input) {
    input.focus();
    input.select();
    return;
  }

  const body = container.querySelector('.dialog-body');
  if (body) {
    const bodyFocusable = body.querySelector(
      'input:not([disabled]):not([type="hidden"]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])',
    );
    if (bodyFocusable) {
      bodyFocusable.focus();
      if (typeof bodyFocusable.select === 'function') {
        try { bodyFocusable.select(); } catch (_) { /* ignore */ }
      }
      return;
    }
  }

  const firstBtn = container.querySelector('.dialog-btn');
  if (firstBtn) {
    firstBtn.focus();
    return;
  }

  container.focus();
}

export { orchestrateButtons, focusInitial };
