import type { GridOptions } from './index.js';
import type { CellFormatter } from './formatter.js';

export type GridRecord = Record<string, unknown>;
export type FilterOperator = '=' | '!=' | '>' | '>=' | '<' | '<=';
export type RowPredicate = (row: Readonly<GridRecord>) => boolean;
export type GridFilter = RowPredicate | { field: string; type: FilterOperator; value: unknown };

function numeric(value: unknown) {
  if (typeof value === 'number') return value;
  return typeof value === 'string' && value.trim() ? Number(value) : NaN;
}

export function compileFilter(condition: GridFilter): RowPredicate {
  if (typeof condition === 'function') return condition;
  const { field, type, value } = condition;
  if (typeof field !== 'string') throw new TypeError('필터 필드명을 확인하세요.');
  if (type === '=') return row => row[field] === value;
  if (type === '!=') return row => row[field] !== value;
  const limit = numeric(value);
  if (!Number.isFinite(limit)) throw new TypeError('비교 기준은 숫자로 지정하세요.');
  switch (type) {
    case '>': return row => numeric(row[field]) > limit;
    case '>=': return row => numeric(row[field]) >= limit;
    case '<': return row => numeric(row[field]) < limit;
    case '<=': return row => numeric(row[field]) <= limit;
    default: throw new TypeError('지원하지 않는 필터 연산자입니다.');
  }
}
export type RowId = string | number;
export interface GridRow {
  getData(): GridRecord;
  update(patch: GridRecord): void;
}

export interface GridColumn {
  field: string;
  title: string;
  type?: 'text' | 'number';
  /** 행 편집이 허용된 경우에만 이 조건을 적용합니다. */
  editable?: boolean | RowPredicate;
  /** false이면 원본 데이터와 계산은 유지하고 화면에서 제외합니다. */
  visible?: boolean;
  /** 왼쪽 첫 열부터 연속해서 지정합니다. */
  frozen?: boolean;
  width?: number;
  minWidth?: number;
  maxWidth?: number;
  /** flex 레이아웃에서 기본 너비에 더할 여유 공간의 비율 */
  flex?: number;
  resizable?: boolean;
  align?: 'left' | 'center' | 'right';
  calculate?: (record: Readonly<GridRecord>) => unknown;
  format?: (value: unknown) => string;
  /** 화면 전용 표시입니다. 편집, 복사, 집계에는 기존 값과 format을 사용합니다. */
  formatter?: CellFormatter;
}

export interface RecordOptions extends Partial<GridOptions> {
  mode: 'grid';
  columns: GridColumn[];
  /** 기본 키는 idx이며, 없으면 id를 사용합니다. */
  index?: string;
  newRecord?: () => GridRecord;
}

function display(column: GridColumn, value: unknown) {
  if (value == null || value === '') return '';
  return column.format ? column.format(value) : String(value);
}

export function bindRecords(source: GridRecord[], options: RecordOptions) {
  const all = options.columns;
  for (const column of all) {
    const { minWidth, maxWidth, flex = 0 } = column;
    if ([minWidth, maxWidth].some(w => w !== undefined && (!Number.isFinite(w) || w <= 0)) ||
        (minWidth ?? 0) > (maxWidth ?? Infinity) || !Number.isFinite(flex) || flex < 0) {
      throw new Error(column.field + ' 열의 minWidth, maxWidth, flex 설정을 확인하세요.');
    }
  }
  if (!all.length || new Set(all.map(column => column.field)).size !== all.length) {
    throw new Error('Grid에 중복되지 않는 필드명을 가진 열을 지정하세요.');
  }
  const firstFree = all.findIndex(column => !column.frozen);
  const frozenColumns = firstFree < 0 ? all.length : firstFree;
  if (all.slice(frozenColumns).some(column => column.frozen)) {
    throw new Error('고정 열은 왼쪽 첫 열부터 연속해서 지정하세요.');
  }
  const columns = all.filter(column => column.visible !== false);
  const indices = columns.map(column => all.indexOf(column));
  if (!columns.length) throw new Error('표시할 열이 하나 이상 필요합니다.');
  const data = [columns.map(column => column.title)];
  const links = new WeakMap<string[], GridRecord>();

  function displayRow(record: GridRecord, visible = columns) {
    const row = visible.map(column => display(column, record[column.field]));
    links.set(row, record);
    return row;
  }
  function calculate(record: GridRecord) {
    for (const column of all) {
      if (column.calculate) record[column.field] = column.calculate(record);
    }
  }
  function project(record: GridRecord) {
    calculate(record);
    return displayRow(record);
  }
  for (const record of source) data.push(project(record));

  function isVisible(field: string) {
    if (!all.some(column => column.field === field)) throw new Error('열을 찾을 수 없습니다: ' + field);
    return columns.some(column => column.field === field);
  }

  function setVisible(field: string, show: boolean) {
    const next = all.filter(column => column.field === field ? show : columns.includes(column));
    if (!next.length) throw new Error('마지막 표시 열은 숨길 수 없습니다.');
    const values = source.map(record => displayRow(record, next));
    columns.splice(0, columns.length, ...next);
    indices.splice(0, indices.length, ...next.map(column => all.indexOf(column)));
    data[0] = columns.map(column => column.title);
    values.forEach((row, i) => data[i + 1] = row);
  }

  // 외부 옵션은 원본 열 순서, 편집기와 내보내기는 현재 표시 순서를 사용합니다.
  function layout(next: Partial<GridOptions>): Partial<GridOptions> {
    if (columns.length === all.length) return next;
    const frozen = next.frozenColumns ?? frozenColumns;
    if (!Number.isInteger(frozen) || frozen < 0 || frozen > all.length) {
      throw new Error('고정 열 개수를 확인하세요.');
    }
    function visibleSummary(rules: GridOptions['groupSummary']) {
      if (!rules) return;
      const result: typeof rules = {};
      indices.forEach((original, i) => {
        if (rules[original]) result[i] = rules[original];
      });
      return result;
    }
    return {
      ...next,
      frozenColumns: indices.filter(i => i < frozen).length,
      columnWidths: indices.map(i => next.columnWidths?.[i] ?? all[i].width ?? null),
      columnAlignments: indices.map(i => next.columnAlignments?.[i] ?? all[i].align ??
        (all[i].type === 'number' ? 'right' : 'left')),
      groupSummary: visibleSummary(next.groupSummary),
      grandSummary: visibleSummary(next.grandSummary),
      groupBy: next.groupBy?.map(key => {
        if (typeof key === 'string') return key;
        const index = indices.indexOf(key);
        return index < 0 ? all[key]?.field ?? key : index;
      }),
      headerGroups: next.headerGroups?.flatMap(group => {
        const titles = group.titles.filter((_, i) => indices.includes(group.start + i));
        const start = indices.findIndex(i => i >= group.start);
        return titles.length ? [{ ...group, start, titles }] : [];
      }),
    };
  }

  function key(record: GridRecord) {
    return options.index ? record[options.index] : record.idx ?? record.id;
  }

  function find(id: RowId) {
    let index = -1;
    for (let i = 0; i < source.length; i++) {
      if (key(source[i]) !== id) continue;
      if (index >= 0) throw new Error('중복된 행 키입니다: ' + id);
      index = i;
    }
    return index;
  }

  function requireIndex(id: RowId) {
    const index = find(id);
    if (index < 0) throw new Error('행을 찾을 수 없습니다: ' + id);
    return index;
  }

  function checkKey(record: GridRecord) {
    const id = key(record);
    if (id != null && source.some(item => key(item) === id)) {
      throw new Error('중복된 행 키입니다: ' + id);
    }
  }

  function replace(next: GridRecord[]) {
    const projected = next.map(project);
    source = next;
    data.length = 1;
    for (const row of projected) data.push(row);
  }

  function insert(record: GridRecord, before: boolean, anchor?: RowId) {
    checkKey(record);
    const index = anchor == null ? (before ? 0 : source.length) : requireIndex(anchor) + Number(!before);
    const row = project(record);
    source.splice(index, 0, record);
    data.splice(index + 1, 0, row);
    return source[index];
  }

  function remove(id: RowId) {
    const index = requireIndex(id);
    source.splice(index, 1);
    data.splice(index + 1, 1);
  }

  // 필터링된 행과 키가 없는 행도 포함해 원본 순서와 배열 참조를 유지합니다.
  function removeRows(indices: Set<number>) {
    let write = 1;
    for (let read = 1; read < data.length; read++) {
      if (!indices.has(read)) data[write++] = data[read];
    }
    data.length = write;
    updateSource();
  }

  function update(record: GridRecord, patch: GridRecord) {
    const index = source.indexOf(record);
    if (index < 0) throw new Error('이미 제거되거나 교체된 행입니다.');
    const next = { ...record, ...patch };
    if (key(next) !== key(record)) checkKey(next);
    const projected = project(next);
    Object.assign(record, next);
    // 셀 편집 핸들러가 참조하는 기존 배열을 유지합니다.
    const row = data[index + 1];
    projected.forEach((value, col) => row[col] = value);
    return index + 1;
  }

  function normalize(col: number, value: string) {
    const column = columns[col];
    if (column.type !== 'number') return value;
    const trimmed = value.trim();
    if (!trimmed) return '';
    if (!/^[+-]?(?:\d+|\d{1,3}(?:,\d{3})+)(?:\.\d+)?$/.test(trimmed)) return undefined;
    const number = Number(trimmed.replace(/,/g, ''));
    return Number.isFinite(number) ? display(column, number) : undefined;
  }

  function sync(row: number, changed: number[]) {
    const record = source[row - 1];
    for (const col of changed) {
      const column = columns[col];
      if (column.calculate || column.editable === false) continue;
      const text = data[row][col];
      record[column.field] = column.type === 'number' ? (text ? Number(text.replace(/,/g, '')) : null) : text;
    }
    const calculated: Record<number, string> = {};
    calculate(record);
    columns.forEach((column, col) => {
      if (!column.calculate) return;
      calculated[col] = display(column, record[column.field]);
    });
    return calculated;
  }

  function makeRow(anchor: number, keys: (string | number)[]) {
    const record = options.newRecord?.() ?? {};
    const parent = source[anchor - 1];
    if (parent) {
      for (const key of keys) {
        const field = typeof key === 'number' ? columns[key].field : key;
        record[field] = parent[field];
      }
    }
    return project(record);
  }

  function canEdit(record: GridRecord, col: number, rowRule: GridOptions['rowEditable']) {
    const column = columns[col];
    if (!record || !column || column.calculate || column.editable === false || rowRule === false) return false;
    if (typeof rowRule === 'function' && !rowRule(record)) return false;
    return typeof column.editable !== 'function' || !!column.editable(record);
  }

  function updateSource() {
    source.length = data.length - 1;
    for (let i = 1; i < data.length; i++) source[i - 1] = links.get(data[i])!;
  }

  function configure(next: Partial<GridOptions>): GridOptions {
    const groupFields = { ...next.groupFields };
    for (const key of next.groupBy ?? []) {
      if (typeof key !== 'string') continue;
      const values = source.map(record => record[key] == null ? null : String(record[key]));
      groupFields[key] = { ...groupFields[key], values: [null, ...values] };
    }
    return {
      showColumnLetters: false, showRowNumbers: false, addRows: true, frozenColumns,
      ...next, mode: 'grid', groupFields, headerRows: 1, headerEditable: false,
      merges: [], addColumns: false, calculateRow: undefined,
      columnWidths: columns.map((column, i) => next.columnWidths?.[i] ?? column.width ?? null),
      columnAlignments: columns.map((column, i) => next.columnAlignments?.[i] ?? column.align ??
        (column.type === 'number' ? 'right' : 'left')),
    };
  }
  function formatted(row: number, original: number) {
    const column = all[original];
    return display(column, source[row - 1][column.field]);
  }
  return { data, columns, all, indices, formatted, layout, isVisible, setVisible, normalize, sync, makeRow, updateSource, configure,
    canEdit, recordFor: (row: string[]) => links.get(row)!,
    getData: () => source, find, requireIndex, replace, insert, remove, removeRows, update };
}
