import type { CellMerge } from './index.js';

/** Parse only cell text and geometry. Clipboard nodes stay in the inert template. */
export function readTable(html: string, height: number, width: number) {
  if (!html) return;
  const template = document.createElement('template');
  template.innerHTML = html;
  const table = template.content.querySelector('table');
  if (!table) return;
  const values: string[][] = [];
  const merges: CellMerge[] = [];
  const occupiedUntil = new Map<number, number>();
  for (const tr of table.rows) {
    const row = values.length;
    if (row >= height) break;
    const line: string[] = [];
    let col = 0;
    for (const cell of tr.cells) {
      while ((occupiedUntil.get(col) ?? 0) > row) col++;
      if (col >= width) break;
      const colspan = cell.colSpan;
      const rowspan = cell.rowSpan || table.rows.length - row;
      for (const br of cell.querySelectorAll('br')) br.replaceWith(' ');
      line[col] = (cell.textContent ?? '').replace(/[\r\n]+/g, ' ');
      const ignore = /mso-ignore\s*:\s*colspan/i.test(cell.getAttribute('style') ?? '');
      if (!ignore && (rowspan > 1 || colspan > 1)) {
        if (row + rowspan > height || col + colspan > width) return;
        for (let c = col; c < col + colspan; c++) {
          if ((occupiedUntil.get(c) ?? 0) > row) return;
          occupiedUntil.set(c, row + rowspan);
        }
        merges.push({ row, col, rowspan, colspan });
      }
      col += colspan;
    }
    values.push(line);
  }
  if (values.length) return { values, merges };
}
