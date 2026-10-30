/**
 * contextMenu.js — Anchored popup menu preset.
 *
 * A floating list of clickable items, positioned either at a viewport
 * coordinate (right-click / long-press) or below an anchor element (a "⋯"
 * or "Sort ▾" button). Resolves with the chosen item's `value`, or `null`
 * if dismissed without a choice.
 *
 * Unlike dialogs, context menus:
 *   - are not modal (no overlay, no focus trap)
 *   - dismiss on outside press, Escape, window blur, page scroll (or any
 *     scroll that moves the anchor) and viewport width changes (rotation)
 *   - do not participate in the dialog stack (they live above it, z-index
 *     above dialogs, below toasts)
 *
 * Window blur is what dismisses the menu when the user clicks outside a
 * page that is itself embedded in an iframe — those clicks never reach
 * this document's listeners.
 *
 * Items:
 *   { label, value, disabled?, variant?: 'danger' }
 *   { separator: true }
 *
 * Usage (coordinates):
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
 *
 * Usage (anchored to a button — pressing the button again closes it):
 *   moreBtn.addEventListener('click', async () => {
 *     const choice = await contextMenu({ anchor: moreBtn, items });
 *   });
 */

import { createElement } from '../dialog/dom.js';

// ---------------------------------------------------------------------------
// State (only one menu open at a time — opening a second closes the first)
// ---------------------------------------------------------------------------

/** @type {{ close: () => void } | null} */
let activeMenu = null;

// ---------------------------------------------------------------------------
// Constants
// ---------------------------------------------------------------------------

const VIEWPORT_MARGIN = 4;    // px kept clear between the menu and the viewport edge
const ANCHOR_GAP      = 4;    // px between an anchor element and its menu
const LONG_PRESS_MS   = 500;  // touch hold time that opens attachContextMenu's menu
const LONG_PRESS_SLOP = 10;   // px of finger movement that cancels a long-press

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
  const margin = VIEWPORT_MARGIN;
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

/**
 * Positions a menu below an anchor element, left-aligned with it. Flips
 * above the anchor when there's no room below (and more room above), and
 * right-aligns with the anchor when the menu would overflow the right edge.
 *
 * @param {DOMRect} anchorRect
 * @param {number}  width
 * @param {number}  height
 * @returns {{ x: number, y: number, placement: 'below' | 'above' }}
 */
function fitToAnchor(anchorRect, width, height) {
  const margin = VIEWPORT_MARGIN;
  const vw = window.innerWidth;
  const vh = window.innerHeight;

  const spaceBelow = vh - anchorRect.bottom - ANCHOR_GAP - margin;
  const spaceAbove = anchorRect.top - ANCHOR_GAP - margin;

  let placement = 'below';
  let y = anchorRect.bottom + ANCHOR_GAP;
  if (height > spaceBelow && spaceAbove > spaceBelow) {
    placement = 'above';
    y = anchorRect.top - ANCHOR_GAP - height;
  }

  let x = anchorRect.left;
  if (x + width + margin > vw) x = anchorRect.right - width;

  x = Math.max(margin, Math.min(x, vw - width - margin));
  y = Math.max(margin, y);

  return { x, y, placement };
}

// ---------------------------------------------------------------------------
// Click suppression
// ---------------------------------------------------------------------------

/**
 * Swallows the next click inside `scope`. Used when a press has already done
 * its job (closed the menu via its anchor, or opened it via long-press) and
 * the click the browser synthesizes afterwards must not act a second time.
 * Disarms itself on the next press, so a press that never becomes a click
 * can't eat a later, unrelated one.
 *
 * @param {HTMLElement|null} scope   Only clicks inside this element are swallowed;
 *                                   null swallows the next click anywhere.
 */
function suppressNextClick(scope) {
  function onClick(event) {
    disarm();
    if (scope && !scope.contains(event.target)) return;
    event.preventDefault();
    event.stopPropagation();
  }
  function disarm() {
    document.removeEventListener('click',       onClick, true);
    document.removeEventListener('pointerdown', disarm,  true);
  }
  document.addEventListener('click', onClick, true);
  // Registered after the current press has finished dispatching.
  setTimeout(() => document.addEventListener('pointerdown', disarm, true), 0);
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
 * @property {number}             [x]       Viewport X. Required unless `anchor` is given.
 * @property {number}             [y]       Viewport Y. Required unless `anchor` is given.
 * @property {HTMLElement}        [anchor]  Element to open below (flips above when there's
 *                                          no room). Takes precedence over x/y. Gets
 *                                          aria-expanded while open and focus back on close.
 * @property {ContextMenuItem[]}  items
 */

/**
 * Show a context menu at (x, y) or below an anchor element. Resolves with
 * the chosen value (or null).
 *
 * @param {ContextMenuOptions} opts
 * @returns {Promise<*>}
 */
function contextMenu(opts) {
  // Close any existing menu first.
  if (activeMenu) activeMenu.close();

  const items  = Array.isArray(opts.items) ? opts.items : [];
  const anchor = opts.anchor instanceof Element ? opts.anchor : null;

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
        itemEl.addEventListener('click', () => settle(item.value, true));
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
    if (anchor) {
      const placed = fitToAnchor(anchor.getBoundingClientRect(), rect.width, rect.height);
      menu.style.left = `${placed.x}px`;
      menu.style.top  = `${placed.y}px`;
      if (placed.placement === 'above') menu.classList.add('dialog-menu--above');
    } else {
      const { x, y } = fitToViewport(opts.x, opts.y, rect.width, rect.height);
      menu.style.left = `${x}px`;
      menu.style.top  = `${y}px`;
    }

    const priorFocus = /** @type {HTMLElement|null} */ (document.activeElement);
    const priorExpanded = anchor ? anchor.getAttribute('aria-expanded') : null;
    if (anchor) {
      if (!anchor.hasAttribute('aria-haspopup')) anchor.setAttribute('aria-haspopup', 'menu');
      anchor.setAttribute('aria-expanded', 'true');
    }

    // Trigger animation.
    requestAnimationFrame(() => menu.classList.add('dialog-menu--open'));

    // Initial focus: first selectable item, so keyboard nav works immediately.
    if (selectables.length > 0) selectables[0].focus();
    else menu.focus();

    const openWidth = window.innerWidth;

    // ---------------------------------------------------------------------
    // Dismissal
    // ---------------------------------------------------------------------

    let settled = false;

    /**
     * @param {*}       value
     * @param {boolean} [restoreFocus]  Return focus to the anchor / prior element.
     *                                  Only for Escape and item choice — an outside
     *                                  press has already put focus where the user wants it.
     */
    function settle(value, restoreFocus = false) {
      if (settled) return;
      settled = true;

      document.removeEventListener('pointerdown', onDocPointerDown, true);
      document.removeEventListener('contextmenu', onDocContextMenu, true);
      document.removeEventListener('keydown',     onKeyDown,        true);
      document.removeEventListener('scroll',      onDocScroll,      true);
      window.removeEventListener('blur',          onBlur);
      window.removeEventListener('resize',        onResize);

      if (anchor) {
        if (priorExpanded === null) anchor.setAttribute('aria-expanded', 'false');
        else anchor.setAttribute('aria-expanded', priorExpanded);
      }

      if (restoreFocus) {
        const target = anchor || priorFocus;
        if (target && target.isConnected && typeof target.focus === 'function') target.focus();
      }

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

    function onDocPointerDown(event) {
      if (menu.contains(event.target)) return;
      // Pressing the anchor again toggles the menu closed. Swallow the click
      // that follows so the anchor's own click handler doesn't reopen it.
      if (anchor && anchor.contains(event.target)) suppressNextClick(anchor);
      settle(null);
    }
    function onDocContextMenu(event) {
      // A new right-click anywhere outside dismisses this one (the next call
      // will spawn its own menu).
      if (!menu.contains(event.target)) settle(null);
    }
    function onDocScroll(event) {
      // A fixed-position menu would drift away from what it points at. Only
      // scrolls that move that point count: the page itself, or (anchored)
      // any scroll container holding the anchor.
      const scroller = event.target === document ? document.documentElement : event.target;
      if (!(scroller instanceof Element) || menu.contains(scroller)) return;
      if (scroller === document.documentElement || (anchor && scroller.contains(anchor))) settle(null);
    }
    function onBlur()   { settle(null); }
    function onResize() {
      // Mobile browsers fire resize when the URL bar or on-screen keyboard
      // shows/hides; only a width change (rotation, window resize) moves things.
      if (window.innerWidth !== openWidth) settle(null);
    }

    function onKeyDown(event) {
      if (event.key === 'Escape') {
        event.preventDefault();
        settle(null, true);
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

    // Capture-phase so we beat any handlers on inner elements. pointerdown
    // (not mousedown) so a touch outside closes the menu on contact, the way
    // native mobile menus behave.
    document.addEventListener('pointerdown', onDocPointerDown, true);
    document.addEventListener('contextmenu', onDocContextMenu, true);
    document.addEventListener('keydown',     onKeyDown,        true);
    document.addEventListener('scroll',      onDocScroll,      { capture: true, passive: true });
    window.addEventListener('blur',          onBlur);
    window.addEventListener('resize',        onResize);

    activeMenu = { close: closeNow };
  });
}

/**
 * Convenience helper: bind a context menu to an element's `contextmenu` event.
 * The `getItems` callback can return a static array or be dynamic per click.
 *
 * On touch screens it also opens on long-press, since iOS Safari never fires
 * `contextmenu` for touch. (Android fires it on long-press; whichever comes
 * first wins.) To stop iOS from also showing its text-selection callout,
 * give the target `-webkit-touch-callout: none; user-select: none;`.
 *
 * @param {HTMLElement}                                            target
 * @param {(event: MouseEvent|PointerEvent) => ContextMenuItem[] | Promise<ContextMenuItem[]>} getItems
 * @param {(value: *) => void}                                     [onChoose]   Called only when a non-null value is chosen.
 * @returns {{ detach: () => void }}
 */
function attachContextMenu(target, getItems, onChoose) {
  let pressTimer = null;
  let pressStart = null;
  let openedByLongPress = false;

  async function open(event) {
    const items = await getItems(event);
    if (!Array.isArray(items) || items.length === 0) return;
    const choice = await contextMenu({ x: event.clientX, y: event.clientY, items });
    if (choice !== null && typeof onChoose === 'function') onChoose(choice);
  }

  function handler(event) {
    event.preventDefault();
    cancelPress();
    // Android follows a long-press with its own contextmenu event; the menu is already open.
    if (openedByLongPress) {
      openedByLongPress = false;
      return;
    }
    open(event);
  }

  function cancelPress() {
    if (pressTimer !== null) clearTimeout(pressTimer);
    pressTimer = null;
    pressStart = null;
  }

  function onPointerDown(event) {
    openedByLongPress = false;
    if (event.pointerType !== 'touch' || !event.isPrimary) return;
    cancelPress();
    pressStart = { x: event.clientX, y: event.clientY };
    pressTimer = setTimeout(() => {
      pressTimer = null;
      openedByLongPress = true;
      // The finger lifts over the freshly opened menu; don't let that tap pick an item.
      suppressNextClick(null);
      open(event);
    }, LONG_PRESS_MS);
  }

  function onPointerMove(event) {
    if (!pressStart) return;
    const dx = event.clientX - pressStart.x;
    const dy = event.clientY - pressStart.y;
    if (Math.hypot(dx, dy) > LONG_PRESS_SLOP) cancelPress();
  }

  target.addEventListener('contextmenu',   handler);
  target.addEventListener('pointerdown',   onPointerDown);
  target.addEventListener('pointermove',   onPointerMove);
  target.addEventListener('pointerup',     cancelPress);
  target.addEventListener('pointercancel', cancelPress);

  return {
    detach() {
      cancelPress();
      target.removeEventListener('contextmenu',   handler);
      target.removeEventListener('pointerdown',   onPointerDown);
      target.removeEventListener('pointermove',   onPointerMove);
      target.removeEventListener('pointerup',     cancelPress);
      target.removeEventListener('pointercancel', cancelPress);
    },
  };
}

export { contextMenu, attachContextMenu };
