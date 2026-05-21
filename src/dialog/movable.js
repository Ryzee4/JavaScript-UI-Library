/**
 * movable.js — Header-drag behavior for dialog containers.
 *
 * Attaches pointer-event listeners to a designated drag handle element and
 * translates the dialog container as the user drags. Works via CSS transform
 * so it does not interfere with the container's absolute/fixed positioning.
 *
 * All logic is procedural. No classes, no closures disguised as objects.
 */

// ---------------------------------------------------------------------------
// Public API
// ---------------------------------------------------------------------------

/**
 * @typedef {object} MovableHandle
 * @property {() => void} detach   Removes all event listeners added by attachMovable.
 */

/**
 * Makes a dialog container draggable by its header handle.
 *
 * @param {HTMLElement} container  The element to move (receives CSS transform).
 * @param {HTMLElement} handle     The element whose mousedown initiates dragging.
 * @param {() => void}  onFocus    Called when the user begins dragging (used to promote z-index).
 * @returns {MovableHandle}
 */
function attachMovable(container, handle, onFocus) {
  let isDragging  = false;
  let originX     = 0;
  let originY     = 0;
  let translateX  = 0;
  let translateY  = 0;
  let startX      = 0;
  let startY      = 0;

  function onPointerDown(event) {
    // Only respond to primary button and the handle itself (not close btn inside it)
    if (event.button !== 0) return;
    if (event.target.closest('[data-dialog-close]')) return;

    isDragging = true;
    startX = event.clientX - translateX;
    startY = event.clientY - translateY;
    originX = event.clientX;
    originY = event.clientY;

    handle.setPointerCapture(event.pointerId);
    container.classList.add('dialog-container--dragging');

    onFocus();
    event.preventDefault();
  }

  function onPointerMove(event) {
    if (!isDragging) return;

    translateX = event.clientX - startX;
    translateY = event.clientY - startY;

    container.style.transform = `translate(${translateX}px, ${translateY}px)`;
  }

  function onPointerUp(event) {
    if (!isDragging) return;

    isDragging = false;
    handle.releasePointerCapture(event.pointerId);
    container.classList.remove('dialog-container--dragging');
  }

  handle.addEventListener('pointerdown', onPointerDown);
  handle.addEventListener('pointermove', onPointerMove);
  handle.addEventListener('pointerup',   onPointerUp);
  handle.addEventListener('pointercancel', onPointerUp);

  function detach() {
    handle.removeEventListener('pointerdown', onPointerDown);
    handle.removeEventListener('pointermove', onPointerMove);
    handle.removeEventListener('pointerup',   onPointerUp);
    handle.removeEventListener('pointercancel', onPointerUp);
  }

  return { detach };
}

/**
 * Resets a container's drag translation back to its original position.
 *
 * @param {HTMLElement} container
 */
function resetPosition(container) {
  container.style.transform = '';
}

export { attachMovable, resetPosition };
