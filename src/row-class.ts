export type ClassNames = string | readonly string[] | false | null | undefined;
export type ClassRule<T> = ClassNames | ((context: T) => ClassNames);

// 재사용하는 행에서 이 옵션으로 추가한 클래스만 제거합니다.
const applied = new WeakMap<HTMLTableRowElement, string[]>();

export function applyRowClass<T>(tr: HTMLTableRowElement, rule: ClassRule<T>, context: T) {
  const previous = applied.get(tr);
  if (previous) {
    tr.classList.remove(...previous);
    applied.delete(tr);
  }
  if (!rule) return;
  try {
    const result = typeof rule === 'function' ? rule(context) : rule;
    if (!result) return;
    const names = (typeof result === 'string' ? result : result.join(' '))
      .split(/\s+/).filter(name => name && !tr.classList.contains(name));
    if (names.length) {
      tr.classList.add(...names);
      applied.set(tr, names);
    }
  } catch (error) {
    console.error('litegrid: row class', error);
  }
}
