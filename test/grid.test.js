import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, mkdtempSync, readFileSync, writeFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { execFileSync } from 'node:child_process';

const chrome = process.env.CHROME_BIN || 'C:/Program Files/Google/Chrome/Application/chrome.exe';

test('live demo examples, sample code and virtual scrolling', { skip: !existsSync(chrome) }, () => {
  runDemo(`
    const search = $('#specific input')
    search.value = '부스터'
    search.dispatchEvent(new Event('input'))
    if (grid.getRows('active').length !== 1) throw Error('search')
    for (const product of ['gridMode','sheetMode']) {
      $('#' + product).click()
      for (const tab of document.querySelectorAll('aside button')) {
        tab.click()
        $('#source').click()
        const sample = $('#code pre').textContent.replace(/^import .*$/gm, '')
        const target = document.createElement('table')
        document.body.append(target)
        const sampleGrid = new Function('createGrid', 'document', sample + '\\nreturn grid')(
          createGrid, {querySelector: () => target, createElement: tag => document.createElement(tag),
            createElementNS: (ns, tag) => document.createElementNS(ns, tag)}
        )
        sampleGrid.destroy()
        target.remove()
        $('#preview').click()
        if (!table.querySelector('tbody tr')) throw Error(tab.dataset.id)
        const cell = table.querySelector('tbody tr[data-grid-row] input[data-col="1"]')
        cell.dispatchEvent(new MouseEvent('contextmenu',{bubbles:true,cancelable:true}))
        const menu = $('.litegrid-menu')
        const ids = ['cut','copy','paste','pasteValues','insertPaste','copySpecial','insertRowAbove','insertRowBelow','deleteRow']
        if(spread)ids.push('merge','unmerge','insertColumnLeft','insertColumnRight','deleteColumn')
        for(const id of ids){
          if(!menu?.querySelector('[data-menu-id="'+id+'"]'))throw Error(product+' '+tab.dataset.id+' '+id)
        }
        document.dispatchEvent(new KeyboardEvent('keydown',{key:'Escape',bubbles:true}))
      }
      $('#tabs [data-id="shortcuts"]').click()
      $('#keyList [name="deleteRows"]').value='Shift+Delete'
      $('#keyList [name="deleteRows"]').dispatchEvent(new Event('change',{bubbles:true}))
      $('#source').click()
      if(!$('#code pre').textContent.includes('Shift+Delete')) throw Error('shortcut code')
      $('#preview').click()
      $('#keysOn').click()
      if(config.shortcuts!==false)throw Error('shortcut disable')
      $('#tabs [data-id="basic"]').click()
      if(config.shortcuts!==false)throw Error('shortcut disable across examples')
      $('#tabs [data-id="shortcuts"]').click()
      $('#keysOn').click()
      if(config.shortcuts.deleteRows!=='Shift+Delete')throw Error('restore custom binding')
      $('#keyReset').click()
      if($('#keyList [name="deleteRows"]').value!=='Ctrl+Alt+-')throw Error('shortcut reset')
      $('#tabs [data-id="virtual"]').click()
      $('#specific button:last-child').click()
      if (grid.getData().length !== (spread ? 100002 : 100000) || table.querySelectorAll('tbody tr').length > 100)
        throw Error('virtual rendering')
      const merged = [...table.querySelectorAll('thead th[colspan="2"]')]
      if(merged.map(th=>th.querySelector('input')?.value??th.textContent).join() !== '재료비,노무비,경비,합계' ||
        table.querySelectorAll('thead th[rowspan="2"]').length < 6) throw Error('estimate headers '+product)
      if(spread ? grid.getData()[2][12]!=='4,371,000' : grid.getData()[0].total!==4371000)
        throw Error('estimate total '+product)
      const scroller = $('#sheet')
      function scrollToFraction(fraction){
        scroller.scrollTop = scroller.scrollHeight * fraction
        scroller.dispatchEvent(new Event('scroll'))
        if(table.querySelectorAll('tbody tr').length > 100) throw Error('too many rows')
      }
      scrollToFraction(.5)
      if(!table.querySelector('input[data-row="50000"]')) throw Error('middle '+product)
      scrollToFraction(1)
      const last = () => table.querySelector('input[data-row="'+(spread?100001:100000)+'"][data-col="1"]')
      if(!last()) throw Error('bottom '+product)
      if(spread){
        const input = last()
        input.focus()
        input.dispatchEvent(new MouseEvent('dblclick',{bubbles:true}))
        input.value = '수정 확인'
        input.dispatchEvent(new Event('input',{bubbles:true}))
        input.blur()
        scrollToFraction(0)
        scrollToFraction(1)
        if(last()?.value !== '수정 확인' || grid.getData()[100001][1] !== '수정 확인') throw Error('edit')
      }
      size=10000
    }
    $('#dataset').value='products'
    $('#dataset').dispatchEvent(new Event('change'))
    $('#events [data-id="click"]').click()
    table.querySelector('tbody input').click()
    if(!$('#log').textContent.includes('cellClick')) throw Error('event log')
    if(grid.getData()[1][1]!=='무선 기계식 키보드')throw Error('product sheet')
  `, 'index');
});

function browserTest(name, script) {
  test(name, { skip: !existsSync(chrome) }, () => runDemo(script));
}

function runDemo(script, page = 'playground') {
  const dir = mkdtempSync(join(tmpdir(), 'litegrid-'));
  try {
    const bundle = readFileSync('dist/index.js').toString('base64');
    let template = readFileSync('demo/' + page + '.html', 'utf8');
    if (page === 'index') {
      const site = readFileSync('demo/site.js', 'utf8')
        .replace('./dist/index.js', '/dist/index.js')
        .replace('./visuals.js', 'data:text/javascript;base64,' + readFileSync('demo/visuals.js').toString('base64'));
      template = template.replace('./style.css', '/style.css')
        .replace('./site.css', 'data:text/css;base64,' + readFileSync('demo/site.css').toString('base64'))
        .replace('src="./site.js">', () => '>\n' + site + '\n');
    }
    const html = template
      .replace('/style.css', 'data:text/css;base64,' + readFileSync('style.css').toString('base64'))
      .replace('/dist/index.js', 'data:text/javascript;base64,' + bundle)
      .replace('</script>', `
        try {
          ${script}
          document.body.textContent = 'PASS';
        } catch (error) { document.body.textContent = 'FAIL ' + error; }
      </script>`);
    const file = join(dir, 'demo.html');
    writeFileSync(file, html);
    const result = execFileSync(chrome, ['--headless', '--disable-gpu', '--no-first-run',
      '--user-data-dir=' + join(dir, 'profile'), '--dump-dom', file],
      { encoding: 'utf8', windowsHide: true, timeout: 20000, stdio: ['ignore', 'pipe', 'pipe'] });
    const timing = result.match(/data-selection-bench="([^"]+)"/);
    if (timing) console.log(timing[1]);
    assert.equal(result.match(/<body[^>]*>([^<]*)/i)?.[1].trim(), 'PASS');
  } finally {
    rmSync(dir, { recursive: true, force: true, maxRetries: 3 });
  }
}

browserTest('배포 CSS의 기본 메뉴와 필터, 표별 테마 및 전역 스타일 재정의', `
  const check = (ok, msg) => { if (!ok) throw Error(msg); };
  const host = document.createElement('div');
  document.body.prepend(host);
  const t = host.appendChild(document.createElement('table'));
  t.className = 'litegrid';
  t.style.minWidth = '0';
  const api = createGrid(t, [{idx:1,qty:4,group:'A'}], {
    mode:'grid', columns:[{field:'qty',title:'수량'}], headerFilter:true,
    groupBy:['group'], showGroupSubtotal:true, showGrandTotal:true,
    contextMenu: [{label:'그룹 변경',shortcut:'Ctrl+G'}, {label:'행 삭제',disabled:true,divider:true}]
  });
  const open = () => {
    t.querySelector('tbody input[data-row]').dispatchEvent(new MouseEvent('contextmenu',{bubbles:true,cancelable:true}));
    return document.querySelector('.litegrid-menu.grid-menu');
  };
  const close = () => document.dispatchEvent(new KeyboardEvent('keydown',{key:'Escape',bubbles:true}));
  const menu = open();
  const css = getComputedStyle(menu);
  const first = menu.querySelector('.litegrid-menu-item');
  const disabled = menu.querySelector('button:disabled');
  check(css.borderTopWidth==='1px' && css.boxShadow!=='none' && css.paddingTop==='5px','메뉴 외관');
  check(getComputedStyle(first).paddingLeft==='16px' && getComputedStyle(disabled).color==='rgb(146, 153, 149)','메뉴 항목');
  check(menu.querySelector('.litegrid-menu-divider') && menu.querySelector('.litegrid-menu-shortcut'),'구분선과 단축키');
  document.dispatchEvent(new KeyboardEvent('keydown',{key:'ArrowDown',bubbles:true}));
  check(getComputedStyle(first).backgroundColor==='rgb(233, 239, 236)','키보드 강조');
  close();
  host.style.cssText = '--lg-menu-bg:#112233;--lg-menu-radius:13px;--lg-filter-bg:#223344;--lg-group-bg:#123456;--lg-grand-bg:#556677';
  const overrides = document.head.appendChild(document.createElement('style'));
  overrides.textContent = '.litegrid-menu-item { padding: 11px }';
  const themed = open();
  check(getComputedStyle(themed).backgroundColor==='rgb(17, 34, 51)' && getComputedStyle(themed).borderRadius==='13px','표별 메뉴 테마');
  check(getComputedStyle(themed.querySelector('button')).paddingLeft==='11px','외부 스타일');
  close();
  t.querySelector('[data-filter-col]').click();
  const popup = document.querySelector('.litegrid-filter.grid-filter');
  check(getComputedStyle(popup).backgroundColor==='rgb(34, 51, 68)' && getComputedStyle(popup).boxShadow!=='none','필터 테마');
  close();
  check(getComputedStyle(t.querySelector('[data-group] td')).backgroundColor==='rgb(18, 52, 86)','그룹 테마');
  check(getComputedStyle(t.querySelector('[data-total="grand"] th')).backgroundColor==='rgb(85, 102, 119)','합계 테마');
  host.removeAttribute('style');
  check(getComputedStyle(open()).borderRadius==='7px','테마 격리');
  api.destroy();
`);

browserTest('드래그 선택 범위 확장과 축소, 내부 셀 재사용', `
  const wrap = document.createElement('div');
  wrap.style.cssText = 'position:fixed;inset:0;overflow:auto;z-index:9999;background:white';
  document.body.append(wrap);
  const t = wrap.appendChild(document.createElement('table'));
  t.className = 'litegrid';
  t.style.minWidth = '0';
  const columns = Array.from({length:12},(_,i)=>({field:'f'+i,title:'F'+i,width:50}));
  const results = [];
  for (const n of [300,10000]) {
    const api = createGrid(t,Array.from({length:n},(_,idx)=>({idx})),{mode:'grid',columns});
    const cell = (r,c) => t.querySelector('input[data-row="'+r+'"][data-col="'+c+'"]');
    const pointer = (type,rect) => new PointerEvent(type,{bubbles:true,cancelable:true,buttons:type==='pointerup'?0:1,
      pointerId:1,clientX:rect.left+10,clientY:rect.top+10});
    const anchor = cell(1,0);
    const ends = [cell(8,9),cell(9,9)].map(el=>el.getBoundingClientRect());
    const original = window.requestAnimationFrame;
    let tick;
    window.requestAnimationFrame = fn => { tick = fn; return 1; };
    anchor.dispatchEvent(pointer('pointerdown',anchor.getBoundingClientRect()));
    const move = rect => { document.dispatchEvent(pointer('pointermove',rect)); tick(); };
    move(ends[1]);
    const observer = new MutationObserver(()=>{});
    observer.observe(t,{subtree:true,attributes:true,attributeFilter:['data-range']});
    const start = performance.now();
    for (let i=0;i<80;i++) move(ends[i%2]);
    const elapsed = performance.now()-start;
    const writes = observer.takeRecords().length;
    observer.disconnect();
    document.dispatchEvent(pointer('pointerup',ends[1]));
    window.requestAnimationFrame = original;
    results.push(n+' rows '+elapsed.toFixed(1)+'ms '+writes+' writes');
    if (writes > 1600) throw Error('선택 경계 외 셀 갱신 '+writes);
    if (t.querySelectorAll('[data-range]').length !== 90 || !cell(9,9).closest('td').matches('[data-range~="bottom"][data-range~="right"]')) throw Error('drag '+JSON.stringify(api.getSelection()));
    const shift = key => anchor.dispatchEvent(new KeyboardEvent('keydown',{key,shiftKey:true,bubbles:true,cancelable:true}));
    shift('ArrowLeft');
    if (t.querySelectorAll('[data-range]').length !== 81 || !cell(9,8).closest('td').matches('[data-range~="right"]') ||
        cell(1,9).closest('td').hasAttribute('data-range')) throw Error('가로 축소 경계');
    shift('ArrowRight');
    if (cell(9,8).closest('td').matches('[data-range~="right"]')) throw Error('가로 확장 경계');
    shift('Escape');
    if (t.querySelector('[data-range]')) throw Error('단일 셀 선택 잔상');
    api.destroy();
  }
  document.body.dataset.selectionBench = results.join(', ');
`);

browserTest('데모에서 가로 스크롤 시 제목과 본문 열 고정 및 해제', `
        const wrap = document.querySelector('.table-wrap');
        wrap.style.width = '650px';
        function verify(n) {
          document.querySelector('[data-freeze="' + n + '"]').click();
          wrap.scrollLeft = 0;
          const cells = ['thead','tbody'].flatMap(section =>
            Array.from({length: 4}, (_, i) => table.querySelector(section + ' input[data-col="' + i + '"]').parentElement));
          const x = cell => cell.getBoundingClientRect().left;
          const before = cells.map(x);
          wrap.scrollLeft = 350;
          cells.forEach((cell, i) => {
            const delta = before[i] - x(cell);
            if (Math.abs(delta - (i % 4 < n ? 0 : 350)) > 2)
              throw Error([options.mode, n, i, delta].join(','));
          });
        }
          verify(1);
          verify(3);
          const first = table.querySelector('thead input[data-col="0"]').parentElement;
          const second = table.querySelector('tbody input[data-col="1"]').parentElement;
          const oldWidth = first.getBoundingClientRect().width;
          first.querySelector('[data-resize-handle]').dispatchEvent(new MouseEvent('dblclick'));
          if (oldWidth === first.getBoundingClientRect().width ||
              Math.abs(first.getBoundingClientRect().right - second.getBoundingClientRect().left) > 2)
            throw Error('열 너비 변경 후 고정 위치 오류');
          verify(0);
          document.querySelector('[data-mode="spreadsheet"]').click();
          verify(3);
          verify(0);
          const sample = document.body.appendChild(document.createElement('table'));
          const api = createGrid(sample, [{a: 1, b: 2}], {
            mode: 'grid', columns: [{title: 'A', field: 'a', frozen: true}, {title: 'B', field: 'b'}]
          });
          if (sample.querySelectorAll('[data-frozen]').length !== 2) throw Error('frozen');
          api.setOptions({frozenColumns: 0});
          if (sample.querySelector('[data-frozen]')) throw Error('unfreeze');
`);

browserTest('열 표시 상태, 고정 열, 다단 제목, 숨은 계산 열과 복사 및 붙여넣기', `
  const check = (ok, msg) => { if (!ok) throw Error(msg); };
  const detail = document.querySelector('[data-fields^="material "]');
  detail.click();
  check(!grid.isColumnVisible('material') && grid.isColumnVisible('total'), '상세 금액 숨김');
  check(table.querySelectorAll('tbody tr[data-grid-row="1"] input').length === 7, '데모 열 수');
  detail.click();
  check(table.querySelectorAll('th[scope="colgroup"]').length === 4, '다단 제목 복원');
  const sample = document.body.appendChild(document.createElement('table'));
  const api = createGrid(sample, [{idx:1, name:'A', cost:4, qty:2}], {
    mode:'grid', headerFilter:true, showGrandTotal:true, groupSummary:{4:'sum'},
    headerGroups:[{title:'가격', start:3, titles:['원가', '판매가']}],
    columns:[
      {field:'name', title:'제품', frozen:true},
      {field:'cost', title:'단가', frozen:true, visible:false, width:160},
      {field:'qty', title:'수량', type:'number'},
      {field:'base', title:'원가', calculate:r => r.cost*r.qty},
      {field:'total', title:'판매가', calculate:r => r.base+1}
    ]
  });
  const cells = () => sample.querySelectorAll('tbody tr[data-grid-row] input');
  check(cells().length === 4 && !api.isColumnVisible('cost'), '초기 숨김');
  let pasted;
  api.on('clipboardPasted', (text, values, rows) => { pasted = rows; });
  api.hideColumn('base');
  check(sample.querySelector('th[scope="colgroup"]').colSpan === 1, '제목 폭');
  check(sample.querySelectorAll('tbody [data-frozen] input').length === 1, '고정 열 수');
  cells()[0].focus();
  const transfer = new DataTransfer();
  transfer.setData('text/plain', 'B\\t7');
  cells()[0].dispatchEvent(new ClipboardEvent('paste', {clipboardData:transfer, bubbles:true}));
  const record = api.getData()[0];
  check(record.name === 'B' && record.cost === 4 && record.qty === 7, '숨긴 열 건너뛰기');
  check(JSON.stringify(pasted) === JSON.stringify([{name:'B',qty:'7'}]), '표시 열 기준 필드 매핑');
  check(record.base === 28 && record.total === 29, '숨긴 열 계산');
  check(sample.querySelector('[data-total]').lastChild.textContent === '29', '합계 위치');
  const copy = new DataTransfer();
  document.activeElement.dispatchEvent(new ClipboardEvent('copy', {clipboardData:copy, bubbles:true}));
  check(copy.getData('text/plain') === 'B\\t7', '복사 ' + copy.getData('text/plain'));
  api.replaceData([{idx:2, name:'C', qty:5, cost:10}]);
  check(cells().length === 3 && cells()[2].value === '51', '교체 후 유지');
  api.toggleColumn('cost');
  api.showColumn('base');
  check(Array.from(cells(), c => c.value).join() === 'C,10,5,50,51', '원래 순서');
  check(sample.querySelectorAll('tbody [data-frozen] input').length === 2, '고정 복원');
  api.addRow({idx:3, name:'D', qty:3, cost:20});
  sample.scrollIntoView();
  sample.querySelector('[data-filter-col="1"]').click();
  document.querySelector('.grid-filter div input').click();
  document.querySelector('.grid-filter footer button:last-child').click();
  api.hideColumn('cost');
  check(api.getRows('active').length === 1 && api.getRows('active')[0].getData().idx === 3, '숨긴 필터 유지');
  api.setFilter(row => row.idx === 2);
  check(!api.getRows('active').length, '헤더와 코드 필터 동시 적용');
  api.clearFilter();
  check(api.getRows('active').length === 1 && api.getRows('active')[0].getData().idx === 3, '헤더 필터 유지');
  api.showColumn('cost');
  check(sample.querySelector('[data-filter-col="1"]').getAttribute('aria-pressed') === 'true', '필터 복원');
`);

browserTest('그룹 이름 직접 편집, 한글 입력, 취소 및 하위 그룹 구분', `
  const check = (ok, msg) => { if (!ok) throw Error(msg); };
  const sample = document.body.appendChild(document.createElement('table'));
  const rows = [{site:'A', trade:'01', qty:2}, {site:'B', trade:'01', qty:3}];
  const options = {mode:'grid', groupBy:['site','trade'], groupEditable:true, groupDelete:true,
    groupFields:{trade:{labels:{'01':'기존 공종'}, values:[]}}, showGroupSubtotal:true,
    columns:[{field:'site',title:'현장'}, {field:'qty',title:'수량'}], groupSummary:{1:'sum'}};
  const api = createGrid(sample, rows, options);
  const header = (...path) => Array.from(sample.querySelectorAll('tr[data-group]'))
    .find(tr => tr.dataset.group === JSON.stringify(path));
  const child = () => header('A','01');
  check(child().querySelector('span').textContent === '기존 공종', '그룹명만 표시');
  api.setOptions({...options, showGroupDetails:true});
  check(child().querySelector('span').textContent === 'trade · 기존 공종 (1건)', '상세 표시');
  api.setOptions(options);
  const editor = () => sample.querySelector('[data-group-editor]');
  child().querySelector('span').dispatchEvent(new MouseEvent('dblclick', {bubbles:true}));
  check(editor().value === '기존 공종', '기존 이름');
  editor().value = '  콘크리트 작업  ';
  editor().dispatchEvent(new CompositionEvent('compositionstart'));
  editor().dispatchEvent(new KeyboardEvent('keydown', {key:'Escape'}));
  editor().dispatchEvent(new KeyboardEvent('keydown', {key:'Enter', isComposing:true}));
  check(editor(), '조합 중 저장 방지');
  editor().dispatchEvent(new CompositionEvent('compositionend'));
  editor().dispatchEvent(new KeyboardEvent('keydown', {key:'Enter'}));
  check(child().querySelector('span').textContent === '콘크리트 작업', '편집 후 그룹명만 표시');
  check(child().textContent.includes('콘크리트 작업') && sample.textContent.includes('콘크리트 작업 소계'), '이름과 소계');
  check(header('B','01').textContent.includes('기존 공종') && rows[0].trade === '01', '별도 키 유지');
  child().querySelector('[data-rename-group]').click();
  editor().value = '취소';
  editor().dispatchEvent(new KeyboardEvent('keydown', {key:'Escape'}));
  check(child().textContent.includes('콘크리트 작업'), '취소');
  child().querySelector('[data-rename-group]').click();
  editor().value = '변경';
  editor().blur();
  api.renameGroup('A', '서울 현장');
  api.replaceData([...rows]);
  check(header('A').textContent.includes('서울 현장') && child().textContent.includes('변경'), '교체 후 유지');
  let message;
  window.confirm = text => { message = text; return false; };
  child().querySelector('[data-delete-group]').click();
  check(message.includes('서울 현장 › 변경'), '삭제 안내');
  api.deleteGroup(['A','01']);
  api.addRow({site:'A',trade:'01',qty:1});
  check(child().textContent.includes('기존 공종'), '그룹 삭제 후 이름 초기화');
`);

browserTest('22개 이벤트, 등록 및 해제, 기존 콜백 호환', `
  const check = (ok, msg) => { if (!ok) throw Error(msg); };
  const sample = document.body.appendChild(document.createElement('table'));
  const settings = {mode:'grid', groupBy:['group'], resizeColumns:true,
    columns:[{field:'name',title:'품명',width:300}, {field:'qty',type:'number',title:'수량'}]};
  let legacy = 0;
  const api = createGrid(sample, [{idx:1,group:'A',name:'item',qty:1}], settings, () => legacy++);
  const calls = {};
  const names = 'tableBuilt dataLoaded dataChanged cellClick cellDblClick cellEditing cellEdited cellEditCancelled rowClick rowDblClick rowAdded rowUpdated rowDeleted columnResized columnVisibilityChanged groupClick groupRenamed groupDeleted groupVisibilityChanged clipboardCopied clipboardPasted selectionChanged'.split(' ');
  for (const name of names) {
    calls[name] = [];
    api.on(name, (...args) => calls[name].push(args));
  }
  await Promise.resolve();
  check(calls.tableBuilt.length === 1 && calls.dataLoaded.length === 1, '초기 이벤트');
  let count = 0;
  const handler = () => count++;
  api.on('rowAdded',handler);
  const unsubscribe = api.on('rowAdded',handler);
  api.addRow({idx:2,group:'B',qty:9});
  unsubscribe();
  api.addRow({idx:3,group:'B',qty:8});
  check(count === 1, '중복 등록 및 해제');
  api.on('rowDeleted',handler);
  api.off('rowDeleted',handler);
  api.deleteRow(3);
  check(count === 1 && calls.rowDeleted[0][0].getData().idx === 3, '삭제 행 데이터');
  api.updateRow(2,{qty:5});
  const input = sample.querySelector('tbody input[data-col="1"]');
  const key = key => input.dispatchEvent(new KeyboardEvent('keydown',{key,bubbles:true}));
  input.click();
  input.dispatchEvent(new MouseEvent('dblclick',{bubbles:true}));
  input.value = '12';
  key('Escape');
  check(calls.cellEditCancelled.length === 1 && !calls.cellEdited.length, '취소');
  key('Enter');
  input.value = '20';
  key('Enter');
  const edit = calls.cellEdited[0][0];
  check(edit.field === 'qty' && edit.oldValue === 1 && edit.value === 20 && edit.getRow().getData().idx === 1, '수정 값');
  check(legacy === 1 && calls.cellEdited.length === 1 && calls.cellEditing.length === 2, '중복 수정');
  input.focus();
  const transfer = new DataTransfer();
  input.dispatchEvent(new ClipboardEvent('copy',{clipboardData:transfer,bubbles:true}));
  transfer.setData('text/plain','30');
  input.dispatchEvent(new ClipboardEvent('paste',{clipboardData:transfer,bubbles:true}));
  check(calls.clipboardCopied[0][0] === '20' && calls.clipboardPasted[0][1][0][0] === '30', '클립보드 값');
  check(calls.clipboardPasted[0][0] === '30' && calls.clipboardPasted[0][2][0].qty === '30', '원문과 시작 열 매핑');
  sample.querySelector('[data-resize-handle]').dispatchEvent(new MouseEvent('dblclick'));
  api.hideColumn('qty');
  api.hideColumn('qty');
  api.showColumn('qty');
  check(calls.columnVisibilityChanged.length === 2 && calls.columnVisibilityChanged[0][1] === false, '열 표시 중복');
  sample.querySelector('[data-group] button').click();
  check(calls.groupVisibilityChanged[0][1] === false, '접기');
  api.renameGroup('B','그룹 B');
  api.deleteGroup('B');
  check(calls.groupDeleted[0][0].getRows()[0].getData().idx === 2, '삭제 그룹 데이터');
  api.replaceData([]);
  check(calls.dataLoaded.length === 2 && calls.dataChanged.length === 8, '데이터 이벤트 횟수 ' + calls.dataChanged.length);
  for (const name of names) check(calls[name].length, name + ' 누락');
`);

browserTest('flex 비율, 너비 제한, 수동 조절 유지 및 개별·전체 초기화', `
  const check = (ok, msg) => { if (!ok) throw Error(msg); };
  const wrap = document.body.appendChild(document.createElement('div'));
  wrap.style.cssText = 'width:601px;overflow:auto';
  const sample = wrap.appendChild(document.createElement('table'));
  // --dump-dom은 다음 프레임을 기다리지 않으므로 등록된 콜백을 직접 호출합니다.
  let notify;
  window.ResizeObserver = class {
    constructor(callback) { this.callback = callback; }
    observe(el) { check(el === wrap, '관찰할 컨테이너'); notify = this.callback; }
    disconnect() { notify = undefined; }
  };
  const config = {mode:'grid', layout:'flex', resizeColumns:true, frozenColumns:2, columns:[
    {field:'a', title:'A', width:100, minWidth:80, maxWidth:220, flex:1},
    {field:'b', title:'B', width:100, flex:2},
    {field:'c', title:'C', width:100, resizable:false}
  ]};
  const api = createGrid(sample, [{a:1,b:2,c:3}], config);
  const cell = i => sample.tHead.rows[0].cells[i];
  const widths = () => Array.from(sample.tHead.rows[0].cells, c => parseFloat(c.style.width)).join();
  const grip = i => cell(i).querySelector('[data-resize-handle]');
  check(widths() === '200,300,100', '비율 ' + widths());
  check(!grip(2) && grip(0), '너비 잠금');
  check(sample.style.getPropertyValue('--ld-left-1') === '200px', '고정 열 간격');
  const resize = width => {
    wrap.style.width = width + 'px';
    notify();
  };
  resize(901);
  check(widths() === '220,580,100', '상한 재분배 ' + widths());
  resize(250);
  check(widths() === '100,100,100' && wrap.scrollWidth > wrap.clientWidth, '좁은 화면');
  resize(601);
  const drag = grip(0);
  drag.setPointerCapture = () => {};
  drag.dispatchEvent(new PointerEvent('pointerdown', {isPrimary:true, pointerId:1, clientX:200}));
  drag.dispatchEvent(new PointerEvent('pointermove', {pointerId:1, clientX:270}));
  drag.dispatchEvent(new PointerEvent('lostpointercapture', {pointerId:1}));
  check(widths() === '220,280,100', '드래그 상한');
  sample.dispatchEvent(new KeyboardEvent('keydown', {ctrlKey:true, key:'z'}));
  check(widths() === '200,300,100', '너비 변경 취소');
  grip(0).dispatchEvent(new MouseEvent('dblclick'));
  check(widths() === '80,420,100', '자동 맞춤 최소 너비 ' + widths());
  resize(701);
  api.replaceData([{a:4,b:5,c:6}]);
  api.hideColumn('a');
  api.showColumn('a');
  check(widths() === '80,520,100', '직접 조절 유지 ' + widths());
  api.resetColumnWidth('a');
  check(widths() === '220,380,100', '개별 초기화');
  grip(0).dispatchEvent(new MouseEvent('dblclick'));
  grip(1).dispatchEvent(new MouseEvent('dblclick'));
  api.resetColumnWidths();
  check(widths() === '220,380,100', '전체 초기화');
  api.setOptions({...config,layout:'fixed'});
  check(!notify && widths() === '100,100,100', '고정 모드 전환');
`);

browserTest('셀 Formatter 표시, 편집과 원본 값 분리, 행 갱신 및 가상 스크롤', `
  const check = (ok, msg) => { if (!ok) throw Error(msg); };
  check(table.querySelector('.separate-badge') && table.querySelector('.large-amount'), '데모 표시');
  const wrap = document.createElement('div');
  document.body.prepend(wrap);
  wrap.style.cssText = 'height:240px;overflow:auto';
  const sample = wrap.appendChild(document.createElement('table'));
  let clicks = 0, renders = 0;
  const make = idx => ({idx,qty:2,name:'철근',separate:true});
  const api = createGrid(sample,[make(1)],{
    mode:'grid',showGrandTotal:true,groupSummary:{2:'sum'},columns:[
      {field:'name',title:'품명',frozen:true,formatter:cell=>{
        renders++;
        const row = cell.getRow().getData();
        if (!row.separate) return cell.getValue();
        const node = document.createElement('button');
        node.textContent = cell.getValue() + ' ' + row.qty;
        node.onclick = () => { clicks++; };
        return node;
      }},
      {field:'qty',title:'수량',type:'number',formatter:cell=>cell.value+'개'},
      {field:'total',title:'금액',type:'number',calculate:r=>r.qty*100,format:v=>String(v),
        formatter:cell=>'<b class="amount" onclick="bad()">'+cell.value+'원</b><img src=x onerror="bad()">'}
    ]
  });
  const input = (r,c) => sample.querySelector('input[data-row="'+r+'"][data-col="'+c+'"]');
  const display = (r,c) => input(r,c).parentElement.querySelector('[data-formatter]');
  const fire = key => input(1,1).dispatchEvent(new KeyboardEvent('keydown',{key,bubbles:true}));
  display(1,0).querySelector('button').click();
  check(clicks===1 && display(1,0).textContent==='철근 2','DOM 버튼');
  check(display(1,2).querySelector('b.amount') && !sample.querySelector('img,[onclick]'),'제한된 마크업');
  input(1,1).focus();
  fire('Enter');
  check(display(1,1).style.display==='none' && input(1,1).value==='2','입력값');
  input(1,1).value='5';
  fire('Enter');
  check(display(1,1).textContent==='5개' && display(1,0).textContent==='철근 5' && display(1,2).textContent==='500원','행 갱신');
  check(api.getData()[0].total===500 && sample.querySelector('[data-total]').lastChild.textContent==='500','합계 원본');
  fire('Enter');
  input(1,1).value='9';
  fire('Escape');
  check(display(1,1).style.display!=='none' && input(1,1).value==='5','취소');
  const transfer = new DataTransfer();
  input(1,1).dispatchEvent(new ClipboardEvent('copy',{clipboardData:transfer,bubbles:true}));
  check(transfer.getData('text/plain')==='5','표시 전용 문자 제외');
  transfer.setData('text/plain','8');
  input(1,1).dispatchEvent(new ClipboardEvent('paste',{clipboardData:transfer,bubbles:true}));
  check(display(1,2).textContent==='800원','붙여넣기 갱신');
  input(1,1).dispatchEvent(new KeyboardEvent('keydown',{key:'z',ctrlKey:true,bubbles:true}));
  check(display(1,2).textContent==='500원','되돌리기 갱신');
  api.updateRow(1,{separate:false,name:'<b>품목</b>'});
  check(display(1,0).textContent==='<b>품목</b>' && !display(1,0).children.length,'원본 텍스트');
  renders=0;
  api.setData(Array.from({length:1000},(_,i)=>make(i+1)));
  api.updateRow(1000,{qty:12});
  wrap.scrollTop=wrap.scrollHeight;
  wrap.dispatchEvent(new Event('scroll'));
  check(renders<100 && display(1000,0).textContent==='철근 12','가상 행 표시');
`);

browserTest('행·셀 편집 권한, 원본 좌표 붙여넣기 및 잠금 보호', `
  const check = (ok, msg) => { if (!ok) throw Error(msg); };
  const sample = document.body.appendChild(document.createElement('table'));
  const rows = [1,2,3].map(idx => ({idx, a:1, b:2, c:3, d:4, locked:idx===2, lockB:idx===1}));
  let allowed = true;
  const settings = {
    mode:'grid', rowEditable:r => allowed && !r.locked, newRecord:()=>({locked:true}),
    columns:[
      {field:'a',title:'A',type:'number'},
      {field:'b',title:'B',type:'number',editable:r => !r.lockB},
      {field:'c',title:'C',type:'number'},
      {field:'d',title:'D',type:'number',editable:false},
      {field:'sum',title:'합계',calculate:r => r.a+r.b+r.c}
    ]
  };
  const api = createGrid(sample,rows,settings);
  const cell = (r,c) => sample.querySelector('input[data-row="'+r+'"][data-col="'+c+'"]');
  const edits = [];
  api.on('cellEdited',e=>edits.push(e.row.idx+e.field));
  let pasted;
  api.on('clipboardPasted', (_, values, mapped) => { pasted = mapped; });
  function paste(input,text) {
    input.focus();
    const dt = new DataTransfer();
    dt.setData('text/plain',text);
    input.dispatchEvent(new ClipboardEvent('paste',{clipboardData:dt,bubbles:true,cancelable:true}));
  }
  const values = i => ['a','b','c','d','sum'].map(k=>rows[i][k]).join();
  paste(cell(1,0),'10\\t20\\t30\\n40\\t50\\t60\\n70\\t80\\t90\\t100\\t110');
  check(values(0)==='10,2,30,4,42','잠긴 B열 건너뛰기 '+values(0));
  check(values(1)==='1,2,3,4,6' && values(2)==='70,80,90,4,240','행 위치와 계산 열');
  check(edits.join() === '1a,1c,3a,3b,3c','편집 이벤트 '+edits);
  check(JSON.stringify(pasted) === JSON.stringify([{a:'10',c:'30'},{},{a:'70',b:'80',c:'90'}]), '잠긴 행 위치 유지 및 보호 필드 제외');
  const cut = new DataTransfer();
  cell(1,0).dispatchEvent(new ClipboardEvent('cut',{clipboardData:cut,bubbles:true,cancelable:true}));
  check(rows[0].b===2 && rows[0].a===null && rows[0].c===null && values(1)==='1,2,3,4,6','잘라내기 보호');
  check(cut.getData('text/plain').includes('10\\t2\\t30'),'읽기 전용 복사 허용');
  api.updateRow(2,{locked:false,b:11});
  check(!cell(2,1).readOnly && rows[1].b===11,'API 변경 후 잠금 해제');
  api.updateRow(2,{lockB:true});
  check(cell(2,1).readOnly && !cell(2,0).readOnly,'셀 조건 갱신');
  paste(cell(2,1),'22\\t33');
  check(rows[1].b===11 && rows[1].c===33,'잠긴 첫 셀에서 시작');
  allowed = false;
  cell(2,0).dispatchEvent(new MouseEvent('dblclick',{bubbles:true}));
  check(cell(2,0).readOnly && !cell(2,0).hasAttribute('data-editing'),'외부 권한 변경');
  paste(cell(2,0),'7\\n8\\n9');
  check(rows[1].a===1 && rows.length===3,'잠긴 행 자동 추가 방지');
  allowed = true;
  paste(cell(3,0),'12\\n99');
  check(rows[2].a === 12 && rows.length===3,'잠긴 신규 행 제외');
  api.setData(Array.from({length:600},(_,i)=>({idx:i+1, a:1,b:2,c:3,locked:i===98,lockB:i===99})));
  paste(cell(1,0),Array.from({length:100},()=> '10\\t20\\t30').join('\\n'));
  check(api.getRow(99).getData().sum===6 && api.getRow(100).getData().sum===42,'화면 밖 잠금 보호');
`);

browserTest('Delete 선택 범위 비우기, 편집 조건과 실행 취소, 가상 전체 선택', `
  const check = (ok, msg) => { if (!ok) throw Error(msg); };
  const sample = document.body.appendChild(document.createElement('table'));
  const make = idx => ({idx,site:'A',name:'품목'+idx,qty:idx,price:100,hidden:77});
  const rows = [1,2,3,4].map(make);
  const api = createGrid(sample, rows, {
    mode:'grid',groupBy:['site'],rowEditable:r=>r.idx!==2,clipboard:{cut:false},
    columns:[
      {field:'name',title:'이름',editable:true},
      {field:'hidden',title:'숨김',visible:false},
      {field:'qty',title:'수량',type:'number',editable:r=>r.idx!==1},
      {field:'price',title:'단가',editable:false},
      {field:'total',title:'합계',calculate:r=>r.qty*r.price}
    ]
  });
  const cell = () => sample.querySelector('input[data-row="1"][data-col="0"]');
  const key = (key,opts={}) => document.activeElement.dispatchEvent(new KeyboardEvent('keydown',{key,bubbles:true,cancelable:true,...opts}));
  api.setFilter('idx','!=',3);
  let updates = 0;
  api.on('dataChanged',()=>updates++);
  cell().focus();
  for (const arrow of ['ArrowDown','ArrowDown','ArrowRight','ArrowRight','ArrowRight']) key(arrow,{shiftKey:true});
  check(!key('Delete'),'기본 키 동작 방지');
  check(rows.length===4 && rows[0].name==='' && rows[0].qty===1 && rows[0].total===100,'셀별 조건');
  check(rows[1].name==='품목2' && rows[2].name==='품목3','잠금과 필터 보호');
  check(rows[3].name==='' && rows[3].qty===null && rows[3].price===100 && rows[3].total===0 && rows[3].hidden===77,'계산 열과 숨김 열');
  check(updates===1,'일괄 변경');
  key('z',{ctrlKey:true});
  check(rows[0].name==='품목1' && rows[3].name==='품목4' && rows[3].qty===4 && rows[3].total===400,'일괄 복원');
  key('y',{ctrlKey:true});
  check(rows[3].qty===null,'다시 실행');
  key('z',{ctrlKey:true});
  cell().dispatchEvent(new MouseEvent('dblclick',{bubbles:true}));
  check(key('Delete') && rows[0].name==='품목1','편집 중 Delete는 브라우저가 처리');
  key('Escape');
  api.setData(Array.from({length:700},(_,i)=>make(i+1)));
  cell().focus();
  key('a',{ctrlKey:true});
  key('Delete');
  check(api.getData()[699].qty===null && api.getData()[1].qty===2 && api.getData()[699].price===100,'가상 화면 밖 행과 잠금');
  key('z',{ctrlKey:true});
  check(api.getData()[699].qty===700,'가상 전체 선택 복원');
  api.destroy();
`);

browserTest('그룹과 필터가 있는 범위에서 선택한 행만 삭제하고 한 번에 복원', `
  const check = (ok, msg) => { if (!ok) throw Error(msg); };
  const sample = document.body.appendChild(document.createElement('table'));
  const data = ['A','B','A','A','B'].map((site,i)=>({idx:i+1,site,qty:i+1}));
  const api = createGrid(sample,data,{mode:'grid',groupBy:['site'],contextMenu:true,showGroupSubtotal:true,
    columns:[{field:'idx',title:'ID',editable:false},{field:'qty',title:'수량'}]});
  const deleted = [];
  api.on('rowDeleted',r=>deleted.push(r.getData().idx));
  const ids = () => api.getData().map(r=>r.idx).join();
  const key = (key,opts) => document.activeElement.dispatchEvent(new KeyboardEvent('keydown',{key,bubbles:true,cancelable:true,...opts}));
  const cell = row => sample.querySelector('input[data-row="'+row+'"][data-col="1"]');
  function remove(n){
    document.activeElement.dispatchEvent(new MouseEvent('contextmenu',{bubbles:true,cancelable:true}));
    const button = document.querySelector('[data-menu-id="deleteRow"]');
    check(button && !button.disabled && button.textContent.startsWith('행 '+n+'개 삭제') && button.textContent.includes('Ctrl+Alt+-'),'실제 선택 행 개수');
    button.click();
  }
  api.setFilter('idx','!=',3);
  cell(1).focus();
  key('ArrowDown',{shiftKey:true});
  key('ArrowLeft',{shiftKey:true});
  remove(2);
  check(ids()==='2,3,5' && deleted.join()==='1,4','숨은 행 및 다른 그룹 유지 '+ids());
  key('z',{ctrlKey:true});
  check(ids()==='1,2,3,4,5' && api.getRows('active').length===4,'삭제 취소 '+ids());
  cell(1).focus();
  key('ArrowDown',{shiftKey:true});
  key('-',{ctrlKey:true,altKey:true});
  check(ids()==='2,3,5','단축키로 필터된 범위 삭제');
  key('z',{ctrlKey:true});
  check(ids()==='1,2,3,4,5','단축키 삭제 취소');
  key('y',{ctrlKey:true});
  check(ids()==='2,3,5','재실행');
  key('z',{ctrlKey:true});
  api.clearFilter();
  cell(2).focus();
  key('ArrowUp',{shiftKey:true});
  remove(2);
  check(ids()==='1,3,5','그룹 경계 역방향 삭제 '+ids());
  api.destroy();
`);

browserTest('Ctrl+Alt+- 시트 제목 보호와 연속 삭제 방지', `
  const sample=document.body.appendChild(document.createElement('table'));
  const rows=[['제목'],['A'],['B']];
  const api=createGrid(sample,rows,{mode:'spreadsheet',headerRows:1,contextMenu:false});
  const del=(repeat=false)=>document.activeElement.dispatchEvent(new KeyboardEvent('keydown',{key:'-',ctrlKey:true,altKey:true,bubbles:true,cancelable:true,repeat}));
  sample.querySelector('input[data-row="0"]').focus();
  del();
  const cell=sample.querySelector('input[data-row="1"]');
  cell.focus();
  cell.dispatchEvent(new MouseEvent('dblclick',{bubbles:true}));
  if(!del() || rows.length!==3)throw Error('편집 중 삭제');
  cell.blur();
  cell.focus();
  del();
  del(true);
  if(rows.join()!=='제목,B')throw Error(rows.join());
  api.destroy();
`);

browserTest('단축키 초기값, 개별 변경, 중복 검사, 전체 해제와 복원', `
  const t=document.body.appendChild(document.createElement('table'));
  const api=createGrid(t,[['a'],['b'],['c']],{mode:'spreadsheet',shortcuts:{deleteRows:'shift+delete',clearCells:false}});
  const key=(key,opts={})=>document.activeElement.dispatchEvent(new KeyboardEvent('keydown',{key,bubbles:true,cancelable:true,...opts}));
  const focus=()=>t.querySelector('tbody input').focus();
  focus();
  key('Delete');
  key('-',{ctrlKey:true,altKey:true});
  if(api.getData().join()!=='a,b,c')throw Error('old bindings');
  let rejected=false;
  try{ api.setShortcuts({deleteRows:'Ctrl+C'}) }catch{ rejected=true }
  if(!rejected)throw Error('duplicate');
  document.activeElement.dispatchEvent(new MouseEvent('contextmenu',{bubbles:true,cancelable:true}));
  if(!document.querySelector('[data-menu-id="deleteRow"]').textContent.includes('Shift+Delete'))throw Error('label');
  api.setShortcuts({deleteRows:'Shift+Delete',undo:'Alt+Z'});
  focus();
  key('Delete',{shiftKey:true});
  if(api.getData().join()!=='b,c')throw Error('custom delete');
  api.setShortcuts(false);
  key('z',{altKey:true});
  key('Delete');
  if(api.getData().join()!=='b,c')throw Error('all disabled');
  api.setShortcuts({selectAll:false,undo:'Ｃｔｒｌ＋Ａ'});
  key('ㅁ',{ctrlKey:true,code:'KeyA'});
  if(api.getData().join()!=='a,b,c')throw Error('custom undo');
  api.setShortcuts({});
  focus();
  key('Delete');
  if(api.getData().join()!==',b,c')throw Error('reset');
  api.destroy();
`);

browserTest('행 열 단축키, 값 붙여넣기, 행 삽입 붙여넣기와 실행 취소', `
  const check=(v,m)=>{if(!v)throw Error(m)};
  const key=(key,opts={})=>document.activeElement.dispatchEvent(new KeyboardEvent('keydown',{key,bubbles:true,cancelable:true,...opts}));
  const ctrl={ctrlKey:true}, both={...ctrl,altKey:true};
  Object.defineProperty(navigator,'clipboard',{configurable:true,value:{readText:async()=> 'X\\t1\\nY\\t2'}});
  for(const sheet of [true,false]){
    const t=document.body.appendChild(document.createElement('table'));
    const api=sheet?createGrid(t,[['name','qty'],['A','3'],['B','4']],{mode:'spreadsheet',headerRows:1,addColumns:true})
      :createGrid(t,[{idx:1,name:'A',qty:3},{idx:2,name:'B',qty:4}],{mode:'grid',columns:[{field:'name',title:'name'},{field:'qty',title:'qty',editable:false}]});
    const names=()=>api.getData().map(r=>sheet?r[0]:r.name).slice(sheet?1:0).join();
    const focus=()=>t.querySelector('input[data-row="2"][data-col="0"]').focus();
    focus();
    key('Delete',{shiftKey:true});
    check(names()==='A,B','old shortcut');
    check(!key('Process',{shiftKey:true,code:'Space',keyCode:229}),'IME space prevented');
    check(!document.activeElement.hasAttribute('data-editing'),'selection remains outside editing');
    check(api.getSelection().end.col===1,'row selection');
    key('=',both);
    check(names()==='A,,B','insert row '+names());
    key('z',ctrl);
    focus();
    key(' ',ctrl);
    check(api.getSelection().start.row===1,'column selection');
    key('=',both);
    if(sheet){
      check(api.getData()[0].length===3,'insert column');
      key('z',ctrl);
    }
    focus();
    key('Escape');
    document.activeElement.dispatchEvent(new MouseEvent('contextmenu',{bubbles:true,cancelable:true}));
    document.querySelector('[data-menu-id="insertPaste"]').click();
    await Promise.resolve();
    await Promise.resolve();
    check(names()==='A,X,Y,B','insert paste '+names());
    check(sheet?api.getData()[2][1]==='1':!api.getData()[1].qty,'locked field');
    key('z',ctrl);
    check(names()==='A,B','undo '+names());
    key('y',ctrl);
    check(names()==='A,X,Y,B','redo '+names());
    focus();
    key('Escape');
    key('v',{...ctrl,shiftKey:true});
    const clip=new DataTransfer();
    clip.setData('text/plain','plain');
    clip.setData('text/html','<table><tr><td colspan="2">merged</td></tr></table>');
    document.activeElement.dispatchEvent(new ClipboardEvent('paste',{clipboardData:clip,bubbles:true,cancelable:true}));
    check(names()==='A,plain,Y,B','plain paste '+names());
    api.destroy();
    t.remove();
  }
`);

browserTest('redraw 상태 유지와 일괄 갱신, destroy 후 동일 테이블 재사용', `
  const check = (ok, msg) => { if (!ok) throw Error(msg); };
  const sample = document.body.appendChild(document.createElement('table'));
  sample.tabIndex = 3;
  sample.style.width = '80%';
  const original = sample.createTBody().insertRow().insertCell();
  original.textContent = '기존 표';
  let flag = false, builds = 0, clicks = 0;
  const opts = {mode:'grid',groupBy:['site'],headerFilter:true,contextMenu:true,
    rowClass:() => flag && 'new-style',frozenColumns:1,
    columns:[{field:'qty',title:'수량',type:'number'},{field:'cost',title:'금액',calculate:r=>r.qty*10}]};
  const data = [{idx:1,site:'A',qty:2},{idx:2,site:'B',qty:3}];
  const api = createGrid(sample,data,opts);
  api.on('tableBuilt',()=>builds++);
  api.on('cellClick',()=>clicks++);
  const cell = () => sample.querySelector('input[data-row="1"][data-col="0"]');
  api.collapseGroup('B');
  cell().focus();
  flag = true;
  api.redraw();
  check(cell().closest('tr').matches('.new-style') && !api.isGroupExpanded('B'), '조건과 접힘');
  check(document.activeElement === cell() && api.getSelection().start.row === 1,'선택 유지');
  api.blockRedraw();
  api.blockRedraw();
  data[0].qty = 7;
  api.redraw(true);
  api.restoreRedraw();
  check(cell().value === '2', '중첩 차단');
  api.restoreRedraw();
  check(cell().value === '7' && data[0].cost === 70,'재계산');
  cell().dispatchEvent(new MouseEvent('contextmenu',{bubbles:true,cancelable:true}));
  check(document.querySelector('.grid-menu'),'우클릭 메뉴 열림');
  api.destroy();
  api.destroy();
  api.redraw();
  check(!document.querySelector('.grid-menu') && sample.rows[0].cells[0] === original,'원본 노드와 메뉴');
  check(sample.style.width === '80%' && sample.tabIndex === 3 && !sample.style.getPropertyValue('--ld-left-0'), '표 속성 복원');
  const next = createGrid(sample,data,opts);
  next.on('tableBuilt',()=>builds++);
  next.on('cellClick',()=>clicks++);
  await Promise.resolve();
  cell().click();
  check(builds === 1 && clicks === 1,'이벤트 중복 방지');
  sample.querySelector('[data-filter-col]').click();
  check(document.querySelector('.grid-filter'),'필터 열림');
  next.destroy();
  check(!document.querySelector('.grid-filter') && sample.rows.length === 1,'필터 정리');
  const sheet = createGrid(sample,[['A','B']],{mode:'spreadsheet'});
  sheet.redraw();
  check(sample.querySelector('input[data-row="0"]').value === 'A','시트 갱신');
  sheet.destroy();
`);

browserTest('행 클래스와 외부 CSS, 그룹과 합계 조건 및 클래스 해제', `
  const check = (ok, msg) => { if (!ok) throw Error(msg); };
  const sample = document.body.appendChild(document.createElement('table'));
  const style = document.head.appendChild(document.createElement('style'));
  style.textContent = 'tr.highlight > td { background-color: #123456 !important }';
  const config = {mode:'grid',groupBy:['site'],showGroupSubtotal:true,showGrandTotal:true,
    backgroundColor:'#ffffff',columns:[{field:'qty',title:'수량',type:'number'}]};
  const api = createGrid(sample,[{idx:1,site:'A',qty:3},{idx:2,site:'A',qty:4}],{
    ...config,
    rowClass: row => row.qty > 2 ? ['highlight','active-row'] : '',
    groupHeaderClass: group => group.key === 'A' && group.isVisible() ? 'open-site' : null,
    groupSubtotalClass: group => group.count === 2 && 'pair',
    grandTotalClass: total => total.getRows().some(r => r.getData().qty === 4) ? 'has-four' : 'other'
  });
  const find = selector => sample.querySelector(selector);
  const row = find('tr[data-grid-row="1"]');
  row.classList.add('external');
  check(row.matches('.highlight.active-row') && getComputedStyle(row.querySelector('td')).backgroundColor === 'rgb(18, 52, 86)', '외부 CSS');
  check(find('[data-group].open-site') && find('[data-total="subtotal"].pair') && find('[data-total="grand"].has-four'), '그룹과 합계');
  api.updateRow(1,{qty:1});
  check(!row.matches('.highlight,.active-row') && row.matches('.external'), '조건 해제 및 다른 클래스 보존');
  api.setFilter('idx','=',1);
  check(!find('.pair') && find('[data-total="grand"].other'), '필터 후 재계산');
  find('[data-group] button').click();
  check(!find('.open-site'), '접기 후 갱신');
  api.setOptions(config);
  check(!find('.highlight,.active-row,.pair,.other,.has-four'), '옵션 제거');
`);

browserTest('한글 IME 조합 중 셀 편집 유지, 가상 스크롤, 확정과 취소', `
  const check=(value,message)=>{if(!value)throw Error(message)};
  const wrap=document.body.appendChild(document.createElement('div'));
  wrap.style.cssText='height:150px;overflow:auto';
  const table=wrap.appendChild(document.createElement('table'));
  const rows=[['품목','규격'],...Array.from({length:500},()=>['기존','50A'])];
  const api=createGrid(table,rows,{mode:'spreadsheet',headerRows:1,virtualScroll:true});
  const cell=table.querySelector('input[data-row="1"][data-col="0"]');
  const compose=type=>cell.dispatchEvent(new CompositionEvent(type,{bubbles:true}));
  const key=(key,flags={})=>cell.dispatchEvent(new KeyboardEvent('keydown',{key,bubbles:true,cancelable:true,...flags}));
  cell.focus();
  compose('compositionstart');
  cell.value='ㄱ';
  for(const k of ['Enter','Tab','Escape','ArrowDown'])key(k);
  key(' ',{shiftKey:true,code:'Space',keyCode:229});
  check(cell.value==='ㄱ' && cell.hasAttribute('data-editing') && document.activeElement===cell && rows[1][0]==='기존','조합 상태 보존');
  wrap.scrollTop=3600;
  wrap.dispatchEvent(new Event('scroll'));
  check(cell.isConnected && document.activeElement===cell,'가상 스크롤 중 편집 셀 유지');
  cell.value='급수 배관';
  compose('compositionend');
  key('Enter',{keyCode:229});
  check(rows[1][0]==='기존','조합 확정 키에서 셀 저장 방지');
  key('Tab');
  check(rows[1][0]==='급수 배관' && document.activeElement.dataset.col==='1','확정과 이동');
  cell.focus();
  compose('compositionstart');
  cell.value='취소할 값';
  compose('compositionend');
  key('Escape');
  check(cell.value==='급수 배관' && rows[1][0]==='급수 배관','셀 수정 취소');
  api.destroy();
`);

browserTest('가상 스크롤 5만 행 이동, 화면 밖 수정, 필터와 데이터 교체', `
  const check = (ok, msg) => { if (!ok) throw Error(msg); };
  const wrap = document.createElement('div');
  document.body.prepend(wrap);
  wrap.style.cssText = 'width:400px;height:320px;overflow:auto';
  const t = wrap.appendChild(document.createElement('table'));
  const make = n => Array.from({length:n}, (_,i) => ({idx:i+1,qty:i+1,group:'G'+Math.floor(i/100)}));
  const settings = {mode:'grid', resizeRows:true, showRowNumbers:true, frozenColumns:1,
    rowClass:r => r.qty === 12345 && 'changed-qty',
    columns:[{field:'idx',title:'ID',editable:false},{field:'qty',title:'수량',type:'number'},
      {field:'sum',title:'합계',calculate:r=>r.qty*2}]};
  const api = createGrid(t,make(50000),settings);
  const cell = row => t.querySelector('input[data-row="'+row+'"][data-col="1"]');
  const scroll = y => { wrap.scrollTop=y; wrap.dispatchEvent(new Event('scroll')); };
  const small = () => check(t.tBodies[0].rows.length < 60, '렌더링 행 수 '+t.tBodies[0].rows.length);
  small();
  check(cell(1) && !cell(50000) && wrap.scrollHeight > 1500000, '첫 화면');
  cell(1).focus();
  cell(1).dispatchEvent(new MouseEvent('dblclick',{bubbles:true}));
  cell(1).value='99';
  scroll(32000);
  check(cell(1000) && document.activeElement === cell(1), '편집 포커스 유지');
  cell(1).blur();
  check(api.getRow(1).getData().qty === 99, '스크롤 후 편집');
  api.updateRow(50000,{qty:12345});
  scroll(wrap.scrollHeight);
  small();
  check(cell(50000)?.value === '12345' && !cell(1), '마지막 행과 화면 밖 갱신');
  check(cell(50000).closest('tr').matches('.changed-qty'), '화면 밖 수정 후 클래스 적용');
  const previousTop = wrap.scrollTop;
  api.redraw();
  check(cell(50000) && wrap.scrollTop === previousTop, '가상 스크롤 redraw 위치 유지');
  small();
  check(cell(50000).closest('tr').querySelectorAll('[data-frozen]').length === 2,'행 번호와 고정 열');
  api.replaceData(make(50000));
  check(cell(50000)?.value === '50000', '교체 후 위치 유지');
  check(!cell(50000).closest('tr').matches('.changed-qty'), '교체 후 클래스 해제');
  api.setFilter('idx','>',49995);
  check(api.getRows('active').length === 5 && cell(50000) && !cell(49995),'필터');
  api.clearFilter();
  scroll(0);
  check(cell(1) && !cell(50000),'필터 해제');
  api.setData(make(10));
  check(t.tBodies[0].rows.length === 10 && !t.querySelector('[data-spacer]'), '소량 전환');
  api.setData(make(1000));
  small();
  const transfer = new DataTransfer();
  transfer.setData('text/plain', Array.from({length:150},(_,i)=>String(i+7)).join('\\n'));
  cell(1).focus();
  cell(1).dispatchEvent(new ClipboardEvent('paste',{clipboardData:transfer,bubbles:true}));
  check(api.getRow(150).getData().sum === 312,'화면 밖 계산');
  const copy = new DataTransfer();
  cell(1).dispatchEvent(new ClipboardEvent('copy',{clipboardData:copy,bubbles:true}));
  check(copy.getData('text/plain').split('\\n').length === 150, '화면 밖 복사');
  cell(1).dispatchEvent(new KeyboardEvent('keydown',{key:'z',ctrlKey:true,bubbles:true}));
  check(api.getRow(150).getData().sum === 300,'붙여넣기 취소');
  api.setOptions({...settings,groupBy:['group'],showGrandTotal:true,showGroupSubtotal:true,groupSummary:{2:'sum'}});
  scroll(0);
  check(t.querySelector('[data-group]') && api.getGroups().length===10, '그룹');
  api.collapseAll();
  check(!t.querySelector('tbody input'),'그룹 접기');
  api.expandAll();
  scroll(wrap.scrollHeight);
  check(t.querySelector('[data-total="grand"]')?.lastChild.textContent === '1,001,000','전체 합계');
  check(cell(1000), '그룹 마지막 행');
  cell(1000).focus();
  cell(1000).dispatchEvent(new KeyboardEvent('keydown',{key:'a',ctrlKey:true,bubbles:true}));
  check(api.getRanges()[0].getRows().length===1000,'전체 선택');
  const all = new DataTransfer();
  t.dispatchEvent(new ClipboardEvent('copy',{clipboardData:all,bubbles:true}));
  check(all.getData('text/plain').includes('400\\t400\\t800'), '중간 행 복사');
  check(api.export('xlsx').size>10000, '전체 내보내기');
  small();
  api.setOptions({...settings, virtualScroll:false});
  check(t.tBodies[0].rows.length===1000 && cell(500), '가상 스크롤 끄기');
  const original = grid.getData();
  document.querySelector('[data-volume="10000"]').click();
  const container = table.closest('.table-wrap');
  check(grid.getData().length===10000 && table.tBodies[0].rows.length<80,'데모 1만 행');
  container.scrollTop = container.scrollHeight;
  container.dispatchEvent(new Event('scroll'));
  check(table.querySelector('[data-total="grand"]'), '데모 마지막 합계');
  document.querySelector('[data-volume="0"]').click();
  check(grid.getData()===original && !table.hasAttribute('data-virtual'), '기본 내역 복원');
`);

browserTest('그룹 외부 제어, 초기 상태와 데이터 교체, 중첩 및 필터', `
  const check = (ok, msg) => { if (!ok) throw Error(msg); };
  document.querySelector('#collapse-all').click();
  check(!table.querySelector('[data-group] [aria-expanded="true"]'), '데모 전체 접기');
  document.querySelector('#expand-all').click();
  check(table.querySelector('[data-group] [aria-expanded="true"]'), '데모 전체 펼치기');
  const sample = document.body.appendChild(document.createElement('table'));
  const make = () => [{idx:1,site:'A',trade:1},{idx:2,site:'B',trade:1},{idx:3,site:'A',trade:2}];
  const config = { mode:'grid', columns:[{field:'idx',title:'번호'}],
    groupBy:['site','trade'], groupStartOpen:false };
  const api = createGrid(sample, make(), config);
  const visible = () => sample.querySelectorAll('tbody tr[data-grid-row]:not([hidden])').length;
  const changes = [];
  api.on('groupVisibilityChanged', (group, open) => changes.push([group.path.join('/'),open]));
  check(api.getGroups().length === 5 && visible() === 0, '접힌 하위 그룹 조회');
  check(api.getGroupRows('A').length === 2 && api.getGroup(['B',1]).getRows()[0].getData().idx === 2, '경로별 행 조회');
  check(!api.getGroup('X') && !api.getGroupRows('X').length, '없는 그룹');
  api.expandGroup(['A',1]);
  check(visible() === 1 && api.isGroupExpanded('A') && !api.isGroupExpanded(['B',1]), '상위 자동 펼침');
  api.expandGroup(['A',1]);
  check(changes.length === 2, '상태 변경 이벤트 중복 방지');
  api.toggleGroup(['A',2]);
  check(visible() === 2, '하위 전환');
  api.collapseGroup('A');
  check(visible() === 0, '특정 그룹 접기');
  api.replaceData(make().reverse());
  check(!api.isGroupExpanded('A') && api.isGroupExpanded(['A',2]), '교체 후 상태 유지');
  api.getGroup('A').show();
  check(visible() === 2, '자식 상태 유지');
  api.expandAll();
  check(visible() === 3 && api.getGroups().every(g => g.isVisible()), '전체 펼치기');
  api.blockRedraw();
  api.getGroups().forEach(g => g.hide());
  api.restoreRedraw();
  check(visible() === 0 && api.getGroups().every(g => !g.isVisible()), '그룹별 일괄 접기');
  api.setOptions({...config, groupStartOpen: group => group.key === 'A' || group.key === '1'});
  check(visible() === 1 && !api.isGroupExpanded('B'), '조건별 초기 펼침');
  api.expandAll();
  api.setFilter('idx','!=',1);
  check(api.getGroupRows('A').length === 1 && !api.getGroup(['A',1]), '필터 적용');
  api.clearFilter();
  check(visible() === 3, '필터 해제');
  api.collapseAll();
  api.setData(make());
  check(visible() === 0, 'setData 상태 유지');
  sample.querySelector('[data-group] button').click();
  check(api.isGroupExpanded('A') && changes.at(-1)[0] === 'A', '화면과 API 동기화');
`);

browserTest('사용자 정의 소계와 전체 합계, 조건부 금액과 표시 형식', `
  const check = (ok, msg) => { if (!ok) throw Error(msg); };
  const sample = document.body.appendChild(document.createElement('table'));
  const rows = [
    {idx:1,site:'A',price:1000,qty:2},
    {idx:2,site:'A',price:100,qty:3,tlc:'X',total:null},
    {idx:3,site:'B',price:2000,qty:5}
  ];
  const config = {mode:'grid', groupBy:['site'], showGroupSubtotal:true, showGrandTotal:true,
    columns:['site','qty','price'].map(field => ({field,title:field})),
    groupSummary:{
      0:{calc:(_,data) => data[0].site + ' 소 계'},
      1:'sum',
      2:{calc:(values,data) => data.some(r => r.tlc === 'X' && r.total == null) ? '미등록' :
        data.reduce((sum,r,i) => sum + (r.tlc === 'X' ? r.total : values[i]),0),
        formatter:v => typeof v === 'number' ? v.toLocaleString('ko-KR') + '원' : v}
    },
    grandSummary:{0:{calc:() => '전체'},2:{calc:'sum',formatter:v => (v / 1000) + '천원'}}
  };
  const api = createGrid(sample,rows,config);
  const sub = () => sample.querySelector('[data-total="subtotal"]');
  const grand = () => sample.querySelector('[data-total="grand"]');
  check(sub().textContent === 'A 소 계5미등록', '조건부 문자와 사용자 문구');
  check(grand().textContent === '전체3.1천원', '전체 합계 숫자 전달');
  api.updateRow(2,{total:500});
  check(sub().lastChild.textContent === '1,500원', '금액 갱신');
  api.setFilter('idx','!=',1);
  check(sub().lastChild.textContent === '500원' && grand().lastChild.textContent === '2.1천원', '필터');
  api.hideColumn('qty');
  check(sub().textContent === 'A 소 계500원' && grand().textContent === '전체2.1천원', '숨김 열 매핑');
  api.showColumn('qty');
  api.clearFilter();
  api.setOptions({...config,showRowNumbers:true,grandSummary:undefined});
  check(grand().textContent === 'A 소 계103,500원', '전체 합계 기본값과 행 번호');
`);

browserTest('우클릭 메뉴 교체, 기본 항목 조합, 영역별 권한과 중첩 메뉴', `
  const sample = document.body.appendChild(document.createElement('table'));
  const check = (ok, msg) => { if (!ok) throw Error(msg); };
  const menu = () => document.querySelector('.grid-menu');
  const item = id => menu()?.querySelector('[data-menu-id="' + id + '"]');
  const open = selector => {
    const event = new MouseEvent('contextmenu', {bubbles:true,cancelable:true});
    sample.querySelector(selector).dispatchEvent(event);
    return event.defaultPrevented;
  };
  const config = {mode:'grid', columns:[{field:'qty',title:'수량'}], showRowNumbers:true, groupBy:['site']};
  let last, allowed = true;
  const api = createGrid(sample, [{idx:1,site:'A',qty:3},{idx:2,site:'A',qty:4}], {
    ...config, contextMenu(ctx, defaults) {
      last = ctx;
      if (!allowed) return false;
      return [...defaults.filter(d => d.id === 'copy'), {
        id:'edit', label:c => '수정 ' + c.cell?.value, divider:true, visible:c => !!c.row,
        children:[{label:'숨김',visible:false}, {id:'lock',label:'잠금',disabled:c => !!c.row},
          {id:'sub',label:'하위',children:[{id:'change',label:'변경',action:c => c.row.update({qty:9})}]}]
      }, {id:'empty',label:'빈 메뉴',children:[{label:'숨김',visible:false}]}];
    }
  });
  const target = 'input[data-row="2"]';
  check(open(target) && last.type === 'cell' && last.field === 'qty' && last.row.getData().idx === 2, '셀 정보');
  check(item('copy') && !item('cut') && !item('empty') && item('edit').textContent.includes('4'), '기본 메뉴 조합');
  item('edit').click();
  check(item('lock').disabled && !menu().textContent.includes('숨김'), '조건별 표시 및 비활성');
  item('sub').click();
  item('change').click();
  check(!menu() && api.getData()[1].qty === 9, '대상 행 수정');
  open('tr[data-grid-row="1"] [data-row-number]');
  check(last.type === 'row' && last.row.getData().idx === 1 && !last.cell, '행 번호');
  open('input[data-row="0"]');
  check(last.type === 'header' && last.field === 'qty' && !last.row && !item('edit'), '헤더');
  open('tr[data-group] td');
  check(last.type === 'group' && last.group.getRows().length === 2 && item('copy'), '그룹');
  allowed = false;
  check(open(target) && !menu(), '권한 없음');
  api.setOptions({...config,contextMenu:[{label:'대체',action:c => last = c}]});
  open(target);
  check(menu().textContent === '대체', '배열 전체 교체');
  menu().querySelector('button').click();
  check(last.cell.getValue() === 9, 'action 컨텍스트');
  api.setOptions({...config,contextMenu:false});
  check(!open(target) && !menu(), '비활성화');
  api.setOptions(config);
  check(open(target) && item('cut') && item('paste') && item('deleteRow'), '기본 메뉴 복원');
`);

browserTest('groupHeaderExtra 버튼, 표시용 HTML, 필터와 접기', `
  const sample = document.body.appendChild(document.createElement('table'));
  const check = (ok, msg) => { if (!ok) throw Error(msg); };
  let clicked;
  const config = {mode:'grid', columns:[{field:'idx',title:'번호'}],
    groupBy:['site'], groupEditable:true, groupDelete:true};
  const api = createGrid(sample, [{idx:1,site:'A'},{idx:2,site:'A'},{idx:3,site:'B'},{idx:4,site:'C'}], {
    ...config, groupHeaderExtra(group) {
      if (group.key === 'C') return null;
      if (group.key === 'B') return '<b onclick="bad()">표시</b>';
      const button = document.createElement('button');
      button.textContent = group.name + group.count;
      button.onclick = () => { clicked = group; };
      return button;
    }
  });
  const extra = () => sample.querySelector('[data-group-extra] button');
  check(sample.querySelectorAll('[data-group-extra]').length === 2, '빈 결과 생략');
  check(sample.querySelector('[data-group-extra] b:not([onclick])'), '표시용 HTML');
  check(extra().textContent === 'A2', '이름과 건수');
  extra().click();
  check(clicked.isVisible() && clicked.path.join('/') === 'A' && !sample.querySelector('[data-group-editor]'), '버튼 클릭');
  sample.querySelector('[aria-expanded]').click();
  extra().click();
  check(!clicked.isVisible() && clicked.getRows().length === 2, '접힌 그룹');
  api.setFilter('idx','!=',1);
  extra().click();
  check(extra().textContent === 'A1' && clicked.getRows()[0].getData().idx === 2, '필터 적용');
  api.setOptions(config);
  check(!sample.querySelector('[data-group-extra]'), '옵션 제거');
`);

browserTest('그룹 전체 삭제와 취소, 필터, 중첩 그룹 경로', `
  const check = (ok, msg) => { if (!ok) throw Error(msg); };
  const sample = document.body.appendChild(document.createElement('table'));
  const rows = [
    {site:'A', group:'철근', qty:1}, {site:'B', group:'철근', qty:2},
    {site:'A', group:'철근', qty:3, status:'hidden'}, {site:'A', group:'목재', qty:4}
  ];
  const settings = {
    mode:'grid', groupBy:['site','group'], groupDelete:true, contextMenu:true,
    columns:[{field:'group', title:'품목'}, {field:'qty', title:'수량'}],
    showGrandTotal:true, groupSummary:{1:'sum'}
  };
  const api = createGrid(sample, rows, settings);
  api.setFilter('status', '!=', 'hidden');
  const header = (...path) => Array.from(sample.querySelectorAll('tr[data-group]'))
    .find(tr => tr.dataset.group === JSON.stringify(path));
  header('A','철근').querySelector('[aria-expanded]').click();
  let message;
  window.confirm = text => { message = text; return false; };
  header('A','철근').querySelector('[data-delete-group]').click();
  check(rows.length === 4 && message.includes('전체 2행') && message.includes('숨겨진 1행'), '취소 및 숨은 행 안내');
  api.setOptions({...settings, groupDelete:false, showGroupDeleteButton:true});
  check(!sample.querySelector('[data-delete-group]'), '삭제 불허 시 버튼 숨김');
  header('A','철근').cells[0].dispatchEvent(new MouseEvent('contextmenu', {bubbles:true, cancelable:true}));
  check(!Array.from(document.querySelectorAll('[role=menuitem]')).some(el => el.textContent === '그룹 삭제'), '삭제 메뉴 비활성화');
  api.setOptions({...settings, showGroupDeleteButton:false});
  check(!sample.querySelector('[data-delete-group]'), '버튼만 숨김');
  window.confirm = () => true;
  header('A','철근').cells[0].dispatchEvent(new MouseEvent('contextmenu', {bubbles:true, cancelable:true}));
  const item = Array.from(document.querySelectorAll('[role=menuitem]')).find(el => el.textContent === '그룹 삭제');
  check(item, '그룹 우클릭 메뉴');
  item.click();
  check(rows.map(r => r.qty).join() === '2,4' && !header('A','철근') && header('B','철근'), '지정한 경로만 삭제');
  check(sample.querySelector('[data-total="grand"]').lastChild.textContent === '6', '합계 갱신');
  check(api.deleteGroup(['A','철근']) === 0, '없는 그룹');
  api.addRow({site:'B', group:'목재', qty:5});
  check(api.deleteGroup('B') === 2 && rows.length === 1, '하위 그룹 포함');
  check(api.deleteGroup(['A','목재']) === 1 && !rows.length && !sample.querySelector('[data-group]'), '마지막 그룹');
  api.setData([{site:1, group:'철근', qty:7}]);
  check(api.deleteGroup(1) === 1, '숫자 키');
`);

browserTest('다중 조건과 사용자 함수, 필터 초기화 및 합계 갱신', `
  const check = (ok, msg) => { if (!ok) throw Error(msg); };
  const sample = document.body.appendChild(document.createElement('table'));
  const api = createGrid(sample, [
    {idx:1, qty:100, status:'NORMAL'}, {idx:2, qty:200, status:'DELETE'},
    {idx:3, qty:150, status:'NORMAL'}, {idx:4, qty:null, status:'NORMAL'}
  ], {
    mode:'grid', groupBy:['status'], showGrandTotal:true, groupSummary:{1:'sum'},
    columns:[{field:'idx',title:'번호'}, {field:'qty',title:'수량',type:'number'}]
  });
  const ids = () => api.getRows('active').map(row => row.getData().idx).join();
  api.setFilter([{field:'qty',type:'>',value:100}, {field:'status',type:'!=',value:'DELETE'}]);
  check(ids() === '3' && sample.querySelector('[data-total="grand"]').lastChild.textContent === '150', 'AND와 합계');
  api.updateRow(1,{qty:120});
  check(ids() === '1,3', '수정 후 재평가');
  api.setFilter(row => row.qty === 200 || row.idx === 4);
  check(ids() === '2,4', '함수 조건 교체');
  api.setFilter([{field:'qty',type:'<=',value:150}, row => row.idx !== 1]);
  check(ids() === '3', '함수와 조건 혼합 및 빈 값 제외');
  let failed = false;
  try { api.setFilter(row => { if (row.idx === 2) throw Error('invalid'); return true; }); }
  catch { failed = true; }
  check(failed && ids() === '3' && sample.querySelector('tr[data-grid-row="1"]').hidden, '조건 예외 복구');
  api.clearFilter();
  check(ids() === '1,2,3,4' && api.getData().length === 4, '필터 초기화');
  api.blockRedraw();
  api.setFilter(row => row.qty >= 150);
  api.replaceData([{idx:5,qty:10},{idx:6,qty:200}]);
  api.restoreRedraw();
  check(ids() === '6', '일괄 교체 후 조건 유지');
  api.setFilter([]);
  check(ids() === '5,6', '빈 배열 초기화');
`);

browserTest('객체 Grid 데이터 교체, 행 조회와 변경, 필터 및 집계', `
  const check = (ok, msg) => { if (!ok) throw Error(msg); };
  const wrap = document.body.appendChild(document.createElement('div'));
  wrap.style.cssText = 'width:200px;height:120px;overflow:auto';
  const sample = wrap.appendChild(document.createElement('table'));
  const api = createGrid(sample, [], {
    mode: 'grid', groupBy: ['group'], groupSummary: {2: 'sum'},
    showGrandTotal: true, showGroupSubtotal: true,
    columns: [
      {field:'name', title:'품명', frozen:true},
      {field:'qty', title:'수량', type:'number'},
      {field:'amount', title:'금액', calculate:r => r.qty * 10, type:'number'}
    ]
  });
  const make = idx => ({ idx, name:'항목'+idx, qty:1, group:'A' });
  api.setFilter('row_status', '!=', 'DELETE');
  api.setData([make(0), make(2)]);
  const row = api.getRow(2);
  const added = api.addRow(make(-1), false, 0);
  check(added.getData().idx === -1, '추가된 행 반환');
  let duplicate = false;
  try { api.addRow(make(-1)); } catch { duplicate = true; }
  check(duplicate, '중복 키 방지');
  check(api.getData().map(r => r.idx).join() === '0,-1,2', '삽입 위치');
  row.update({qty:3});
  api.updateRow(-1, {row_status:'DELETE'});
  check(api.getRows().length === 3 && api.getRows('active').length === 2, '삭제 필터');
  check(sample.querySelector('[data-total="subtotal"]').lastChild.textContent === '40', '소계');
  check(row.getData().amount === 30 && row.getData().name === '항목2', '부분 수정');
  sample.querySelector('tbody tr[data-grid-row="1"] input').focus();
  check(api.getRanges()[0].getRows()[0].getData().idx === 0, '선택 행');
  api.blockRedraw();
  api.deleteRow(-1);
  api.addRow(make(1), true, 2);
  row.update({group:'B', qty:5});
  check(api.getRows('active').map(r => r.getData().idx).join() === '0,1,2', '일괄 처리');
  api.restoreRedraw();
  check(!api.getRow(-1) && sample.querySelectorAll('[data-group]').length === 2, '삭제 및 재그룹');
  check(sample.querySelector('[data-total="grand"]').lastChild.textContent === '70', '합계');
  const many = () => Array.from({length:30}, (_, i) => make(i));
  api.setData(many());
  wrap.scrollTop = 150;
  wrap.scrollLeft = 90;
  api.replaceData(many());
  check(wrap.scrollTop === 150 && wrap.scrollLeft === 90, '스크롤 유지');
  api.setData(many());
  check(!wrap.scrollTop && !wrap.scrollLeft, '스크롤 초기화');
  let stale = false;
  try { row.update({qty:8}); } catch { stale = true; }
  check(stale && api.getRow(2).getData().qty === 1, '교체 전 행 참조');
  api.replaceData([]);
  check(!api.getRows().length && !sample.querySelector('tbody input'), '빈 데이터');
  api.addRow(make(1));
  api.deleteRow(1);
  check(!api.getData().length, '마지막 행 삭제');
  const custom = createGrid(document.createElement('table'), [{code:'A', name:'before'}], {
    mode:'grid', index:'code', columns:[{field:'name', title:'품명'}]
  });
  custom.updateRow('A', {name:'after'});
  check(custom.getRow('A').getData().name === 'after', '사용자 지정 키');
`);
