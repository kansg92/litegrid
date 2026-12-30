import type { CellPosition, CellRange } from './index.js';
import type { GridRecord } from './records.js';

export type EventData = GridRecord[] | string[][];
export interface EventRow {
  index: number;
  row: GridRecord | string[];
  getData(): GridRecord | string[];
  update(patch: GridRecord): void;
}
export interface EventCell extends EventRow {
  position: CellPosition;
  field?: string;
  value: unknown;
  oldValue: unknown;
  getValue(): unknown;
  getRow(): EventRow;
}
export interface EventGroup {
  key: string;
  path: string[];
  name: string;
  getKey(): string;
  getRows(): EventRow[];
}

export interface GridEvents {
  tableBuilt: [];
  dataLoaded: [data: EventData];
  dataChanged: [data: EventData];
  cellClick: [event: MouseEvent, cell: EventCell];
  cellDblClick: [event: MouseEvent, cell: EventCell];
  cellEditing: [cell: EventCell];
  cellEdited: [cell: EventCell];
  cellEditCancelled: [cell: EventCell];
  rowClick: [event: MouseEvent, row: EventRow];
  rowDblClick: [event: MouseEvent, row: EventRow];
  rowAdded: [row: EventRow];
  rowUpdated: [row: EventRow];
  rowDeleted: [row: EventRow];
  columnResized: [column: { index: number; field?: string; width: number }];
  columnVisibilityChanged: [column: { index: number; field: string }, visible: boolean];
  groupClick: [event: MouseEvent, group: EventGroup];
  groupRenamed: [group: EventGroup, oldName: string];
  groupDeleted: [group: EventGroup, count: number];
  groupVisibilityChanged: [group: EventGroup, visible: boolean];
  clipboardCopied: [text: string];
  /** rows는 붙여넣기가 허용된 필드별 원본 문자열입니다. 잠긴 행은 {}, 필드가 없는 표는 []입니다. */
  clipboardPasted: [text: string, values: string[][], rows: Record<string, string>[]];
  selectionChanged: [range: CellRange | null];
}

type Handler<K extends keyof GridEvents> = (...args: GridEvents[K]) => void;

export function createEvents() {
  let disposed = false;
  const handlers: { [K in keyof GridEvents]?: Set<Handler<K>> } = {};
  function off<K extends keyof GridEvents>(name: K, handler?: Handler<K>) {
    if (handler) handlers[name]?.delete(handler);
    else handlers[name]?.clear();
  }
  function on<K extends keyof GridEvents>(name: K, handler: Handler<K>) {
    if (disposed) return () => {};
    const listeners = handlers[name] ?? new Set<Handler<K>>();
    if (!handlers[name]) Object.assign(handlers, { [name]: listeners });
    listeners.add(handler);
    return () => off(name, handler);
  }
  function emit<K extends keyof GridEvents>(name: K, ...args: GridEvents[K]) {
    const listeners = handlers[name];
    if (!listeners) return;
    for (const handler of [...listeners]) {
      if (disposed) break;
      try { handler(...args); }
      catch (error) { console.error('litegrid: ' + name, error); }
    }
  }
  function dispose() {
    disposed = true;
    for (const listeners of Object.values(handlers)) listeners.clear();
  }
  return { on, off, emit, dispose, has: (name: keyof GridEvents) => !!handlers[name]?.size };
}
