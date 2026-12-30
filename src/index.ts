// 셀 편집기의 공개 API를 이 파일에서 내보냅니다.
import { bindCell, arrowOffsets } from './cell.js';
import { renderFormatter } from './formatter.js';
export type { CellFormatter, FormatterCell } from './formatter.js';
import { constrain, distribute, scrollContainer } from './widths.js';
import { createEvents, type EventCell, type EventGroup, type EventRow } from './events.js';
export type { GridEvents, EventCell, EventGroup, EventRow, EventData } from './events.js';
export type { GroupHeaderContext, SummaryMap, SummaryRule, SummaryCalc, SummaryValue } from './grouping.js';
import { readTable } from './clipboard.js';
import { compileShortcuts, type Shortcuts } from './shortcuts.js';
export { defaultShortcuts, type Shortcuts } from './shortcuts.js';
import { openMenu, type ContextMenu, type MenuContext, type MenuItem } from './context-menu.js';
import { mountPopup } from './popup.js';
import { applyRowClass, type ClassRule } from './row-class.js';
export type { ClassRule, ClassNames } from './row-class.js';
export type { ContextMenu, MenuContext, MenuItem } from './context-menu.js';
import { startDragScroll } from './drag-scroll.js';
import { bindRecords, compileFilter, type FilterOperator, type GridFilter, type RowPredicate,
  type GridRecord, type GridRow, type RowId, type RecordOptions } from './records.js';
export type { GridColumn, GridRecord, GridRow, RowId, RecordOptions, FilterOperator, GridFilter, RowPredicate } from './records.js';
import { groupRows, mountGroups, groupValue, validateGroups, type DisplayRow, type GroupOptions } from './grouping.js';
import { virtualBody } from './virtual.js';
export { bindCell };
import { exportData, workbook, type ExportFormat } from './export.js';
export { exportData, type ExportFormat };

export interface CellPosition { row: number; col: number }
export interface CellRange { start: CellPosition; end: CellPosition }

function bounds({ start, end }: CellRange) {
  return {
    top: Math.min(start.row, end.row),
    bottom: Math.max(start.row, end.row),
    left: Math.min(start.col, end.col),
    right: Math.max(start.col, end.col),
  };
}

function clipboardText(value: string) {
  return /["\t\r\n]/.test(value) ? '"' + value.replace(/"/g, '""') + '"' : value;
}

function parseClipboard(text: string) {
  const rows: string[][] = [[]];
  const source = text.replace(/\r\n?/g, '\n').replace(/\n$/, '');
  const quoted = /"((?:[^"]|"")*)"(?=\t|\n|$)/y;
  for (let i = 0; i <= source.length; i++) {
    quoted.lastIndex = i;
    const match = quoted.exec(source);
    const row = rows[rows.length - 1];
    if (match) {
      // 단일 행 입력 칸에서는 셀 내부 줄바꿈을 공백으로 표시합니다.
      row.push(match[1].replace(/""/g, '"').replace(/\n/g, ' '));
      i = quoted.lastIndex;
    } else {
      const start = i;
      while (i < source.length && source[i] !== '\t' && source[i] !== '\n') i++;
      row.push(source.slice(start, i));
    }
    if (source[i] === '\n') rows.push([]);
  }
  return rows;
}
export interface CellMerge extends CellPosition { rowspan: number; colspan: number }

function intersects(m: CellMerge, range: ReturnType<typeof bounds>) {
  return m.row <= range.bottom && m.row + m.rowspan > range.top &&
    m.col <= range.right && m.col + m.colspan > range.left;
}

export interface GridOptions extends HeaderOptions, GroupOptions {
  shortcuts?: Shortcuts;
  /** 객체 Grid의 사용자 편집 조건입니다. API 수정과 계산 열 갱신은 허용합니다. */
  rowEditable?: boolean | RowPredicate;
  /** 본문 행의 원본 데이터로 tr의 CSS 클래스를 정합니다. */
  rowClass?: ClassRule<GridRecord | string[]>;
  /** 객체 Grid는 500행 이상에서 기본 적용. Spreadsheet는 true로 활성화하며 본문 병합은 지원하지 않습니다. */
  virtualScroll?: boolean;
  /** 객체 Grid에서 flex가 지정된 열만 남는 공간을 채웁니다. */
  layout?: 'fixed' | 'flex';
  /** 왼쪽에 고정할 데이터 열 수. 행 번호는 개수에서 제외합니다. */
  frozenColumns?: number;
  /** Grid의 첫 열은 0입니다. 하위 제목 수만큼 인접 열을 묶습니다. */
  headerGroups?: { title: string; start: number; titles: string[] }[];
  mode?: 'grid' | 'spreadsheet';
  clipboard?: {
    copy?: boolean;
    cut?: boolean;
    paste?: boolean;
    insertPaste?: boolean;
    includeHeaders?: boolean;
    includeGroupHeaders?: boolean;
    includeSubtotals?: boolean;
    includeGrandTotal?: boolean;
    includeCalculated?: boolean;
    preserveMerges?: boolean;
    autoExpandRows?: boolean;
  };
  calculateRow?: (values: readonly string[], titles: readonly string[]) => Record<number, string>;
  /** 기본 우클릭 메뉴는 켜져 있습니다. false로 브라우저 메뉴를 사용합니다. */
  contextMenu?: ContextMenu;
  merges?: CellMerge[];
  backgroundColor?: string;
  headerBackgroundColor?: string | null;
  indexBackgroundColor?: string | null;
  cellBackgrounds?: Record<string, string>;
  /** A열부터 순서대로 적용하는 본문 정렬. 생략한 열은 왼쪽 정렬입니다. */
  columnAlignments?: ('left' | 'center' | 'right')[];
  headerFilter?: boolean;
  addRows?: boolean;
  addColumns?: boolean;
  historyColumns?: boolean;
  historyRows?: boolean;
  headerRows: number;
  headerEditable: boolean;
}

function columnLabel(column: number) {
  let label = '';
  for (let n = column; n > 0; n = Math.floor((n - 1) / 26)) {
    label = String.fromCharCode(65 + (n - 1) % 26) + label;
  }
  return label;
}

function paintCell(cell: HTMLTableCellElement, color?: string | null) {
  if (!color) return;
  cell.style.backgroundColor = color;
  if (!/^#[0-9a-f]{6}$/i.test(color)) return;
  const [red, green, blue] = [1, 3, 5].map(i => {
    const channel = parseInt(color.slice(i, i + 2), 16) / 255;
    return channel <= 0.04045 ? channel / 12.92 : ((channel + 0.055) / 1.055) ** 2.4;
  });
  const luminance = 0.2126 * red + 0.7152 * green + 0.0722 * blue;
  cell.style.color = luminance > 0.179 ? '#111111' : '#ffffff';
}

export function createGrid(
  table: HTMLTableElement,
  source: string[][] | GridRecord[],
  settings: Partial<GridOptions> | RecordOptions,
  onChange?: (position: CellPosition, value: string) => void,
  onResize?: (axis: SizeAxis, index: number, pixels: number) => void,
  onMerge?: (merges: CellMerge[]) => void,
  onStructure?: (options: GridOptions) => void,
) {
  const mode = settings.mode;
  const objectMode = mode === 'grid' && 'columns' in settings;
  if (source.length && Array.isArray(source[0]) === objectMode) {
    throw new Error('객체 데이터는 grid 모드에서 columns와 함께 전달하세요.');
  }
  const records = objectMode ? bindRecords(source as GridRecord[], settings) : undefined;
  const events = createEvents();
  const { emit } = events;
  const getData = () => records?.getData() ?? source;
  const data = records?.data ?? source as string[][];
  function prepare(next: Partial<GridOptions>): GridOptions {
    if (next.contextMenu === undefined) next = { ...next, contextMenu: true };
    if (next.mode && next.mode !== mode) throw new Error('모드별로 별도의 표를 생성하세요.');
    if (records) return records.configure(next);
    const base = {
      showRowNumbers: mode !== 'grid', showColumnLetters: mode !== 'grid',
      headerRows: 0, headerEditable: true,
      ...next, mode,
    };
    if (mode === 'grid') return { ...base, merges: [], headerEditable: false, addColumns: false };
    if (mode === 'spreadsheet') return {
      ...base, groupBy: [], groupSummary: {}, showGrandTotal: false, showGroupSubtotal: false,
      calculateRow: undefined,
    };
    return base;
  }
  let originalOptions: Partial<GridOptions> = settings;
  function externalOptions(next: Partial<GridOptions>) {
    if (!records) return prepare(next);
    validateHeaderGroups(next.headerGroups ?? [], records.all.length);
    if (records.columns.length !== records.all.length) {
      validateGroups({ groupSummary: next.groupSummary, grandSummary: next.grandSummary }, records.all.length);
    }
    return prepare(records.layout(next));
  }
  function originalIndex(col: number) {
    return records?.indices[col] ?? col;
  }
  const options = externalOptions(settings);
  const lifetime = new AbortController();
  const { signal } = lifetime;
  function listen<K extends keyof HTMLElementEventMap>(name: K, handler: (event: HTMLElementEventMap[K]) => void, capture = false) {
    table.addEventListener(name, handler, { capture, signal });
  }
  const initialNodes = Array.from(table.childNodes);
  const initialAttributes = ['tabindex', 'data-virtual'].map(name => [name, table.getAttribute(name)] as const);
  const initialStyle = table.getAttribute('style');
  const head = table.createTHead();
  const body = table.tBodies[0] ?? table.createTBody();
  const initialHead = Array.from(head.childNodes);
  const initialBody = Array.from(body.childNodes);
  const bodyHadStyle = body.hasAttribute('style');
  const rows: HTMLTableRowElement[] = [];
  let viewportRows: ReturnType<typeof virtualBody> | undefined;
  let displayRows: DisplayRow[] = [];
  let hiddenRows: boolean[] = [];
  const virtualHeights = new Map<number, number>();
  let current = options;
  let keys = compileShortcuts(options.shortcuts);
  const manualWidths = new Map<string, number>();
  let widthObserver: ResizeObserver | undefined;
  let widthContainer: HTMLElement | null = null;

  function reflow() {
    if (signal.aborted || !records || !table.rows.length) return;
    let available = 0;
    if (current.layout === 'flex' && widthContainer) {
      const style = getComputedStyle(widthContainer);
      const gutter = current.showRowNumbers ? table.rows[0].cells[0].getBoundingClientRect().width : 0;
      available = Math.floor(widthContainer.clientWidth - parseFloat(style.paddingLeft) -
        parseFloat(style.paddingRight) - gutter - 1);
    }
    const base = records.columns.map((_, i) => columnWidth(current, i));
    const widths = distribute(records.columns, base, manualWidths, available);
    const previous = widthsByTable.get(table);
    if (previous && widths.every((width, i) => width === previous[i])) return;
    widthsByTable.set(table, widths);
    applyWidths(table, widths);
  }

  function resetWidths(field?: string) {
    const store = recordStore();
    if (field !== undefined) {
      store.isVisible(field);
      manualWidths.delete(field);
    } else manualWidths.clear();
    const before = widthsByTable.get(table);
    reflow();
    store.columns.forEach((column, i) => {
      if (field !== undefined && column.field !== field) return;
      discardSizeHistory('columnWidths', i);
      const width = widthsByTable.get(table)![i];
      if (width !== before?.[i]) resized('columnWidths', i, width);
    });
  }

  const sizing: ColumnSizing | undefined = records && {
    enabled: i => records.columns[i].resizable ?? current.resizeColumns ?? false,
    manual: i => manualWidths.has(records.columns[i].field),
    resize(i, pixels, automatic = false) {
      const column = records.columns[i];
      const width = constrain(column, Math.max(column.minWidth ?? 56, pixels));
      if (automatic) manualWidths.delete(column.field);
      else manualWidths.set(column.field, width);
      reflow();
      return widthsByTable.get(table)![i];
    },
  };
  let order: number[] = [];
  const expanded = new Map<string, boolean>();
  const groupPaths = new Map<string, string[]>();
  const groupNames = new Map<string, string>();
  function eventRow(row: number): EventRow {
    const index = records ? row - 1 : row;
    const value = getData()[index];
    return { index, row: value, getData: () => value,
      update: patch => rowHandle(value as GridRecord).update(patch) };
  }
  function eventCell(row: number, col: number): EventCell {
    const item = eventRow(row);
    const field = records?.columns[col]?.field;
    const value = field === undefined ? data[row][col] : (item.row as GridRecord)[field];
    return { ...item, field, position: { row, col: originalIndex(col) },
      value, oldValue: value, getValue: () => value, getRow: () => item };
  }
  function eventGroup(path: string[], members?: Set<number>): EventGroup {
    const key = path[path.length - 1];
    const field = current.groupBy?.[path.length - 1];
    const label = typeof field === 'string' ? current.groupFields?.[field]?.labels?.[key] : undefined;
    const name = groupName(path) ?? label ?? (key || '미지정');
    const snapshot = members && Array.from(members, eventRow);
    return { key, path: [...path], name, getKey: () => key, getRows: () => {
      if (snapshot) return snapshot.slice();
      const result: EventRow[] = [];
      for (let i = current.headerRows; i < data.length; i++) {
        if (passesFilters(i) && path.every((part, j) =>
          groupValue(data, current, i, current.groupBy![j]) === part)) result.push(eventRow(i));
      }
      return result;
    } };
  }
  function resized(axis: SizeAxis, index: number, pixels: number) {
    if (axis === 'columnWidths') {
      emit('columnResized', { index: originalIndex(index), field: records?.columns[index]?.field, width: pixels });
    }
    onResize?.(axis, axis === 'columnWidths' ? originalIndex(index) : index, pixels);
  }
  function nameKey(path: string[]) {
    const keys = (originalOptions.groupBy ?? []).slice(0, path.length);
    return JSON.stringify(keys.map((field, i) => [field, path[i]]));
  }
  function groupName(path: string[]) {
    return groupNames.get(nameKey(path));
  }
  // 접힌 부모 아래의 하위 그룹도 DOM과 무관하게 조회하고 제어합니다.
  function indexGroups(hidden: boolean[]) {
    groupPaths.clear();
    const keys = current.groupBy;
    if (!keys?.length) return;
    const initial = current.groupStartOpen ?? true;
    const seen = new Set<string>();
    for (let row = current.headerRows; row < data.length; row++) {
      if (hidden[row]) continue;
      if (keys.length === 1) {
        const value = groupValue(data, current, row, keys[0]);
        if (seen.has(value)) continue;
        seen.add(value);
      }
      const path: string[] = [];
      for (const key of keys) {
        path.push(groupValue(data, current, row, key));
        const id = JSON.stringify(path);
        if (groupPaths.has(id)) continue;
        groupPaths.set(id, path.slice());
        if (!expanded.has(id)) {
          expanded.set(id, typeof initial === 'function' ? initial(eventGroup(path.slice())) : initial);
        }
      }
    }
  }
  type GroupKey = RowId | readonly RowId[];
  function groupId(key: GroupKey) {
    return JSON.stringify(typeof key === 'object' ? key.map(String) : [String(key)]);
  }
  function changeGroups(paths: Iterable<string[]>, open: boolean) {
    const changed: string[][] = [];
    for (const path of paths) {
      const id = JSON.stringify(path);
      if (!groupPaths.has(id) || expanded.get(id) === open) continue;
      expanded.set(id, open);
      changed.push(path);
    }
    if (!changed.length) return;
    if (redrawDepth) pendingRender = true;
    else filterRows();
    for (const path of changed) emit('groupVisibilityChanged', eventGroup(path), open);
  }
  function setGroupOpen(key: GroupKey, open: boolean) {
    const path = groupPaths.get(groupId(key));
    if (!path) return;
    const targets = open ? path.map((_, i) => path.slice(0, i + 1)) : [path];
    changeGroups(targets, open);
  }
  function isGroupExpanded(key: GroupKey) {
    const id = groupId(key);
    return groupPaths.has(id) && expanded.get(id) === true;
  }
  function toggleGroup(key: GroupKey) {
    setGroupOpen(key, !isGroupExpanded(key));
  }
  function groupHandle(path: string[]) {
    return {
      ...eventGroup(path),
      show: () => setGroupOpen(path, true),
      hide: () => setGroupOpen(path, false),
      toggle: () => toggleGroup(path),
      isVisible: () => isGroupExpanded(path),
    };
  }
  function getGroup(key: GroupKey) {
    const path = groupPaths.get(groupId(key));
    return path && groupHandle(path);
  }
  function renameGroup(key: RowId | RowId[], name: string) {
    const path = Array.isArray(key) ? key.map(String) : [String(key)];
    if (!path.length || path.length > (current.groupBy?.length ?? 0)) throw new Error('그룹 경로를 확인하세요.');
    const value = name.trim();
    if (!value) throw new Error('그룹 이름을 입력하세요.');
    const oldName = eventGroup(path).name;
    if (value === oldName) return;
    groupNames.set(nameKey(path), value);
    if (redrawDepth) pendingRender = true;
    else filterRows();
    emit('groupRenamed', eventGroup(path), oldName);
  }
  function selectedRows(range: CellRange) {
    const start = order.indexOf(range.start.row);
    const end = order.indexOf(range.end.row);
    if (start < 0 || end < 0) return [];
    return order.slice(Math.min(start, end), Math.max(start, end) + 1);
  }
  let merges: CellMerge[] = [];
  const covered = new Map<HTMLInputElement, CellMerge>();

  function renderMerges() {
    for (const input of covered.keys()) {
      const cell = input.closest('td,th') as HTMLTableCellElement;
      cell.hidden = false;
      cell.rowSpan = cell.colSpan = 1;
    }
    covered.clear();
    for (const merge of merges) {
      const { row, col, rowspan, colspan } = merge;
      if (current.groupBy?.length && row >= current.headerRows && rowspan > 1) continue;
      if (rows.slice(row, row + rowspan).some(tr => tr.hidden)) continue;
      for (let r = row; r < row + rowspan; r++) {
        for (let c = col; c < col + colspan; c++) {
          const input = inputs[r][c];
          covered.set(input, merge);
          const cell = input.closest('td,th') as HTMLTableCellElement;
          cell.hidden = r !== row || c !== col;
          if (!cell.hidden) {
            cell.rowSpan = rowspan;
            cell.colSpan = colspan;
          }
        }
      }
    }
    const first = table.rows[0];
    if (first && !first.hasAttribute('data-group') && !first.hasAttribute('data-column-letters')) {
      const widths = widthsByTable.get(table);
      if (widths) applyWidths(table, widths);
    }
  }

  function changeMerge(remove: boolean) {
    if (mode === 'grid') throw new Error('셀 병합은 Spreadsheet 모드에서 사용할 수 있습니다.');
    if (!selection) throw new Error('먼저 셀을 선택하세요.');
    const range = bounds(selection);
    if (viewportRows && range.bottom >= current.headerRows)
      throw new Error('가상 스크롤에서는 본문 셀을 병합할 수 없습니다.');
    if (current.groupBy?.length && range.top !== range.bottom && range.bottom >= current.headerRows)
      throw new Error('여러 본문 행을 병합하려면 그룹화를 먼저 해제하세요.');
    const { top, bottom, left, right } = range;
    const hits = merges.filter(m => intersects(m, range));
    const next = merges.filter(m => !hits.includes(m));
    if (remove) {
      if (!hits.length) throw new Error('선택한 범위에 병합된 셀이 없습니다.');
    } else {
      if (top === bottom && left === right) throw new Error('두 셀 이상 선택하세요.');
      if (hits.length) throw new Error('겹치는 병합을 먼저 해제하세요.');
      if (top < current.headerRows && bottom >= current.headerRows) throw new Error('제목과 본문은 따로 병합하세요.');
      if (rows.slice(top, bottom + 1).some(row => row.hidden)) throw new Error('숨겨진 행이 포함되어 있습니다. 필터를 해제하세요.');
      next.push({ row: top, col: left, rowspan: bottom - top + 1, colspan: right - left + 1 });
    }
    const anchor = remove ? hits[0] : next[next.length - 1];
    inputs[anchor.row][anchor.col].focus();
    remember({ kind: 'merge', before: merges, after: next, anchor });
    updateMerges(next, anchor);
  }

  function updateMerges(next: CellMerge[], anchor: CellPosition) {
    merges = next;
    current = { ...current, merges };
    renderMerges();
    syncFilterButtons();
    if (!rows[anchor.row].hidden) {
      inputs[anchor.row][anchor.col].focus();
      select(anchor);
    }
    onMerge?.(merges.map(m => ({ ...m })));
  }

  function neighbor(row: number, col: number, dy: number, dx: number) {
    const origin = covered.get(inputs[row]?.[col]);
    if (origin && dy > 0) row = origin.row + origin.rowspan - 1;
    if (origin && dx > 0) col = origin.col + origin.colspan - 1;
    const next = visibleRow(row, dy);
    viewportRows?.reveal(next);
    const target = inputs[next]?.[col + dx];
    const merge = covered.get(target);
    return merge ? inputs[merge.row][merge.col] : target;
  }
  const filters = new Map<number, Set<string>>();
  const hiddenFilters = new Map<number, Set<string>>();
  let recordFilter: RowPredicate | undefined;
  function passesFilters(row: number) {
    if (recordFilter && records && !recordFilter(records.getData()[row - 1])) return false;
    if (records) {
      for (const [original, values] of hiddenFilters) {
        if (!values.has(records.formatted(row, original))) return false;
      }
    }
    for (const [col, values] of filters) if (!values.has(data[row][col])) return false;
    return true;
  }

  function filterRows() {
    if (signal.aborted) return;
    // 사용자 조건에서 예외가 발생해도 일부 행만 숨겨지지 않도록 먼저 평가합니다.
    const hidden: boolean[] = recordFilter || filters.size || hiddenFilters.size
      ? data.map((_, row) => row >= current.headerRows && !passesFilters(row))
      : Array(data.length).fill(false);
    hiddenRows = hidden;
    indexGroups(hidden);
    if (visual) clearVisual();
    const grouped = current.groupBy?.length || current.showGrandTotal
      ? groupRows(data, hidden, body, current, expanded,
          groupName, renameGroup, setGroupOpen, eventRow, col => records?.columns[col]?.field,
          records && current.groupDelete ? requestGroupDelete : undefined)
      : undefined;
    order = grouped?.order ?? data.map((_, i) => i).filter(i => !hidden[i]);
    displayRows = grouped?.children ?? order.slice(current.headerRows);
    if (viewportRows) {
      viewportRows.update(displayRows);
    } else {
      rows.forEach((tr, row) => tr.hidden = hidden[row]);
      if (grouped) mountGroups(body, rows, displayRows);
    }
    if (current.groupBy?.length && !current.headerRows && !current.showColumnLetters) {
      let cols = table.querySelector('colgroup[data-group-widths]');
      if (!cols) {
        cols = document.createElement('colgroup');
        cols.setAttribute('data-group-widths', '');
        table.prepend(cols);
      }
      const source = rows[0];
      if (source) cols.replaceChildren(...Array.from(source.cells, cell => {
        const col = document.createElement('col');
        col.style.width = cell.style.width || cell.getBoundingClientRect().width + 'px';
        return col;
      }));
    }
    if (merges.length || covered.size) renderMerges();
    syncFilterButtons();
    if (current.frozenColumns && !viewportRows) {
      for (const row of body.querySelectorAll<HTMLTableRowElement>('tr[data-total]')) {
        freezeRow(row, current);
      }
    }
  }

  function filterTitle(col: number) {
    const row = current.headerRows - 1;
    const merge = covered.get(inputs[row][col]);
    return data[merge?.row ?? row][merge?.col ?? col] || (col + 1) + '열';
  }

  function syncFilterButtons() {
    table.querySelectorAll<HTMLButtonElement>('[data-filter-col]').forEach(button => {
      const col = Number(button.dataset.filterCol);
      const input = inputs[current.headerRows - 1][col];
      const merge = covered.get(input);
      const host = merge ? inputs[merge.row][merge.col] : input;
      if (button.parentElement !== host.parentElement) host.parentElement!.append(button);
      const offset = merge ? merge.col + merge.colspan - 1 - col : 0;
      button.style.right = offset ? (6 + offset * 20) + 'px' : '';
      const active = filters.has(col);
      const icon = button.firstElementChild as HTMLElement;
      icon.style.clipPath = active
        ? 'polygon(0 8%, 100% 8%, 60% 52%, 60% 96%, 40% 84%, 40% 52%)'
        : 'none';
      const line = 'linear-gradient(currentColor, currentColor)';
      icon.style.background = active ? 'currentColor' : [
        line + ' center 2px / 12px 1px no-repeat',
        line + ' center 5px / 8px 1px no-repeat',
        line + ' center 8px / 4px 1px no-repeat',
      ].join(', ');
      button.setAttribute('aria-pressed', String(active));
      const title = filterTitle(col);
      button.title = title + (active ? ' 필터 적용 중' : ' 필터');
      button.setAttribute('aria-label', button.title);
    });
  }

  function visibleRow(row: number, step: number) {
    if ((viewportRows || current.groupBy?.length) && step) return order[order.indexOf(row) + step];
    let target = row + step;
    while (step && rows[target]?.hidden) target += step;
    return target;
  }

  let closeFilter: (() => void) | undefined;
  function openFilter(col: number, button: HTMLButtonElement) {
    const wasOpen = button.getAttribute('aria-expanded') === 'true';
    closeFilter?.();
    if (wasOpen) return;
    const values = new Set(data.slice(current.headerRows).map(row => row[col]));
    const selected = new Set(Array.from(filters.get(col) ?? values).filter(value => values.has(value)));
    const dialog = document.createElement('div');
    dialog.setAttribute('role', 'dialog');
    dialog.style.position = 'fixed';
    dialog.className = 'grid-filter litegrid-filter';
    dialog.innerHTML = `<strong></strong><input type="search" placeholder="값 검색" aria-label="값 검색">
      <section><label><input type="checkbox"> 전체 선택</label><small></small></section><div></div>
      <footer><button type="button">필터 해제</button><button type="button">취소</button><button type="button">확인</button></footer>`;
    const title = filterTitle(col);
    dialog.querySelector('strong')!.textContent = title + ' 필터';
    dialog.setAttribute('aria-label', title + ' 필터');
    const [search, all] = dialog.querySelectorAll('input');
    const list = dialog.querySelector('div')!;
    const [clear, cancel, apply] = dialog.querySelectorAll('button');
    function sync() {
      dialog.querySelector('small')!.textContent = selected.size + ' / ' + values.size + '개 선택';
      all.checked = values.size > 0 && selected.size === values.size;
      all.indeterminate = selected.size > 0 && !all.checked;
      apply.disabled = !selected.size;
    }
    function render() {
      list.replaceChildren();
      for (const value of values) {
        if (!(value || '(빈 셀)').toLowerCase().includes(search.value.trim().toLowerCase())) continue;
        const label = document.createElement('label');
        const box = document.createElement('input');
        box.type = 'checkbox';
        box.checked = selected.has(value);
        box.onchange = () => {
          if (box.checked) selected.add(value);
          else selected.delete(value);
          sync();
        };
        label.append(box, value || '(빈 셀)');
        list.append(label);
      }
      if (!list.childElementCount) list.textContent = '검색 결과가 없습니다.';
      sync();
      if (dialog.isConnected) position();
    }
    function match(query: string) {
      selected.clear();
      for (const value of values) {
        if ((value || '(빈 셀)').toLowerCase().includes(query)) selected.add(value);
      }
      render();
    }
    search.oninput = () => match(search.value.trim().toLowerCase());
    all.onchange = () => {
      search.value = '';
      if (all.checked) match('');
      else {
        selected.clear();
        render();
      }
    };
    const controller = new AbortController();
    const { signal } = controller;
    function close() {
      controller.abort();
      dialog.remove();
      button.setAttribute('aria-expanded', 'false');
      closeFilter = undefined;
    }
    function position() {
      const rect = button.parentElement!.getBoundingClientRect();
      if (rect.bottom < 0 || rect.top > window.innerHeight || rect.right < 0 || rect.left > window.innerWidth) {
        close();
        return;
      }
      const below = window.innerHeight - rect.bottom - 8;
      const above = rect.top - 8;
      const flip = below < dialog.scrollHeight + 2 && above > below;
      dialog.style.maxHeight = (flip ? above : below) + 'px';
      const left = Math.min(rect.right - dialog.offsetWidth, window.innerWidth - dialog.offsetWidth - 8);
      dialog.style.left = Math.max(8, left) + 'px';
      dialog.style.top = (flip ? rect.top - dialog.offsetHeight : rect.bottom) + 'px';
    }
    closeFilter = close;
    cancel.onclick = close;
    clear.onclick = () => {
      filters.delete(col);
      filterRows();
      close();
    };
    apply.onclick = () => {
      if (selected.size === values.size) filters.delete(col);
      else filters.set(col, selected);
      filterRows();
      close();
    };
    document.addEventListener('pointerdown', event => {
      const target = event.target as Node;
      if (!dialog.contains(target) && !button.contains(target)) close();
    }, { signal, capture: true });
    document.addEventListener('keydown', event => {
      if (event.key === 'Escape') {
        event.preventDefault();
        close();
        button.focus({ preventScroll: true });
      }
    }, { signal });
    window.addEventListener('resize', position, { signal });
    window.addEventListener('scroll', event => {
      if (!(event.target instanceof Node) || !dialog.contains(event.target)) position();
    }, { signal, capture: true });
    button.setAttribute('aria-expanded', 'true');
    mountPopup(dialog, table);
    render();
    search.focus({ preventScroll: true });
  }
  const inputs: HTMLInputElement[][] = [];
  function writeValue(row: number, col: number, value: string) {
    data[row][col] = value;
    const input = inputs[row]?.[col];
    if (input) input.value = value;
  }
  function readOnly(row: number, col: number) {
    if (!records) return inputs[row]?.[col]?.readOnly ??
      (!viewportRows || (row < current.headerRows && !current.headerEditable));
    return row < current.headerRows || !records.canEdit(records.getData()[row - 1], col, current.rowEditable);
  }
  function formatCell(input: HTMLInputElement, row: number, col: number) {
    if (!records || row === 0) return;
    const { field, formatter } = records.columns[col];
    if (!formatter) return;
    const item = records.getData()[row - 1];
    const value = item[field];
    return renderFormatter(input, formatter, {
      field, value, row: item, index: row - 1,
      getField: () => field, getValue: () => value,
      getRow: () => rowHandle(item), getElement: () => input.parentElement as HTMLTableCellElement,
    });
  }
  function refreshRow(row: number) {
    if (rows[row] && current.rowClass && row >= current.headerRows) {
      applyRowClass(rows[row], current.rowClass, records ? records.getData()[row - 1] : data[row]);
    }
    if (!records) return;
    inputs[row]?.forEach((input, col) => {
      input.readOnly = readOnly(row, col);
      formatCell(input, row, col);
    });
  }
  let selection: CellRange | null = null;
  let columnSelection = false;
  let stopDrag: (() => void) | undefined;
  // Keep the painted edges per row so dragging does not invalidate the entire range.
  type PaintedRow = { left: number; right: number; top: boolean; bottom: boolean; cells: HTMLElement[] };
  let marked = new Map<HTMLTableRowElement, PaintedRow>();
  type Change = { position: CellPosition; before: string; after: string };
  type MergeSnapshot = { before: CellMerge[]; after: CellMerge[] };
  type Structure = { kind: 'structure'; before: () => void; after: () => void };
  type Entry = { changes: Change[]; range: CellRange; layout?: MergeSnapshot; growth?: Structure } | SizeChange |
    Structure |
    { kind: 'merge'; before: CellMerge[]; after: CellMerge[]; anchor: CellPosition };
  const past: Entry[] = [];
  const future: Entry[] = [];

  function discardSizeHistory(axis: SizeAxis, index: number) {
    for (const stack of [past, future]) {
      for (let i = stack.length - 1; i >= 0; i--) {
        const entry = stack[i];
        if ('axis' in entry && entry.axis === axis && entry.index === index) stack.splice(i, 1);
      }
    }
  }

  function remember(entry: Entry) {
    past.push(entry);
    if (past.length > 100) past.shift();
    future.length = 0;
  }

  function changesByRow(changes: Change[]) {
    const grouped = new Map<number, Map<number, Change>>();
    for (const change of changes) {
      const { row, col } = change.position;
      if (!grouped.has(row)) grouped.set(row, new Map());
      grouped.get(row)!.set(col, change);
    }
    return grouped;
  }

  function record(changes: Change[], range: CellRange, layout?: MergeSnapshot, growth?: Structure) {
    if (!changes.length && !layout && !growth) return;
    const edited = !events.has('cellEdited') && !events.has('rowUpdated') ? [] :
      changes.filter(change => change.position.row >= current.headerRows).map(change => {
      const { row, col } = change.position;
      return { row, col, oldValue: records ? eventCell(row, col).value : change.before };
    });
    if (records || current.calculateRow || current.rowClass) {
      for (const [row, edits] of changesByRow(changes)) {
        if (row < current.headerRows) continue;
        const calculated = records
          ? records.sync(row, [...edits.keys()])
          : current.calculateRow?.(data[row], data[current.headerRows - 1] ?? []) ?? {};
        for (const [key, after] of Object.entries(calculated)) {
          const col = Number(key);
          const before = data[row][col];
          if (before === after || col < 0 || col >= data[row].length) continue;
          const previous = edits.get(col);
          if (previous) previous.after = after;
          else changes.push({ position: { row, col }, before, after });
          writeValue(row, col, after);
        }
        refreshRow(row);
      }
    }
    if (records) current = records.configure(current);
    remember({ changes, range, layout, growth });
    if (recordFilter || filters.size || hiddenFilters.size || current.groupBy?.length || current.showGrandTotal) filterRows();
    for (const change of changes) onChange?.({ ...change.position, col: originalIndex(change.position.col) }, change.after);
    if (events.has('cellEdited')) {
      const cells = edited.map(({ row, col, oldValue }) => ({ ...eventCell(row, col), oldValue }));
      for (const cell of cells) emit('cellEdited', cell);
    }
    if (events.has('rowUpdated')) {
      for (const row of new Set(edited.map(item => item.row))) emit('rowUpdated', eventRow(row));
    }
    if (changes.length || growth) emit('dataChanged', getData());
  }

  function restore(direction: 'undo' | 'redo') {
    const undoing = direction === 'undo';
    const entry = (undoing ? past : future).pop();
    if (!entry) return;
    const key = undoing ? 'before' : 'after';
    const destination = undoing ? future : past;
    if ('kind' in entry) {
      destination.push(entry);
      if (entry.kind === 'structure') entry[key]();
      else updateMerges(entry[key], entry.anchor);
      return;
    }
    if ('axis' in entry) {
      const { axis, index } = entry;
      let pixels = entry[key];
      if (axis === 'rowHeights' && viewportRows && index >= current.headerRows) {
        virtualHeights.set(index, pixels);
        viewportRows.resize();
      } else if (axis === 'columnWidths' && sizing) {
        pixels = sizing.resize(index, pixels, undoing && entry.automatic);
      } else {
        applySize(table, axis, index, pixels);
      }
      destination.push(entry);
      resized(axis, index, pixels);
      return;
    }
    table.querySelector<HTMLInputElement>('input:focus')?.blur();
    if (!undoing) entry.growth?.after();
    for (const change of entry.changes) {
      const { row, col } = change.position;
      writeValue(row, col, change[key]);
    }
    if (records || current.rowClass) {
      for (const [row, edits] of changesByRow(entry.changes)) {
        records?.sync(row, [...edits.keys()]);
        refreshRow(row);
      }
      if (records) current = records.configure(current);
    }
    destination.push(entry);
    const { start, end } = entry.range;
    if (entry.layout) updateMerges(entry.layout[key], start);
    if (undoing) entry.growth?.before();
    if (recordFilter || filters.size || hiddenFilters.size || current.groupBy?.length || current.showGrandTotal) filterRows();
    viewportRows?.reveal(start.row);
    if (rows[start.row] && !hiddenRows[start.row]) {
      inputs[start.row][start.col].focus();
      select(start, !data[end.row] || hiddenRows[end.row] ? start : end);
    } else table.focus();
    for (const change of entry.changes) onChange?.({ ...change.position, col: originalIndex(change.position.col) }, change[key]);
    emit('dataChanged', getData());
  }

  type Point = { tr: HTMLTableRowElement; left: number; right: number };
  type Visual = { anchor: Point; elements: HTMLTableRowElement[]; left: number; right: number; all?: boolean };
  let visual: Visual | null = null;
  function clearVisual() {
    visual = null;
    for (const row of marked.values()) for (const cell of row.cells) cell.removeAttribute('data-range');
    marked.clear();
  }
  function point(pos: CellPosition): Point {
    return { tr: rows[pos.row], left: pos.col, right: pos.col };
  }
  function rowPoints(tr: HTMLTableRowElement) {
    let col = -Number(current.showRowNumbers);
    return Array.from(tr.cells, cell => {
      const left = Math.max(0, col);
      col += cell.colSpan;
      return { cell, tr, left, right: col - 1 };
    });
  }
  function headerLayout() {
    const upper = table.tHead?.querySelector<HTMLTableRowElement>('tr[data-header-groups]');
    if (!upper) return;
    const top = rowPoints(upper).filter(item => item.right >= 0).map(item => ({
      ...item, value: item.cell.rowSpan === 2 ? data[0][item.left] : item.cell.textContent ?? '',
    }));
    const bottom = inputs[0].flatMap((input, col) => input.closest('tr') === rows[0]
      ? [{ cell: input.parentElement as HTMLTableCellElement, tr: rows[0], left: col, right: col, value: input.value }]
      : []);
    return { upper, top, bottom };
  }
  function expandHeader(elements: HTMLTableRowElement[], left: number, right: number) {
    if (elements[0]?.parentElement === body) return { elements, left, right };
    const header = headerLayout();
    if (header && (elements.includes(rows[0]) || elements.includes(header.upper))) {
      const hits = header.top.filter(item => item.left <= right && item.right >= left);
      if (hits.some(item => item.cell.rowSpan === 2)) {
        if (!elements.includes(header.upper)) elements.unshift(header.upper);
        if (!elements.includes(rows[0])) elements.push(rows[0]);
      }
      if (elements.includes(header.upper)) {
        for (const item of hits) {
          left = Math.min(left, item.left);
          right = Math.max(right, item.right);
        }
      }
    }
    return { elements, left, right };
  }
  function markRows(elements: HTMLTableRowElement[], left: number, right: number) {
    const header = elements[0]?.parentElement === head ? headerLayout() : undefined;
    const next = new Map<HTMLTableRowElement, PaintedRow>();
    const last = elements[elements.length - 1];
    for (const tr of elements) {
      const top = tr === elements[0], bottom = tr === last;
      const previous = marked.get(tr);
      if (previous && previous.left === left && previous.right === right &&
          previous.top === top && previous.bottom === bottom && tr !== header?.upper) {
        next.set(tr, previous);
        continue;
      }
      const painted: PaintedRow = { left, right, top, bottom, cells: [] };
      next.set(tr, painted);
      function paint(cell: HTMLElement, firstCol: number, lastCol: number) {
        const lower = bottom || (tr === header?.upper && last === rows[0] && cell.getAttribute('rowspan') === '2');
        const edges = [top && 'top', lower && 'bottom', firstCol <= left && 'left', lastCol >= right && 'right']
          .filter(Boolean).join(' ');
        if (cell.getAttribute('data-range') !== edges) cell.setAttribute('data-range', edges);
        painted.cells.push(cell);
      }
      const r = Number(tr.dataset.gridRow);
      if (Number.isInteger(r) && !(header && tr === rows[0])) {
        const line = inputs[r];
        for (let col = left; col <= right && col < line.length; col++) paint(line[col].parentElement!, col, col);
      } else {
        const cells = header && tr === header.upper ? header.top :
          header && tr === rows[0] ? header.bottom : rowPoints(tr);
        for (const item of cells) {
          if (item.right >= left && item.left <= right) paint(item.cell, item.left, item.right);
        }
      }
      if (previous && (previous.left !== left || previous.right !== right)) {
        const keep = new Set(painted.cells);
        for (const cell of previous.cells) if (!keep.has(cell)) cell.removeAttribute('data-range');
      }
    }
    for (const [tr, row] of marked) {
      if (!next.has(tr)) for (const cell of row.cells) cell.removeAttribute('data-range');
    }
    marked = next;
  }
  function between(a: HTMLTableRowElement, b: HTMLTableRowElement) {
    const lo = Math.min(a.rowIndex, b.rowIndex), hi = Math.max(a.rowIndex, b.rowIndex);
    const result: HTMLTableRowElement[] = [];
    const all = table.rows;
    for (let i = Math.max(0, lo); i <= hi; i++) {
      const tr = all[i];
      if (!tr.hidden && tr.matches('[data-grid-row],[data-group],[data-total],[data-header-groups]')) result.push(tr);
    }
    return result;
  }
  function selectVisual(anchor: Point, end: Point) {
    const drag = stopDrag;
    stopDrag = undefined;
    table.focus({ preventScroll: true });
    stopDrag = drag;
    selection = null;
    const left = Math.min(anchor.left, end.left), right = Math.max(anchor.right, end.right);
    const elements = between(anchor.tr, end.tr);
    visual = { anchor, ...expandHeader(elements, left, right) };
    markRows(elements, visual.left, visual.right);
    const indices = elements.map(tr => Number(tr.dataset.gridRow)).filter(Number.isInteger);
    emit('selectionChanged', indices.length ? {
      start: { row: indices[0], col: visual.left },
      end: { row: indices[indices.length - 1], col: visual.right },
    } : null);
  }
  function paintVirtualSelection() {
    if (!viewportRows || (!selection && !visual?.all)) return;
    const mounted = Array.from(body.rows).filter(tr => tr.dataset.spacer === undefined);
    if (visual?.all) {
      visual.elements = [...head.rows, ...mounted];
      markRows(visual.elements, visual.left, visual.right);
    } else if (selection) {
      const { start, end } = selection;
      if (start.row === end.row && start.col === end.col) return;
      const a = viewportRows.position(start.row), b = viewportRows.position(end.row);
      const { left, right } = bounds(selection);
      markRows(mounted.filter(tr => Number(tr.dataset.virtualIndex) >= Math.min(a, b) &&
        Number(tr.dataset.virtualIndex) <= Math.max(a, b)), left, right);
    }
  }
  function select(start: CellPosition, end = start) {
    columnSelection = false;
    const changed = !selection || selection.start.row !== start.row || selection.start.col !== start.col ||
      selection.end.row !== end.row || selection.end.col !== end.col;
    visual = null;
    selection = { start, end };
    if (changed) emit('selectionChanged', { start: { ...start }, end: { ...end } });
    if (start.row === end.row && start.col === end.col) return clearVisual();
    if (viewportRows) return paintVirtualSelection();
    const { left, right } = bounds(selection);
    const area = expandHeader(between(rows[start.row], rows[end.row]), left, right);
    markRows(area.elements, area.left, area.right);
  }

  function* logicalRows(): Generator<HTMLTableRowElement | number> {
    if (!viewportRows) { yield* table.rows; return; }
    yield* head.rows;
    for (const item of displayRows) yield typeof item === 'number' ? item : item();
  }
  type CopyMode = 'data' | 'groups' | 'formatted';
  function clipboardContent(range: CellRange | Visual, cut: boolean, variant?: CopyMode) {
    const view = 'elements' in range ? range : null;
    const indices = view?.all ? order : 'elements' in range ? range.elements.flatMap(tr =>
      tr.dataset.gridRow === undefined ? [] : [Number(tr.dataset.gridRow)]) : selectedRows(range);
    const area = 'elements' in range ? { left: range.left, right: range.right,
      top: indices[0], bottom: indices[indices.length - 1] } : bounds(range);
    const header = headerLayout();
    const levels = view ? view.elements : indices.includes(0) ? [rows[0]] : [];
    const copyHeader = header && !cut && variant !== 'data' &&
      (view || (indices.includes(0) && (indices.length === 1 || variant || current.clipboard?.includeHeaders)));
    if (copyHeader) {
      const expanded = expandHeader(levels, area.left, area.right);
      area.left = expanded.left;
      area.right = expanded.right;
    }
    const selected = { ...area };
    if (view) variant ??= 'groups';
    const included = new Set(indices);
    for (const merge of merges) {
      if (!covered.has(inputs[merge.row][merge.col]) || !included.has(merge.row) ||
          merge.col < selected.left || merge.col > selected.right) continue;
      area.bottom = Math.max(area.bottom, merge.row + merge.rowspan - 1);
      area.right = Math.max(area.right, merge.col + merge.colspan - 1);
    }
    const { top, bottom, left, right } = area;
    const html = document.createElement('table');
    html.setAttribute('border', '1');
    // 대량 복사 시 브라우저에 전달할 HTML만 만들고 수십만 개의 td는 생성하지 않습니다.
    const fast = !!viewportRows && variant !== 'formatted';
    const fragments: string[] = [];
    function flushRows() {
      if (!html.firstElementChild) return;
      fragments.push(html.firstElementChild.innerHTML);
      html.replaceChildren();
    }
    const changes: Change[] = [];
    const lines: string[] = [];
    const copyRows = view || current.groupBy?.length ? indices : order.filter(i => i >= top && i <= bottom);
    const formatted = variant === 'formatted';
    const layout = variant !== 'data';
    const flags = variant ? {
      includeGroupHeaders: layout, includeSubtotals: layout, includeGrandTotal: layout,
      includeHeaders: layout || mode !== 'grid', preserveMerges: formatted,
    } : current.clipboard;
    function styleCell(cell: HTMLTableCellElement, source: HTMLElement) {
      if (!formatted) return;
      const box = getComputedStyle(source);
      const font = getComputedStyle(source.querySelector('input, button') ?? source);
      Object.assign(cell.style, {
        backgroundColor: box.backgroundColor, color: font.color, fontWeight: font.fontWeight,
        fontSize: font.fontSize, fontFamily: font.fontFamily, textAlign: font.textAlign,
        verticalAlign: 'middle', border: box.borderBottom,
        width: source.offsetWidth + 'px', height: source.offsetHeight + 'px',
      });
    }
    const includeLayout = mode === 'grid' && !cut &&
      (flags?.includeGroupHeaders || flags?.includeSubtotals || flags?.includeGrandTotal);
    const elements = view && layout && !view.all ? view.elements : includeLayout ? logicalRows() : copyRows;
    if (header && copyHeader) {
      for (const level of [header.upper, rows[0]]) {
        if (!levels.includes(level)) continue;
        const tr = html.insertRow();
        const fields = Array<string>(right - left + 1).fill('');
        for (const item of level === header.upper ? header.top : header.bottom) {
          if (item.left < left || item.right > right) continue;
          const cell = tr.insertCell();
          cell.rowSpan = item.cell.rowSpan;
          cell.colSpan = item.cell.colSpan;
          cell.textContent = fields[item.left - left] = item.value;
          styleCell(cell, item.cell);
        }
        lines.push(fields.map(clipboardText).join('\t'));
      }
    }
    for (const element of elements) {
      if (element === header?.upper || (copyHeader && element === rows[0])) continue;
      if (typeof element !== 'number' && element.dataset.gridRow === undefined) {
        const group = flags?.includeGroupHeaders && included.has(Number(element.dataset.firstMember));
        const subtotal = flags?.includeSubtotals && element.dataset.total === 'subtotal' &&
          included.has(Number(element.dataset.lastMember));
        const grand = flags?.includeGrandTotal && element.dataset.total === 'grand' &&
          included.has(order[order.length - 1]);
        if (!view && !group && !subtotal && !grand) continue;
        const fields = Array<string>(right - left + 1).fill('');
        let index = element.cells[0].colSpan - Number(current.showRowNumbers);
        const span = Math.max(0, Math.min(fields.length, index - left));
        if (span) fields[0] = (element.querySelector('td > span') ?? element.cells[0]).textContent ?? '';
        const tr = html.insertRow();
        if (view?.elements.length === 1 && span === fields.length && !formatted) {
          tr.insertCell().textContent = fields[0];
          lines.push(clipboardText(fields[0]));
          continue;
        }
        if (formatted && span) {
          const label = tr.insertCell();
          label.colSpan = span;
          label.textContent = fields[0];
          styleCell(label, element.cells[0]);
          label.style.width = '';
        }
        for (const cell of Array.from(element.cells).slice(1)) {
          if (index >= left && index <= right) {
            fields[index - left] = cell.textContent ?? '';
            if (formatted) {
              const target = tr.insertCell();
              target.textContent = fields[index - left];
              styleCell(target, cell);
            }
          }
          index++;
        }
        if (!formatted) for (const field of fields) tr.insertCell().textContent = field;
        lines.push(fields.map(clipboardText).join('\t'));
        continue;
      }
      const row = typeof element === 'number' ? element : Number(element.dataset.gridRow);
      if (!included.has(row) && includeLayout) continue;
      if (hiddenRows[row]) continue;
      if (row < current.headerRows && !(flags?.includeHeaders ?? mode !== 'grid')) continue;
      const fields: string[] = [];
      if (fast) {
        flushRows();
        let markup = '<tr>';
        for (let col = left; col <= right; col++) {
          const value = current.clipboard?.includeCalculated === false && records?.columns[col].calculate
            ? '' : data[row][col];
          fields.push(clipboardText(value));
          markup += '<td>' + value.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;') + '</td>';
          if (cut && value && !readOnly(row, col)) {
            changes.push({ position: { row, col }, before: value, after: '' });
          }
        }
        fragments.push(markup + '</tr>');
        lines.push(fields.join('\t'));
        continue;
      }
      const tr = html.insertRow();
      for (let col = left; col <= right; col++) {
        const input = inputs[row]?.[col];
        const inside = included.has(row) && col <= selected.right;
        const omit = current.clipboard?.includeCalculated === false && records?.columns[col].calculate;
        const value = !omit && inside && !input?.parentElement?.hidden ? data[row][col] : '';
        fields.push(clipboardText(value));
        if (input?.parentElement?.hidden && flags?.preserveMerges !== false) continue;
        const cell = tr.insertCell();
        cell.textContent = value;
        if (input?.parentElement) styleCell(cell, input.parentElement);
        const merge = covered.get(input);
        if (inside && merge && flags?.preserveMerges !== false) {
          cell.rowSpan = merge.rowspan;
          cell.colSpan = merge.colspan;
        }
        if (cut && value && !readOnly(row, col)) {
          changes.push({ position: { row, col }, before: value, after: '' });
        }
      }
      lines.push(fields.join('\t'));
    }
    const text = lines.join('\r\n');
    if (fast) flushRows();
    const markup = fast ? '<table border="1"><tbody>' + fragments.join('') + '</tbody></table>' : html.outerHTML;
    return {
      html: '<html><body><!--StartFragment-->' + markup + '<!--EndFragment--></body></html>',
      text: text + (text.endsWith('\n') ? '\r\n' : ''),
      changes,
    };
  }

  function clearCells(range: CellRange, changes: Change[], fromVisual = false) {
    if (!changes.length) return;
    changes = changes.filter(({ position }) => !readOnly(position.row, position.col));
    if (!changes.length) return;

    if (!fromVisual) inputs[range.start.row]?.[range.start.col]?.blur();
    for (const { position: { row, col } } of changes) {
      writeValue(row, col, '');
    }
    record(changes, range);
    if (fromVisual || signal.aborted) return;
    const anchor = inputs[range.start.row]?.[range.start.col];
    if (!anchor || hiddenRows[range.start.row]) {
      table.focus({ preventScroll: true });
    } else {
      anchor.focus({ preventScroll: true });
      select(range.start, hiddenRows[range.end.row] ? range.start : range.end);
    }
  }

  function clearSelectedValues(range: CellRange | Visual) {
    const fromVisual = 'elements' in range;
    const indices = fromVisual
      ? (range.all ? order : range.elements.map(tr => Number(tr.dataset.gridRow)))
      : selectedRows(range);
    const { left, right } = fromVisual ? range : bounds(range);
    const changes: Change[] = [];
    for (const row of indices) {
      if (!Number.isInteger(row) || row < current.headerRows || hiddenRows[row]) continue;
      for (let col = left; col <= right; col++) {
        const before = data[row][col];
        if (!before || inputs[row]?.[col]?.parentElement?.hidden) continue;
        changes.push({ position: { row, col }, before, after: '' });
      }
    }
    if (!changes.length) return;
    clearCells(fromVisual ? {
      start: { row: changes[0].position.row, col: left },
      end: { row: changes[changes.length - 1].position.row, col: right },
    } : range, changes, fromVisual);
  }

  let valuesOnly = false;
  listen('keyup', () => { valuesOnly = false; });
  function paste(event: ClipboardEvent) {
    if (!selection || !event.clipboardData) return;
    event.preventDefault();
    const kind = valuesOnly ? 'values' : 'normal';
    valuesOnly = false;
    if (current.clipboard?.paste !== false) pasteContent(event.clipboardData, kind);
  }

  type PasteKind = 'normal' | 'values' | 'insert';
  function canInsertPaste(row: number) {
    return row >= current.headerRows && current.addRows !== false && current.clipboard?.paste !== false &&
      current.clipboard?.insertPaste !== false && !merges.some(m => m.row < row && m.row + m.rowspan > row);
  }
  function pasteContent(clipboard: DataTransfer, kind: PasteKind) {
    if (!selection) return;
    const { left, right } = bounds(selection);
    const chosen = selectedRows(selection).filter(row => mode !== 'grid' || row >= current.headerRows);
    const top = chosen[0];
    if (top === undefined) return;
    const inserting = kind === 'insert';
    if (inserting && !canInsertPaste(top)) return;
    let visible = order.slice(order.indexOf(top));
    if (records && chosen.length === 1 && current.groupBy?.length) {
      const boundary = visible.findIndex(row => current.groupBy!.some(key =>
        typeof key === 'number' ? data[row][key] !== data[top][key]
          : current.groupFields?.[key].values[row] !== current.groupFields?.[key].values[top]));
      if (boundary >= 0) visible = visible.slice(0, boundary);
    }
    const expand = inserting || (current.addRows !== false && (current.clipboard?.autoExpandRows ?? !!records));
    const html = clipboard.types.includes('text/html')
      ? readTable(clipboard.getData('text/html'), expand ? Number.MAX_SAFE_INTEGER : visible.length, data[top].length - left)
      : undefined;
    if (!html && !clipboard.types.includes('text/plain')) return;
    const source = html && ((kind === 'normal' && html.merges.length) || !clipboard.types.includes('text/plain'))
      ? html.values : parseClipboard(clipboard.getData('text/plain'));
    let growth: Structure | undefined;
    if (inserting) visible = [];
    const extra = expand ? Math.max(0, source.length - visible.length) : 0;
    const at = inserting ? top : data.length;
    for (let i = 0; i < extra; i++) visible.push(at + i);
    const incoming: CellMerge[] = [];
    let layout: MergeSnapshot | undefined;
    if (kind === 'normal' && html?.merges.length && mode !== 'grid' && !viewportRows && current.clipboard?.preserveMerges !== false) {
      for (const m of html.merges) {
        const row = visible[m.row];
        const col = left + m.col;
        if (current.groupBy?.length && row >= current.headerRows && m.rowspan > 1) return;
        if (row === undefined || visible[m.row + m.rowspan - 1] !== row + m.rowspan - 1 ||
            (row < current.headerRows && row + m.rowspan > current.headerRows)) return;
        if (inputs[row]?.[col]?.readOnly) continue;
        incoming.push({ ...m, row, col });
      }
      if (incoming.length) {
        const retained: CellMerge[] = [];
        for (const old of merges) {
          const hit = incoming.find(m => intersects(old, {
            top: m.row, left: m.col, bottom: m.row + m.rowspan - 1, right: m.col + m.colspan - 1,
          }));
          if (!hit) retained.push(old);
          else if (old.row < hit.row || old.col < hit.col ||
            old.row + old.rowspan > hit.row + hit.rowspan ||
            old.col + old.colspan > hit.col + hit.colspan) return;
        }
        layout = { before: merges, after: [...retained, ...incoming] };
      }
    }
    if (extra) {
      const added = records && Array.from({ length: extra }, () =>
        records.makeRow(inserting ? top : selection!.start.row, current.groupBy ?? []));
      const hasValues = source.slice(-extra).some((line, i) => line.some((value, index) => {
        const col = left + index;
        if (!value || col >= data[0].length) return false;
        return !records || (records.canEdit(records.recordFor(added![i]), col, current.rowEditable) &&
          records.normalize(col, value) !== undefined);
      }));
      if (hasValues || layout) growth = restructure(false, at, extra, true, true, added);
      else if (inserting) return;
      else visible.splice(-extra);
    }
    const fill = !inserting && (kind === 'values' || !html?.merges.length) && source.length === 1 && source[0].length === 1;
    const pastedRows: Record<string, string>[] = [];
    const changes: Change[] = [];
    let first: CellPosition | undefined;
    let last: CellPosition | undefined;
    let sourceRow = 0;
    for (const row of fill ? chosen : visible) {
      if (!growth && hiddenRows[row]) continue;
      const values = source[fill ? 0 : sourceRow++];
      if (!values) break;
      const limit = Math.min(data[row].length, fill ? right + 1 : left + values.length);
      const fields: [string, string][] = [];
      for (let col = left; col < limit; col++) {
        const input = inputs[row]?.[col];
        // 잠긴 셀도 원본의 한 칸을 차지합니다. 다음 값이 왼쪽으로 이동하지 않습니다.
        let value = values[fill ? 0 : col - left];
        if (value === undefined || readOnly(row, col) || input?.parentElement?.hidden) continue;
        if (records) {
          const normalized = records.normalize(col, value);
          if (normalized === undefined) continue;
          fields.push([records.columns[col].field, value]);
          value = normalized;
        }
        if (!first) {
          // 기존 포커스를 해제한 뒤 붙여넣은 값을 새 편집 기준값으로 설정합니다.
          table.querySelector<HTMLInputElement>('input:focus')?.blur();
          first = { row, col };
        }
        last = { row, col: Math.max(col, last?.col ?? col) };
        if (data[row][col] === value) continue;
        changes.push({ position: { row, col }, before: data[row][col], after: value });
        writeValue(row, col, value);
      }
      // 대상 행 순서를 유지해 잠긴 행 뒤의 값이 앞 행에 매핑되지 않도록 합니다.
      if (records) pastedRows.push(Object.fromEntries(fields));
    }
    if (!first || !last) {
      growth?.before();
      return;
    }
    if (layout) {
      updateMerges(layout.after, first);
      for (const m of incoming) {
        last.row = Math.max(last.row, m.row + m.rowspan - 1);
        last.col = Math.max(last.col, m.col + m.colspan - 1);
      }
    }
    viewportRows?.reveal(first.row);
    const target = inputs[first.row]?.[first.col];
    if (target && !hiddenRows[first.row]) {
      target.focus();
      target.select();
      select(first, last);
    }
    record(changes, { start: first, end: last }, layout, growth);
    emit('clipboardPasted', clipboard.getData('text/plain'), source, pastedRows);
  }

  function summaryPoint(cell: HTMLTableCellElement) {
    const tr = cell.closest('tr');
    if (!tr?.matches('[data-group],[data-total]') && !cell.matches('th[scope="colgroup"]')) return;
    if (!tr) return;
    return rowPoints(tr)[cell.cellIndex];
  }
  function anchorPoint() {
    return visual?.anchor ?? (selection && point(selection.start));
  }
  function dragFrom(event: PointerEvent, anchor: Point) {
    stopDrag?.();
    stopDrag = startDragScroll(table, event, cell => {
      const summary = summaryPoint(cell);
      if (summary) return selectVisual(anchor, summary);
      const input = cell.querySelector<HTMLInputElement>('input[data-row]') ??
        cell.parentElement?.querySelector<HTMLInputElement>('input[data-row]');
      if (!input) return;
      const end = { row: Number(input.dataset.row), col: Number(input.dataset.col) };
      if (anchor.tr.dataset.gridRow === undefined) return selectVisual(anchor, point(end));
      const start = { row: Number(anchor.tr.dataset.gridRow), col: anchor.left };
      if (visual) inputs[start.row][start.col].focus({ preventScroll: true });
      if (selection && (selection.end.row !== end.row || selection.end.col !== end.col)) select(start, end);
    });
  }
  listen('pointerdown', event => {
    if (!(event.target instanceof Element) || event.target.closest('button,[data-resize-handle],[data-group-editor],[data-group-extra]')) return;
    if (current.groupEditable && event.button === 0 && event.target.closest('tr[data-group] td > span')) return;
    const cell = event.target.closest<HTMLTableCellElement>('td,th');
    if (!cell) return;
    const end = summaryPoint(cell);
    if (!end || (event.button !== 0 && !(event.button === 2 && current.contextMenu))) return;
    event.preventDefault();
    if (event.button === 2 && cell.hasAttribute('data-range')) return;
    const anchor = event.shiftKey && anchorPoint() || end;
    selectVisual(anchor, end);
    if (event.button === 0) dragFrom(event, anchor);
  });
  listen('blur', () => {
    if (visual) {
      clearVisual();
      emit('selectionChanged', null);
    }
  });
  listen('copy', event => {
    if (!visual) return;
    event.preventDefault();
    if (current.clipboard?.copy === false || !event.clipboardData) return;
    const content = clipboardContent(visual, false);
    event.clipboardData.setData('text/html', content.html);
    event.clipboardData.setData('text/plain', content.text);
    emit('clipboardCopied', content.text);
  });

  function bindSelection(cell: HTMLTableCellElement, input: HTMLInputElement, position: CellPosition) {
    const reset = () => select(position);
    input.addEventListener('focus', reset);
    function handleClipboard(event: ClipboardEvent) {
      if (input.hasAttribute('data-editing') || !selection || event.defaultPrevented) return;
      event.preventDefault();
      if (!event.clipboardData) return;
      if (event.type === 'cut' ? current.clipboard?.cut === false : current.clipboard?.copy === false) return;
      const content = clipboardContent(selection, event.type === 'cut');
      event.clipboardData.setData('text/html', content.html);
      event.clipboardData.setData('text/plain', content.text);
      emit('clipboardCopied', content.text);
      clearCells(selection, content.changes);
    }
    input.addEventListener('copy', handleClipboard);
    input.addEventListener('cut', handleClipboard);
    input.addEventListener('paste', event => {
      if (!input.hasAttribute('data-editing')) paste(event);
    });
    input.addEventListener('blur', () => {
      valuesOnly = false;
      clearVisual();
      selection = null;
      emit('selectionChanged', null);
      stopDrag?.();
    });
    cell.addEventListener('pointerdown', event => {
      if (event.button !== 0 || (event.target !== cell && event.target !== input)) return;
      if (input.hasAttribute('data-editing')) return;
      if (event.shiftKey && visual) {
        event.preventDefault();
        event.stopImmediatePropagation();
        selectVisual(visual.anchor, point(position));
      } else if (event.shiftKey && selection && !table.querySelector('input[data-editing]')) {
        event.preventDefault();
        event.stopImmediatePropagation();
        select(selection.start, position);
      } else {
        input.focus();
        reset();
      }
      dragFrom(event, anchorPoint() ?? point(position));
    });
    input.addEventListener('keydown', event => {
      if (!selection || event.isComposing || event.keyCode === 229 || input.hasAttribute('data-editing')) return;
      if (event.key === 'Escape') reset();
      if (!event.shiftKey || event.ctrlKey || event.metaKey || event.altKey) return;
      const delta = arrowOffsets.get(event.key);
      if (!delta) return;
      event.preventDefault();
      const target = neighbor(selection.end.row, selection.end.col, delta[0], delta[1]);
      if (!target) return;
      const row = Number(target.dataset.row);
      const col = Number(target.dataset.col);
      select(selection.start, { row, col });
      target.scrollIntoView?.({ block: 'nearest', inline: 'nearest' });
    });
  }

  let closeMenu: (() => void) | undefined;

  async function menuClipboard(action: 'copy' | 'cut' | 'paste', variant?: CopyMode, kind: PasteKind = 'normal') {
    const range = visual ?? selection;
    if (visual && action !== 'copy') return;
    if (!range) return;
    if (action === 'paste') {
      const transfer = new DataTransfer();
      if (navigator.clipboard.read) {
        const [item] = await navigator.clipboard.read();
        for (const type of ['text/plain', 'text/html']) {
          if (item?.types.includes(type)) transfer.setData(type, await (await item.getType(type)).text());
        }
      } else {
        transfer.setData('text/plain', await navigator.clipboard.readText());
      }
      if (!signal.aborted && selection === range) pasteContent(transfer, kind);
      return;
    }
    const content = clipboardContent(range, action === 'cut', variant);
    if (navigator.clipboard.write && typeof ClipboardItem !== 'undefined') {
      await navigator.clipboard.write([new ClipboardItem({
        'text/plain': new Blob([content.text], { type: 'text/plain' }),
        'text/html': new Blob([content.html], { type: 'text/html' }),
      })]);
    } else {
      await navigator.clipboard.writeText(content.text);
    }
    if (selection === range && selection) clearCells(selection, content.changes);
    emit('clipboardCopied', content.text);
  }

  listen('mousedown', event => {
    if (event.button !== 2 || !current.contextMenu || !(event.target instanceof Element)) return;
    const input = event.target.closest('td,th')?.querySelector('input[data-row]');
    if (input && !input.hasAttribute('data-editing')) event.preventDefault();
  });
  function visualDataRows(range: Visual) {
    return (range.all ? order : range.elements.map(tr => Number(tr.dataset.gridRow)))
      .filter(i => i >= current.headerRows);
  }
  function deleteRowsItem(indices: number[]) {
    const targets = [...indices].sort((a, b) => a - b);
    const count = targets.length;
    const disabled = !count || count === data.length || (!current.headerEditable && targets[0] < current.headerRows);
    return {
      id: 'deleteRow', label: '행 ' + count + '개 삭제', shortcut: keys.labels.deleteRows, divider: true, disabled,
      action: () => {
        if (disabled) return;
        const contiguous = targets[count - 1] - targets[0] + 1 === count;
        restructure(false, contiguous ? targets[0] : targets, count, false);
      },
    };
  }
  listen('contextmenu', event => {
    if (!current.contextMenu || !(event.target instanceof Element)) return;
    if (event.target.closest('[data-group-editor],[data-group-extra]')) return;
    const cell = event.target.closest<HTMLTableCellElement>('td,th');
    if (!cell || cell.closest('table') !== table) return;
    const option = current.contextMenu;
    const tr = cell.closest('tr')!;
    const input = cell.querySelector<HTMLInputElement>('input[data-row]');
    if (input?.hasAttribute('data-editing')) return;
    const groupKey = tr.dataset.group;
    const rowIndex = Number(tr.dataset.gridRow);
    const isData = Number.isInteger(rowIndex) && rowIndex >= current.headerRows;
    const rowNumber = cell.hasAttribute('data-row-number');
    const type: MenuContext['type'] = groupKey ? 'group' : tr.dataset.total ? 'summary' :
      !isData ? 'header' : rowNumber ? 'row' : 'cell';
    const col = input ? Number(input.dataset.col) :
      type === 'header' && !rowNumber && cell.colSpan === 1 ? rowPoints(tr)[cell.cellIndex].left : undefined;
    const show = (defaults: MenuItem[]) => {
      event.preventDefault();
      closeMenu?.();
      const target = isData && input ? eventCell(rowIndex, Number(input.dataset.col)) : undefined;
      closeMenu = openMenu({
        type, event, element: cell, cell: target,
        row: target?.getRow() ?? (isData ? eventRow(rowIndex) : undefined),
        columnIndex: col === undefined ? undefined : originalIndex(col),
        field: col === undefined ? undefined : records?.columns[col]?.field,
        group: groupKey ? groupHandle(JSON.parse(groupKey)) : undefined,
      }, option, defaults);
    };
    const summary = summaryPoint(cell);
    if (summary && !cell.hasAttribute('data-range')) selectVisual(summary, summary);
    if (summary && selection && cell.hasAttribute('data-range')) {
      selectVisual(point(selection.start), point(selection.end));
    }
    if (visual && cell.hasAttribute('data-range')) {
      const disabled = current.clipboard?.copy === false;
      const selected = visualDataRows(visual);
      show([
        { id: 'copy', label: '복사', shortcut: keys.labels.copy, disabled, action: () => menuClipboard('copy') },
        ...(visual.elements.some(tr => Number(tr.dataset.gridRow) >= current.headerRows)
          ? [{ id: 'copyData', label: '데이터만 복사', disabled, action: () => menuClipboard('copy', 'data') }] : []),
        { id: 'copyFormatted', label: '화면 서식 포함 복사', disabled, action: () => menuClipboard('copy', 'formatted') },
        ...(selected.length ? [deleteRowsItem(selected)] : []),
        ...(records && current.groupDelete && groupKey ? [{
          id: 'deleteGroup', label: '그룹 삭제', divider: true, action: () => requestGroupDelete(JSON.parse(groupKey)),
        }] : []),
      ]);
      return;
    }
    if (!input) {
      if (option !== true && (rowNumber || tr.hasAttribute('data-column-letters'))) show([]);
      return;
    }
    if (!cell.hasAttribute('data-range')) input.focus();
    if (!selection) {
      if (option !== true) show([]);
      return;
    }
    const { top, bottom, left, right } = bounds(selection);
    const height = bottom - top + 1;
    const width = right - left + 1;
    const hidden = hiddenRows.slice(top, bottom + 1).some(Boolean) ||
      (!!current.groupBy?.length && top !== bottom);
    const locked = !current.headerEditable && top < current.headerRows;
    const noRows = current.addRows === false || hidden;
    const noColumns = current.addColumns === false;
    const hasMerge = merges.some(m => intersects(m, { top, bottom, left, right }));
    const crossesHeader = top < current.headerRows && bottom >= current.headerRows;
    show([
      { id: 'cut', label: '잘라내기', shortcut: keys.labels.cut, disabled: current.clipboard?.cut === false || locked && bottom < current.headerRows, action: () => menuClipboard('cut') },
      { id: 'copy', label: '복사', shortcut: keys.labels.copy, disabled: current.clipboard?.copy === false, action: () => menuClipboard('copy') },
      { id: 'paste', label: '붙여넣기', shortcut: keys.labels.paste, disabled: current.clipboard?.paste === false, action: () => menuClipboard('paste') },
      { id: 'pasteValues', label: '값만 붙여넣기', shortcut: keys.labels.pasteValues, disabled: current.clipboard?.paste === false,
        action: () => menuClipboard('paste', undefined, 'values') },
      { id: 'insertPaste', label: '삽입하여 붙여넣기', shortcut: keys.labels.insertPaste, disabled: !canInsertPaste(top),
        action: () => menuClipboard('paste', undefined, 'insert') },
      { id: 'copySpecial', label: '선택하여 복사', disabled: current.clipboard?.copy === false, children: [
        { id: 'copyData', label: '데이터만 복사', action: () => menuClipboard('copy', 'data') },
        ...(mode === 'grid' ? [{ id: 'copyGroups', label: '그룹 및 소계 포함 복사', action: () => menuClipboard('copy', 'groups') }] : []),
        { id: 'copyFormatted', label: '화면 서식 포함 복사', action: () => menuClipboard('copy', 'formatted') },
      ] },
      ...(mode === 'grid' ? [] : [
        { id: 'merge', label: '셀 병합', divider: true, disabled: !!viewportRows && bottom >= current.headerRows || hasMerge || hidden || crossesHeader || (height === 1 && width === 1),
          action: () => changeMerge(false) },
        { id: 'unmerge', label: '병합 해제', disabled: !hasMerge, action: () => changeMerge(true) },
      ]),
      { id: 'insertRowAbove', label: '위에 행 ' + height + '개 삽입', shortcut: keys.labels.insertRows, divider: true, disabled: noRows || locked,
        action: () => restructure(false, top, height, true) },
      { id: 'insertRowBelow', label: '아래에 행 ' + height + '개 삽입', disabled: noRows || (!current.headerEditable && bottom + 1 < current.headerRows),
        action: () => restructure(false, bottom + 1, height, true) },
      { id: 'insertColumnLeft', label: '왼쪽에 열 ' + width + '개 삽입', disabled: noColumns, action: () => restructure(true, left, width, true) },
      { id: 'insertColumnRight', label: '오른쪽에 열 ' + width + '개 삽입', disabled: noColumns, action: () => restructure(true, right + 1, width, true) },
      deleteRowsItem(selectedRows(selection)),
      { id: 'deleteColumn', label: '열 ' + width + '개 삭제', disabled: mode === 'grid' || width === data[0].length, action: () => restructure(true, left, width, false) },
    ]);
  });

  function restructure(column: boolean, at: number | number[], count: number, insert: boolean): void;
  function restructure(column: boolean, at: number, count: number, insert: boolean, compound: true, prepared?: string[][]): Structure;
  function restructure(column: boolean, position: number | number[], count: number, insert: boolean, compound = false, prepared?: string[][]) {
    // 그룹과 필터가 있으면 화면상 연속된 행도 원본에서는 떨어져 있을 수 있습니다.
    const indices = Array.isArray(position) ? position : undefined;
    const at = typeof position === 'number' ? position : position[0];
    const offsets = indices && new Uint32Array(data.length + 1);
    if (offsets && indices) {
      for (const i of indices) offsets[i + 1] = 1;
      for (let i = 1; i < offsets.length; i++) offsets[i] += offsets[i - 1];
    }
    const retainedBefore = (i: number) => i - (offsets ? offsets[i] : Math.max(0, Math.min(count, i - at)));
    const anchor = selection?.start ?? { row: 0, col: 0 };
    const shift = (i: number) => {
      if (i < at) return i;
      if (insert) return i + count;
      if (offsets) return offsets[i + 1] > offsets[i] ? -1 : retainedBefore(i);
      return i < at + count ? -1 : i - count;
    };
    const heights: Record<number, number> = { ...current.rowHeights, ...Object.fromEntries(virtualHeights) };
    rows.forEach((row, i) => {
      const height = parseFloat(row.style.height);
      if (height !== baseHeight(current, i < current.headerRows)) heights[i] = height;
    });
    const widths = records ? [...(current.columnWidths ?? [])] :
      (widthsByTable.get(table) ?? []).map(w => w === (current.defaultColumnWidth ?? 120) ? null : w);
    const before = {
      frozenColumns: current.frozenColumns ?? 0,
      headerRows: current.headerRows, rowHeights: heights, columnWidths: widths,
      columnAlignments: current.columnAlignments?.slice() ?? [],
      groupBy: current.groupBy ?? [], groupSummary: current.groupSummary ?? {},
      grandSummary: current.grandSummary,
      cellBackgrounds: { ...current.cellBackgrounds }, merges, filters: new Map(filters),
    };
    function cloneLayout({ groupSummary, grandSummary, ...layout }: typeof before) {
      return { ...structuredClone(layout), groupSummary, grandSummary };
    }
    const after = cloneLayout(before);
    if (column) {
      if (!insert) after.frozenColumns = Math.min(after.frozenColumns, data[0].length - count);
      after.groupBy = before.groupBy.map(i => typeof i === 'number' ? shift(i) : i)
        .filter(i => typeof i === 'string' || i >= 0);
      function shiftSummary(rules: typeof before.groupSummary) {
        const shifted: typeof rules = {};
        for (const [index, op] of Object.entries(rules)) {
          if (shift(+index) >= 0) shifted[shift(+index)] = op;
        }
        return shifted;
      }
      after.groupSummary = shiftSummary(before.groupSummary);
      if (before.grandSummary) after.grandSummary = shiftSummary(before.grandSummary);
      if (at < after.columnAlignments.length) {
        const added = insert ? Array(count).fill('left') : [];
        after.columnAlignments.splice(at, insert ? 0 : count, ...added);
      }
      after.columnWidths.splice(at, insert ? 0 : count, ...Array(insert ? count : 0).fill(null));
      after.filters.clear();
      for (const [index, values] of filters) if (shift(index) >= 0) after.filters.set(shift(index), values);
    } else {
      if (at < current.headerRows) after.headerRows = insert ? current.headerRows + count : retainedBefore(current.headerRows);
      after.rowHeights = {};
      for (const [index, height] of Object.entries(heights)) {
        if (shift(+index) >= 0) after.rowHeights[shift(+index)] = height;
      }
    }
    after.cellBackgrounds = {};
    for (const [address, color] of Object.entries(before.cellBackgrounds)) {
      const parts = /^([A-Z]+)(\d+)$/.exec(address);
      if (!parts) continue;
      let col = 0;
      for (const letter of parts[1]) col = col * 26 + letter.charCodeAt(0) - 64;
      const x = column ? shift(col - 1) : col - 1;
      const y = column ? +parts[2] - 1 : shift(+parts[2] - 1);
      if (x >= 0 && y >= 0) after.cellBackgrounds[columnLabel(x + 1) + (y + 1)] = color;
    }
    const axis = column ? 'col' : 'row';
    const span = column ? 'colspan' : 'rowspan';
    after.merges = after.merges.filter(m => {
      const start = m[axis];
      const end = start + m[span];
      if (insert) {
        if (at <= start) m[axis] += count;
        else if (at < end) m[span] += count;
      } else {
        m[axis] = retainedBefore(start);
        m[span] = retainedBefore(end) - m[axis];
      }
      return m.rowspan * m.colspan > 1;
    });
    const removedFields = new Map<string, (string | number | null)[]>();
    const addedRecords = prepared ?? (insert && !column && records
      ? Array.from({ length: count }, () => records.makeRow(anchor.row, current.groupBy ?? [])) : undefined);
    const removed = insert ? [] : column
      ? data.map(row => row.slice(at, at + count)) : indices ? indices.map(i => data[i]) : data.slice(at, at + count);
    function spliceSelected<T>(items: T[], saved: T[], adding: boolean) {
      if (!offsets) return;
      if (adding) {
        for (let i = offsets.length - 2; i >= at; i--) {
          items[i] = offsets[i + 1] > offsets[i] ? saved[offsets[i]] : items[retainedBefore(i)];
        }
      } else {
        for (let i = at; i < items.length; i++) {
          if (offsets[i + 1] === offsets[i]) items[retainedBefore(i)] = items[i];
        }
        items.length -= count;
      }
    }
    function apply(forward: boolean) {
      const adding = forward === insert;
      table.querySelector<HTMLInputElement>('input:focus')?.blur();
      const deleted = !column && !adding ? Array.from({ length: count }, (_, i) => eventRow(indices?.[i] ?? at + i)) : [];
      if (column) {
        data.forEach((row, i) => {
          if (adding) row.splice(at, 0, ...(removed[i] ?? Array(count).fill('')));
          else row.splice(at, count);
        });
      } else {
        if (indices) {
          spliceSelected(data, removed, adding);
          rows.length = data.length;
        } else if (adding) {
          const added = addedRecords ?? (removed.length ? removed : Array.from({ length: count }, () => Array(data[0].length).fill('')));
          data.splice(at, 0, ...added);
          rows.splice(at, 0, ...added.map(() => document.createElement('tr')));
        } else {
          data.splice(at, count);
          rows.splice(at, count);
        }
        inputs.length = data.length;
        records?.updateSource();
        const groupFields = { ...current.groupFields };
        for (const [key, field] of Object.entries(groupFields)) {
          const values = field.values.slice();
          if (indices) {
            if (!adding) removedFields.set(key, indices.map(i => values[i]));
            spliceSelected(values, removedFields.get(key)!, adding);
          } else if (adding) values.splice(at, 0, ...(removedFields.get(key) ?? Array(count).fill(null)));
          else removedFields.set(key, values.splice(at, count));
          groupFields[key] = { ...field, values };
        }
        current = { ...current, groupFields };
      }
      const { filters: savedFilters, ...layout } = cloneLayout(forward ? after : before);
      filters.clear();
      for (const [index, values] of savedFilters) filters.set(index, values);
      if (!layout.headerRows) filters.clear();
      if (!column) virtualHeights.clear();
      setOptions(prepare({ ...current, ...layout }), true);
      if (records) originalOptions = { ...originalOptions, rowHeights: current.rowHeights };
      notifyStructure();
      if (!column) {
        if (adding) for (let i = 0; i < count; i++) emit('rowAdded', eventRow(indices?.[i] ?? at + i));
        else for (const row of deleted) emit('rowDeleted', row);
      }
      if (!compound) emit('dataChanged', getData());
      const row = Math.min(column ? anchor.row : at, rows.length - 1);
      const col = Math.min(column ? at : anchor.col, data[0].length - 1);
      viewportRows?.reveal(row);
      const target = inputs[row]?.[col];
      const merge = covered.get(target);
      if (!target || hiddenRows[row]) table.focus();
      else (merge ? inputs[merge.row][merge.col] : target).focus();
    }
    apply(true);
    const action: Structure = { kind: 'structure', before: () => apply(false), after: () => apply(true) };
    if (!compound) remember(action);
    return action;
  }

  function append(axis: SizeAxis) {
    const column = axis === 'columnWidths';
    if (!(column ? current.addColumns : current.addRows) || !data.length) return;
    table.querySelector<HTMLInputElement>('input:focus')?.blur();
    const index = column ? data[0].length : data.length;
    const pixels = column ? columnWidth(current, index) : rowHeight(current, index);
    restructure(column, index, 1, true);
    onResize?.(axis, index, pixels);
    const targetRow = column ? Math.min(current.headerRows, data.length - 1) : index;
    viewportRows?.reveal(targetRow);
    const target = inputs[targetRow]?.[column ? index : 0];
    target?.focus();
    target?.scrollIntoView?.({ block: 'nearest', inline: 'nearest' });
  }

  function setOptions(next: GridOptions, structural = false) {
    if (signal.aborted) return;
    const nextKeys = compileShortcuts(next.shortcuts);
    if (next.layout !== undefined && next.layout !== 'fixed' && next.layout !== 'flex') {
      throw new Error('layout은 fixed 또는 flex로 지정하세요.');
    }
    const frozen = next.frozenColumns ?? 0;
    if (!Number.isInteger(frozen) || frozen < 0 || frozen > (data[0]?.length ?? 0)) {
      throw new Error('frozenColumns는 0부터 전체 열 수 사이의 정수로 지정하세요.');
    }
    const groups = mode === 'grid' ? next.headerGroups ?? [] : [];
    validateHeaderGroups(groups, data[0]?.length ?? 0, !!records);
    validateGroups(next, data[0]?.length ?? 0);
    closeMenu?.();
    closeFilter?.();
    const nextMerges = next.merges ?? [];
    const virtual = records ? next.virtualScroll ?? data.length > 500
      : mode === 'spreadsheet' && next.virtualScroll === true;
    if (!Array.isArray(nextMerges)) throw new Error('merges는 배열로 입력하세요.');
    nextMerges.forEach((m, i) => {
      if (!m || ![m.row, m.col, m.rowspan, m.colspan].every(Number.isInteger) ||
          m.row < 0 || m.col < 0 || m.rowspan < 1 || m.colspan < 1 || m.rowspan * m.colspan < 2 ||
          m.row + m.rowspan > data.length || m.col + m.colspan > data[0].length ||
          (m.row < next.headerRows && m.row + m.rowspan > next.headerRows))
        throw new Error('병합 범위와 제목 행 경계를 확인하세요.');
      const range = { top: m.row, left: m.col, right: m.col + m.colspan - 1, bottom: m.row + m.rowspan - 1 };
      if (virtual && range.bottom >= next.headerRows)
        throw new Error('가상 스크롤에서는 본문 셀을 병합할 수 없습니다.');
      if (nextMerges.slice(0, i).some(other => intersects(other, range))) throw new Error('병합 범위가 겹칩니다.');
    });
    if (!Number.isInteger(next.headerRows) || next.headerRows < 0 || next.headerRows > data.length) {
      throw new RangeError('headerRows 범위를 확인하세요.');
    }
    table.querySelector<HTMLInputElement>('input:focus')?.blur();
    clearVisual();
    selection = null;
    const widths = widthsByTable.get(table);
    if (!structural && (next.headerRows !== current.headerRows || JSON.stringify(nextMerges) !== JSON.stringify(merges))) {
      for (const stack of [past, future]) {
        for (let i = stack.length - 1; i >= 0; i--) {
          const entry = stack[i];
          if ('kind' in entry) stack.splice(i, 1);
          else if ('changes' in entry) delete entry.layout;
        }
      }
    }
    covered.clear();
    merges = nextMerges.map(m => ({ ...m }));
    if (!structural) widths?.forEach((width, index) => {
      if (width !== columnWidth(next, index)) discardSizeHistory('columnWidths', index);
    });
    if (!structural) rows.forEach((row, index) => {
      if (row.style.height && row.style.height !== rowHeight(next, index, index < next.headerRows) + 'px') discardSizeHistory('rowHeights', index);
    });
    table.querySelector('colgroup[data-group-widths]')?.remove();
    table.querySelector('colgroup[data-header-widths]')?.remove();
    head.replaceChildren();
    body.replaceChildren();
    viewportRows?.destroy();
    viewportRows = undefined;
    table.toggleAttribute('data-virtual', virtual);
    if (virtual) {
      rows.length = inputs.length = 0;
    }
    rows.length = inputs.length = data.length;
    function renderRow(values: string[], row: number) {
      const header = row < next.headerRows;
      const tr = rows[row] ??= document.createElement('tr');
      const calculated = !header && next.calculateRow
        ? next.calculateRow(values, data[next.headerRows - 1] ?? []) : {};
      tr.dataset.gridRow = String(row);
      applyRowClass(tr, header ? undefined : next.rowClass, records && !header ? records.getData()[row - 1] : values);
      tr.replaceChildren();
      if (header || !virtual) (header ? head : body).append(tr);
      inputs[row] = [];
      values.forEach((value, col) => {
        const cell = document.createElement(header ? 'th' : 'td');
        tr.append(cell);
        const address = columnLabel(originalIndex(col) + 1) + (row + 1);
        const base = header ? next.headerBackgroundColor : null;
        paintCell(cell, next.cellBackgrounds?.[address] ?? base ?? next.backgroundColor);
        if (header) cell.scope = 'col';
        const input = document.createElement('input');
        input.readOnly = header ? !next.headerEditable : records
          ? !records.canEdit(records.getData()[row - 1], col, next.rowEditable)
          : Object.prototype.hasOwnProperty.call(calculated, col);
        input.style.textAlign = header ? 'center' : next.columnAlignments?.[col] ?? 'left';
        inputs[row][col] = input;
        input.dataset.row = String(row);
        input.dataset.col = String(col);
        input.value = value;
        input.setAttribute('aria-label', (row + 1) + '행 ' + (col + 1) + '열');
        cell.append(input);
        const display = formatCell(input, row, col);
        bindSelection(cell, input, { row, col });
        bindCell(input, updated => {
          if (signal.aborted) return;
          const before = values[col];
          if (records) {
            if (readOnly(row, col)) {
              input.readOnly = true;
              input.value = before;
              return;
            }
            updated = records.normalize(col, updated) ?? before;
            input.value = updated;
            if (before === updated) return;
          }
          values[col] = updated;
          const position = { row, col };
          record([{ position, before, after: updated }], { start: position, end: position });
        }, (dy, dx) => neighbor(row, col, dy, dx)?.focus(), () => {
          select({ row, col });
          if (!header) emit('cellEditing', eventCell(row, col));
        }, () => {
          if (!header) emit('cellEditCancelled', eventCell(row, col));
        }, display ? editing => {
          display.style.display = editing ? 'none' : 'flex';
          input.style.opacity = editing ? '' : '0';
        } : undefined);
        if (next.headerFilter && row === next.headerRows - 1) {
          const button = document.createElement('button');
          button.type = 'button';
          button.dataset.filterCol = String(col);
          const icon = document.createElement('span');
          icon.style.cssText = 'display:block;width:12px;height:12px;background:currentColor;pointer-events:none';
          button.append(icon);
          button.setAttribute('aria-haspopup', 'dialog');
          button.setAttribute('aria-expanded', 'false');
          button.onclick = () => openFilter(col, button);
          cell.append(button);
        }
      });
      return tr;
    }
    if (virtual) {
      for (let i = 0; i < next.headerRows; i++) renderRow(data[i], i);
      // 제목 없는 시트도 열 문자와 너비를 구성할 기준 행이 필요합니다.
      if (!next.headerRows && data.length) body.append(renderRow(data[0], 0));
    }
    else data.forEach(renderRow);
    if (!next.headerFilter || (!structural && next.headerRows !== current.headerRows)) {
      filters.clear();
      hiddenFilters.clear();
    }
    if (JSON.stringify(current.groupBy) !== JSON.stringify(next.groupBy) ||
        current.groupStartOpen !== next.groupStartOpen) expanded.clear();
    current = next;
    keys = nextKeys;
    frozenCounts.set(table, frozen);
    widthObserver?.disconnect();
    widthContainer = null;
    function sizeChanged(change: SizeChange) {
      const { axis, index, after } = change;
      const enabled = axis === 'columnWidths' ? next.historyColumns : next.historyRows;
      if (enabled !== false) remember(change);
      else discardSizeHistory(axis, index);
      resized(axis, index, after);
    }
    configureHeaders(table, next, sizeChanged, sizing);
    if (virtual && !next.headerRows && data.length) {
      rows[0].remove();
      delete rows[0];
      delete inputs[0];
    }
    if (records) {
      if (next.layout === 'flex' && records.columns.some(column => column.flex)) {
        widthContainer = scrollContainer(table) ?? table.parentElement;
        if (widthContainer) {
          widthObserver ??= new ResizeObserver(reflow);
          widthObserver.observe(widthContainer);
        }
      }
      reflow();
    }
    if (virtual) {
      const height = (item: DisplayRow) => typeof item === 'number'
        ? virtualHeights.get(item) ?? rowHeight(next, item) : next.defaultRowHeight ?? 32;
      viewportRows = virtualBody(table, body, data[0].length + Number(next.showRowNumbers), height, item => {
        const tr = typeof item === 'number' ? renderRow(data[item], item) : item();
        if (typeof item === 'number') {
          if (next.showRowNumbers) {
            const label = document.createElement('th');
            label.dataset.rowNumber = '';
            label.textContent = String(item + 1);
            paintCell(label, next.indexBackgroundColor ?? next.backgroundColor);
            tr.prepend(label);
          }
          if (next.resizeRows) dragHandle(tr.cells[0], false, () => {
            const before = height(item);
            let after = before;
            return {
              update(delta) {
                after = Math.max(28, Math.round(before + delta));
                virtualHeights.set(item, after);
                viewportRows?.resize();
              },
              finish() {
                if (before !== after) sizeChanged({ axis: 'rowHeights', index: item, before, after });
              },
            };
          });
        }
        if (frozen && !tr.hasAttribute('data-group')) freezeRow(tr, next, table.classList.contains('litegrid'));
        return tr;
      }, row => {
        delete rows[row];
        delete inputs[row];
      }, paintVirtualSelection);
    }
    filterRows();
    table.querySelectorAll<HTMLTableCellElement>('[data-row-number], [data-column-letters] th')
      .forEach(cell => paintCell(cell, next.indexBackgroundColor ?? next.backgroundColor));
    if (groups.length) buildGroupedHeader(table, rows[0], groups, next);
    if (frozen) {
      if (virtual) {
        for (let i = 0; i < next.headerRows; i++) freezeRow(rows[i], next);
      }
      else for (const row of rows) freezeRow(row, next);
      for (const row of head.querySelectorAll<HTMLTableRowElement>('tr[data-column-letters],tr[data-header-groups]')) {
        freezeRow(row, next);
      }
    }
  }
  table.tabIndex = -1;
  if (records) {
    // 외부 권한이 바뀐 경우 이미 렌더링된 셀도 입력 직전에 다시 확인합니다.
    const checkPermission = (event: Event) => {
      if (!(event.target instanceof Element)) return;
      const input = event.target.closest('td')?.querySelector<HTMLInputElement>('input[data-row]');
      if (!input) return;
      input.readOnly = readOnly(Number(input.dataset.row), Number(input.dataset.col));
      if (input.readOnly && event.type === 'beforeinput') event.preventDefault();
    };
    for (const name of ['focus', 'keydown', 'dblclick', 'beforeinput', 'compositionstart'] as const) {
      listen(name, checkPermission, true);
    }
  }
  function handleClick(event: MouseEvent) {
    if (!(event.target instanceof Element) || event.target.closest('[data-resize-handle],[data-group-editor],[data-filter-col]')) return;
    const tr = event.target.closest<HTMLTableRowElement>('tr');
    if (!tr || tr.closest('table') !== table) return;
    const row = Number(tr.dataset.gridRow);
    if (!Number.isInteger(row) || row < current.headerRows) return;
    const cell = event.target.closest('td,th');
    const input = cell?.querySelector<HTMLInputElement>('input[data-col]');
    const double = event.type === 'dblclick';
    const item = eventRow(row);
    if (input) emit(double ? 'cellDblClick' : 'cellClick', event, eventCell(row, Number(input.dataset.col)));
    if (!event.cancelBubble) emit(double ? 'rowDblClick' : 'rowClick', event, item);
  }
  // 접기 버튼은 클릭 처리 중 기존 그룹 행을 교체하므로 먼저 경로를 읽습니다.
  listen('click', event => {
    if (!(event.target instanceof Element) || event.target.closest('[data-group-editor]')) return;
    const path = event.target.closest<HTMLTableRowElement>('tr[data-group]')?.dataset.group;
    if (path) emit('groupClick', event, eventGroup(JSON.parse(path)));
  }, true);
  listen('click', handleClick);
  listen('dblclick', handleClick);
  listen('keydown', event => {
    if (event.defaultPrevented || event.isComposing) return;
    const input = event.target;
    if (!(input instanceof HTMLInputElement) || !input.matches('input[data-row]:not([data-editing])') || !selection) return;
    // Some IMEs report Process or keyCode 229 for Shift+Space before composition starts.
    const action = keys.match(event);
    if (action !== 'selectRow' && action !== 'selectColumn') return;
    event.preventDefault();
    if (event.repeat) return;
    const { start, end } = selection;
    if (action === 'selectRow') {
      select({ row: start.row, col: 0 }, { row: end.row, col: data[0].length - 1 });
    } else if (order.length > current.headerRows) {
      select({ row: order[current.headerRows], col: start.col }, { row: order[order.length - 1], col: end.col });
      columnSelection = true;
    }
  }, true);
  listen('keydown', event => {
    if (event.defaultPrevented || event.isComposing || event.keyCode === 229) return;
    const range = event.target === table ? visual :
      event.target instanceof HTMLInputElement && event.target.matches('input[data-row]:not([data-editing])')
        ? selection : null;
    const action = keys.match(event);
    const native = (event.ctrlKey || event.metaKey) && !event.altKey;
    const key = event.key.toLowerCase();
    const clipboardKey = native && (event.shiftKey ? key === 'v' : ['c','x','v'].includes(key));
    valuesOnly = false;
    if (range && clipboardKey) {
      const expected = key === 'c' ? 'copy' : key === 'x' ? 'cut' : event.shiftKey ? 'pasteValues' : 'paste';
      if (expected === action) {
        valuesOnly = action === 'pasteValues';
        return; // Let the browser supply the clipboard event.
      }
      event.preventDefault();
    }
    if (range && (action === 'copy' || action === 'cut' || action === 'paste' ||
        action === 'pasteValues' || action === 'insertPaste')) {
      event.preventDefault();
      if (event.repeat) return;
      const command = action === 'copy' || action === 'cut' ? action : 'paste';
      if (current.clipboard?.[command] === false) return;
      if (action === 'insertPaste' && (!selection || !canInsertPaste(bounds(selection).top))) return;
      const kind = action === 'pasteValues' ? 'values' : action === 'insertPaste' ? 'insert' : 'normal';
      void menuClipboard(command, undefined, kind).catch(error => window.alert(String(error)));
      return;
    }
    if (range && (action === 'insertRows' || action === 'deleteRows')) {
      event.preventDefault();
      if (event.repeat) return;
      const insert = action === 'insertRows';
      if (columnSelection && !('elements' in range)) {
        const { left, right } = bounds(range);
        const width = right - left + 1;
        if (mode !== 'grid' && (insert ? current.addColumns !== false : width < data[0].length))
          restructure(true, left, width, insert);
        return;
      }
      const indices = 'elements' in range ? visualDataRows(range) : selectedRows(range).filter(i => i >= current.headerRows);
      if (!indices.length) return;
      if (!insert) deleteRowsItem(indices).action();
      else if (current.addRows !== false) restructure(false, indices[0], indices.length, true);
      return;
    }
    if (range && action === 'clearCells') {
      event.preventDefault();
      if (!event.repeat) clearSelectedValues(range);
      return;
    }
    if (event.target === table && visual && event.key === 'Escape') {
      event.preventDefault();
      clearVisual();
      return;
    }
    if (action === 'selectAll') {
      const target = event.target;
      if (target !== table && !(target instanceof HTMLInputElement &&
          target.matches('input[data-row]:not([data-editing])'))) return;
      event.preventDefault();
      if (event.repeat) return;
      stopDrag?.();
      const last = data[0].length - 1;
      const visible = Array.from(table.rows).filter(tr => !tr.hidden &&
        tr.matches('[data-grid-row],[data-header-groups],[data-group],[data-total]'));
      if (!visible.length || last < 0) return;
      if (viewportRows) {
        table.focus({ preventScroll: true });
        clearVisual();
        visual = { all: true, anchor: { tr: rows[0], left: 0, right: 0 }, elements: [], left: 0, right: last };
        paintVirtualSelection();
        emit('selectionChanged', { start: { row: 0, col: 0 }, end: { row: order[order.length - 1], col: last } });
      } else if (mode === 'grid' || visible.some(tr => tr.dataset.gridRow === undefined)) {
        selectVisual({ tr: visible[0], left: 0, right: 0 },
          { tr: visible[visible.length - 1], left: last, right: last });
      } else {
        select({ row: order[0], col: 0 }, { row: order[order.length - 1], col: last });
      }
      return;
    }
    if (!range && event.target !== table) return;
    if (action !== 'undo' && action !== 'redo') return;
    event.preventDefault();
    restore(action);
  });
  try {
    setOptions(options);
  } catch (error) {
    destroy();
    throw error;
  }
  let initialLoad = true;
  queueMicrotask(() => {
    if (signal.aborted) return;
    emit('tableBuilt');
    if (initialLoad) emit('dataLoaded', getData());
  });

  function recordStore() {
    if (signal.aborted) throw new Error('이미 해제된 그리드입니다.');
    if (!records) throw new Error('행 API는 columns가 있는 객체 Grid에서 사용할 수 있습니다.');
    return records;
  }

  let redrawDepth = 0;
  let pendingRender = false;
  let recalculate = false;
  let resetScroll = false;
  function renderRecords(reset = false) {
    if (signal.aborted) return;
    resetScroll ||= reset;
    pendingRender = true;
    if (redrawDepth) return;
    const viewport = scrollContainer(table);
    const left = viewport?.scrollLeft ?? 0;
    const top = viewport?.scrollTop ?? 0;
    const range = selection;
    const focused = table.querySelector<HTMLInputElement>('input[data-row]:focus');
    focused?.blur();
    if (signal.aborted) return;
    if (recalculate && records) records.replace(records.getData());
    recalculate = false;
    rows.length = inputs.length = data.length;
    setOptions(prepare(current), true);
    if (viewport) {
      viewport.scrollLeft = resetScroll ? 0 : left;
      viewport.scrollTop = resetScroll ? 0 : top;
      viewportRows?.refresh();
    }
    resetScroll = pendingRender = false;
    if (range && !hiddenRows[range.start.row] && !hiddenRows[range.end.row]) {
      const input = inputs[range.start.row]?.[range.start.col];
      if (focused && input) input.focus({ preventScroll: true });
      if (input || viewportRows) select(range.start, range.end);
    }
  }

  function redraw(force = false) {
    if (signal.aborted) return;
    recalculate ||= force;
    renderRecords();
  }

  function destroy() {
    if (signal.aborted) return;
    lifetime.abort();
    events.dispose();
    stopDrag?.();
    closeMenu?.();
    closeFilter?.();
    widthObserver?.disconnect();
    viewportRows?.destroy();
    viewportRows = undefined;
    clearVisual();
    selection = null;
    rows.length = inputs.length = past.length = future.length = 0;
    displayRows = [];
    widthsByTable.delete(table);
    frozenCounts.delete(table);
    head.replaceChildren(...initialHead);
    body.replaceChildren(...initialBody);
    if (!bodyHadStyle && !body.style.length) body.removeAttribute('style');
    table.replaceChildren(...initialNodes);
    for (const [name, value] of initialAttributes) {
      if (value === null) table.removeAttribute(name);
      else table.setAttribute(name, value);
    }
    const original = document.createElement('table').style;
    original.cssText = initialStyle ?? '';
    for (const name of Array.from(table.style)) {
      if (['width', 'min-width', 'table-layout'].includes(name) || name.startsWith('--ld-left-')) {
        table.style.setProperty(name, original.getPropertyValue(name), original.getPropertyPriority(name));
      }
    }
    if (initialStyle === null && !table.style.length) table.removeAttribute('style');
  }

  function startMutation() {
    const store = recordStore();
    table.querySelector<HTMLInputElement>('input:focus')?.blur();
    return store;
  }

  function changedRecords(reset = false) {
    // 이전 데이터의 좌표와 구조를 새 데이터에 복원하지 않습니다.
    past.length = future.length = 0;
    clearVisual();
    selection = null;
    renderRecords(reset);
  }

  function replaceRecords(next: GridRecord[], reset: boolean) {
    startMutation().replace(next);
    initialLoad = false;
    changedRecords(reset);
    emit('dataLoaded', getData());
    emit('dataChanged', getData());
  }

  function notifyStructure() {
    onStructure?.(records && records.columns.length !== records.all.length
      ? { ...current, ...originalOptions } : current);
  }

  function requestGroupDelete(path: string[]) {
    removeGroup(path, true);
  }

  function removeGroup(path: string[], ask: boolean) {
    const store = startMutation();
    const options = store.configure(current);
    const keys = options.groupBy ?? [];
    if (!path.length || path.length > keys.length) throw new Error('그룹 경로를 확인하세요.');
    const members = new Set<number>();
    for (let row = 1; row < data.length; row++) {
      if (path.every((value, i) => groupValue(data, options, row, keys[i]) === value)) members.add(row);
    }
    if (!members.size) return 0;
    if (ask) {
      const name = path.map((value, i) => {
        const key = keys[i];
        const label = typeof key === 'string' ? options.groupFields?.[key]?.labels?.[value] : undefined;
        return groupName(path.slice(0, i + 1)) ?? label ?? (value || '미지정');
      }).join(' › ');
      const hidden = [...members].filter(row => !passesFilters(row)).length;
      const detail = hidden ? ' (필터로 숨겨진 ' + hidden + '행 포함)' : '';
      if (!window.confirm(`「${name}」 그룹의 전체 ${members.size}행${detail}을 삭제할까요?\n삭제 후 되돌릴 수 없습니다.`)) return 0;
    }
    const deleted = eventGroup(path, members);
    store.removeRows(members);
    const prefix = nameKey(path).slice(0, -1);
    for (const key of groupNames.keys()) {
      if (key.startsWith(prefix)) groupNames.delete(key);
    }
    for (const key of expanded.keys()) {
      const parts = JSON.parse(key);
      if (path.every((value, i) => parts[i] === value)) expanded.delete(key);
    }
    changedRecords();
    notifyStructure();
    for (const row of deleted.getRows()) emit('rowDeleted', row);
    emit('groupDeleted', deleted, members.size);
    emit('dataChanged', getData());
    return members.size;
  }

  function setColumnVisible(field: string, show: boolean) {
    const store = recordStore();
    if (store.isVisible(field) === show) return;
    startMutation();
    const oldFilters = new Map(hiddenFilters);
    for (const [i, values] of filters) oldFilters.set(originalIndex(i), values);
    store.setVisible(field, show);
    filters.clear();
    hiddenFilters.clear();
    for (const [original, values] of oldFilters) {
      const index = store.indices.indexOf(original);
      if (index >= 0) filters.set(index, values);
      else hiddenFilters.set(original, values);
    }
    current = externalOptions(originalOptions);
    changedRecords();
    emit('columnVisibilityChanged', { field, index: store.all.findIndex(column => column.field === field) }, show);
  }

  function rowHandle(record: GridRecord): GridRow {
    return {
      getData: () => record,
      update(patch) {
        const store = startMutation();
        const row = store.update(record, patch);
        past.length = future.length = 0;
        if (redrawDepth) {
          pendingRender = true;
        } else {
          inputs[row]?.forEach((input, col) => input.value = data[row][col]);
          refreshRow(row);
          if (recordFilter || filters.size || hiddenFilters.size || current.groupBy?.length || current.showGrandTotal) {
            current = store.configure(current);
            filterRows();
          }
        }
        emit('rowUpdated', eventRow(row));
        emit('dataChanged', getData());
      },
    };
  }

  function getRow(id: RowId) {
    const store = recordStore();
    const index = store.find(id);
    return index < 0 ? undefined : rowHandle(store.getData()[index]);
  }

  function getRows(scope?: 'active') {
    const all = recordStore().getData();
    return (scope === 'active' ? all.filter((_, i) => passesFilters(i + 1)) : all).map(rowHandle);
  }

  function getRanges() {
    const all = recordStore().getData();
    const indices = visual?.all ? order : visual ? visual.elements.map(tr => Number(tr.dataset.gridRow))
      : selection ? selectedRows(selection) : [];
    const selected = indices.filter(i => i > 0 && i <= all.length).map(i => rowHandle(all[i - 1]));
    return selected.length ? [{ getRows: () => selected }] : [];
  }

  function addRow(): void;
  function addRow(record: GridRecord, before?: boolean, anchor?: RowId): GridRow;
  function addRow(record?: GridRecord, before = false, anchor?: RowId) {
    if (record === undefined) return append('rowHeights');
    const store = startMutation();
    const added = store.insert(record, before, anchor);
    changedRecords();
    emit('rowAdded', eventRow(store.getData().indexOf(added) + 1));
    emit('dataChanged', getData());
    return rowHandle(added);
  }

  function setFilter(field: string, operator: FilterOperator, value: unknown): void;
  function setFilter(predicate: RowPredicate): void;
  function setFilter(conditions: readonly GridFilter[]): void;
  function setFilter(filter: string | RowPredicate | readonly GridFilter[], operator?: FilterOperator, value?: unknown) {
    recordStore();
    const tests = typeof filter === 'string' ? [compileFilter({ field: filter, type: operator!, value })]
      : typeof filter === 'function' ? [filter] : filter.map(compileFilter);
    const previous = recordFilter;
    recordFilter = tests.length ? row => tests.every(test => test(row)) : undefined;
    if (redrawDepth) {
      pendingRender = true;
      return;
    }
    try {
      filterRows();
    } catch (error) {
      recordFilter = previous;
      throw error;
    }
  }
  function exportFile(format: ExportFormat) {
    table.querySelector<HTMLInputElement>('input:focus')?.blur();
    const header = headerLayout();
    if (format === 'excel' || format === 'xlsx') {
      const sheet: string[][] = [];
      const spans: string[] = [];
      for (const tr of logicalRows()) {
        if (typeof tr === 'number') {
          sheet.push(data[tr]);
          continue;
        }
        if (tr.hidden) continue;
        if (header && (tr === header.upper || tr === rows[0])) {
          const values = Array<string>(data[0].length).fill('');
          const row = sheet.length + 1;
          for (const item of tr === header.upper ? header.top : header.bottom) {
            values[item.left] = item.value;
            if (item.right > item.left || item.cell.rowSpan > 1) {
              spans.push(columnLabel(item.left + 1) + row + ':' +
                columnLabel(item.right + 1) + (row + item.cell.rowSpan - 1));
            }
          }
          sheet.push(values);
          continue;
        }
        if (tr.dataset.gridRow !== undefined) {
          const index = Number(tr.dataset.gridRow);
          const row = sheet.length + 1;
          sheet.push(covered.size ? data[index].map((value, col) => {
            const merge = covered.get(inputs[index][col]);
            if (!merge) return value;
            if (index !== merge.row || col !== merge.col) return '';
            spans.push(columnLabel(col + 1) + row + ':' +
              columnLabel(col + merge.colspan) + (row + merge.rowspan - 1));
            return value;
          }) : data[index]);
          continue;
        }
        if (!tr.matches('[data-group],[data-total]')) continue;
        const values = Array<string>(data[0].length).fill('');
        const row = sheet.length + 1;
        for (const { cell, left, right } of rowPoints(tr)) {
          values[left] = (cell.querySelector('span') ?? cell).textContent ?? '';
          if (right > left) spans.push(columnLabel(left + 1) + row + ':' + columnLabel(right + 1) + row);
        }
        sheet.push(values);
      }
      const headerRows = current.headerRows + Number(!!header);
      const end = sheet.length - Number(!!current.showGrandTotal);
      const filter = current.headerFilter && headerRows && end > headerRows
        ? 'A' + headerRows + ':' + columnLabel(data[0].length) + end : undefined;
      return workbook(sheet, spans, headerRows, filter);
    }
    return exportData(order.map(index => data[index]), format);
  }
  return {
    setShortcuts(shortcuts: Shortcuts) {
      if (signal.aborted) return;
      keys = compileShortcuts(shortcuts);
      current = { ...current, shortcuts };
      originalOptions = { ...originalOptions, shortcuts };
      closeMenu?.();
    },
    setOptions(next: Partial<GridOptions>) {
      const prepared = externalOptions(next);
      const previous = originalOptions;
      originalOptions = next;
      try {
        setOptions(prepared);
      } catch (error) {
        originalOptions = previous;
        throw error;
      }
    },
    renameGroup,
    resetColumnWidth: (field: string) => resetWidths(field),
    resetColumnWidths: () => resetWidths(),
    getGroups: () => Array.from(groupPaths.values(), groupHandle),
    getGroup,
    expandAll: () => changeGroups(groupPaths.values(), true),
    collapseAll: () => changeGroups(groupPaths.values(), false),
    expandGroup: (key: GroupKey) => setGroupOpen(key, true),
    collapseGroup: (key: GroupKey) => setGroupOpen(key, false),
    toggleGroup, isGroupExpanded,
    getGroupRows: (key: GroupKey) => getGroup(key)?.getRows() ?? [],
    hideColumn: (field: string) => setColumnVisible(field, false),
    showColumn: (field: string) => setColumnVisible(field, true),
    toggleColumn: (field: string) => setColumnVisible(field, !recordStore().isVisible(field)),
    isColumnVisible: (field: string) => recordStore().isVisible(field),
    getData, on: events.on, off: events.off,
    setData: (next: GridRecord[]) => replaceRecords(next, true),
    replaceData: (next: GridRecord[]) => replaceRecords(next, false),
    getRow, getRows, getRanges, setFilter,
    /** 코드로 적용한 조건만 제거하고 헤더에서 선택한 필터는 유지합니다. */
    clearFilter: () => setFilter([]),
    updateRow(id: RowId, patch: GridRecord) {
      const store = recordStore();
      rowHandle(store.getData()[store.requireIndex(id)]).update(patch);
    },
    deleteRow(id: RowId) {
      const store = startMutation();
      const deleted = eventRow(store.requireIndex(id) + 1);
      store.remove(id);
      changedRecords();
      emit('rowDeleted', deleted);
      emit('dataChanged', getData());
    },
    /** 그룹 키 또는 상위부터 나열한 경로에 해당하는 모든 행을 삭제하고 건수를 반환합니다. */
    deleteGroup(key: RowId | RowId[]) {
      const path = Array.from(Array.isArray(key) ? key : [key], value => {
        if (typeof value !== 'string' && typeof value !== 'number') throw new Error('그룹 키를 확인하세요.');
        return String(value);
      });
      return removeGroup(path, false);
    },
    /** 화면을 다시 구성합니다. true이면 객체 데이터의 계산 열과 표시 값도 다시 계산합니다. */
    redraw,
    /** 이벤트 및 화면 리소스를 해제하고 생성 전 테이블로 복원합니다. */
    destroy,
    blockRedraw() { redrawDepth++; },
    restoreRedraw() {
      if (!redrawDepth) return;
      redrawDepth--;
      if (!redrawDepth && pendingRender) renderRecords();
    },
    export: exportFile,
    download(format: ExportFormat, name = 'litegrid') {
      const url = URL.createObjectURL(exportFile(format));
      const link = document.createElement('a');
      link.href = url;
      link.download = name + '.' + (format === 'excel' ? 'xlsx' : format);
      document.body.append(link);
      link.click();
      link.remove();
      setTimeout(() => URL.revokeObjectURL(url), 30000);
    },
    getSelection: () => selection,
    merge: () => changeMerge(false),
    unmerge: () => changeMerge(true),
    addRow,
    addColumn: () => append('columnWidths'),
  };
}

export interface HeaderOptions {
  defaultColumnWidth?: number;
  defaultRowHeight?: number;
  headerRowHeight?: number | null;
  columnWidths?: (number | null)[];
  rowHeights?: Record<number, number> | number[];
  showRowNumbers: boolean;
  showColumnLetters: boolean;
  resizeColumns?: boolean;
  resizeRows?: boolean;
}

function columnWidth(options: HeaderOptions, index: number) {
  return options.columnWidths?.[index] ?? options.defaultColumnWidth ?? 120;
}

function baseHeight(options: HeaderOptions, isHeader: boolean) {
  const header = isHeader ? options.headerRowHeight : undefined;
  return header ?? options.defaultRowHeight ?? 32;
}

function rowHeight(options: HeaderOptions, index: number, isHeader = false) {
  return options.rowHeights?.[index] ?? baseHeight(options, isHeader);
}

type SizeAxis = 'columnWidths' | 'rowHeights';
type SizeChange = { axis: SizeAxis; index: number; before: number; after: number; automatic?: boolean };
interface ColumnSizing {
  enabled(index: number): boolean;
  manual(index: number): boolean;
  resize(index: number, pixels: number, automatic?: boolean): number;
}
const widthsByTable = new WeakMap<HTMLTableElement, number[]>();

function applySize(table: HTMLTableElement, axis: SizeAxis, index: number, pixels: number) {
  if (axis === 'rowHeights') {
    const offset = Number(table.rows[0].hasAttribute('data-column-letters'));
    const row = table.querySelector<HTMLTableRowElement>('tr[data-grid-row="' + index + '"]');
    (row ?? table.rows[index + offset]).style.height = pixels + 'px';
    return;
  }
  const widths = widthsByTable.get(table)!;
  widths[index] = pixels;
  applyWidths(table, widths);
}

type HeaderGroups = NonNullable<GridOptions['headerGroups']>;

function validateHeaderGroups(groups: HeaderGroups, width: number, projected = false) {
  if (!Array.isArray(groups)) throw new Error('headerGroups는 배열로 입력하세요.');
  const used = new Set<number>();
  for (const group of groups) {
    if (!group || typeof group.title !== 'string' || !group.title.trim() ||
        !Number.isInteger(group.start) || group.start < 0 ||
        !Array.isArray(group.titles) || group.titles.length < (projected ? 1 : 2) ||
        group.titles.some(title => typeof title !== 'string' || !title.trim()) ||
        group.start + group.titles.length > width) {
      throw new Error('제목 그룹의 시작 열과 두 개 이상의 하위 제목을 확인하세요.');
    }
    for (let i = group.start; i < group.start + group.titles.length; i++) {
      if (used.has(i)) throw new Error('제목 그룹의 열 범위가 겹칩니다.');
      used.add(i);
    }
  }
}

// 원본 레코드 인덱스를 유지하고 화면과 Excel에서만 제목을 두 줄로 구성합니다.
function buildGroupedHeader(table: HTMLTableElement, lower: HTMLTableRowElement, groups: HeaderGroups, options: GridOptions) {
  const upper = document.createElement('tr');
  upper.dataset.headerGroups = '';
  upper.style.height = lower.style.height;
  lower.before(upper);
  const widths = document.createElement('colgroup');
  widths.dataset.headerWidths = '';
  const starts = new Map(groups.map(group => [group.start, group]));
  const cells = Array.from(lower.cells);
  const offset = Number(options.showRowNumbers);
  for (const cell of cells) {
    const col = document.createElement('col');
    col.style.width = cell.style.width || cell.getBoundingClientRect().width + 'px';
    widths.append(col);
  }
  table.prepend(widths);
  for (const cell of cells) cell.style.width = '';
  for (let i = 0; i < cells.length;) {
    const group = starts.get(i - offset);
    if (!group) {
      const cell = cells[i++];
      cell.rowSpan = 2;
      upper.append(cell);
      continue;
    }
    const title = document.createElement('th');
    title.scope = 'colgroup';
    title.colSpan = group.titles.length;
    title.textContent = group.title;
    title.style.textAlign = 'center';
    paintCell(title, options.headerBackgroundColor ?? options.backgroundColor);
    upper.append(title);
    for (const label of group.titles) {
      const input = cells[i++].querySelector('input')!;
      input.setAttribute('aria-label', group.title + ' ' + label);
      input.value = label;
    }
  }
}

const frozenCounts = new WeakMap<HTMLTableElement, number>();

function freezeRow(row: HTMLTableRowElement, options: GridOptions, themed = false) {
  // 다단 제목의 아래쪽 행은 앞 열이 위쪽 행으로 이동하므로 원래 열 번호를 사용합니다.
  let column = options.showRowNumbers ? -1 : 0;
  const count = options.frozenColumns!;
  for (const cell of row.cells) {
    const index = cell.querySelector<HTMLInputElement>('input[data-col]')?.dataset.col;
    if (index !== undefined) column = Number(index);
    if (column >= count) break;
    const span = row.hasAttribute('data-grid-row') ? 1 : cell.colSpan;
    if (column + span > count) break;
    cell.dataset.frozen = '';
    cell.style.position = 'sticky';
    cell.style.left = column < 0 ? '0px' : `var(--ld-left-${column})`;
    cell.style.zIndex = '4';
    if (!themed && !cell.style.backgroundColor && (!cell.isConnected || getComputedStyle(cell).backgroundColor === 'rgba(0, 0, 0, 0)')) {
      cell.style.backgroundColor = options.backgroundColor ?? 'white';
    }
    column += span;
  }
}

function applyWidths(table: HTMLTableElement, widths: number[]) {
  const first = table.rows[0];
  const offset = Number(first.cells[0].hasAttribute('data-row-number'));
  const gutter = offset ? first.cells[0].getBoundingClientRect().width : 0;
  let left = gutter;
  for (let i = 0; i < (frozenCounts.get(table) ?? 0); i++) {
    table.style.setProperty(`--ld-left-${i}`, left + 'px');
    left += widths[i];
  }
  table.style.tableLayout = 'fixed';
  table.style.minWidth = '0';
  table.style.width = Math.ceil(widths.reduce((sum, w) => sum + w, gutter) + 1) + 'px';
  const cols = table.querySelectorAll<HTMLTableColElement>('colgroup[data-header-widths] col');
  if (cols.length) {
    widths.forEach((width, i) => {
      cols[i + offset].style.width = width + 'px';
      if (first.hasAttribute('data-column-letters')) first.cells[i + offset].style.width = width + 'px';
    });
    return;
  }
  widths.forEach((width, i) => {
    const cell = first.cells[i + offset];
    const total = cell.colSpan === 1 ? width : widths.slice(i, i + cell.colSpan).reduce((a, b) => a + b, 0);
    cell.style.width = total + 'px';
  });
}

function dragHandle(cell: HTMLTableCellElement, horizontal: boolean, start: () => ResizeAction) {
  const grip = document.createElement('span');
  grip.dataset.resizeHandle = '';
  grip.title = horizontal ? '드래그로 너비 조정 · 더블클릭으로 내용에 맞춤' : '행 높이 조정';
  if (!cell.isConnected || getComputedStyle(cell).position === 'static') cell.style.position = 'relative';
  grip.style.cssText = 'position:absolute;touch-action:none;user-select:none;z-index:1;' +
    (horizontal ? 'right:0;top:0;bottom:0;width:8px;cursor:col-resize' :
      'bottom:0;left:0;right:0;height:7px;cursor:row-resize');
  cell.append(grip);
  grip.onpointerdown = event => {
    if (event.button !== 0 || !event.isPrimary) return;
    event.preventDefault();
    const origin = horizontal ? event.clientX : event.clientY;
    const resize = start();
    grip.setPointerCapture(event.pointerId);
    grip.onpointermove = move => {
      if (move.pointerId === event.pointerId) resize.update((horizontal ? move.clientX : move.clientY) - origin);
    };
    grip.onlostpointercapture = () => {
      grip.onpointermove = null;
      resize.finish();
    };
  };
  return grip;
}

function horizontalSpace(style: CSSStyleDeclaration) {
  return parseFloat(style.paddingLeft) + parseFloat(style.paddingRight)
    + parseFloat(style.borderLeftWidth) + parseFloat(style.borderRightWidth);
}

function measureColumn(table: HTMLTableElement, index: number) {
  const probe = document.createElement('span');
  probe.style.cssText = 'position:fixed;visibility:hidden;white-space:pre;width:max-content';
  document.body.append(probe);
  let widest = 0;
  try {
    const grouped = table.tHead?.querySelector('tr[data-header-groups]');
    const dataIndex = index - Number(!!grouped?.querySelector('[data-row-number]'));
    for (const row of table.rows) {
      if (row.hasAttribute('data-group') || row.hasAttribute('data-total')) continue;
      const cell = grouped && row.parentElement === table.tHead && !row.hasAttribute('data-column-letters')
        ? row.querySelector<HTMLInputElement>('input[data-col="' + dataIndex + '"]')?.parentElement
        : row.cells[index];
      if (!cell) continue;
      const input = cell.querySelector('input');
      const style = getComputedStyle(input ?? cell);
      probe.style.font = style.font;
      probe.style.letterSpacing = style.letterSpacing;
      probe.style.textTransform = style.textTransform;
      probe.textContent = cell.querySelector('[data-formatter]')?.textContent ?? input?.value ?? cell.textContent?.trim() ?? '';
      const space = horizontalSpace(style) + (input ? horizontalSpace(getComputedStyle(cell)) : 0);
      widest = Math.max(widest, probe.getBoundingClientRect().width + space);
    }
  } finally {
    probe.remove();
  }
  return Math.ceil(widest) + 2;
}

type ResizeAction = { update(delta: number): void; finish(): void };

function configureSizing(table: HTMLTableElement, titles: HTMLTableRowElement, options: HeaderOptions,
  onResize?: (change: SizeChange) => void, sizing?: ColumnSizing) {
  const offset = Number(options.showRowNumbers);
  const cells = Array.from(titles.cells).slice(offset);
  const rows = Array.from(table.rows).filter(row => !row.hasAttribute('data-column-letters'));
  const widths = cells.map((_, i) => columnWidth(options, i));
  widthsByTable.set(table, widths);
  applyWidths(table, widths);
  function start(axis: SizeAxis, index: number): ResizeAction {
    if (onResize) table.focus({ preventScroll: true });
    const horizontal = axis === 'columnWidths';
    const automatic = horizontal && !!sizing && !sizing.manual(index);
    const before = horizontal ? widthsByTable.get(table)![index]
      : parseFloat(rows[index].style.height) || rows[index].getBoundingClientRect().height;
    let after = before;
    return {
      update(delta) {
        if (horizontal && sizing) {
          after = sizing.resize(index, Math.round(before + delta), automatic && delta === 0);
          return;
        }
        after = Math.max(horizontal ? 56 : 28, Math.round(before + delta));
        applySize(table, axis, index, after);
      },
      finish() {
        if (after !== before) onResize?.({ axis, index, before, after, automatic });
        else if (automatic && sizing && sizing.manual(index)) sizing.resize(index, before, true);
      },
    };
  }
  if (options.resizeColumns || sizing) {
    cells.forEach((cell, index) => {
      if (sizing && !sizing.enabled(index)) return;
      const startResize = () => start('columnWidths', index);
      for (const row of table.tHead?.rows ?? []) {
        const target = row.cells[cell.cellIndex];
        if (!target) continue;
        dragHandle(target, true, startResize).ondblclick = () => {
          const resize = startResize();
          resize.update(measureColumn(table, index + offset) - widthsByTable.get(table)![index]);
          resize.finish();
        };
      }
    });
  }
  rows.forEach((row, index) => {
    row.style.height = rowHeight(options, index, row.parentElement === table.tHead) + 'px';
    if (options.resizeRows && row.cells.length) {
      dragHandle(row.cells[0], false, () => start('rowHeights', index));
    }
  });
}

/** 제목과 본문 전체에 연속된 행 번호를 표시합니다. */
export function setTableHeaders(table: HTMLTableElement, options: HeaderOptions, onResize?: (change: SizeChange) => void) {
  configureHeaders(table, options, onResize);
}

function configureHeaders(table: HTMLTableElement, options: HeaderOptions, onResize?: (change: SizeChange) => void,
  sizing?: ColumnSizing) {
  const head = table.tHead;
  if (!head) return;
  table.querySelectorAll('[data-resize-handle]').forEach(handle => handle.remove());
  head.querySelector('tr[data-column-letters]')?.remove();
  const titles = table.rows[0];
  if (!titles) return;

  function rowLabel(row: HTMLTableRowElement, value: string) {
    let label = row.querySelector<HTMLTableCellElement>(':scope > [data-row-number]');
    if (!options.showRowNumbers) {
      label?.remove();
      return;
    }
    if (!label) {
      label = document.createElement(value ? 'th' : 'td');
      label.dataset.rowNumber = '';
      if (value) label.scope = 'row';
      row.prepend(label);
    }
    label.textContent = value;
  }

  let number = 0;
  for (const row of table.rows) rowLabel(row, String(++number));
  if (!options.showColumnLetters) {
    configureSizing(table, titles, options, onResize, sizing);
    return;
  }
  const letters = head.insertRow(0);
  letters.dataset.columnLetters = '';
  rowLabel(letters, '');
  const count = titles.cells.length - Number(options.showRowNumbers);
  for (let column = 1; column <= count; column++) {
    const cell = document.createElement('th');
    cell.scope = 'col';
    cell.style.textAlign = 'center';
    cell.textContent = columnLabel(column);
    letters.append(cell);
  }
  configureSizing(table, titles, options, onResize, sizing);
}
