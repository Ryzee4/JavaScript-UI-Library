/**
 * confirm.js — Confirm workflow preset.
 *
 * Mirrors the semantics of window.confirm() but is Promise-based and accepts
 * a structured options object instead of a bare string.
 *
 * Usage:
 *   const confirmed = await confirm({ message: 'Delete this file?' });
 *
 *   const result = await confirm({
 *     title:         'Destructive Action',
 *     message:       'This cannot be undone.',
 *     confirmLabel:  'Delete',
 *     confirmVariant:'danger',
 *     cancelLabel:   'Keep',
 *   });
 */

import { openDialog } from '../dialog/dialog.js';

// ---------------------------------------------------------------------------
// Default configuration
// ---------------------------------------------------------------------------

const CONFIRM_DEFAULTS = {
  title:          'Confirm',
  message:        '',
  confirmLabel:   'OK',
  confirmVariant: 'primary',
  cancelLabel:    'Cancel',
  cancelVariant:  'secondary',
  movable:        true,
  closeOnOverlay: false,   // Requires an explicit choice
};

// ---------------------------------------------------------------------------
// Preset
// ---------------------------------------------------------------------------

/**
 * @typedef {object} ConfirmOptions
 * @property {string} [title]           Dialog title. Default: 'Confirm'.
 * @property {string} [message]         Body message text.
 * @property {string} [confirmLabel]    Confirm button label. Default: 'OK'.
 * @property {string} [confirmVariant]  Confirm button CSS variant. Default: 'primary'.
 * @property {string} [cancelLabel]     Cancel button label. Default: 'Cancel'.
 * @property {string} [cancelVariant]   Cancel button CSS variant. Default: 'secondary'.
 * @property {boolean} [movable]        Enable drag. Default: true.
 * @property {boolean} [closeOnOverlay] Close on overlay click. Default: false.
 * @property {(id: string) => void} [onOpen] Called with the dialog id once it is open (for closeDialog).
 */

/**
 * @typedef {object} ConfirmResult
 * @property {boolean} confirmed   True if the user clicked the confirm button.
 * @property {string}  action      Raw action string ('confirm' | 'cancel' | 'close' | 'escape' | 'programmatic').
 */

/**
 * Displays a confirmation dialog. Resolves with a ConfirmResult.
 *
 * @param {ConfirmOptions} [opts]
 * @returns {Promise<ConfirmResult>}
 */
function confirm(opts = {}) {
  const options = Object.assign({}, CONFIRM_DEFAULTS, opts);

  return openDialog({
    title:          options.title,
    message:        options.message,
    movable:        options.movable,
    closeOnOverlay: options.closeOnOverlay,
    onOpen:         options.onOpen,
    buttons: [
      {
        label:   options.cancelLabel,
        variant: options.cancelVariant,
        value:   'cancel',
      },
      {
        label:   options.confirmLabel,
        variant: options.confirmVariant,
        value:   'confirm',
      },
    ],
  }).then(function (result) {
    return {
      confirmed: result.action === 'confirm',
      action:    result.action,
    };
  });
}

export { confirm };
