/**
 * contextMenu.js — Anchored popup menu preset.
 *
 * A floating list of clickable items at a viewport coordinate. Resolves
 * with the chosen item's `value`, or `null` if dismissed without a choice.
 *
 * Unlike dialogs, context menus:
 *   - are not modal (no overlay, no focus trap)
 *   - dismiss on outside click and on Escape
 *   - do not participate in the dialog stack (they live above it, z-index
 *     above dialogs, below toasts)
 *
 * Items:
 *   { label, value, disabled?, variant?: 'danger' }
 *   { separator: true }
 *
 * Usage:
 *   element.addEventListener('contextmenu', async (event) => {
 *     event.preventDefault();
 *     const choice = await contextMenu({
 *       x: event.clientX,
 *       y: event.clientY,
 *       items: [
 *         { label: 'Open',   value: 'open' },
 *         { label: 'Rename', value: 'rename' },
 *         { separator: true },
 *         { label: 'Delete', value: 'delete', variant: 'danger' },
 *       ],
 *     });
 *     if (choice) handleChoice(choice);
 *   });
 */

import { createElement } from '../dialog/dom.js';

// ---------------------------------------------------------------------------
// State (only one menu open at a time — opening a second closes the first)
// ---------------------------------------------------------------------------

/** @type {{ close: () => void } | null} */
let activeMenu = null;

// ---------------------------------------------------------------------------
// Geometry
// ---------------------------------------------------------------------------

/**
 * Clamps (x, y) so the menu fits inside the viewport. Flips around the anchor
 * point if there isn't enough room in the natural direction.
 *
 * @param {number} x
 * @param {number} y
 * @param {number} width
 * @param {number} height
 * @returns {{ x: number, y: number }}
 */
function fitToViewport(x, y, width, height) {
  const margin = 4;
  const vw = window.innerWidth;
  const vh = window.innerHeight;

  let nx = x;
  let ny = y;

  if (nx + width + margin > vw) nx = Math.max(margin, x - width);
  if (ny + height + margin > vh) ny = Math.max(margin, y - height);

  if (nx < margin) nx = margin;
  if (ny < margin) ny = margin;

  return { x: nx, y: ny };
}

// ---------------------------------------------------------------------------
// Public API
// ---------------------------------------------------------------------------

/**
 * @typedef {object} ContextMenuItem
 * @property {string}   [label]
 * @property {*}        [value]
 * @property {boolean}  [disabled]
 * @property {string}   [variant]    'danger' applies the danger color.
 * @property {boolean}  [separator]  Renders a horizontal rule; ignores other fields.
 */

/**
 * @typedef {object} ContextMenuOptions
 * @property {number}             x      Viewport X.
 * @property {number}             y      Viewport Y.
 * @property {ContextMenuItem[]}  items
 */

/**
 * Show a context menu at (x, y). Resolves with the chosen value (or null).
 *
 * @param {ContextMenuOptions} opts
 * @returns {Promise<*>}
 */
function contextMenu(opts) {
  // Close any existing menu first.
  if (activeMenu) activeMenu.close();

  const items = Array.isArray(opts.items) ? opts.items : [];

  return new Promise((resolve) => {
    const menu = createElement(
      'div',
      { role: 'menu', tabindex: '-1' },
      ['dialog-menu'],
    );

    // Build items, keep references to selectable elements for keyboard nav.
    const selectables = [];

    for (const item of items) {
      if (item.separator) {
        menu.appendChild(createElement('div', { role: 'separator' }, ['dialog-menu-separator']));
        continue;
      }

      const classes = ['dialog-menu-item'];
      if (item.variant)  classes.push(`dialog-menu-item--${item.variant}`);
      if (item.disabled) classes.push('dialog-menu-item--disabled');

      const itemEl = createElement(
        'div',
        {
          role: 'menuitem',
          tabindex: item.disabled ? '-1' : '0',
          'aria-disabled': item.disabled ? 'true' : 'false',
        },
        classes,
      );
      itemEl.textContent = item.label != null ? String(item.label) : '';

      if (!item.disabled) {
        itemEl.addEventListener('click', () => settle(item.value));
        selectables.push(itemEl);
      }

      menu.appendChild(itemEl);
    }

    // Position offscreen first so we can measure, then move.
    menu.style.position = 'fixed';
    menu.style.left = '-9999px';
    menu.style.top  = '-9999px';
    document.body.appendChild(menu);

    const rect = menu.getBoundingClientRect();
    const { x, y } = fitToViewport(opts.x, opts.y, rect.width, rect.height);
    menu.style.left = `${x}px`;
    menu.style.top  = `${y}px`;

    // Trigger animation.
    requestAnimationFrame(() => menu.classList.add('dialog-menu--open'));

    // Initial focus: first selectable item, so keyboard nav works immediately.
    if (selectables.length > 0) selectables[0].focus();
    else menu.focus();

    // ---------------------------------------------------------------------
    // Dismissal
    // ---------------------------------------------------------------------

    let settled = false;

    function settle(value) {
      if (settled) return;
      settled = true;

      document.removeEventListener('mousedown',   onDocMouseDown,  true);
      document.removeEventListener('contextmenu', onDocContextMenu, true);
      document.removeEventListener('keydown',     onKeyDown,        true);
      window.removeEventListener('blur',          onBlur);
      window.removeEventListener('resize',        onResize);

      menu.classList.remove('dialog-menu--open');
      menu.classList.add('dialog-menu--closing');

      let cleaned = false;
      function cleanup() {
        if (cleaned) return;
        cleaned = true;
        if (menu.parentNode) menu.parentNode.removeChild(menu);
        if (activeMenu && activeMenu.close === closeNow) activeMenu = null;
        resolve(value === undefined ? null : value);
      }

      menu.addEventListener('transitionend', function onEnd(event) {
        if (event.target !== menu) return;
        menu.removeEventListener('transitionend', onEnd);
        cleanup();
      });
      setTimeout(cleanup, 200);
    }

    function closeNow() { settle(null); }

    function onDocMouseDown(event) {
      if (!menu.contains(event.target)) settle(null);
    }
    function onDocContextMenu(event) {
      // A new right-click anywhere outside dismisses this one (the next call
      // will spawn its own menu).
      if (!menu.contains(event.target)) settle(null);
    }
    function onBlur()   { settle(null); }
    function onResize() { settle(null); }

    function onKeyDown(event) {
      if (event.key === 'Escape') {
        event.preventDefault();
        settle(null);
        return;
      }

      if (selectables.length === 0) return;

      const active = document.activeElement;
      const idx = selectables.indexOf(active);

      if (event.key === 'ArrowDown') {
        event.preventDefault();
        const next = selectables[(idx + 1 + selectables.length) % selectables.length];
        if (next) next.focus();
      } else if (event.key === 'ArrowUp') {
        event.preventDefault();
        const prev = selectables[(idx - 1 + selectables.length) % selectables.length];
        if (prev) prev.focus();
      } else if (event.key === 'Enter' || event.key === ' ') {
        if (idx !== -1) {
          event.preventDefault();
          active.click();
        }
      } else if (event.key === 'Home') {
        event.preventDefault();
        selectables[0].focus();
      } else if (event.key === 'End') {
        event.preventDefault();
        selectables[selectables.length - 1].focus();
      }
    }

    // Capture-phase so we beat any handlers on inner elements.
    document.addEventListener('mousedown',   onDocMouseDown,  true);
    document.addEventListener('contextmenu', onDocContextMenu, true);
    document.addEventListener('keydown',     onKeyDown,        true);
    window.addEventListener('blur',          onBlur);
    window.addEventListener('resize',        onResize);

    activeMenu = { close: closeNow };
  });
}

/**
 * Convenience helper: bind a context menu to an element's `contextmenu` event.
 * The `getItems` callback can return a static array or be dynamic per click.
 *
 * @param {HTMLElement}                                            target
 * @param {(event: MouseEvent) => ContextMenuItem[] | Promise<ContextMenuItem[]>} getItems
 * @param {(value: *) => void}                                     [onChoose]   Called only when a non-null value is chosen.
 * @returns {{ detach: () => void }}
 */
function attachContextMenu(target, getItems, onChoose) {
  async function handler(event) {
    event.preventDefault();
    const items = await getItems(event);
    if (!Array.isArray(items) || items.length === 0) return;
    const choice = await contextMenu({ x: event.clientX, y: event.clientY, items });
    if (choice !== null && typeof onChoose === 'function') onChoose(choice);
  }

  target.addEventListener('contextmenu', handler);

  return {
    detach() { target.removeEventListener('contextmenu', handler); },
  };
}

export { contextMenu, attachContextMenu };
