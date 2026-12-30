import type { GridRecord, GridRow } from './records.js';

export interface FormatterCell {
  field: string;
  value: unknown;
  row: GridRecord;
  index: number;
  getValue(): unknown;
  getField(): string;
  getRow(): GridRow;
  getElement(): HTMLTableCellElement;
}

export type CellFormatter = (cell: FormatterCell) => Node | string | number | boolean | null | undefined;

// 문자열 마크업은 표시용 태그와 속성만 새로 구성합니다. 동작이 필요한 경우 DOM 노드를 반환합니다.
const tags = new Set(['span', 'div', 'b', 'strong', 'em', 'i', 'small', 'br', 'mark', 's', 'u', 'sub', 'sup']);
export function displayContent(text: string) {
  if (!/<\s*[a-z]+[\s/>]/i.test(text)) return text;
  const template = document.createElement('template');
  template.innerHTML = text;
  const result = document.createDocumentFragment();
  function copy(source: Node, target: Node) {
    for (const child of source.childNodes) {
      if (child.nodeType === Node.TEXT_NODE) target.appendChild(document.createTextNode(child.textContent ?? ''));
      if (child.nodeType !== Node.ELEMENT_NODE) continue;
      const element = child as Element;
      if (!tags.has(element.localName)) continue;
      const clean = document.createElement(element.localName);
      for (const attr of ['class', 'title', 'aria-label']) {
        if (element.hasAttribute(attr)) clean.setAttribute(attr, element.getAttribute(attr)!);
      }
      copy(element, clean);
      target.appendChild(clean);
    }
  }
  copy(template.content, result);
  return result;
}

export function renderFormatter(input: HTMLInputElement, formatter: CellFormatter, context: FormatterCell) {
  const cell = context.getElement();
  let display = cell.querySelector<HTMLElement>(':scope > [data-formatter]');
  if (!display) {
    display = document.createElement('span');
    display.dataset.formatter = '';
    display.style.cssText = 'position:absolute;inset:0;display:flex;align-items:center;overflow:hidden;' +
      'white-space:nowrap;pointer-events:none;padding-inline:8px;box-sizing:border-box';
    display.style.justifyContent = input.style.textAlign === 'right' ? 'flex-end' :
      input.style.textAlign === 'center' ? 'center' : 'flex-start';
    if (!cell.style.position) cell.style.position = 'relative';
    cell.append(display);
    input.style.opacity = '0';
  }
  try {
    const result = formatter(context);
    if (result instanceof Node) {
      display.replaceChildren(result);
      for (const control of display.querySelectorAll<HTMLElement>('button, a, input, select, textarea, [role="button"]')) {
        control.style.pointerEvents = 'auto';
      }
    } else if (typeof result === 'string' && result !== context.value) {
      display.replaceChildren(displayContent(result));
    } else {
      display.textContent = String(result ?? '');
    }
  } catch (error) {
    display.textContent = input.value;
    console.error('litegrid: formatter', context.field, error);
  }
  return display;
}
