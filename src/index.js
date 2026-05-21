/**
 * index.js — Public entry point for the dialog library.
 *
 * Dialog Runtime (infrastructure):
 *   openDialog        — open any dialog imperatively
 *   closeDialog       — close a specific dialog by id
 *   closeAllDialogs   — close every open dialog
 *
 * Workflow Presets (ergonomic wrappers):
 *   alert             — acknowledgement dialog
 *   confirm           — yes/no dialog
 *   prompt            — single-input dialog
 *   form              — multi-field dialog (text/number/select/checkbox/textarea)
 *   progress          — driven progress bar
 *   toast             — transient corner notification
 *   dismissAllToasts  — clear every visible toast
 *   busy              — target-attached busy mask (ExtJS-style LoadMask)
 *   contextMenu       — anchored popup menu, resolves with chosen value
 *   attachContextMenu — bind a contextmenu listener to an element
 */

export { openDialog, closeDialog, closeAllDialogs } from './dialog/dialog.js';
export { alert }                       from './presets/alert.js';
export { confirm }                     from './presets/confirm.js';
export { prompt }                      from './presets/prompt.js';
export { form }                        from './presets/form.js';
export { progress }                    from './presets/progress.js';
export { toast, dismissAllToasts }     from './presets/toast.js';
export { busy }                        from './presets/busy.js';
export { contextMenu, attachContextMenu } from './presets/contextMenu.js';
