/**
 * form.js — Multi-field form workflow preset.
 *
 * The big brother of `prompt`. Builds a dialog with an arbitrary set of
 * labeled fields (text, number, password, email, textarea, checkbox,
 * select) and resolves with a values object keyed by each field's `name`.
 *
 * Like prompt/confirm, this is a pure wrapper around openDialog — the
 * preset itself never touches the DOM. composeDialog (in dom.js) builds
 * the field rows from the `fields` config, dialog.js validates them when
 * the submit button (or Enter in a single-line field) fires, snapshots
 * their values on settle, and we just reshape the result here.
 *
 * Validation: `required` (any type; whitespace-only text counts as empty,
 * an unchecked required checkbox is missing), number `min` / `max` / `step`,
 * and email format. Cancel, ×, Escape and overlay click skip validation.
 *
 * Usage:
 *   const result = await form({
 *     title: 'Edit User',
 *     fields: [
 *       { name: 'firstName', label: 'First name', type: 'text', defaultValue: 'Ada', required: true },
 *       { name: 'age',       label: 'Age',        type: 'number', min: 0, max: 120, defaultValue: 30 },
 *       { name: 'role',      label: 'Role',       type: 'select',
 *         options: [{ value: 'admin', label: 'Admin' }, { value: 'user', label: 'User' }],
 *         defaultValue: 'user' },
 *       { name: 'active',    label: 'Active',     type: 'checkbox', defaultValue: true },
 *       { name: 'notes',     label: 'Notes',      type: 'textarea', rows: 4 },
 *     ],
 *   });
 *
 *   if (result.confirmed) console.log(result.values);
 */

import { openDialog } from '../dialog/dialog.js';

// ---------------------------------------------------------------------------
// Default configuration
// ---------------------------------------------------------------------------

const FORM_DEFAULTS = {
  title:          'Form',
  message:        '',
  fields:         [],
  submitLabel:    'OK',
  submitVariant:  'primary',
  cancelLabel:    'Cancel',
  cancelVariant:  'secondary',
  movable:        true,
  resizable:      false,
  closeOnOverlay: false,
};

// ---------------------------------------------------------------------------
// Preset
// ---------------------------------------------------------------------------

/**
 * @typedef {object} FormResult
 * @property {boolean}                   confirmed  True if the user clicked submit.
 * @property {Object<string,*>|null}     values     The values map keyed by field name, or null on cancel/close.
 * @property {string}                    action     'submit' | 'cancel' | 'close' | 'escape' | 'programmatic'.
 */

/**
 * @typedef {object} FormOptions
 * @property {string}           [title]
 * @property {string}           [message]
 * @property {import('../dialog/dom.js').FieldDef[]} fields
 * @property {string}           [submitLabel]
 * @property {string}           [submitVariant]
 * @property {string}           [cancelLabel]
 * @property {string}           [cancelVariant]
 * @property {boolean}          [movable]
 * @property {boolean}          [resizable]
 * @property {boolean}          [closeOnOverlay]
 * @property {(id: string) => void} [onOpen]  Called with the dialog id once it is open (for closeDialog).
 */

/**
 * Displays a multi-field form dialog and resolves with the field values.
 *
 * @param {FormOptions} opts
 * @returns {Promise<FormResult>}
 */
function form(opts = {}) {
  const options = Object.assign({}, FORM_DEFAULTS, opts);

  // Auto-focus the first non-checkbox field if no field opted into autofocus.
  const fields = options.fields.map((f) => ({ ...f }));
  const hasExplicitAutofocus = fields.some((f) => f.autofocus);
  if (!hasExplicitAutofocus) {
    const idx = fields.findIndex((f) => (f.type || 'text') !== 'checkbox');
    if (idx !== -1) fields[idx].autofocus = true;
  }

  return openDialog({
    title:          options.title,
    message:        options.message,
    fields,
    movable:        options.movable,
    resizable:      options.resizable,
    closeOnOverlay: options.closeOnOverlay,
    onOpen:         options.onOpen,
    buttons: [
      { label: options.cancelLabel, variant: options.cancelVariant, value: 'cancel' },
      { label: options.submitLabel, variant: options.submitVariant, value: 'submit', submit: true },
    ],
  }).then(function (result) {
    const confirmed = result.action === 'submit';
    return {
      confirmed,
      values: confirmed ? (result.fieldValues || {}) : null,
      action: result.action,
    };
  });
}

export { form };
