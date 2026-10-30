/**
 * prompt.js — Prompt workflow preset.
 *
 * Mirrors the semantics of window.prompt() but is Promise-based and accepts
 * a structured options object. Enter in the input submits.
 *
 * Usage:
 *   const result = await prompt({ message: 'Enter your name:' });
 *   if (result.confirmed) console.log(result.value);
 *
 *   const result = await prompt({
 *     title:       'Rename File',
 *     message:     'New file name:',
 *     defaultValue:'report.pdf',
 *     placeholder: 'filename.ext',
 *     submitLabel: 'Rename',
 *   });
 */

import { openDialog } from '../dialog/dialog.js';

// ---------------------------------------------------------------------------
// Default configuration
// ---------------------------------------------------------------------------

const PROMPT_DEFAULTS = {
  title:          'Input',
  message:        '',
  defaultValue:   '',
  placeholder:    '',
  submitLabel:    'OK',
  submitVariant:  'primary',
  cancelLabel:    'Cancel',
  cancelVariant:  'secondary',
  movable:        true,
  closeOnOverlay: false,
};

// ---------------------------------------------------------------------------
// Preset
// ---------------------------------------------------------------------------

/**
 * @typedef {object} PromptOptions
 * @property {string} [title]          Dialog title. Default: 'Input'.
 * @property {string} [message]        Body message / label text.
 * @property {string} [defaultValue]   Pre-filled input value.
 * @property {string} [placeholder]    Input placeholder text.
 * @property {string} [submitLabel]    Submit button label. Default: 'OK'.
 * @property {string} [submitVariant]  Submit button CSS variant. Default: 'primary'.
 * @property {string} [cancelLabel]    Cancel button label. Default: 'Cancel'.
 * @property {string} [cancelVariant]  Cancel button CSS variant. Default: 'secondary'.
 * @property {boolean} [movable]       Enable drag. Default: true.
 * @property {boolean} [closeOnOverlay] Close on overlay click. Default: false.
 * @property {(id: string) => void} [onOpen] Called with the dialog id once it is open (for closeDialog).
 */

/**
 * @typedef {object} PromptResult
 * @property {boolean}         confirmed  True if the user clicked submit.
 * @property {string|null}     value      The input value, or null if cancelled.
 * @property {string}          action     'submit' | 'cancel' | 'close' | 'escape' | 'programmatic'.
 */

/**
 * Displays a prompt dialog with a text input. Resolves with a PromptResult.
 *
 * @param {PromptOptions} [opts]
 * @returns {Promise<PromptResult>}
 */
function prompt(opts = {}) {
  const options = Object.assign({}, PROMPT_DEFAULTS, opts);

  return openDialog({
    title:            options.title,
    message:          options.message,
    hasInput:         true,
    inputDefault:     options.defaultValue,
    inputPlaceholder: options.placeholder,
    movable:          options.movable,
    closeOnOverlay:   options.closeOnOverlay,
    onOpen:           options.onOpen,
    buttons: [
      {
        label:   options.cancelLabel,
        variant: options.cancelVariant,
        value:   'cancel',
      },
      {
        label:   options.submitLabel,
        variant: options.submitVariant,
        value:   'submit',
        submit:  true,
      },
    ],
  }).then(function (result) {
    const confirmed = result.action === 'submit';
    return {
      confirmed,
      value:  confirmed ? (result.inputValue ?? '') : null,
      action: result.action,
    };
  });
}

export { prompt };
