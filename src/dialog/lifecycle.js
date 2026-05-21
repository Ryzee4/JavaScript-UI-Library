/**
 * lifecycle.js — Modal mount, unmount, and animation sequencing.
 *
 * Handles:
 *   - Inserting dialog nodes into the DOM
 *   - CSS-class-driven open/close animation
 *   - Body scroll-lock management
 *   - Returning control to the prior focused element on close
 *   - Keyboard trap (Tab cycling) and Escape key binding
 */

// ---------------------------------------------------------------------------
// Internal state
// ---------------------------------------------------------------------------

/** @type {Map<string, HTMLElement>} id → previously focused element */
const priorFocusMap = new Map();

/** @type {number} Tracks how many dialogs are open to manage scroll lock */
let openCount = 0;

// ---------------------------------------------------------------------------
// Focusable query
// ---------------------------------------------------------------------------

const FOCUSABLE_SELECTORS = [
  'a[href]',
  'button:not([disabled])',
  'input:not([disabled])',
  'select:not([disabled])',
  'textarea:not([disabled])',
  '[tabindex]:not([tabindex="-1"])',
].join(', ');

/**
 * Returns all focusable elements within a container, in DOM order.
 *
 * @param {HTMLElement} container
 * @returns {HTMLElement[]}
 */
function getFocusableElements(container) {
  return Array.from(container.querySelectorAll(FOCUSABLE_SELECTORS));
}

// ---------------------------------------------------------------------------
// Keyboard trap
// ---------------------------------------------------------------------------

/**
 * Creates a keydown handler that traps Tab focus inside the container
 * and calls the provided escape callback on Escape key.
 *
 * @param {HTMLElement}  container
 * @param {() => void}   onEscape
 * @returns {(event: KeyboardEvent) => void}
 */
function createKeyboardTrap(container, onEscape) {
  return function handleKeydown(event) {
    if (event.key === 'Escape') {
      event.preventDefault();
      onEscape();
      return;
    }

    if (event.key !== 'Tab') return;

    const focusable = getFocusableElements(container);
    if (focusable.length === 0) {
      event.preventDefault();
      return;
    }

    const first = focusable[0];
    const last  = focusable[focusable.length - 1];

    if (event.shiftKey) {
      if (document.activeElement === first) {
        event.preventDefault();
        last.focus();
      }
    } else {
      if (document.activeElement === last) {
        event.preventDefault();
        first.focus();
      }
    }
  };
}

// ---------------------------------------------------------------------------
// Scroll lock
// ---------------------------------------------------------------------------

function lockScroll() {
  openCount++;
  if (openCount === 1) {
    document.body.style.overflow = 'hidden';
  }
}

function unlockScroll() {
  openCount = Math.max(0, openCount - 1);
  if (openCount === 0) {
    document.body.style.overflow = '';
  }
}

// ---------------------------------------------------------------------------
// Mount
// ---------------------------------------------------------------------------

/**
 * @typedef {object} MountedDialog
 * @property {() => void} detachKeyboard   Removes the keyboard trap listener.
 */

/**
 * Mounts a composed dialog overlay into the document body and triggers the
 * open animation on the next frame. Saves the currently focused element so
 * it can be restored on unmount.
 *
 * @param {string}      id
 * @param {HTMLElement} overlay      The root overlay node from composeDialog.
 * @param {HTMLElement} container    The inner dialog container node.
 * @param {number}      zIndex       Computed z-index from the stack.
 * @param {() => void}  onEscape     Called when the user presses Escape.
 * @returns {MountedDialog}
 */
function mountDialog(id, overlay, container, zIndex, onEscape) {
  // Save prior focus
  priorFocusMap.set(id, /** @type {HTMLElement} */ (document.activeElement));

  // Apply z-index
  overlay.style.zIndex = String(zIndex);

  // Attach keyboard trap
  const keyboardHandler = createKeyboardTrap(container, onEscape);
  container.addEventListener('keydown', keyboardHandler);

  // Mount into DOM
  document.body.appendChild(overlay);

  // Trigger open animation (rAF ensures transition fires after paint)
  requestAnimationFrame(() => {
    overlay.classList.add('dialog-overlay--open');
    container.classList.add('dialog-container--open');
  });

  lockScroll();

  function detachKeyboard() {
    container.removeEventListener('keydown', keyboardHandler);
  }

  return { detachKeyboard };
}

// ---------------------------------------------------------------------------
// Unmount
// ---------------------------------------------------------------------------

/**
 * Triggers the close animation then removes the overlay from the DOM,
 * restores focus to the prior element, and releases the scroll lock.
 *
 * @param {string}      id
 * @param {HTMLElement} overlay
 * @param {HTMLElement} container
 * @returns {Promise<void>}  Resolves when the DOM node has been removed.
 */
function unmountDialog(id, overlay, container) {
  return new Promise((resolve) => {
    overlay.classList.remove('dialog-overlay--open');
    container.classList.remove('dialog-container--open');
    container.classList.add('dialog-container--closing');

    function onTransitionEnd(event) {
      // Wait for the container's own transition, not a child element's
      if (event.target !== container) return;

      container.removeEventListener('transitionend', onTransitionEnd);
      overlay.remove();

      // Restore focus
      const prior = priorFocusMap.get(id);
      if (prior && typeof prior.focus === 'function') {
        prior.focus();
      }
      priorFocusMap.delete(id);

      unlockScroll();
      resolve();
    }

    container.addEventListener('transitionend', onTransitionEnd);

    // Fallback: if no transition is defined, resolve after a short delay
    setTimeout(() => {
      if (document.body.contains(overlay)) {
        container.removeEventListener('transitionend', onTransitionEnd);
        overlay.remove();

        const prior = priorFocusMap.get(id);
        if (prior && typeof prior.focus === 'function') prior.focus();
        priorFocusMap.delete(id);

        unlockScroll();
        resolve();
      }
    }, 400);
  });
}

/**
 * Updates the z-index of a mounted overlay (used during stack reindexing).
 *
 * @param {HTMLElement} overlay
 * @param {number}      zIndex
 */
function applyZIndex(overlay, zIndex) {
  overlay.style.zIndex = String(zIndex);
}

export { mountDialog, unmountDialog, applyZIndex };
