/**
 * validation.js — Field validation for dialogs with form fields.
 *
 * Runs when the dialog's submit action fires (button click or Enter).
 * Dismissal actions (Cancel, ×, Escape, overlay click, programmatic close)
 * never reach this module.
 *
 * Constraint checks are delegated to the browser's ValidityState, so
 * `required`, number `min` / `max` / `step`, and email format behave
 * exactly as they would in a native <form>. Only the messages are ours:
 * we render them inline (aria-invalid + a visible, aria-described error)
 * instead of relying on the browser's tooltip bubbles, which never appear
 * because dialogs don't use a <form> element.
 *
 * Knows only the field handles it receives.
 */

// ---------------------------------------------------------------------------
// Messages
// ---------------------------------------------------------------------------

/**
 * Returns the error message for a field, or '' when the field is valid.
 *
 * @param {import('./dom.js').FieldHandle} handle
 * @returns {string}
 */
function getFieldError(handle) {
  const { control, def } = handle;
  const validity = control.validity;

  // A number input holding unparseable text reports value '' — say so
  // before the emptiness check below mistakes it for a missing value.
  if (validity && validity.badInput) {
    return def.type === 'number' ? 'Enter a number.' : 'Enter a valid value.';
  }

  // Native `required` accepts whitespace-only text; treat it as missing.
  const isTextual = control.type !== 'checkbox' && def.type !== 'select';
  if (def.required && isTextual && control.value.trim() === '') {
    return 'This field is required.';
  }

  if (!validity || validity.valid) return '';

  if (validity.valueMissing) {
    return def.type === 'checkbox' ? 'This box must be checked.' : 'This field is required.';
  }
  if (validity.typeMismatch)    return def.type === 'email' ? 'Enter a valid email address.' : 'Enter a valid value.';
  if (validity.rangeUnderflow)  return `Must be at least ${def.min}.`;
  if (validity.rangeOverflow)   return `Must be at most ${def.max}.`;
  if (validity.stepMismatch)    return `Must be in steps of ${def.step != null ? def.step : 1}.`;
  if (validity.tooShort)        return `Must be at least ${control.minLength} characters.`;
  if (validity.tooLong)         return `Must be at most ${control.maxLength} characters.`;
  if (validity.patternMismatch) return 'Enter a value in the expected format.';

  return control.validationMessage || 'Enter a valid value.';
}

// ---------------------------------------------------------------------------
// Error display
// ---------------------------------------------------------------------------

/**
 * Marks a field invalid and shows its message.
 *
 * @param {import('./dom.js').FieldHandle} handle
 * @param {string} message
 */
function showFieldError(handle, message) {
  handle.control.setAttribute('aria-invalid', 'true');
  handle.row.classList.add('dialog-form-field--invalid');
  handle.errorEl.textContent = message;
  handle.errorEl.hidden = false;
}

/**
 * Clears a field's invalid state.
 *
 * @param {import('./dom.js').FieldHandle} handle
 */
function clearFieldError(handle) {
  handle.control.removeAttribute('aria-invalid');
  handle.row.classList.remove('dialog-form-field--invalid');
  handle.errorEl.textContent = '';
  handle.errorEl.hidden = true;
}

// ---------------------------------------------------------------------------
// Public API
// ---------------------------------------------------------------------------

/**
 * Validates every field, marking each invalid one. Focuses the first
 * invalid field and returns false; returns true when all fields pass.
 *
 * @param {import('./dom.js').FieldHandle[]} handles
 * @returns {boolean}
 */
function validateFields(handles) {
  let firstInvalid = null;

  for (const handle of handles) {
    const message = getFieldError(handle);
    if (message) {
      showFieldError(handle, message);
      if (!firstInvalid) firstInvalid = handle;
    } else {
      clearFieldError(handle);
    }
  }

  if (firstInvalid) {
    firstInvalid.control.focus();
    if (typeof firstInvalid.row.scrollIntoView === 'function') {
      firstInvalid.row.scrollIntoView({ block: 'nearest' });
    }
    return false;
  }

  return true;
}

/**
 * Clears a field's error as soon as the user edits it, so a stale message
 * doesn't linger while they fix the value. Re-validation happens on the
 * next submit.
 *
 * @param {import('./dom.js').FieldHandle[]} handles
 * @returns {{ detach: () => void }}
 */
function attachErrorClearing(handles) {
  const bindings = [];

  for (const handle of handles) {
    function onEdit() {
      if (handle.control.hasAttribute('aria-invalid')) clearFieldError(handle);
    }
    handle.control.addEventListener('input',  onEdit);
    handle.control.addEventListener('change', onEdit);
    bindings.push({ control: handle.control, onEdit });
  }

  function detach() {
    for (const { control, onEdit } of bindings) {
      control.removeEventListener('input',  onEdit);
      control.removeEventListener('change', onEdit);
    }
  }

  return { detach };
}

export { validateFields, attachErrorClearing, getFieldError };
