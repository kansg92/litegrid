function speed(point: number, start: number, end: number, min: number, max: number) {
  const edge = Math.min(40, (end - start) / 3);
  if (edge <= 0) return 0;
  const distance = point < start + edge ? point - start - edge : Math.max(0, point - end + edge);
  const step = Math.min(20, Math.ceil(Math.abs(distance) / 2));
  if (distance < 0) return -Math.min(step, Math.max(0, start - min));
  return Math.min(step, Math.max(0, max - end));
}

export function startDragScroll(
  table: HTMLTableElement,
  down: PointerEvent,
  extend: (cell: HTMLTableCellElement) => void,
) {
  const controller = new AbortController();
  const { signal } = controller;
  const scrollers: HTMLElement[] = [];
  for (let node = table.parentElement; node && node !== document.documentElement; node = node.parentElement) {
    const style = getComputedStyle(node);
    if (/auto|scroll/.test(style.overflowX + style.overflowY)) scrollers.push(node);
  }
  let frame = 0;
  let x = down.clientX;
  let y = down.clientY;
  let started = false;
  let lastCell: HTMLTableCellElement | undefined;

  function extendAt(px: number, py: number) {
    const hit = document.elementFromPoint(px, py);
    let cell = hit?.closest<HTMLTableCellElement>('td,th');
    if (!cell || !table.contains(cell)) {
      // Look behind overlays only when the top element isn't a grid cell.
      for (const element of document.elementsFromPoint(px, py)) {
        const candidate = element.closest<HTMLTableCellElement>('td,th');
        if (candidate && table.contains(candidate)) { cell = candidate; break; }
      }
    }
    if (!cell || !table.contains(cell)) return false;
    if (cell === lastCell) return true;
    if (!cell.closest('tr[data-group],tr[data-total],tr[data-grid-row],tr[data-header-groups]')) return false;
    lastCell = cell;
    extend(cell);
    return true;
  }

  function update() {
    frame = 0;
    let left = 0, top = 0;
    let right = document.documentElement.clientWidth;
    let bottom = document.documentElement.clientHeight;
    for (const node of scrollers) {
      const rect = node.getBoundingClientRect();
      left = Math.max(left, rect.left + node.clientLeft);
      right = Math.min(right, rect.left + node.clientLeft + node.clientWidth);
      top = Math.max(top, rect.top + node.clientTop);
      bottom = Math.min(bottom, rect.top + node.clientTop + node.clientHeight);
    }
    if (right <= left || bottom <= top) return;
    const rect = table.getBoundingClientRect();
    let moveX = speed(x, left, right, rect.left, rect.right);
    let moveY = speed(y, top, bottom, rect.top, rect.bottom);
    let moved = false;
    for (const node of [...scrollers, document.documentElement]) {
      if (!moveX && !moveY) break;
      const oldX = node.scrollLeft;
      const oldY = node.scrollTop;
      if (moveX) node.scrollLeft += moveX;
      if (moveY) node.scrollTop += moveY;
      if (oldX !== node.scrollLeft) {
        moved = true;
        moveX = 0;
      }
      if (oldY !== node.scrollTop) {
        moved = true;
        moveY = 0;
      }
    }

    // Scrolling under a stationary pointer doesn't reliably emit pointerenter.
    const bounds = moved ? table.getBoundingClientRect() : rect;
    const px = Math.max(left + 1, bounds.left + 1, Math.min(x, right - 2, bounds.right - 2));
    const py = Math.max(top + 1, bounds.top + 1, Math.min(y, bottom - 2, bounds.bottom - 2));
    if (!extendAt(px, py)) {
      // Resolve the closest selectable row when hovering a gap.
      for (let offset = 8; offset < bottom - top; offset += 8) {
        if (py - offset >= top && extendAt(px, py - offset)) break;
        if (py + offset < bottom && extendAt(px, py + offset)) break;
      }
    }
    if (moved) frame = requestAnimationFrame(update);
  }

  function stop() {
    controller.abort();
    cancelAnimationFrame(frame);
  }
  const listen = { signal, capture: true };
  document.addEventListener('pointermove', event => {
    if (event.pointerId !== down.pointerId) return;
    if (!(event.buttons & 1)) return stop();
    x = event.clientX;
    y = event.clientY;
    if (!started && Math.hypot(x - down.clientX, y - down.clientY) < 3) return;
    started = true;
    if (!frame) frame = requestAnimationFrame(update);
  }, listen);
  function release(event: PointerEvent) {
    if (event.pointerId !== down.pointerId) return;
    if (started && event.type === 'pointerup') extendAt(event.clientX, event.clientY);
    stop();
  }
  document.addEventListener('pointerup', release, listen);
  document.addEventListener('pointercancel', release, listen);
  window.addEventListener('blur', stop, { signal });
  return stop;
}
