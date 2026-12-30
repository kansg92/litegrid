/** 셀 선택 시 기존 값을 전체 선택해 첫 입력과 한글 조합을 브라우저가 처리하도록 합니다. */
export function bindCell(
  input: HTMLInputElement,
  onCommit: (value: string) => void,
  move?: (rowDelta: number, columnDelta: number) => void,
  onEdit?: () => void,
  onCancel?: () => void,
  onEditingChange?: (editing: boolean) => void,
) {
  const cell = input.closest<HTMLTableCellElement>('td, th');
  let saved = input.value;
  let composing = false;
  function selectCell() {
    saved = input.value;
    delete input.dataset.editing;
    onEditingChange?.(false);
    input.select();
  }
  function beginEdit() {
    if (input.readOnly || input.disabled) return;
    if (!input.hasAttribute('data-editing')) {
      onEditingChange?.(true);
      onEdit?.();
    }
    input.dataset.editing = '';
  }
  function editExistingValue(event: MouseEvent | KeyboardEvent) {
    if (event.target !== cell && event.target !== input) return;
    if (input.hasAttribute('data-editing') || input.readOnly || input.disabled) return;
    event.preventDefault();
    input.focus();
    beginEdit();
    if (input.selectionStart !== null) {
      input.setSelectionRange(input.value.length, input.value.length);
    }
  }
  function focusCell(event: PointerEvent) {
    if (event.button !== 0 || (event.target !== cell && event.target !== input)) return;
    if (input.hasAttribute('data-editing') && event.target === input) return;
    event.preventDefault();
    if (input.ownerDocument.activeElement !== input) {
      input.focus();
    } else if (!input.hasAttribute('data-editing')) {
      input.select();
    }
  }
  function commit() {
    composing = false;
    delete input.dataset.editing;
    onEditingChange?.(false);
    if (input.value === saved) return;
    saved = input.value;
    onCommit(saved);
  }
  function keydown(event: KeyboardEvent) {
    if (composing || event.isComposing || event.keyCode === 229) {
      event.stopPropagation();
      return;
    }
    if (event.key === 'Enter' || (event.key === 'Tab' && move)) {
      event.preventDefault();
      if (event.key === 'Enter' && event.repeat) return;
      if (event.key === 'Enter' && !event.shiftKey && !input.hasAttribute('data-editing')) {
        editExistingValue(event);
        return;
      }
      commit();
      const step = event.shiftKey ? -1 : 1;
      if (event.key === 'Enter') move?.(step, 0);
      else move?.(0, step);
      if (input.ownerDocument.activeElement === input) selectCell();
      return;
    }
    if (input.hasAttribute('data-editing')) {
      if (event.key === 'Escape') {
        event.preventDefault();
        input.value = saved;
        selectCell();
        onCancel?.();
      }
      return;
    }
    if (move && !event.shiftKey && !event.ctrlKey && !event.altKey && !event.metaKey) {
      const offset = arrowOffsets.get(event.key);
      if (offset) {
        event.preventDefault();
        move(...offset);
        return;
      }
    }
  }
  function startComposition() {
    if (input.readOnly || input.disabled) return;
    composing = true;
    beginEdit();
  }
  function endComposition() {
    composing = false;
  }
  const surface: HTMLElement = cell ?? input;
  surface.addEventListener('pointerdown', focusCell);
  surface.addEventListener('dblclick', editExistingValue);
  input.addEventListener('focus', selectCell);
  input.addEventListener('compositionstart', startComposition);
  input.addEventListener('compositionend', endComposition);
  input.addEventListener('input', beginEdit);
  input.addEventListener('blur', commit);
  input.addEventListener('keydown', keydown);
  return () => {
    delete input.dataset.editing;
    input.removeEventListener('focus', selectCell);
    input.removeEventListener('compositionstart', startComposition);
    input.removeEventListener('compositionend', endComposition);
    input.removeEventListener('input', beginEdit);
    surface.removeEventListener('pointerdown', focusCell);
    surface.removeEventListener('dblclick', editExistingValue);
    input.removeEventListener('blur', commit);
    input.removeEventListener('keydown', keydown);
  };
}

export const arrowOffsets = new Map<string, [number, number]>([
  ['ArrowUp', [-1, 0]],
  ['ArrowDown', [1, 0]],
  ['ArrowLeft', [0, -1]],
  ['ArrowRight', [0, 1]],
]);
