import type { EventGroup, EventRow } from './events.js';
import { displayContent } from './formatter.js';
import type { GridRecord } from './records.js';
import { applyRowClass, type ClassRule } from './row-class.js';

export type SummaryValue = number | string | null | undefined;
export type SummaryCalc = (values: unknown[], rows: (GridRecord | string[])[]) => SummaryValue;
export type SummaryRule = keyof typeof names | {
  calc: keyof typeof names | SummaryCalc;
  formatter?: (value: SummaryValue) => SummaryValue;
};
export type SummaryMap = Record<number, SummaryRule>;

export interface GroupHeaderContext extends EventGroup {
  count: number;
  isVisible(): boolean;
}

export interface GroupOptions {
  groupHeaderClass?: ClassRule<GroupHeaderContext>;
  groupSubtotalClass?: ClassRule<GroupHeaderContext>;
  grandTotalClass?: ClassRule<Pick<GroupHeaderContext, 'count' | 'getRows'>>;
  /** 그룹명 옆에 표시할 내용. 필터를 통과한 행만 count와 getRows()에 포함됩니다. */
  groupHeaderExtra?: (group: GroupHeaderContext) => string | Node | null | undefined;
  /** 새 그룹의 초기 펼침 상태입니다. 기본값은 true입니다. */
  groupStartOpen?: boolean | ((group: EventGroup) => boolean);
  /** 그룹명 옆에 기준 필드명, 건수 및 인라인 집계를 표시합니다. */
  showGroupDetails?: boolean;
  /** 그룹 제목에서 원본 키를 유지한 채 표시 이름을 편집합니다. */
  groupEditable?: boolean;
  /** 객체 Grid에서 버튼 및 우클릭 메뉴를 통한 그룹 삭제를 허용합니다. */
  groupDelete?: boolean;
  /** 그룹 삭제 허용 시 제목 옆 버튼도 표시합니다. 기본값은 true입니다. */
  showGroupDeleteButton?: boolean;
  showGroupSubtotal?: boolean;
  showGrandTotal?: boolean;
  groupBy?: (number | string)[];
  /** 화면 열과 별도로 관리하며 제목 행을 포함한 data의 인덱스를 사용합니다. */
  groupFields?: Record<string, {
    label?: string;
    values: (string | number | null)[];
    labels?: Record<string, string>;
  }>;
  groupSummary?: SummaryMap;
  /** 생략하면 groupSummary를 전체 합계에도 적용합니다. */
  grandSummary?: SummaryMap;
}

export function validateGroups(options: GroupOptions, width: number) {
  const { groupBy = [], groupSummary = {} } = options;
  if (!Array.isArray(groupBy) || groupBy.some(col => typeof col === 'string'
      ? !Array.isArray(options.groupFields?.[col]?.values)
      : !Number.isInteger(col) || col < 0 || col >= width)
      || new Set(groupBy).size !== groupBy.length) {
    throw new Error('groupBy에 열 번호 또는 등록된 그룹 필드명을 중복 없이 입력하세요.');
  }
  for (const [name, rules] of Object.entries({ groupSummary, grandSummary: options.grandSummary })) {
    if (rules === undefined) continue;
    if (!rules || typeof rules !== 'object' || Array.isArray(rules)) {
      throw new Error(name + '에 열 번호와 집계 방식을 입력하세요.');
    }
    for (const [key, rule] of Object.entries(rules)) {
      const calc = typeof rule === 'string' ? rule : rule?.calc;
      if (!/^(0|[1-9]\d*)$/.test(key) || Number(key) >= width ||
          !(typeof calc === 'function' || typeof calc === 'string' && Object.prototype.hasOwnProperty.call(names, calc)) ||
          (typeof rule === 'object' && rule.formatter !== undefined && typeof rule.formatter !== 'function')) {
        throw new Error(name + '의 열 번호, 집계 방식(calc)과 표시 함수(formatter)를 확인하세요.');
      }
    }
  }
}

const names = { sum: '합계', count: '건수', avg: '평균', min: '최소', max: '최대' };

export function groupValue(data: string[][], options: GroupOptions, row: number, key: number | string) {
  return typeof key === 'number' ? data[row][key] : String(options.groupFields?.[key]?.values[row] ?? '');
}

function bindGroupEditor(caption: HTMLElement, name: string, save: (value: string) => void) {
  const edit = document.createElement('button');
  edit.type = 'button';
  edit.dataset.renameGroup = '';
  edit.textContent = '이름 수정';
  edit.setAttribute('aria-label', name + ' 그룹 이름 수정');
  caption.after(edit);
  caption.title = '더블클릭하여 그룹 이름 수정';
  function begin() {
    if (caption.hidden) return;
    const input = document.createElement('input');
    input.dataset.groupEditor = '';
    input.setAttribute('aria-label', '그룹 이름');
    input.value = name;
    input.style.width = 'min(24em, 50vw)';
    caption.hidden = true;
    caption.before(input);
    edit.textContent = '저장';
    edit.setAttribute('aria-label', '그룹 이름 저장');
    function finish(commit: boolean) {
      const value = input.value.trim();
      input.onblur = null;
      input.remove();
      caption.hidden = false;
      edit.textContent = '이름 수정';
      edit.setAttribute('aria-label', name + ' 그룹 이름 수정');
      edit.onmousedown = null;
      edit.onclick = begin;
      if (commit && value && value !== name) save(value);
    }
    let composing = false;
    input.addEventListener('compositionstart', () => { composing = true; });
    input.addEventListener('compositionend', () => { composing = false; });
    input.onkeydown = event => {
      if (composing || event.isComposing || event.keyCode === 229) return;
      if (event.key !== 'Enter' && event.key !== 'Escape') return;
      event.preventDefault();
      finish(event.key === 'Enter');
    };
    input.onblur = () => finish(true);
    edit.onmousedown = event => event.preventDefault();
    edit.onclick = () => finish(true);
    input.focus();
    input.select();
  }
  edit.onclick = begin;
  caption.ondblclick = begin;
}

export type DisplayRow = number | (() => HTMLTableRowElement);

export function groupRows(
  data: string[][], hidden: boolean[], body: HTMLTableSectionElement,
  options: GroupOptions & { headerRows: number; showRowNumbers: boolean },
  expanded: ReadonlyMap<string, boolean>,
  displayName: (path: string[]) => string | undefined,
  rename: (path: string[], value: string) => void,
  visibilityChanged: (path: string[], visible: boolean) => void,
  rowAt: (index: number) => EventRow,
  fieldAt: (index: number) => string | undefined,
  requestDelete?: (path: string[]) => void,
) {
  const { groupBy = [], headerRows, groupSummary = {} } = options;
  const order = Array.from({ length: headerRows }, (_, i) => i);
  const children: DisplayRow[] = [];
  const labels = data[headerRows - 1];
  const summaries = Object.entries(groupSummary);

  function aggregate(members: number[], index: number, op: keyof typeof names) {
    let count = 0;
    let result = op === 'min' ? Infinity : op === 'max' ? -Infinity : 0;
    for (const i of members) {
      const text = data[i][index].trim();
      if (!text) continue;
      if (op === 'count') { count++; continue; }
      const n = Number(text.includes(',') ? text.replace(/,/g, '') : text);
      if (!Number.isFinite(n)) continue;
      count++;
      if (op === 'min') result = Math.min(result, n);
      else if (op === 'max') result = Math.max(result, n);
      else result += n;
    }
    if (op === 'count') return count;
    if (!count && op !== 'sum') return null;
    if (op === 'avg') result /= count;
    return result;
  }

  function summaryText(members: number[], col: number, rule: SummaryRule) {
    const calc = typeof rule === 'string' ? rule : rule.calc;
    try {
      let value: SummaryValue;
      if (typeof calc === 'function') {
        const field = fieldAt(col);
        const rows = members.map(i => rowAt(i).getData());
        value = calc(rows.map(row => Array.isArray(row) ? row[col] : row[field!]), rows);
      } else {
        value = aggregate(members, col, calc);
      }
      if (typeof rule === 'object' && rule.formatter) return String(rule.formatter(value) ?? '');
      if (typeof value === 'number') return value.toLocaleString('ko-KR');
      return value ?? (typeof calc === 'function' ? '' : '—');
    } catch (error) {
      console.error('litegrid: summary', col, error);
      return '—';
    }
  }

  function total(members: number[], label: string, kind: 'subtotal' | 'grand') {
    const tr = document.createElement('tr');
    tr.dataset.total = kind;
    if (members.length) tr.dataset.lastMember = String(members[members.length - 1]);
    const width = data[0]?.length ?? 0;
    const rules = kind === 'grand' ? options.grandSummary ?? groupSummary : groupSummary;
    const first = Number(Object.keys(rules)[0] ?? width);
    const customTitle = first === 0 && typeof rules[0] === 'object' && typeof rules[0].calc === 'function';
    const span = first + Number(options.showRowNumbers);
    if (span > 0) {
      const title = document.createElement('th');
      title.scope = 'row';
      title.colSpan = span;
      title.textContent = customTitle ? '' : label;
      tr.append(title);
    }
    for (let col = first; col < width; col++) {
      const cell = tr.insertCell();
      const op = rules[col];
      if (op) cell.textContent = summaryText(members, col, op);
      if (col === 0 && !span && !customTitle) cell.prepend(label + ' ');
    }
    return tr;
  }

  function visit(indices: number[], path: string[]) {
    const col = groupBy[path.length];
    if (col === undefined) {
      for (const i of indices) {
        order.push(i);
        children.push(i);
      }
      return;
    }
    const groups = new Map<string, number[]>();
    const field = typeof col === 'string' ? options.groupFields?.[col] : undefined;
    const title = typeof col === 'number' ? labels?.[col] || (col + 1) + '열' : field?.label || col;
    for (const i of indices) {
      const key = groupValue(data, options, i, col);
      if (!groups.has(key)) groups.set(key, []);
      groups.get(key)!.push(i);
    }
    for (const [value, members] of groups) {
      const next = [...path, value];
      const key = JSON.stringify(next);
      const closed = expanded.get(key) === false;
      const label = displayName(next) ?? (field?.labels && Object.prototype.hasOwnProperty.call(field.labels, value)
        ? field.labels[value] : value);
      const name = label || (field ? '미지정' : '(빈 값)');
      function context(): GroupHeaderContext {
        return {
          key: value, name, path: [...next], count: members.length,
          getKey: () => value, getRows: () => members.map(rowAt),
          isVisible: () => expanded.get(key) !== false,
        };
      }
      children.push(() => {
        const tr = document.createElement('tr');
        tr.dataset.group = key;
        if (options.groupHeaderClass) applyRowClass(tr, options.groupHeaderClass, context());
        tr.dataset.firstMember = String(members[0]);
        const cell = tr.insertCell();
        cell.colSpan = data[0].length + Number(options.showRowNumbers);
        const button = document.createElement('button');
        button.type = 'button';
        button.setAttribute('aria-expanded', String(!closed));
        button.style.paddingLeft = 12 + path.length * 20 + 'px';
        button.textContent = closed ? '▶' : '▼';
        button.setAttribute('aria-label', (label || '미지정') + (closed ? ' 펼치기' : ' 접기'));
        const caption = document.createElement('span');
        caption.textContent = options.showGroupDetails ? title + ' · ' + name + ' (' + members.length + '건)' : name;
        for (const [index, op] of options.showGroupDetails && options.showGroupSubtotal === undefined ? summaries : []) {
          const span = document.createElement('span');
          const calc = typeof op === 'string' ? op : op.calc;
          span.textContent = ' · ' + (labels?.[Number(index)] || (Number(index) + 1) + '열') +
            ' ' + (typeof calc === 'function' ? '' : names[calc] + ' ') + summaryText(members, Number(index), op);
          caption.append(span);
        }
        button.onclick = () => {
          visibilityChanged(next, closed);
          for (const row of body.rows) {
            if (row.dataset.group === key) row.querySelector('button')?.focus({ preventScroll: true });
          }
        };
        cell.append(button, caption);
        if (options.groupEditable) bindGroupEditor(caption, label || '', name => rename(next, name));
        if (options.groupHeaderExtra) {
          try {
            const result = options.groupHeaderExtra(context());
            if (result != null && result !== '') {
              const extra = document.createElement('span');
              extra.dataset.groupExtra = '';
              extra.style.marginInlineStart = '8px';
              extra.append(typeof result === 'string' ? displayContent(result) : result);
              caption.after(extra);
            }
          } catch (error) {
            console.error('litegrid: groupHeaderExtra', key, error);
          }
        }
        if (requestDelete && options.showGroupDeleteButton !== false) {
          const remove = document.createElement('button');
          remove.type = 'button';
          remove.dataset.deleteGroup = '';
          remove.textContent = '그룹 삭제';
          remove.setAttribute('aria-label', (label || '미지정') + ' 그룹 삭제');
          remove.onclick = () => requestDelete(next);
          cell.append(remove);
        }
        return tr;
      });
      if (closed) {
        for (const i of members) hidden[i] = true;
      } else visit(members, next);
      if (options.showGroupSubtotal) children.push(() => {
        const tr = total(members, (label || '미지정') + ' 소계', 'subtotal');
        if (options.groupSubtotalClass) applyRowClass(tr, options.groupSubtotalClass, context());
        return tr;
      });
    }
  }

  const filtered: number[] = [];
  for (let i = headerRows; i < data.length; i++) if (!hidden[i]) filtered.push(i);
  visit(filtered, []);
  if (options.showGrandTotal) children.push(() => {
    const tr = total(filtered, '전체 합계', 'grand');
    if (options.grandTotalClass) applyRowClass(tr, options.grandTotalClass, {
      count: filtered.length, getRows: () => filtered.map(rowAt),
    });
    return tr;
  });
  return { order, children };
}

export function mountGroups(body: HTMLTableSectionElement, rows: HTMLTableRowElement[], children: DisplayRow[]) {
  body.querySelectorAll('tr[data-group], tr[data-total]').forEach(tr => tr.remove());
  // Keep the active input attached while moving the surrounding rows.
  const active = body.querySelector<HTMLTableRowElement>('tr:focus-within');
  let before = !!active;
  for (const item of children) {
    const child = typeof item === 'number' ? rows[item] : item();
    if (child === active) before = false;
    else body.insertBefore(child, before ? active : null);
  }
  for (const row of rows) if (row.hidden && row !== active) body.append(row);
}
