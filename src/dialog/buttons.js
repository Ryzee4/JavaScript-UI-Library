/**
 * buttons.js — Button orchestration for dialog instances.
 *
 * Wires footer buttons and the close button to a resolution callback.
 * Each button carries a `data-dialog-action` attribute that is forwarded
 * as the resolved value so the Promise layer can act on it without knowing
 * DOM structure.
 */

// ---------------------------------------------------------------------------
// Public API
// ---------------------------------------------------------------------------

/**
 * @callback ResolveCallback
 * @param {string} action   The `data-dialog-action` value of the clicked button,
 *                          or the string `'close'` for the × button.
 * @param {string} [inputValue]  Present only when the dialog contains an input.
 */

/**
 * Attaches click listeners to all dialog action buttons.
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

  container.addEventListener('click', handleClick);

  function detach() {
    container.removeEventListener('click', handleClick);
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
