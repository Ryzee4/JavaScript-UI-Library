/**
 * stack.js — Dialog stack management.
 *
 * Maintains an ordered list of active dialog IDs and assigns z-index values
 * so that the most recently opened dialog always renders on top.
 * The stack is a pure procedural module with no external dependencies.
 */

// ---------------------------------------------------------------------------
// Constants
// ---------------------------------------------------------------------------

const BASE_Z_INDEX = 1000;
const Z_STEP       = 10;

// ---------------------------------------------------------------------------
// Private state
// ---------------------------------------------------------------------------

/** @type {string[]} Ordered list of active dialog IDs (bottom → top). */
const stack = [];

// ---------------------------------------------------------------------------
// Public API
// ---------------------------------------------------------------------------

/**
 * Pushes a dialog ID onto the stack and returns its computed z-index.
 *
 * @param {string} id
 * @returns {number}
 */
function stackPush(id) {
  stack.push(id);
  return computeZIndex(stack.length - 1);
}

/**
 * Removes a dialog ID from the stack (at any position) and re-indexes
 * all remaining dialogs' z-index values via the provided callback.
 *
 * @param {string}                    id
 * @param {(id:string, z:number)=>void} reindexCallback   Called for every
 *        dialog that remains in the stack so callers can update the DOM.
 */
function stackPop(id, reindexCallback) {
  const idx = stack.indexOf(id);
  if (idx === -1) return;

  stack.splice(idx, 1);

  for (let i = 0; i < stack.length; i++) {
    reindexCallback(stack[i], computeZIndex(i));
  }
}

/**
 * Promotes an existing dialog to the top of the stack and re-indexes all
 * remaining dialogs via the provided callback.
 *
 * @param {string}                    id
 * @param {(id:string, z:number)=>void} reindexCallback
 */
function stackPromote(id, reindexCallback) {
  const idx = stack.indexOf(id);
  if (idx === -1 || idx === stack.length - 1) return;

  stack.splice(idx, 1);
  stack.push(id);

  for (let i = 0; i < stack.length; i++) {
    reindexCallback(stack[i], computeZIndex(i));
  }
}

/**
 * Returns the number of currently open dialogs.
 *
 * @returns {number}
 */
function stackSize() {
  return stack.length;
}

/**
 * Returns whether a dialog ID is currently in the stack.
 *
 * @param {string} id
 * @returns {boolean}
 */
function stackHas(id) {
  return stack.includes(id);
}

/**
 * Returns the ID of the topmost dialog, or null if the stack is empty.
 *
 * @returns {string|null}
 */
function stackTop() {
  return stack.length > 0 ? stack[stack.length - 1] : null;
}

// ---------------------------------------------------------------------------
// Internal helpers
// ---------------------------------------------------------------------------

/**
 * Computes the z-index for a given stack position.
 *
 * @param {number} position  0-based index in the stack array.
 * @returns {number}
 */
function computeZIndex(position) {
  return BASE_Z_INDEX + position * Z_STEP;
}

export {
  stackPush,
  stackPop,
  stackPromote,
  stackSize,
  stackHas,
  stackTop,
};
