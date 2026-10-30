/**
 * resizable.js — South-east corner resize behavior for dialog containers.
 *
 * This is the peer of movable.js: it attaches a pointer-driven resize handle
 * in the bottom-right corner of the dialog. On first interaction it "pins"
 * the container — switches it from flex-centered to fixed positioning at its
 * current viewport coordinates — so subsequent width/height changes grow
 * from the top-left and don't fight the overlay's flex centering.
 *
 * Composes cleanly with movable.js: movable changes `transform: translate(...)`
 * and resizable changes `left/top/width/height`. The two never touch the same
 * property.
 *
 * Once pinned, the stylesheet's max-width / max-height caps are lifted and
 * the size is clamped to the visible viewport here instead, so the dialog
 * can grow past its default max-width but never off-screen (the header
 * and footer stay reachable on phones).
 *
 * Procedural. No classes.
 */

import { createElement } from './dom.js';

// ---------------------------------------------------------------------------
// Constants
// ---------------------------------------------------------------------------

const DEFAULT_MIN_WIDTH  = 280;
const DEFAULT_MIN_HEIGHT = 160;
const VIEWPORT_MARGIN    = 8;   // px kept between the dialog and the viewport edge

// ---------------------------------------------------------------------------
// Public API
// ---------------------------------------------------------------------------

/**
 * @typedef {object} ResizableHandle
 * @property {() => void} detach   Removes the handle and all listeners.
 */

/**
 * @typedef {object} ResizableOptions
 * @property {number} [minWidth]   Minimum pixel width. Default 280.
 * @property {number} [minHeight]  Minimum pixel height. Default 160.
 */

/**
 * Adds an SE-corner resize handle to a dialog container.
 *
 * @param {HTMLElement}     container
 * @param {ResizableOptions} [opts]
 * @returns {ResizableHandle}
 */
function attachResizable(container, opts = {}) {
  const minWidth  = opts.minWidth  || DEFAULT_MIN_WIDTH;
  const minHeight = opts.minHeight || DEFAULT_MIN_HEIGHT;

  const handle = createElement(
    'div',
    { 'aria-hidden': 'true', 'data-resize-handle': 'se' },
    ['dialog-resize-handle', 'dialog-resize-handle--se'],
  );
  container.appendChild(handle);
  container.classList.add('dialog-container--resizable');

  let pinned = false;

  function pin() {
    if (pinned) return;
    pinned = true;
    const rect = container.getBoundingClientRect();
    container.style.position = 'fixed';
    container.style.left   = `${rect.left}px`;
    container.style.top    = `${rect.top}px`;
    container.style.width  = `${rect.width}px`;
    container.style.height = `${rect.height}px`;
    container.style.margin = '0';
    container.style.maxWidth  = 'none';
    container.style.maxHeight = 'none';
  }

  let startX  = 0;
  let startY  = 0;
  let startW  = 0;
  let startH  = 0;
  let maxW    = 0;
  let maxH    = 0;

  function onPointerDown(event) {
    if (event.button !== 0) return;

    pin();

    const rect = container.getBoundingClientRect();
    startX = event.clientX;
    startY = event.clientY;
    startW = rect.width;
    startH = rect.height;
    // rect includes any movable.js translate, so this is the true on-screen room.
    maxW = window.innerWidth  - rect.left - VIEWPORT_MARGIN;
    maxH = window.innerHeight - rect.top  - VIEWPORT_MARGIN;

    handle.setPointerCapture(event.pointerId);
    container.classList.add('dialog-container--resizing');

    event.preventDefault();
    // Stop the pointerdown from promoting the stack repeatedly mid-resize.
    event.stopPropagation();
  }

  function onPointerMove(event) {
    if (!handle.hasPointerCapture(event.pointerId)) return;

    const dx = event.clientX - startX;
    const dy = event.clientY - startY;

    container.style.width  = `${clamp(startW + dx, minWidth,  maxW)}px`;
    container.style.height = `${clamp(startH + dy, minHeight, maxH)}px`;
  }

  function onPointerUp(event) {
    if (handle.hasPointerCapture(event.pointerId)) {
      handle.releasePointerCapture(event.pointerId);
    }
    container.classList.remove('dialog-container--resizing');
  }

  handle.addEventListener('pointerdown',   onPointerDown);
  handle.addEventListener('pointermove',   onPointerMove);
  handle.addEventListener('pointerup',     onPointerUp);
  handle.addEventListener('pointercancel', onPointerUp);

  function detach() {
    handle.removeEventListener('pointerdown',   onPointerDown);
    handle.removeEventListener('pointermove',   onPointerMove);
    handle.removeEventListener('pointerup',     onPointerUp);
    handle.removeEventListener('pointercancel', onPointerUp);
    if (handle.parentNode) handle.parentNode.removeChild(handle);
    container.classList.remove('dialog-container--resizable');
    container.classList.remove('dialog-container--resizing');
  }

  return { detach };
}

/**
 * Clamps a size to [min, max]. When the viewport is smaller than the
 * minimum, fitting on screen wins.
 *
 * @param {number} value
 * @param {number} min
 * @param {number} max
 * @returns {number}
 */
function clamp(value, min, max) {
  return Math.min(Math.max(value, min), Math.max(max, 0));
}

export { attachResizable };
