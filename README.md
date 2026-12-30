# LiteGrid

A TypeScript data grid for the browser with virtual scrolling, grouped rows,
editable cells, spreadsheet selection, and Excel export.

## Installation

```sh
npm install litegrid-core
```

## Quick start

Use a bundler that supports ES modules and CSS imports. The stylesheet is
optional and applies to tables with the `litegrid` class.

```html
<div style="max-height: 480px; overflow: auto">
  <table id="items" class="litegrid"></table>
</div>
```

```ts
import { createGrid } from 'litegrid-core'
import 'litegrid-core/style.css'

const table = document.querySelector<HTMLTableElement>('#items')!
const grid = createGrid(table, [
  { idx: 1, name: 'Pipe', qty: 4 },
  { idx: 2, name: 'Valve', qty: 2 }
], {
  mode: 'grid',
  columns: [
    { field: 'name', title: 'Item', width: 180, editable: false },
    { field: 'qty', title: 'Quantity', type: 'number', width: 110 }
  ]
})

grid.on('cellEdited', cell => console.log(cell.field, cell.getValue()))
grid.updateRow(1, { qty: 5 })
```

Object grids edit the supplied records in place. Set `rowEditable: false`
for read-only views. Call `grid.destroy()` before unmounting the table.
See [context menus](./context-menu.md) for menu customization.

## Keyboard shortcuts

Set `shortcuts` on either grid or spreadsheet instances. Omitted actions use the defaults. Set an action to `false` to disable its shortcut, or use `shortcuts: false` to disable all listed shortcuts. This leaves menu commands, navigation, editing and browser shortcuts outside the table intact.

```js
const grid = createGrid(table, rows, {
  mode: 'grid', columns,
  shortcuts: {
    deleteRows: 'Shift+Delete',
    insertPaste: 'Ctrl+Alt+V',
    clearCells: false
  }
})

// Each call replaces the overrides without recreating the table.
grid.setShortcuts({ deleteRows: false })
grid.setShortcuts(false)
grid.setShortcuts({}) // restore defaults
```

| Action | Default |
| --- | --- |
| `copy`, `cut`, `paste` | Ctrl+C, Ctrl+X, Ctrl+V |
| `pasteValues`, `insertPaste` | Ctrl+Shift+V, off |
| `clearCells`, `selectAll` | Delete, Ctrl+A |
| `selectRow`, `selectColumn` | Shift+Space, Ctrl+Space |
| `insertRows`, `deleteRows` | Ctrl+Alt+=, Ctrl+Alt+- |
| `undo`, `redo` | Ctrl+Z, Ctrl+Y |

Import `defaultShortcuts` and the TypeScript type `Shortcuts` from `litegrid-core`. Key names are case insensitive. Combine Ctrl, Alt, Shift or Meta with a letter, digit, `=`, `-`, comma, period, slash or semicolon. Printable keys require Ctrl, Alt or Meta. Space, Delete, Backspace, Insert, Home, End, PageUp, PageDown and F1–F12 are also supported. Duplicate bindings and invalid names throw before replacing active settings. Default Ctrl combinations also accept Meta. Default redo also accepts Ctrl+Shift+Z and Meta+Shift+Z.

Custom clipboard shortcuts require browser clipboard access, usually HTTPS or localhost and user permission. Operating systems and browsers may intercept reserved keys. To block an operation across shortcuts and menus, use its clipboard option, e.g. `clipboard: { paste: false }`.

Outside cell editing, **Delete** clears editable values. Use **Shift+Space** to select rows or **Ctrl+Space** to select columns. **Ctrl+Alt+=** inserts rows above the selection and **Ctrl+Alt+-** deletes selected visible data rows. After column selection these act on columns in spreadsheet mode only. Use **Ctrl+Z** to undo and **Ctrl+Y** to redo.

**Ctrl+V** pastes normally. **Ctrl+Shift+V** pastes values without merges. The context menu also offers **Insert and paste** (`insertPaste`), which inserts whole rows above the selection and pastes values starting at the selected column. Undo removes the inserted rows in one step. Disable it with `clipboard: { insertPaste: false }` or `addRows: false`.

## Styling

Import `litegrid-core/style.css` once and use `class="litegrid"` on the table.
Load your own CSS afterwards. Put variables on `:root` for global defaults, or
on a wrapper or table for a single grid. Explicit cell color options take
priority over the theme.

```css
.budget-grid {
  --lg-menu-bg: #fff;
  --lg-menu-color: #1e293b;
  --lg-menu-border: #cbd5e1;
  --lg-menu-radius: 10px;
  --lg-menu-shadow: 0 8px 24px #0f172a24;
  --lg-menu-font-size: 14px;
  --lg-menu-item-padding: 8px 14px;
  --lg-menu-hover-bg: #eef2ff;
  --lg-menu-disabled-color: #94a3b8;
  --lg-filter-width: 320px;
  --lg-accent: #4338ca;
  --lg-selection-color: #4f46e5;
  --lg-selection-bg: #4f46e51a;
  --lg-group-bg: #fef9c3;
  --lg-subtotal-bg: #e0e7ff;
  --lg-grand-bg: #312e81;
}
```

Menus and filters mount under `document.body` and pick up the table's
`--lg-*` overrides when opened. For direct popup selectors use a global
stylesheet (or Vue's `:global()`), since these elements are outside the wrapper.

```css
.litegrid-menu-item { font-weight: 500; }
.litegrid-menu-item[data-menu-id="deleteRow"]:enabled { color: #b91c1c; }
.litegrid-menu-divider { margin-block: 8px; }
.litegrid-filter { border-radius: 10px; }
```

## Demo

Run `npm run demo` to preview the demo locally. Run `npm run build:demo` to generate the static site in `demo-dist/`. The GitHub Actions workflow deploys that folder to GitHub Pages on pushes to `master`. In the repository's Pages settings, set the deployment source to **GitHub Actions**.

## License

[MIT](./LICENSE) © 2026 kansg92. See [third-party notices](./THIRD-PARTY-NOTICES.txt) for bundled dependencies.
