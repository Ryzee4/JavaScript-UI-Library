/**
 * promise.js — Promise orchestration for dialog resolution.
 *
 * Each open dialog is backed by exactly one Promise. This module provides
 * the factory that creates the deferred pattern (resolve/reject exposed
 * externally) used by the lifecycle to settle the promise at the right time.
 */

// ---------------------------------------------------------------------------
// Types
// ---------------------------------------------------------------------------

/**
 * @typedef {object} DialogDeferred
 * @property {Promise<DialogResult>}              promise
 * @property {(result: DialogResult) => void}     resolve
 * @property {(reason?: any) => void}             reject
 */

/**
 * @typedef {object} DialogResult
 * @property {string}          action       Button value, or one of the dismissal actions:
 *                                          'close' (× button / overlay click),
 *                                          'escape' (Escape key),
 *                                          'programmatic' (closeDialog / closeAllDialogs).
 * @property {string|undefined} inputValue  Present for prompt-style dialogs.
 * @property {Object<string,*>|undefined} fieldValues  Present for form (multi-field) dialogs.
 * @property {boolean}         confirmed    False for any dismissal action, true otherwise.
 */

// ---------------------------------------------------------------------------
// Dismissal actions
// ---------------------------------------------------------------------------

/** Actions that mean "closed without choosing a button". */
const DISMISS_ACTIONS = new Set(['close', 'escape', 'programmatic']);

// ---------------------------------------------------------------------------
// Public API
// ---------------------------------------------------------------------------

/**
 * Creates an externally-resolvable Promise (deferred pattern).
 *
 * @returns {DialogDeferred}
 */
function createDeferred() {
  let resolve;
  let reject;

  const promise = new Promise((res, rej) => {
    resolve = res;
    reject  = rej;
  });

  return { promise, resolve, reject };
}

/**
 * Normalises raw button orchestration output into a structured DialogResult.
 *
 * @param {string}                          action
 * @param {string|undefined}                inputValue
 * @param {Object<string,*>|undefined}      [fieldValues]
 * @returns {DialogResult}
 */
function buildResult(action, inputValue, fieldValues) {
  const dismissed = DISMISS_ACTIONS.has(action);
  return {
    action,
    inputValue:  inputValue  !== undefined ? inputValue  : undefined,
    fieldValues: fieldValues !== undefined ? fieldValues : undefined,
    confirmed:   !dismissed,
  };
}

export { createDeferred, buildResult, DISMISS_ACTIONS };
