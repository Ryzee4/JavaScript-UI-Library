/**
 * alert.js — Alert workflow preset.
 *
 * A thin workflow wrapper over openDialog(). Mirrors the semantics of the
 * native window.alert() but returns a Promise and accepts an options object.
 *
 * The alert preset is intentionally non-blocking: it does not suspend the
 * call stack the way window.alert() does. Callers must await it if they
 * need to wait for acknowledgement.
 *
 * Usage:
 *   await alert({ message: 'Something went wrong.' });
 *   await alert({ title: 'Notice', message: 'File saved.', okLabel: 'Got it' });
 */

import { openDialog } from '../dialog/dialog.js';

// ---------------------------------------------------------------------------
// Default configuration
// ---------------------------------------------------------------------------

const ALERT_DEFAULTS = {
  title:          'Alert',
  message:        '',
  okLabel:        'OK',
  okVariant:      'primary',
  movable:        true,
  closeOnOverlay: false,   // Alerts require explicit acknowledgement
};

// ---------------------------------------------------------------------------
// Preset
// ---------------------------------------------------------------------------

/**
 * @typedef {object} AlertOptions
 * @property {string} [title]          Dialog title. Default: 'Alert'.
 * @property {string} [message]        Body message text.
 * @property {string} [okLabel]        OK button label. Default: 'OK'.
 * @property {string} [okVariant]      OK button CSS variant. Default: 'primary'.
 * @property {boolean} [movable]       Enable drag. Default: true.
 * @property {boolean} [closeOnOverlay] Close on overlay click. Default: false.
 * @property {(id: string) => void} [onOpen] Called with the dialog id once it is open (for closeDialog).
 */

/**
 * Displays an alert dialog and resolves when the user clicks OK or closes.
 *
 * @param {AlertOptions} [opts]
 * @returns {Promise<void>}  Resolves when the dialog is dismissed.
 */
function alert(opts = {}) {
  const options = Object.assign({}, ALERT_DEFAULTS, opts);

  return openDialog({
    title:          options.title,
    message:        options.message,
    movable:        options.movable,
    closeOnOverlay: options.closeOnOverlay,
    onOpen:         options.onOpen,
    buttons: [
      {
        label:   options.okLabel,
        variant: options.okVariant,
        value:   'ok',
      },
    ],
  }).then(function () {
    // Alert resolves with no meaningful value — acknowledgement only
    return undefined;
  });
}

export { alert };
