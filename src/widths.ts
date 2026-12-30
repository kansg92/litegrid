import type { GridColumn } from './records.js';

export function scrollContainer(table: HTMLTableElement) {
  for (let el = table.parentElement; el && el !== document.body; el = el.parentElement) {
    if (/(auto|scroll)/.test(getComputedStyle(el).overflowX)) return el;
  }
}

export function constrain(column: GridColumn, width: number) {
  return Math.min(column.maxWidth ?? Infinity, Math.max(column.minWidth ?? 0, width));
}

/** 기본 너비는 줄이지 않고, 최대 너비에 도달한 열의 몫을 다시 배분합니다. */
export function distribute(columns: GridColumn[], base: number[], manual: Map<string, number>, available: number) {
  const widths = columns.map((column, i) => constrain(column, manual.get(column.field) ?? base[i]));
  let remaining = available - widths.reduce((sum, width) => sum + width, 0);
  if (remaining <= 0) return widths;
  let active = columns.flatMap((column, i) =>
    column.flex && !manual.has(column.field) ? [{ i, weight: column.flex, max: column.maxWidth ?? Infinity }] : []);
  while (active.length && remaining > 0) {
    const total = active.reduce((sum, item) => sum + item.weight, 0);
    const unit = remaining / total;
    const free = active.filter(({ i, weight, max }) => {
      if (widths[i] + unit * weight < max) return true;
      remaining -= max - widths[i];
      widths[i] = max;
      return false;
    });
    if (free.length === active.length) {
      let used = 0;
      for (const { i, weight } of free) {
        const next = used + unit * weight;
        widths[i] += Math.round(next) - Math.round(used);
        used = next;
      }
      break;
    }
    active = free;
  }
  return widths;
}
