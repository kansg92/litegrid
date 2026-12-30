import type { DisplayRow } from './grouping.js';
import { scrollContainer } from './widths.js';

/** 데이터 인덱스와 그룹/소계가 섞인 화면 순서를 분리해 관리합니다. */
export function virtualBody(
  table: HTMLTableElement, body: HTMLTableSectionElement, columns: number,
  height: (item: DisplayRow) => number,
  create: (item: DisplayRow) => HTMLTableRowElement,
  release: (index: number) => void,
  painted: () => void,
) {
  const container = scrollContainer(table);
  const mounted = new Map<DisplayRow, HTMLTableRowElement>();
  const positions = new Map<number, number>();
  const controller = new AbortController();
  const oldAnchor = body.style.overflowAnchor;
  body.style.overflowAnchor = 'none';
  let items: DisplayRow[] = [];
  let offsets = new Float64Array(1);
  let start = -1, end = -1;
  const buffer = 6;

  function locate(y: number) {
    let lo = 0, hi = items.length;
    while (lo < hi) {
      const mid = (lo + hi) >>> 1;
      if (offsets[mid + 1] <= y) lo = mid + 1;
      else hi = mid;
    }
    return lo;
  }

  function spacer(pixels: number) {
    const tr = document.createElement('tr');
    tr.dataset.spacer = '';
    tr.setAttribute('aria-hidden', 'true');
    const cell = tr.insertCell();
    cell.colSpan = columns;
    cell.style.cssText = 'padding:0;border:0;line-height:0;height:' + pixels + 'px';
    return tr;
  }

  function paint(force = false) {
    if (!table.isConnected && !force) return;
    const bounded = container && container.clientHeight < container.scrollHeight;
    const top = bounded ? container.getBoundingClientRect().top + container.clientTop : 0;
    const y = top - (body.rows.length ? body.getBoundingClientRect().top :
      table.tHead?.getBoundingClientRect().bottom ?? table.getBoundingClientRect().top);
    const size = bounded ? container.clientHeight : window.innerHeight;
    const first = Math.max(0, locate(y) - buffer);
    const last = Math.min(items.length, locate(y + size) + buffer + 1);
    if (!force && first === start && last === end) return;
    start = first;
    end = last;
    const active = body.querySelector<HTMLTableRowElement>('tr:focus-within');
    const indices = Array.from({ length: end - start }, (_, i) => start + i);
    // 스크롤 중 편집 중인 행의 포커스와 한글 조합 상태를 보존합니다.
    if (active) {
      const pinned = positions.get(Number(active.dataset.gridRow));
      if (pinned !== undefined && pinned < start) indices.unshift(pinned);
      if (pinned !== undefined && pinned >= end) indices.push(pinned);
    }
    const keep = new Set(indices.map(i => items[i]));
    for (const [item, tr] of mounted) {
      if (keep.has(item)) continue;
      mounted.delete(item);
      tr.remove();
      if (typeof item === 'number') release(item);
    }
    for (const gap of body.querySelectorAll('tr[data-spacer]')) gap.remove();
    let previous = 0;
    let cursor = body.firstElementChild;
    const insert = (tr: HTMLTableRowElement) => {
      if (tr === cursor) cursor = cursor.nextElementSibling;
      else if (tr === active) {
        // 그룹 순서가 바뀌더라도 포커스가 있는 노드는 떼지 않습니다.
        while (cursor && cursor !== tr) {
          const next = cursor.nextElementSibling;
          body.append(cursor);
          cursor = next;
        }
        cursor = tr.nextElementSibling;
      } else body.insertBefore(tr, cursor);
    };
    for (const i of indices) {
      if (i > previous) insert(spacer(offsets[i] - offsets[previous]));
      const item = items[i];
      let tr = mounted.get(item);
      if (!tr) {
        tr = create(item);
        mounted.set(item, tr);
      }
      if (force || tr.dataset.virtualIndex !== String(i)) {
        tr.style.height = height(item) + 'px';
        tr.dataset.virtualIndex = String(i);
      }
      insert(tr);
      previous = i + 1;
    }
    if (previous < items.length) insert(spacer(offsets[items.length] - offsets[previous]));
    painted();
  }

  function update(next: DisplayRow[]) {
    items = next;
    positions.clear();
    offsets = new Float64Array(items.length + 1);
    items.forEach((item, i) => {
      if (typeof item === 'number') positions.set(item, i);
      offsets[i + 1] = offsets[i] + height(item);
    });
    paint(true);
    // 첫 렌더링 또는 필터 적용으로 스크롤 영역과 실제 scrollTop이 달라질 수 있습니다.
    paint();
  }
  function reveal(row: number) {
    const index = positions.get(row);
    if (index === undefined || mounted.has(row)) return;
    const bounded = container && container.scrollHeight > container.clientHeight;
    const top = bounded ? container.getBoundingClientRect().top + container.clientTop : 0;
    const delta = body.getBoundingClientRect().top + offsets[index] - top;
    if (bounded) container.scrollTop += delta;
    else window.scrollBy(0, delta);
    paint(true);
  }
  const refresh = () => paint();
  const { signal } = controller;
  container?.addEventListener('scroll', refresh, { passive: true, signal });
  window.addEventListener('scroll', refresh, { passive: true, signal });
  window.addEventListener('resize', refresh, { signal });
  const observer = container && new ResizeObserver(refresh);
  if (container) observer?.observe(container);
  return {
    update, reveal, refresh, position: (row: number) => positions.get(row) ?? -1,
    resize: () => update(items),
    destroy() {
      controller.abort();
      observer?.disconnect();
      body.style.overflowAnchor = oldAnchor;
      for (const item of mounted.keys()) if (typeof item === 'number') release(item);
      mounted.clear();
    },
  };
}
