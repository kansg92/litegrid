# LiteGrid 우클릭 메뉴

기본 메뉴에는 현재 표에 설정한 단축키가 표시됩니다. 예를 들어 `grid.setShortcuts({ deleteRows: false, insertPaste: 'Ctrl+Alt+V' })`는 행 삭제 단축키만 끄고 삽입 붙여넣기에 키를 지정합니다. 행 삭제 메뉴는 계속 사용할 수 있습니다. 직접 만든 메뉴 항목의 `shortcut`은 표시용입니다. [전체 설정과 기본값](./README.md#keyboard-shortcuts)을 참고하세요.

그리드와 스프레드시트 모두 `contextMenu`를 생략하면 기본 메뉴가 열립니다. 기본값은 `true`이며 `false`로 설정하면 브라우저 메뉴를 사용합니다.
배열을 지정하면 기본 메뉴를 전부 교체합니다. 콜백을 지정하면 우클릭할 때마다 대상과 기본 항목 목록을 받아 새 목록을 구성합니다.
콜백에서 `false`, `null`, `undefined` 또는 빈 배열을 반환하면 해당 위치에는 메뉴가 열리지 않습니다.

## 기본 항목을 골라 쓰고 업무 동작 추가하기

아래 예시의 `canEdit`과 `changeGroup`은 사용하는 앱에서 제공하는 함수입니다.

```js
const options = {
  contextMenu(ctx, defaults) {
    if (ctx.type === 'group') {
      return [...defaults, {
        id: 'toggleGroup',
        label: ctx.group.isVisible() ? '그룹 접기' : '그룹 펼치기',
        action: ({ group }) => group.toggle()
      }]
    }
    if (!ctx.row) return defaults
    return [
      ...defaults.filter(item => ['copy', 'paste'].includes(item.id)),
      {
        id: 'changeGroup',
        label: '그룹 변경',
        divider: true,
        disabled: ({ row }) => !canEdit(row.getData()),
        action: ({ row }) => changeGroup(row)
      }
    ]
  }
}
```

모든 기본 메뉴를 유지하려면 필터 대신 `...defaults`를 사용합니다.
행 번호와 열 문자처럼 기존 기본 메뉴가 없는 위치에서는 빈 목록을 받습니다.

## 메뉴 전체 교체하기

```js
const options = {
  contextMenu: [{
    label: '발주 구분',
    visible: ctx => !!ctx.row,
    children: [
      { label: '분리발주분으로 변경', action: ({ row }) => row.update({ separate: true }) },
      { label: '당사분으로 변경', action: ({ row }) => row.update({ separate: false }) }
    ]
  }]
}
```

`separate`는 예시 데이터 필드입니다. `row.update()`는 객체 데이터 그리드에서 사용합니다.

## 옵션과 대상 정보

- `label`은 문자열 또는 대상 정보를 받아 문자열을 반환하는 함수입니다.
- `visible`과 `disabled`는 불리언 또는 대상 정보를 받아 불리언을 반환하는 함수입니다.
- `id`는 항목 식별자, `divider`는 항목 앞 구분선, `shortcut`은 단축키 표시용 문구입니다. 단축키를 등록하지는 않습니다.
- `children`은 중첩 가능한 하위 항목 배열입니다. 표시할 자식이 없으면 부모도 숨깁니다. 부모 클릭은 펼치기와 접기에 사용합니다.
- `action(ctx)`는 메뉴가 닫힌 뒤 실행되며 비동기 함수도 가능합니다.
- `ctx.type`은 셀 `cell`, 행 번호 `row`, 헤더 `header`, 그룹 `group`, 합계·소계 `summary` 중 하나입니다.
- `ctx.event`와 `ctx.element`는 우클릭 이벤트와 대상 표 셀입니다. 위치에 따라 `row`, `cell`, `group`, `field`, `columnIndex`가 제공됩니다. 열 번호는 원본 기준 0부터 시작합니다.

## 기본 메뉴 ID

| 종류 | ID |
| --- | --- |
| 클립보드 | `cut`, `copy`, `paste`, `pasteValues`, `insertPaste`, `copySpecial` |
| 복사 방식 | `copyData`, `copyGroups`, `copyFormatted` |
| 병합 | `merge`, `unmerge` |
| 행 | `insertRowAbove`, `insertRowBelow`, `deleteRow` |
| 열 | `insertColumnLeft`, `insertColumnRight`, `deleteColumn` |
| 그룹 | `deleteGroup` |

모드와 선택 영역에 따라 제공되는 항목이 달라집니다. 일반 셀의 복사 방식은 `copySpecial.children`에 있습니다.

`pasteValues`는 병합을 복사하지 않고 값만 붙여넣습니다. `insertPaste`는 선택 범위 위에 복사한 행 수만큼 새 행을 만들고 선택한 열부터 값을 채웁니다. `Ctrl+Z`로 삽입과 입력을 한 번에 취소할 수 있습니다. `clipboard.insertPaste: false`로 삽입 붙여넣기만 끌 수 있습니다. `clipboard.paste: false`는 모든 붙여넣기를 끕니다.
