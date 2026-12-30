import { createGrid, defaultShortcuts } from './dist/index.js'
import { icon } from './visuals.js'

const $ = selector => document.querySelector(selector)
const shortcutExample=['shortcuts','edit','단축키 설정','셀을 선택하고 변경한 단축키를 눌러보세요.']
const keyNames={
  clearCells:'내용 지우기',insertRows:'행 삽입',deleteRows:'행 삭제',selectRow:'행 선택',selectColumn:'열 선택',
  selectAll:'전체 선택',copy:'복사',cut:'잘라내기',paste:'붙여넣기',pasteValues:'값만 붙여넣기',
  insertPaste:'삽입하여 붙여넣기',undo:'실행 취소',redo:'다시 실행'
}
let bindings={}
let shortcutsEnabled=true
function displayBindings(){
  $('#keyList').replaceChildren()
  $('#keysOn').checked=shortcutsEnabled
  for(const [name,title] of Object.entries(keyNames)){
    const label=document.createElement('label')
    label.textContent=title
    const input=document.createElement('input')
    input.name=name
    input.spellcheck=false
    input.placeholder='사용 안 함'
    input.value=(bindings[name]??defaultShortcuts[name])||''
    label.append(input)
    $('#keyList').append(label)
  }
  updateBindingInputs()
  $('#keyResult').textContent=''
}
function updateBindingInputs(){
  for(const input of document.querySelectorAll('#keyList input'))input.disabled=!$('#keysOn').checked
}
function applyBindings(next){
  try{
    grid.setShortcuts(next)
    config.shortcuts=next
    shortcutsEnabled=next!==false
    if(shortcutsEnabled)bindings=next
    $('#keyResult').textContent=shortcutsEnabled?'적용했습니다. 아래 표에서 테스트하세요.':'단축키를 껐습니다.'
    return true
  }catch(error){$('#keyResult').textContent=error.message;return false}
}
$('#keysOn').onchange=()=>{
  applyBindings($('#keysOn').checked?bindings:false)
  updateBindingInputs()
}
$('#bindings').onsubmit=e=>{
  e.preventDefault()
  const next={}
  for(const input of document.querySelectorAll('#keyList input')){
    const value=input.value.trim()||false
    if(value!==defaultShortcuts[input.name])next[input.name]=value
  }
  applyBindings($('#keysOn').checked?next:false)
}
$('#keyReset').onclick=()=>{applyBindings({});displayBindings()}
$('#keyList').onchange=()=>$('#bindings').requestSubmit()
$('#keyList').onkeydown=event=>{
  if(event.isComposing||!(event.ctrlKey||event.altKey||event.metaKey))return
  const key=/^Key[A-Z]$/.test(event.code)?event.code.slice(3):event.key===' '?'Space':event.key
  if(!/^(?:[a-z0-9=,./;\-]|Space|Delete|Backspace|Insert|Home|End|PageUp|PageDown|F(?:[1-9]|1[0-2]))$/i.test(key))return
  event.preventDefault()
  const parts=[]
  if(event.ctrlKey)parts.push('Ctrl')
  if(event.altKey)parts.push('Alt')
  if(event.shiftKey)parts.push('Shift')
  if(event.metaKey)parts.push('Meta')
  event.target.value=[...parts,key].join('+')
  $('#bindings').requestSubmit()
}
const gridExamples = [
  ['basic','grid','기본 그리드','헤더의 필터 아이콘을 눌러 특정 값만 확인하세요.'],
  ['edit','edit','셀 편집','품명이나 숫자 셀을 더블클릭하세요. 금액은 자동 계산됩니다.'],
  ['group','layers','그룹 및 집계','분류별 소계와 전체 합계를 확인하세요.'],
  ['freeze','pin','고정 열','가로로 스크롤해도 왼쪽 두 열이 고정됩니다.'],
  ['format','chart','셀 포매터','체크를 해제해 원래 값과 비교하세요.'],
  ['virtual','db','대용량 데이터','스크롤 위치에 맞춰 화면에 필요한 행만 그립니다.']
]
const sheetExamples = [
  ['basic','grid','기본 시트','셀을 더블클릭해 편집하거나 우클릭으로 메뉴를 열어보세요.'],
  ['merge','layers','셀 병합','셀을 드래그한 뒤 병합하세요. 첫 제목은 이미 병합되어 있습니다.'],
  ['structure','edit','행과 열 추가','우클릭으로 원하는 위치에 행과 열을 삽입하거나 삭제하세요.'],
  ['freeze','pin','고정 열','가로로 스크롤해도 왼쪽 두 열은 유지됩니다.'],
  ['virtual','db','대용량 데이터','가상 스크롤로 본문을 편집할 수 있습니다. 본문 병합은 꺼져 있습니다.']
]
const eventExamples = [
  ['click','grid','셀 클릭','셀을 클릭하거나 더블클릭하세요.',['cellClick','cellDblClick','rowClick']],
  ['editEvent','edit','편집과 변경','더블클릭 후 Enter로 저장하거나 Esc로 취소하세요.',['cellEditing','cellEdited','cellEditCancelled','rowUpdated','dataChanged']],
  ['range','expand','범위 선택','셀 여러 개를 드래그하세요.',['selectionChanged']],
  ['clipboard','copy','복사와 붙여넣기','Ctrl+V로 덮어쓰거나 우클릭 → 삽입하여 붙여넣기로 새 행을 만드세요.',['clipboardCopied','clipboardPasted']],
  ['resize','pin','열 너비 변경','열 제목 오른쪽 경계를 드래그하세요.',['columnResized']]
]
const constructionRows = [
  ['흑강관 배관','기계설비',23500,186,'지하 기계실','50A','m'],
  ['보온재 설치','기계설비',8200,162,'지하 기계실','25T','m'],
  ['게이트 밸브','기계설비',96500,12,'펌프실','50A','개'],
  ['급수 부스터 펌프','기계설비',3650000,2,'펌프실','7.5kW','대'],
  ['레미콘 타설','철근콘크리트',101000,320,'기초','25-24-150','㎥'],
  ['이형철근 가공 조립','철근콘크리트',845000,42,'지하 1층','HD13','t'],
  ['합판 거푸집 설치','철근콘크리트',38000,530,'지하 1층','12T','㎡'],
  ['케이블 트레이','전기',42500,98,'전기실','300×100','m'],
  ['LED 조명기구','전기',61000,84,'2층 복도','40W','개'],
  ['전선관 배관','전기',6400,430,'2층 복도','22C','m'],
  ['석고보드 취부','수장',15800,240,'3층 사무실','9.5T','㎡'],
  ['흡음 천장재','수장',28500,126,'3층 회의실','600×600','㎡']
]
// 예시 단가를 재료비, 노무비, 경비로 나눕니다.
const costs = [[7800,1700],[2700,500],[10500,1500],[430000,120000],[12000,8000],[230000,40000],[17200,2600],[12000,3000],[13500,2500],[2200,600],[5800,1000],[8200,2100]]
constructionRows.forEach((row,i)=>row.push(...costs[i]))
const products = [
  ['무선 기계식 키보드','주변기기',129000,148,'서울'],
  ['27인치 QHD 모니터','디스플레이',349000,18,'부산'],
  ['USB-C 멀티 허브','액세서리',59000,76,'인천'],
  ['블루투스 헤드폰','오디오',189000,0,'서울'],
  ['인체공학 마우스','주변기기',79000,93,'대전'],
  ['알루미늄 노트북 거치대','액세서리',49000,21,'인천'],
  ['스튜디오 스피커','오디오',215000,87,'부산'],
  ['32인치 UHD 모니터','디스플레이',498000,63,'서울'],
  ['무선 이어폰','오디오',99000,134,'대전'],
  ['HD 웹캠','주변기기',69000,52,'부산'],
  ['태블릿 파우치','액세서리',28000,0,'서울'],
  ['휴대용 모니터','디스플레이',235000,10,'대전']
]
function dataset(size) {
  return Array.from({length:size},(_,i)=>{
    const [name,category,price,stock,city,spec,unit,labor,expense] = catalog[i%catalog.length]
    const item={idx:i+1,name:name+(i>=catalog.length?' '+(1+Math.floor(i/catalog.length)):''),category,price,stock,city,spec,unit}
    if(unit)Object.assign(item,{code:'BOQ-'+String(i+1).padStart(3,'0'),material:price-labor-expense,labor,expense})
    return item
  })
}
function badge(cell) {
  const stock = cell.getRow().getData().stock
  const tag = document.createElement('span')
  tag.className = 'badge '+(stock===0?'out':stock<30?'low':'ok')
  tag.textContent = stock===0?'품절':stock<30?'재고 부족':'판매 중'
  return tag
}
function spark(cell) {
  const id = cell.getRow().getData().idx
  const color = id%2 ? '#107c41' : '#10a884'
  const points = Array.from({length:16},(_,i)=>{
    const y=18-i*.7+Math.sin(i*1.7+id)*3+Math.cos(id*3+i*.9)*3
    return i*6+','+y.toFixed(1)
  }).join(' ')
  const svg = document.createElementNS('http://www.w3.org/2000/svg','svg')
  svg.setAttribute('class','spark')
  svg.setAttribute('viewBox','0 0 90 28')
  svg.setAttribute('width','90')
  svg.setAttribute('height','28')
  svg.setAttribute('aria-label','판매 추이 예시')
  svg.innerHTML='<polygon fill="'+color+'" opacity=".08" points="0,28 '+points+' 90,28"/><polyline fill="none" stroke="'+color+'" stroke-width="2" points="'+points+'"/>'
  return svg
}
const money = value => Number(value).toLocaleString('ko-KR')+'원'
const stockValue = row => row.price*row.stock
const label = value => value===0?'품절':value<30?'재고 부족':'판매 중'
const costGroups = ['재료비','노무비','경비','합계'].map((title,i)=>({title,start:5+i*2,titles:['단가','합계']}))
const estimateTitles = ['내역 코드','품목','규격','단위','수량',...costGroups.flatMap(g=>g.titles.map(t=>g.title+t)),'시공 부위']
const estimateWidths = [103,162,105,65,68,94,108,90,104,85,100,96,112,112]
function estimateHeader(){
  const titles=[estimateTitles.slice(),estimateTitles.map(()=>'')]
  const merges=[]
  for(let col=0;col<estimateTitles.length;){
    const group=costGroups.find(g=>g.start===col)
    if(group){
      titles[0].splice(col,2,group.title,'')
      titles[1].splice(col,2,...group.titles)
    }
    merges.push({row:0,col,rowspan:group?1:2,colspan:group?2:1})
    col+=group?2:1
  }
  return {titles,merges}
}
function sheetData(n,merge) {
  if(catalog[0].length===9){
    const number=new Intl.NumberFormat('ko-KR')
    const rows=dataset(n).map(r=>[
      r.code,r.name,r.spec,r.unit,r.stock,r.material,r.material*r.stock,
      r.labor,r.labor*r.stock,r.expense,r.expense*r.stock,r.price,r.price*r.stock,r.city
    ].map((value,col)=>col>=5&&col<=12?number.format(value):String(value)))
    rows.unshift(...estimateHeader().titles)
    return rows
  }
  const titles=['번호','상품명','카테고리','판매가','재고 수량','물류센터']
  const rows=dataset(n).map(r=>[r.idx,r.name,r.category,r.price,r.stock,r.city].map(String))
  rows.unshift(titles)
  if(merge)rows.unshift(['재고 관리표',...titles.slice(1).map(()=>'')])
  return rows
}
function estimateColumns(editing,formatted){
  const fields=['code','name','spec','unit','stock','material','materialAmount','labor','laborAmount','expense','expenseAmount','price','total','city']
  const calculations={
    materialAmount:r=>Math.round(r.material*r.stock),
    laborAmount:r=>Math.round(r.labor*r.stock),
    expenseAmount:r=>Math.round(r.expense*r.stock),
    price:r=>r.material+r.labor+r.expense,
    total:r=>r.materialAmount+r.laborAmount+r.expenseAmount
  }
  return fields.map((field,i)=>({
    field,title:estimateTitles[i],width:estimateWidths[i],
    editable:editing&&i!==0&&!calculations[field],
    ...(i===1?{flex:1}:{}),
    ...(i>=4&&i<=12?{type:'number',align:'right'}:{align:i===1?'left':'center'}),
    ...(i>=5&&i<=12&&formatted?{formatter:cell=>Number(cell.value).toLocaleString('ko-KR')}:{}),
    ...(calculations[field]?{calculate:calculations[field]}:{})
  }))
}
let spread=false, construction=true, catalog=constructionRows, examples=gridExamples
const currentExample=()=>[...examples,...eventExamples].find(e=>e[0]===mode)
let grid, mode='basic', size=10000, data, config, activeCategory='', query='', timer
const table = $('#sheet table')
function options() {
  const editing = ['edit','editEvent','clipboard','shortcuts'].includes(mode), grouped=mode==='group', fixed=mode==='freeze'
  if(spread) return {
    mode:'spreadsheet',headerRows:construction||mode==='merge'?2:1,headerEditable:true,
    showColumnLetters:true,showRowNumbers:true,headerFilter:mode!=='merge',
    addRows:mode!=='virtual',addColumns:mode!=='virtual',resizeColumns:true,resizeRows:true,
    defaultRowHeight:Number($('#height').value),virtualScroll:mode==='virtual',
    columnWidths:construction?estimateWidths.slice():fixed?[75,210,220,220,220,220]:[70,220,150,140,130,150],
    frozenColumns:fixed?2:0,
    ...(construction?{merges:estimateHeader().merges,
      columnAlignments:['center','left','center','center',...Array(9).fill('right'),'center']}
      :mode==='merge'?{merges:[{row:0,col:0,rowspan:1,colspan:6}]}:{})
  }
  const formatted=mode!=='format'||$('#badges').checked
  const columns=construction?estimateColumns(editing,formatted):[
    {field:'idx',title:'No.',width:68,align:'center',editable:false},
    {field:'name',title:'상품명',width:205,flex:2,editable:editing},
    {field:'category',title:'카테고리',width:130,flex:1,align:'center',editable:false},
    {field:'price',title:'판매가',type:'number',width:130,flex:1,formatter:cell=>money(cell.value),editable:editing},
    {field:'stock',title:'재고 수량',type:'number',width:115,flex:1,editable:editing},
    {field:'city',title:'물류센터',width:110,align:'center',editable:false},
    {field:'sales',title:'판매 추이',width:142,align:'center',formatter:spark,editable:false},
    {field:'state',title:'상태',width:125,align:'center',calculate:row=>label(row.stock),formatter:badge,editable:false}
  ]
  if(!construction){
    if(grouped||editing)columns[6]={field:'total',title:'재고 금액',width:145,type:'number',calculate:stockValue,formatter:cell=>money(cell.value)}
    if(fixed)for(const col of columns.slice(2))col.width=245
    if(!formatted){
      delete columns[3].formatter
      delete columns[7].formatter
      columns.splice(6,1)
    }
  }
  return {mode:'grid',layout:'flex',columns,...(construction?{headerGroups:costGroups}:{}),defaultRowHeight:Number($('#height').value),
    rowEditable:editing,addRows:true,resizeColumns:true,headerFilter:true,
    frozenColumns:fixed?2:0,virtualScroll:mode==='virtual',
    ...(grouped?{groupBy:['category'],showGroupSubtotal:true,showGrandTotal:true,
      groupSummary:construction?{6:'sum',8:'sum',10:'sum',12:'sum'}:{4:'sum',6:{calc:'sum',formatter:money}}}:{})}
}
function notice(text) {
  clearTimeout(timer)
  $('#toast').textContent=text
  $('#toast').hidden=false
  timer=setTimeout(()=>$('#toast').hidden=true,2000)
}
async function copy(text){
  try{await navigator.clipboard.writeText(text);notice('클립보드에 복사했습니다.')}
  catch{window.prompt('아래 내용을 복사하세요.',text)}
}
function count(n) { $('#count').textContent='총 '+n.toLocaleString('ko-KR')+'행 · '+(spread?data[0].length:config.columns.length)+'열' }
function logEvent(name,args){
  const value=args.at(-1)
  let info=''
  if(name==='selectionChanged')info=value?JSON.stringify(value):'선택 해제'
  else if(name==='dataChanged')info=value.length+'행'
  else if(name.startsWith('clipboard'))info=args[0].length+'자'
  else if(name==='columnResized')info=(value.index+1)+'열 · '+value.width+'px'
  else if(value.position)info=(value.position.row+1)+'행 '+(value.position.col+1)+'열 · '+value.value
  else info=(value.index+1)+'행'
  const line=document.createElement('li')
  line.textContent=name+'    '+info
  const list=$('#log ol')
  list.prepend(line)
  if(list.children.length>6)list.lastChild.remove()
}
function filter(){
  const matches=r=>(!activeCategory||r.category===activeCategory)&&r.name.toLowerCase().includes(query.toLowerCase())
  grid.setFilter(matches)
  count(grid.getRows('active').length)
}
function render(fresh=true) {
  grid?.destroy()
  $('#sheet').scrollTo(0,0)
  const n=mode==='virtual'?size:catalog.length
  if(fresh)data=spread?sheetData(n,mode==='merge'):dataset(n)
  $('#sheet').classList.toggle('spread',spread)
  table.setAttribute('aria-label',$('#dataset').selectedOptions[0].text+' '+currentExample()[2])
  config=options()
  config.shortcuts=shortcutsEnabled?bindings:false
  const start=performance.now()
  grid=createGrid(table,data,config)
  const elapsed=Math.round(performance.now()-start)
  count(spread?data.length-config.headerRows:n)
  if(activeCategory||query)filter()
  if(mode==='virtual')$('#count').textContent+=' · 초기화 '+elapsed+'ms'
  grid.on('cellEdited',()=>notice('편집한 값을 반영했습니다.'))
  const [, ,title,hint,events]=currentExample()
  $('#hint').textContent=hint
  $('#exampleTitle').textContent=title
  $('#log').hidden=!events
  $('#log ol').replaceChildren()
  for(const name of events??[])grid.on(name,(...args)=>logEvent(name,args))
  grid.on('dataChanged',rows=>{
    if(spread)count(rows.length-config.headerRows)
    else count(query||activeCategory?grid.getRows('active').length:rows.length)
  })
  if(!$('#code').hidden)showCode()
}
function selectMode(id){
  mode=id
  query=activeCategory=''
  const tools=$('#specific')
  tools.replaceChildren()
  function button(text,action){
    const btn=document.createElement('button')
    btn.textContent=text
    btn.onclick=action
    tools.append(btn)
    return btn
  }
  $('#bindings').hidden=mode!=='shortcuts'
  if(mode==='shortcuts'){
    displayBindings()
    tools.textContent='그리드와 스프레드의 모든 데모 예제에 적용됩니다.'
  }else if(currentExample()[4]){
    button('기록 지우기',()=>$('#log ol').replaceChildren())
  }else if(mode==='merge'){
    for(const [label,method] of [['셀 병합','merge'],['병합 해제','unmerge']]){
      const btn=button(label,()=>{try{grid[method]()}catch(e){notice(e.message)}})
      btn.onmousedown=e=>e.preventDefault()
    }
  }else if(mode==='structure'){
    button('행 추가',()=>grid.addRow())
    button('열 추가',()=>grid.addColumn())
  }else if(mode==='group'){
    button('모두 펼치기',()=>grid.expandAll())
    button('모두 접기',()=>grid.collapseAll())
  }else if(mode==='virtual'){
    for(const n of [10000,50000,100000]){
      const btn=button((n/10000)+'만 행',()=>{size=n;selectMode(mode)})
      btn.setAttribute('aria-pressed',String(n===size))
    }
  }else if(mode==='format'){
    tools.innerHTML='<label><input type="checkbox" id="badges" checked> 사용자 정의 포매터 적용</label>'
    $('#badges').onchange=()=>render(false)
  }else if(mode==='freeze'){
    button('왼쪽 끝',()=>$('#sheet').scrollLeft=0)
    button('오른쪽 끝',()=>$('#sheet').scrollLeft=$('#sheet').scrollWidth)
  }else if(mode==='edit'){
    button('첫 셀 편집',()=>{const input=table.querySelector('tbody tr:not([hidden]) input[data-col="1"]');input?.dispatchEvent(new MouseEvent('dblclick',{bubbles:true}))})
    button('변경 취소',()=>render())
  }else if(spread){
    button('행 추가',()=>grid.addRow())
    button('열 추가',()=>grid.addColumn())
  }else{
    tools.innerHTML='<label class="search">'+icon('search')+'<input type="search" placeholder="상품명 검색" aria-label="상품명 검색"></label><select aria-label="카테고리"><option value="">전체 카테고리</option></select>'
    if(construction){
      tools.querySelector('input').placeholder='품명 검색'
      tools.querySelector('input').setAttribute('aria-label','품명 검색')
      tools.querySelector('select').setAttribute('aria-label','공종')
      tools.querySelector('option').textContent='전체 공종'
    }
    const categories=new Set(catalog.map(r=>r[1]))
    for(const name of categories)tools.querySelector('select').add(new Option(name,name))
    tools.querySelector('input').oninput=e=>{query=e.target.value.trim();filter()}
    tools.querySelector('select').onchange=e=>{activeCategory=e.target.value;filter()}
  }
  for(const btn of document.querySelectorAll('aside button'))btn.setAttribute('aria-pressed',String(btn.dataset.id===mode))
  render()
}
function serialize(v,depth=0){
  if(typeof v==='function')return v.toString()
  if(!v||typeof v!=='object')return JSON.stringify(v)
  const array=Array.isArray(v), pad='  '.repeat(depth)
  const lines=Object.entries(v).map(([k,x])=>pad+'  '+(array?'':JSON.stringify(k)+': ')+serialize(x,depth+1))
  return (array?'[':'{')+'\n'+lines.join(',\n')+'\n'+pad+(array?']':'}')
}
const imports="import { createGrid } from 'litegrid-core'\nimport 'litegrid-core/style.css'\n"
function showCode(){
  const helpers=[badge,spark].filter(fn=>config.columns?.some(c=>c.formatter===fn))
  const css=[...document.styleSheets].find(s=>s.href?.endsWith('/site.css'))
  const styles=css?[...css.cssRules].filter(r=>/^\.(badge|ok|low|out)/.test(r.selectorText)).map(r=>r.cssText).join('\n'):''
  $('#code pre').textContent=imports+'\n// HTML: <table class="litegrid"></table>\n'+
    'const catalog = [\n'+catalog.map(row=>'  '+JSON.stringify(row)).join(',\n')+'\n]\n'+dataset.toString()+'\nconst money = '+money+'\nconst label = '+label+'\n'+helpers.join('\n')+
    (spread?'\nconst costGroups = '+JSON.stringify(costGroups)+'\nconst estimateTitles = '+JSON.stringify(estimateTitles)+'\n'+estimateHeader.toString()+'\n'+sheetData.toString():'')+
    '\nconst grid = createGrid(document.querySelector("table.litegrid"), '+
    (spread?'sheetData('+(mode==='virtual'?size:catalog.length)+', '+(mode==='merge')+')':'dataset('+data.length+')')+', '+serialize(config)+')'+
    (currentExample()[4]??[]).map(name=>"\ngrid.on('"+name+"', (...args) => console.log('"+name+"', ...args))").join('')+
    (helpers.includes(badge)?'\n\n/* CSS\n'+styles+'\n*/':'')
}
function switchView(code) {
  $('#preview').setAttribute('aria-pressed',String(!code))
  $('#source').setAttribute('aria-pressed',String(code))
  $('#code').hidden=!code
  $('#panel').hidden=code
  if(code)showCode()
  else grid.redraw()
}
function setProduct(isSpread){
  spread=isSpread
  examples=[...(spread?sheetExamples:gridExamples),shortcutExample]
  $('#gridMode').setAttribute('aria-pressed',String(!spread))
  $('#sheetMode').setAttribute('aria-pressed',String(spread))
  $('#tabs').replaceChildren()
  $('#events').replaceChildren()
  for(const [id,name,title,,events] of [...examples,...eventExamples]){
    const btn=document.createElement('button')
    btn.innerHTML=icon(name)+title
    if(events)btn.title=events.join(', ')
    btn.dataset.id=id
    btn.onclick=()=>selectMode(id)
    $(events?'#events':'#tabs').append(btn)
  }
  selectMode('basic')
}
$('#sheetMode').onclick=()=>setProduct(true)
$('#gridMode').onclick=()=>setProduct(false)
$('#dataset').onchange=e=>{
  construction=e.target.value==='construction'
  catalog=construction?constructionRows:products
  selectMode(mode)
}
$('#start').textContent='// npm install litegrid-core\n'+imports+'\n// HTML: <table class="litegrid"></table>\ncreateGrid(document.querySelector("table.litegrid"), [\n  { idx: 1, name: "키보드", qty: 12 }\n], {\n  mode: "grid",\n  columns: [\n    { field: "name", title: "상품명" },\n    { field: "qty", title: "수량", type: "number" }\n  ]\n})'
$('#preview').onclick=()=>switchView(false)
$('#source').onclick=()=>switchView(true)
$('#copyJS').onclick=()=>copy($('#code pre').textContent)
$('#copyStart').onclick=()=>copy($('#start').textContent)
$('#install').onclick=()=>copy('npm i litegrid-core')
$('#reset').onclick=()=>selectMode(mode)
$('#excel').onclick=()=>grid.download('xlsx','LiteGrid-'+mode)
function theme(open){
  $('#editor').hidden=!open
  $('#theme').setAttribute('aria-expanded',String(open))
}
$('#theme').onclick=()=>theme($('#editor').hidden)
document.addEventListener('pointerdown',e=>{if(!e.target.closest('#theme,#editor'))theme(false)})
function colors(){
  const el=$('#sheet')
  const bg=$('#headColor').value
  const rgb=[1,3,5].map(i=>parseInt(bg.slice(i,i+2),16))
  el.style.setProperty('--lg-header-bg',bg)
  el.style.setProperty('--lg-header-color',rgb[0]*.299+rgb[1]*.587+rgb[2]*.114<145?'#fff':'#25352e')
  el.style.setProperty('--lg-selection-color',$('#accent').value)
  el.style.setProperty('--lg-selection-bg',$('#accent').value+'25')
}
$('#headColor').oninput=$('#accent').oninput=colors
$('#height').onchange=()=>render(false)
$('#themeReset').onclick=()=>{
  $('#headColor').value='#e9edeb'
  $('#accent').value='#107c41'
  $('#height').value=32
  colors()
  render(false)
}
$('#copyCSS').onclick=()=>{colors();copy('.litegrid {\n  '+$('#sheet').style.cssText.split('; ').join(';\n  ')+'\n}\n/* defaultRowHeight: '+$('#height').value+' */')}
function expand(){
  const full=$('#panel').classList.toggle('full')
  $('#expand').title=full?'확대 종료':'확대 보기'
  grid.redraw()
}
$('#expand').onclick=expand
document.addEventListener('keydown',e=>{
  if(e.key==='Escape'){
    if(!$('#editor').hidden)theme(false)
    else if($('#panel').classList.contains('full'))expand()
  }
})
function openDemo(){
  const hash=location.hash
  setProduct(hash==='#spread'||hash==='#spread-100k')
  if(hash==='#spread-100k'){
    size=100000
    selectMode('virtual')
  }
  if(hash==='#shortcuts')selectMode('shortcuts')
  if(spread||hash==='#shortcuts')$('#demo').scrollIntoView({behavior:'instant'})
}
window.addEventListener('hashchange',()=>{
  if(['#spread','#spread-100k','#grid','#shortcuts'].includes(location.hash))openDemo()
})
openDemo()
