import type { EventCell, EventGroup, EventRow } from './events.js';
import { mountPopup } from './popup.js';

export interface MenuContext {
  type: 'cell' | 'row' | 'header' | 'group' | 'summary';
  event: MouseEvent;
  element: HTMLTableCellElement;
  row?: EventRow;
  cell?: EventCell;
  field?: string;
  columnIndex?: number;
  group?: EventGroup & { show(): void; hide(): void; toggle(): void; isVisible(): boolean };
}

type Condition = boolean | ((ctx: MenuContext) => boolean);
export interface MenuItem {
  id?: string;
  label: string | ((ctx: MenuContext) => string);
  shortcut?: string;
  disabled?: Condition;
  visible?: Condition;
  divider?: boolean;
  action?: (ctx: MenuContext) => unknown;
  children?: MenuItem[];
}

export type ContextMenu = boolean | MenuItem[] |
  ((ctx: MenuContext, defaults: MenuItem[]) => MenuItem[] | false | null | undefined);

export function openMenu(ctx: MenuContext, option: ContextMenu, defaults: MenuItem[]) {
  const { event } = ctx;
  const actions = typeof option === 'function' ? option(ctx, defaults) : option === true ? defaults : option;
  if (!actions || !actions.length) return;
  const menu = document.createElement('div');
  menu.className = 'grid-menu litegrid-menu';
  menu.setAttribute('role', 'menu');
  menu.setAttribute('aria-label', '셀 작업');
  menu.style.position = 'fixed';
  const controller = new AbortController();
  const { signal } = controller;
  function close() {
    controller.abort();
    menu.remove();
  }
  function add(action: MenuItem, parent: HTMLElement, depth: number) {
    if (!(typeof action.visible === 'function' ? action.visible(ctx) : action.visible ?? true)) return;
    const children = document.createElement('div');
    if (action.children) {
      for (const child of action.children) add(child, children, depth + 1);
      if (!children.childElementCount) return;
    }
    if (action.divider && parent.childElementCount) {
      const divider = document.createElement('hr');
      divider.className = 'litegrid-menu-divider';
      parent.append(divider);
    }
    const button = document.createElement('button');
    button.className = 'litegrid-menu-item';
    button.type = 'button';
    button.setAttribute('role', 'menuitem');
    button.tabIndex = -1;
    if (action.id) button.dataset.menuId = action.id;
    button.disabled = typeof action.disabled === 'function' ? action.disabled(ctx) : !!action.disabled;
    button.textContent = typeof action.label === 'function' ? action.label(ctx) : action.label;
    if (depth) button.style.setProperty('--lg-depth', String(depth));
    if (action.shortcut) {
      const shortcut = document.createElement('span');
      shortcut.className = 'litegrid-menu-shortcut';
      shortcut.textContent = action.shortcut;
      button.append(shortcut);
    }
    parent.append(button);
    if (action.children) {
      const arrow = document.createElement('span');
      arrow.className = 'litegrid-menu-arrow';
      arrow.textContent = '▶';
      button.append(arrow);
      button.setAttribute('aria-expanded', 'false');
      children.hidden = true;
      parent.append(children);
      button.onclick = () => {
        const expand = button.getAttribute('aria-expanded') === 'false';
        button.setAttribute('aria-expanded', String(expand));
        arrow.textContent = expand ? '▼' : '▶';
        children.hidden = !expand;
        active?.removeAttribute('data-active');
        active = button;
        menu.style.top = Math.max(0, Math.min(event.clientY, innerHeight - menu.offsetHeight - 6)) + 'px';
        if (expand) children.firstElementChild?.scrollIntoView({ block: 'nearest' });
      };
      return button;
    }
    button.onclick = async () => {
      close();
      try {
        await action.action?.(ctx);
      } catch (error) {
        const message = action.shortcut && defaults.includes(action) && ['copy', 'cut', 'paste', 'pasteValues'].includes(action.id ?? '')
          ? '클립보드에 접근할 수 없습니다. ' + action.shortcut + ' 단축키를 사용하세요.'
          : String(error);
        window.alert(message);
      }
    };
    return button;
  }
  for (const action of actions) add(action, menu, 0);
  if (!menu.childElementCount) return;
  menu.onmousedown = e => e.preventDefault();
  menu.oncontextmenu = e => e.preventDefault();
  mountPopup(menu, ctx.element.closest('table') ?? ctx.element);
  menu.style.left = Math.max(0, Math.min(event.clientX, window.innerWidth - menu.offsetWidth - 6)) + 'px';
  menu.style.top = Math.max(0, Math.min(event.clientY, window.innerHeight - menu.offsetHeight - 6)) + 'px';
  document.addEventListener('pointerdown', e => {
    if (!menu.contains(e.target as Node)) close();
  }, { capture: true, signal });
  window.addEventListener('resize', close, { signal });
  window.addEventListener('scroll', e => {
    if (e.target !== menu) close();
  }, { capture: true, signal });
  let active: HTMLButtonElement | undefined;
  document.addEventListener('keydown', e => {
    if (!['Escape', 'ArrowDown', 'ArrowUp', 'Enter'].includes(e.key)) {
      close();
      return;
    }
    e.preventDefault();
    e.stopPropagation();
    if (e.key === 'Escape') return close();
    if (e.key === 'Enter') return active?.click();
    const items = Array.from(menu.querySelectorAll<HTMLButtonElement>('button:enabled'))
      .filter(item => !item.closest('[hidden]'));
    if (!items.length) return;
    let index = active ? items.indexOf(active) : -1;
    active?.removeAttribute('data-active');
    if (index < 0 && e.key === 'ArrowUp') index = items.length;
    index = (index + (e.key === 'ArrowUp' ? -1 : 1) + items.length) % items.length;
    active = items[index];
    active.dataset.active = '';
    active.scrollIntoView({ block: 'nearest' });
  }, { capture: true, signal });
  return close;
}
