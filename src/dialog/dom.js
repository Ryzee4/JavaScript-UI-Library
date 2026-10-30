/**
 * dom.js — Explicit DOM composition for dialog elements.
 *
 * All dialog structure is built procedurally via DOM APIs.
 * No innerHTML or HTML string injection is used anywhere in this module.
 */

// ---------------------------------------------------------------------------
// Element factories
// ---------------------------------------------------------------------------

/**
 * Creates and configures a generic element.
 *
 * @param {string} tag
 * @param {Record<string, string>} [attrs]
 * @param {string[]} [classNames]
 * @returns {HTMLElement}
 */
function createElement(tag, attrs = {}, classNames = []) {
  const el = document.createElement(tag);

  for (const [key, value] of Object.entries(attrs)) {
    el.setAttribute(key, value);
  }

  for (const name of classNames) {
    el.classList.add(name);
  }

  return el;
}

/**
 * Appends one or more children to a parent element.
 *
 * @param {HTMLElement} parent
 * @param {...HTMLElement} children
 * @returns {HTMLElement} parent
 */
function appendChildren(parent, ...children) {
  for (const child of children) {
    parent.appendChild(child);
  }
  return parent;
}

// ---------------------------------------------------------------------------
// Overlay
// ---------------------------------------------------------------------------

/**
 * Creates the backdrop overlay element.
 *
 * @returns {HTMLElement}
 */
function createOverlay() {
  return createElement('div', { role: 'presentation' }, ['dialog-overlay']);
}

// ---------------------------------------------------------------------------
// Dialog shell
// ---------------------------------------------------------------------------

/**
 * Creates the outermost dialog container.
 *
 * @param {string} id  Unique dialog ID used for aria linkage.
 * @returns {HTMLElement}
 */
function createContainer(id) {
  return createElement(
    'div',
    {
      role: 'dialog',
      'aria-modal': 'true',
      'aria-labelledby': `${id}-title`,
      'aria-describedby': `${id}-body`,
      tabindex: '-1',
      'data-dialog-id': id,
    },
    ['dialog-container'],
  );
}

/**
 * Creates the draggable header bar.
 *
 * @param {string} id         Dialog ID for aria linkage.
 * @param {string} [title]    Optional title text.
 * @returns {HTMLElement}
 */
function createHeader(id, title = '') {
  const header = createElement('div', { 'data-drag-handle': 'true' }, ['dialog-header']);

  const titleEl = createElement('span', { id: `${id}-title` }, ['dialog-title']);
  titleEl.textContent = title;

  const closeBtn = createElement(
    'button',
    { type: 'button', 'aria-label': 'Close dialog', 'data-dialog-close': 'true' },
    ['dialog-close'],
  );
  closeBtn.textContent = '×';

  appendChildren(header, titleEl, closeBtn);
  return header;
}

/**
 * Creates the scrollable body section.
 *
 * @param {string} id          Dialog ID for aria linkage.
 * @param {string} [message]   Optional plain-text message.
 * @returns {HTMLElement}
 */
function createBody(id, message = '') {
  const body = createElement('div', { id: `${id}-body` }, ['dialog-body']);

  if (message) {
    const p = createElement('p', {}, ['dialog-message']);
    p.textContent = message;
    body.appendChild(p);
  }

  return body;
}

/**
 * Creates a text input element for prompt-style dialogs.
 *
 * @param {string}  [defaultValue]
 * @param {string}  [placeholder]
 * @param {boolean} [hasSubmit]   Whether Enter submits the dialog.
 * @returns {HTMLInputElement}
 */
function createInput(defaultValue = '', placeholder = '', hasSubmit = false) {
  const attrs = { type: 'text', value: defaultValue, placeholder };
  // Mobile keyboards label their return key from this; Enter submits (see buttons.js).
  if (hasSubmit) attrs.enterkeyhint = 'done';
  const input = createElement('input', attrs, ['dialog-input']);
  return /** @type {HTMLInputElement} */ (input);
}

/**
 * Creates the footer row that holds action buttons.
 *
 * @returns {HTMLElement}
 */
function createFooter() {
  return createElement('div', {}, ['dialog-footer']);
}

// ---------------------------------------------------------------------------
// Form fields (consumed by the `form` preset and any future multi-input dialog)
// ---------------------------------------------------------------------------

/**
 * @typedef {object} FieldDef
 * @property {string}                                                 name             Returned-values key.
 * @property {string}                                                 [label]          Visible label text.
 * @property {'text'|'number'|'password'|'email'|'textarea'|'checkbox'|'select'} [type] Default 'text'.
 * @property {*}                                                      [defaultValue]
 * @property {string}                                                 [placeholder]
 * @property {boolean}                                                [required]
 * @property {boolean}                                                [autofocus]
 * @property {string}                                                 [autocomplete]   Passed through to the control (e.g. 'email', 'off').
 * @property {Array<{value:string, label:string}>}                    [options]        For 'select'.
 * @property {number}                                                 [rows]           For 'textarea'. Default 3.
 * @property {number}                                                 [min]            For 'number'.
 * @property {number}                                                 [max]            For 'number'.
 * @property {number}                                                 [step]           For 'number'.
 */

/**
 * @typedef {object} FieldHandle
 * @property {HTMLElement} row     Wrapper row appended into the body.
 * @property {HTMLElement} control The interactive control (input/select/textarea).
 * @property {HTMLElement} errorEl Validation message element (hidden while valid).
 * @property {FieldDef}    def     The field definition the row was built from.
 * @property {string}      name
 * @property {() => *}     get     Reads the current value (boolean | number | string | null).
 */

/**
 * Builds a single labeled field row.
 *
 * @param {FieldDef} field
 * @param {string}   controlId   Unique DOM id for the control (label + error linkage).
 * @param {boolean}  [hasSubmit] Whether Enter in a single-line field submits the dialog.
 * @returns {FieldHandle}
 */
function createField(field, controlId, hasSubmit = false) {
  const {
    name,
    label = '',
    type = 'text',
    defaultValue,
    placeholder = '',
    required = false,
    autofocus = false,
    autocomplete,
    options = [],
    rows = 3,
    min,
    max,
    step,
  } = field;

  const row = createElement('div', {}, ['dialog-form-field', `dialog-form-field--${type}`]);
  const errorId = `${controlId}-error`;

  let control;

  if (type === 'checkbox') {
    // Inline layout: [checkbox] label
    const wrap = createElement('label', {}, ['dialog-form-label', 'dialog-form-label--inline']);
    control = /** @type {HTMLInputElement} */ (createElement(
      'input',
      { type: 'checkbox', id: controlId, 'data-field-name': name },
      ['dialog-form-checkbox'],
    ));
    if (defaultValue) control.checked = true;
    if (autofocus) control.setAttribute('data-autofocus', 'true');

    const span = createElement('span', {}, []);
    span.textContent = label || name;

    wrap.appendChild(control);
    wrap.appendChild(span);
    row.appendChild(wrap);
  } else {
    if (label) {
      const labelEl = createElement('label', { for: controlId }, ['dialog-form-label']);
      labelEl.textContent = label;
      row.appendChild(labelEl);
    }

    if (type === 'textarea') {
      control = /** @type {HTMLTextAreaElement} */ (createElement(
        'textarea',
        { id: controlId, 'data-field-name': name, rows: String(rows), placeholder },
        ['dialog-form-control'],
      ));
      if (defaultValue != null) control.value = String(defaultValue);
    } else if (type === 'select') {
      control = /** @type {HTMLSelectElement} */ (createElement(
        'select',
        { id: controlId, 'data-field-name': name },
        ['dialog-form-control'],
      ));
      for (const opt of options) {
        const optEl = createElement('option', { value: String(opt.value) }, []);
        optEl.textContent = opt.label;
        if (defaultValue != null && String(opt.value) === String(defaultValue)) {
          optEl.selected = true;
        }
        control.appendChild(optEl);
      }
    } else {
      const attrs = {
        type,
        id: controlId,
        'data-field-name': name,
        value: defaultValue != null ? String(defaultValue) : '',
        placeholder,
      };
      if (min  != null) attrs.min  = String(min);
      if (max  != null) attrs.max  = String(max);
      if (step != null) attrs.step = String(step);
      // Mobile keyboards label their return key from this; Enter submits (see buttons.js).
      if (hasSubmit) attrs.enterkeyhint = 'done';
      control = createElement('input', attrs, ['dialog-form-control']);
    }

    if (autofocus) control.setAttribute('data-autofocus', 'true');
    row.appendChild(control);
  }

  if (required) control.required = true;
  if (autocomplete != null) control.setAttribute('autocomplete', String(autocomplete));
  control.setAttribute('aria-describedby', errorId);

  // Always present so aria-describedby resolves; hidden until validation fails.
  const errorEl = createElement('div', { id: errorId, 'aria-live': 'polite' }, ['dialog-form-error']);
  errorEl.hidden = true;
  row.appendChild(errorEl);

  function get() {
    if (type === 'checkbox') return control.checked;
    if (type === 'number') {
      const v = control.value;
      if (v === '') return null;
      const n = Number(v);
      return Number.isFinite(n) ? n : null;
    }
    return control.value;
  }

  return { row, control, errorEl, def: field, name, get };
}

/**
 * Creates a single action button.
 *
 * @param {object} opts
 * @param {string}   opts.label      Visible button text.
 * @param {string}   opts.variant    CSS variant class ('primary' | 'secondary' | 'danger').
 * @param {string}   [opts.value]    Data value attached to the button.
 * @param {boolean}  [opts.submit]   Marks the submit button: validates fields and is triggered by Enter.
 * @returns {HTMLButtonElement}
 */
function createButton({ label, variant = 'primary', value = '', submit = false }) {
  const attrs = { type: 'button', 'data-dialog-action': value };
  if (submit) attrs['data-dialog-submit'] = 'true';

  const btn = createElement('button', attrs, ['dialog-btn', `dialog-btn--${variant}`]);
  btn.textContent = label;
  return /** @type {HTMLButtonElement} */ (btn);
}

// ---------------------------------------------------------------------------
// Composed dialog structure
// ---------------------------------------------------------------------------

/**
 * @typedef {object} DialogNodes
 * @property {HTMLElement}      overlay
 * @property {HTMLElement}      container
 * @property {HTMLElement}      header
 * @property {HTMLElement}      body
 * @property {HTMLElement}      footer
 * @property {HTMLInputElement|null} input
 * @property {FieldHandle[]}    fields
 */

/**
 * Composes the complete dialog DOM tree and returns all named nodes.
 * Nothing is attached to the document here — that is the lifecycle's job.
 *
 * @param {object} opts
 * @param {string}   opts.id
 * @param {string}   [opts.title]
 * @param {string}   [opts.message]
 * @param {boolean}  [opts.hasInput]
 * @param {string}   [opts.inputDefault]
 * @param {string}   [opts.inputPlaceholder]
 * @param {FieldDef[]} [opts.fields]
 * @param {Array<{label:string, variant:string, value:string, submit?:boolean}>} opts.buttons
 * @returns {DialogNodes}
 */
function composeDialog(opts) {
  const {
    id,
    title = '',
    message = '',
    hasInput = false,
    inputDefault = '',
    inputPlaceholder = '',
    fields = [],
    buttons = [],
  } = opts;

  const overlay   = createOverlay();
  const container = createContainer(id);
  const header    = createHeader(id, title);
  const body      = createBody(id, message);
  const footer    = createFooter();

  const hasSubmit = buttons.some((b) => b.submit);

  let input = null;
  if (hasInput) {
    input = createInput(inputDefault, inputPlaceholder, hasSubmit);
    body.appendChild(input);
  }

  /** @type {FieldHandle[]} */
  const fieldHandles = [];
  if (fields.length > 0) {
    const form = createElement('div', {}, ['dialog-form']);
    fields.forEach((f, i) => {
      const handle = createField(f, `${id}-field-${i}`, hasSubmit);
      form.appendChild(handle.row);
      fieldHandles.push(handle);
    });
    body.appendChild(form);
  }

  for (const btnOpts of buttons) {
    footer.appendChild(createButton(btnOpts));
  }

  appendChildren(container, header, body, footer);
  overlay.appendChild(container);

  return { overlay, container, header, body, footer, input, fields: fieldHandles };
}

export {
  createElement,
  appendChildren,
  createOverlay,
  createContainer,
  createHeader,
  createBody,
  createInput,
  createField,
  createFooter,
  createButton,
  composeDialog,
};
