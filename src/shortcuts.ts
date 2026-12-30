export const defaultShortcuts = Object.freeze({
  copy: 'Ctrl+C', cut: 'Ctrl+X', paste: 'Ctrl+V', pasteValues: 'Ctrl+Shift+V',
  insertPaste: false, clearCells: 'Delete', selectAll: 'Ctrl+A',
  selectRow: 'Shift+Space', selectColumn: 'Ctrl+Space',
  insertRows: 'Ctrl+Alt+=', deleteRows: 'Ctrl+Alt+-', undo: 'Ctrl+Z', redo: 'Ctrl+Y',
} as const);
type Action = keyof typeof defaultShortcuts;
export type Shortcuts = false | Partial<Record<Action, string | false>>;

function normalize(value: string) {
  const parts = value.normalize('NFKC').replace(/[\u200B-\u200D\uFEFF]/g, '')
    .trim().split(/\s*\+\s*/).map(s => s.toLowerCase());
  const key = parts.pop()!;
  const mods = ['Ctrl','Alt','Shift','Meta'].filter(m => parts.includes(m.toLowerCase()));
  const named = ['Space','Delete','Backspace','Insert','Home','End','PageUp','PageDown'];
  const label = named.find(n => n.toLowerCase() === key) ??
    (/^(?:[a-z0-9=,./;\-]|f(?:[1-9]|1[0-2]))$/.test(key) ? key.toUpperCase() : '');
  if (!label || mods.length !== parts.length || (!mods.some(m => m !== 'Shift') && label.length === 1))
    throw new Error('지원하지 않는 단축키입니다: ' + value);
  return [...mods, label].join('+');
}

export function compileShortcuts(settings: Shortcuts = {}) {
  const actions = new Map<string, Action>();
  const labels: Partial<Record<Action, string>> = {};
  if (settings !== false) {
    for (const name of Object.keys(settings)) {
      if (!Object.prototype.hasOwnProperty.call(defaultShortcuts, name)) throw new Error('알 수 없는 단축키: ' + name);
    }
    for (const name of Object.keys(defaultShortcuts) as Action[]) {
      const binding = settings[name] ?? defaultShortcuts[name];
      if (binding === false) continue;
      const label = normalize(binding);
      if (actions.has(label)) throw new Error('단축키 중복: ' + label + ' (' + actions.get(label) + ', ' + name + ')');
      labels[name] = label;
      actions.set(label, name);
    }
    for (const [label, name] of [...actions]) {
      if (label !== defaultShortcuts[name]) continue;
      const alias = label.replace(/^Ctrl\+/, 'Meta+');
      if (!actions.has(alias)) actions.set(alias, name);
    }
    if (labels.redo === defaultShortcuts.redo) {
      for (const alias of ['Ctrl+Shift+Z', 'Meta+Shift+Z']) if (!actions.has(alias)) actions.set(alias, 'redo');
    }
  }
  return { labels, match(event: KeyboardEvent) {
    const key = event.key === ' ' || event.code === 'Space' && event.key === 'Process'
      ? 'Space' : event.key.length === 1 ? event.key.toUpperCase() : event.key;
    const label = (event.ctrlKey ? 'Ctrl+' : '') + (event.altKey ? 'Alt+' : '') +
      (event.shiftKey ? 'Shift+' : '') + (event.metaKey ? 'Meta+' : '') + key;
    const direct = actions.get(label);
    if (direct || !(event.ctrlKey || event.metaKey || event.altKey) || /^[a-z]$/i.test(event.key)) return direct;
    // Some keyboard layouts report a non-Latin character for a letter shortcut.
    return /^Key[A-Z]$/.test(event.code) ? actions.get(label.slice(0, -key.length) + event.code.slice(3)) : undefined;
  }};
}
