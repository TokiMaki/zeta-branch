// @vitest-environment jsdom
import {act} from 'react';
import {createRoot,type Root} from 'react-dom/client';
import {afterEach,beforeEach,expect,it,vi} from 'vitest';
import {CheckpointSearch} from '../src/ui/product/CheckpointSearch';
import {App} from '../src/ui/diagnostics/App';
import * as panel from '../src/application/panel';
import {emptyCounts,type Dashboard} from '../src/application/observation';
import {KEY,apply,parseBook,type Book} from '../src/product/model';
import {evidence} from '../src/product/identity';
import type {Snapshot} from '../src/domain/message/model';

vi.mock('../src/application/panel',async(importOriginal)=>{
  const actual=await importOriginal<typeof import('../src/application/panel')>();
  return {...actual, titleProbe:vi.fn(), savedTravel:vi.fn(), jumpScene:vi.fn(),queryDashboard:vi.fn(),setObservation:vi.fn(),resetBranch:vi.fn(),clearReview:vi.fn(),listSnapshots:vi.fn(),clearSnapshots:vi.fn(),deleteSnapshot:vi.fn()};
});
const hash=(n:number)=>n.toString(16).padStart(64,'0');
const cap=(n:number)=>({screen:'chat' as const,rows:[{index:1,idHash:hash(1),textHash:hash(n),textLength:4,slideCount:0,activeSlide:false,normalized:true,special:false}],
  rooms:[],collectedAt:123,visible:true,contextHash:null,warnings:[]});
const snap=(i:number):Snapshot=>({id:'s'+i,name:'로컬 이름 '+i,createdAt:i,capture:cap(i)});
const dashboard=(i=2):Dashboard=>({tabId:i,screen:'chat',frames:[],selectedFrameId:7,capture:cap(1),observing:true,stats:{...emptyCounts(),unique:1},events:[],warnings:[]});
const events=<T,>(defaultValue:T)=>{const fns=new Set<(value:T)=>void>();return {
  addListener:(f:(value:T)=>void)=>fns.add(f),removeListener:(f:(value:T)=>void)=>fns.delete(f),
  emit:(v:T=defaultValue)=>fns.forEach(f=>f(v))};};
let activations:ReturnType<typeof events<{tabId:number;windowId:number}>>,focusEvents:ReturnType<typeof events<number>>,host:HTMLDivElement,root:Root;
let view:Dashboard,items:Snapshot[];
const query=vi.mocked(panel.queryDashboard);
async function mount(){await act(async()=>root.render(<App/>));}
const button=(s:string)=>{const b=[...host.querySelectorAll('button')].find(x=>x.textContent===s);if(!b)throw Error('버튼 없음: '+s);return b;};
const click=async(s:string)=>{await act(async()=>button(s).click());};
beforeEach(()=>{
  vi.useFakeTimers();vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT',true);
  activations=events({tabId:2,windowId:1});focusEvents=events(1);vi.stubGlobal('chrome',{windows:{getCurrent:async()=>({id:1,focused:true}),WINDOW_ID_NONE:-1,onFocusChanged:focusEvents},tabs:{query:async()=>[{id:2,windowId:1}],onRemoved:events(2),onActivated:activations,onUpdated:events(undefined)},storage:{onChanged:events(undefined)}});
  view=dashboard();items=[snap(1),snap(2)];
  vi.resetAllMocks();query.mockImplementation(async()=>({...view}));
  vi.mocked(panel.setObservation).mockImplementation(async enabled=>{view={...view,observing:enabled};});
  vi.mocked(panel.listSnapshots).mockImplementation(async()=>[...items]);
  vi.mocked(panel.deleteSnapshot).mockImplementation(async id=>{items=items.filter(x=>x.id!==id);});
  vi.mocked(panel.clearSnapshots).mockImplementation(async()=>{items=[];});
  host=document.createElement('div');document.body.append(host);root=createRoot(host);
});
afterEach(async()=>{await act(async()=>root.unmount());host.remove();vi.useRealTimers();vi.unstubAllGlobals();});
it('관찰 중에만 8초 이내로 갱신하며 중지 뒤에는 반복 조회하지 않는다',async()=>{
  await mount();expect(query).toHaveBeenCalledTimes(1);
  await act(async()=>{await vi.advanceTimersByTimeAsync(1900);});expect(query).toHaveBeenCalledTimes(2);
  await click('관찰 중지');expect(panel.setObservation).toHaveBeenCalledWith(false,2);
  const reads=query.mock.calls.length;await act(async()=>{await vi.advanceTimersByTimeAsync(9000);});expect(query).toHaveBeenCalledTimes(reads);
  await click('수동 새로고침');expect(query).toHaveBeenCalledTimes(reads+1);
});
it('탭 전환 즉시 이전 화면을 지우고 늦은 응답을 버린 뒤 한 번에 하나씩 새 탭을 읽는다',async()=>{
  await mount();let release!:(v:Dashboard)=>void;
  query.mockImplementationOnce(()=>new Promise<Dashboard>(done=>{release=done;}));
  await click('수동 새로고침');view={...dashboard(9),selectedFrameId:8};
  await act(async()=>activations.emit());expect(host.textContent).not.toContain('2 / 7');expect(query).toHaveBeenCalledTimes(2);
  await act(async()=>{release(dashboard(2));});expect(query).toHaveBeenCalledTimes(3);
  expect(host.textContent).toContain('9 / 8');expect(host.textContent).not.toContain('2 / 7');
  query.mockRejectedValueOnce(Error('SYNTHETIC TEST ONLY'));
  await click('수동 새로고침');expect(host.textContent).not.toContain('9 / 8');expect(host.textContent).toContain('진단 정보를 읽지 못했습니다');
});
it('삭제는 확인을 요구하며 비교는 실제 스냅샷 관찰 결과를 사용한다',async()=>{
  await mount();expect(host.querySelectorAll('[role=tab]')).toHaveLength(4);
  await click('비교');const selects=[...host.querySelectorAll('select')];
  for(const [i,el] of selects.entries())await act(async()=>{el.value='s'+(i+1);el.dispatchEvent(new Event('change',{bubbles:true}));});
  await click('비교 실행');expect(host.textContent).toContain('최초 내용 불일치');expect(host.textContent).toContain('A 1 · B 1');
  await click('스냅샷');await click('개별 삭제');expect(panel.deleteSnapshot).not.toHaveBeenCalled();
  await click('취소');await click('전체 삭제');expect(panel.clearSnapshots).not.toHaveBeenCalled();await click('삭제 확인');
  expect(panel.clearSnapshots).toHaveBeenCalledTimes(1);expect(host.textContent).toContain('저장된 스냅샷이 없습니다');
});

it('패널을 닫으면 갱신하지 않고 다시 열면 현재 상태를 새로 확인한다',async()=>{
  await mount();await act(async()=>root.unmount());const reads=query.mock.calls.length;
  await act(async()=>{await vi.advanceTimersByTimeAsync(9000);activations.emit();});
  expect(query).toHaveBeenCalledTimes(reads);
  view={...dashboard(8),observing:false};root=createRoot(host);await mount();
  expect(host.textContent).toContain('8 / 7');expect(button('관찰 시작')).toBeDefined();
  await act(async()=>{await vi.advanceTimersByTimeAsync(9000);});expect(query).toHaveBeenCalledTimes(reads+1);
});

it('수동 버튼만 강제 요청을 보내며 내용 확인·ID 미확인 상태와 새 시각을 표시한다',async()=>{
  view=dashboard();view.capture!.rows[0]={...view.capture!.rows[0],idHash:null,normalized:false};
  query.mockImplementation(async(force)=>({...view,manualCollectedAt:force?999:null}));
  await mount();expect(query.mock.calls.at(-1)?.[0]).toBe(false);
  expect(host.textContent).toContain('내용 확인됨 · ID 형식 미확인');
  await click('수동 새로고침');expect(query).toHaveBeenLastCalledWith(true,2);expect(host.textContent).toContain('수동 재수집 완료');
  query.mockResolvedValueOnce({...view,manualCollectedAt:null,capture:null});
  await click('수동 새로고침');expect(host.textContent).toContain('수동 재수집 실패');expect(host.textContent).not.toContain('수동 재수집 완료');
});

it('분기 관찰은 기존 관찰 탭에 표시되며 임시 기록만 별도로 초기화한다',async()=>{
  view={...dashboard(),branch:{active:true,phase:'command-observed',events:[],attempt:{alias:1,at:123,sourceStatus:'fresh',
    sourceScreen:'chat',commandScope:'top',anchorIndex:null,link:'none',sourceRange:[0,10],sourceCollectedAt:100,sourceIdCount:10,
    comparison:null,screenChanged:false,blockedByNavigation:false}}};
  vi.mocked(panel.resetBranch).mockImplementation(async()=>{view={...view,branch:{active:true,phase:'idle',events:[],attempt:null}};});
  await mount();expect(host.textContent).toContain('분기 명령 후보 관찰');expect(host.textContent).toContain('최근 클릭 행과 자동 연결하지 않습니다');
  await click('임시 분기 기록 초기화');expect(panel.resetBranch).toHaveBeenCalledWith(2);
  expect(host.textContent).not.toContain('분기 명령 후보 관찰');expect(panel.setObservation).not.toHaveBeenCalled();
  expect(panel.clearSnapshots).not.toHaveBeenCalled();
});


it('우클릭 임시 후보와 명령의 간접 후보를 직접 기준 메시지와 구분해 표시한다',async()=>{
  view={...dashboard(),branch:{active:true,phase:'row-observed',recentRightClick:{rowIndex:6,at:1500},attempt:null,events:[
    {order:1,at:1500,kind:'contextmenu',scope:'chat',screen:'chat',tag:'span',role:'none',command:false,inRow:true,rowIndex:6,idObserved:true,
      capturedIdHash:hash(6),textObserved:true,special:false,activeSlide:true,link:'captured-id'}]}};
  await mount();expect(host.textContent).toContain('contextmenu');expect(host.textContent).toContain('우클릭 기준점 후보6');
  view.branch={...view.branch!,recentRightClick:null,phase:'command-observed',attempt:{alias:1,at:1520,sourceStatus:'fresh',sourceScreen:'chat',
    commandScope:'chat',anchorIndex:null,link:'none',indirectRowIndex:6,sourceRange:[0,7],sourceCollectedAt:1200,sourceIdCount:8,
    comparison:null,screenChanged:false,blockedByNavigation:false}};
  await act(async()=>{await vi.advanceTimersByTimeAsync(1900);});expect(host.textContent).toContain('외부 명령의 간접 후보6');
  expect(host.textContent).toContain('기준 메시지미확인');expect(host.textContent).toContain('간접 근거일 뿐');
});

it.each(['direct','indirect-contextmenu'] as const)('작은 진단 패널의 후보 근거와 부분 집계를 분리한다: %s',async kind=>{
  view={...dashboard(),branch:{active:true,phase:'comparable',events:[],attempt:{alias:1,at:4000,sourceStatus:'fresh',sourceScreen:'chat',
    commandScope:'chat',anchorIndex:kind==='direct'?16:null,link:kind==='direct'?'captured-id':'none',indirectRowIndex:kind==='direct'?null:16,
    effectiveAnchorIndex:16,anchorEvidence:kind,sourceRange:[4,18],sourceCollectedAt:900,sourceIdCount:15,screenChanged:true,blockedByNavigation:false,
    comparison:{rangeBefore:[4,18],rangeAfter:[2,16],commonRange:[4,16],commonPairs:13,commonTextMatches:13,commonIdChanges:13,
    anchorIncluded:true,anchorTextMatch:true,textMatches:13,idMatches:0,idMismatches:13,pairedUnknownIds:0,sourceUnknownIds:0,afterUnknownIds:0,
    unobservedBefore:2,unobservedAfter:2,firstMismatchAfter:null,documentChanged:true,frameChanged:true,rootChanged:false,contextChanged:true,
    limited:false,repeatedAnchor:false,candidate:true,changed:true,decision:kind==='direct'?'direct-candidate':'indirect-candidate'}}}};
  await mount();expect(host.textContent).toContain(kind==='direct'?'분기 후보 · 직접 근거':'분기 후보 · 간접 근거');
  expect(host.textContent).toContain('실제 비교 기준점16');expect(host.textContent).toContain('공통 내용 일치13 / 13');
  expect(host.textContent).toContain('공통 정상 ID 변경13 / 13');expect(host.textContent).toContain('부모·자식 관계는 미확정');
});

it.each(['observed-tail','middle'] as const)('관찰 구조와 근거를 패널에서 독립적으로 표시한다: %s',async shape=>{
  const tail=shape==='observed-tail',n=tail?15:13,lo=tail?2:4;
  view={...dashboard(),branch:{active:true,phase:'comparable',events:[],attempt:{alias:1,at:4000,sourceStatus:'fresh',
    sourceScreen:'chat',commandScope:'chat',anchorIndex:null,link:'none',indirectRowIndex:16,effectiveAnchorIndex:16,anchorEvidence:'indirect-contextmenu',
    sourceRange:[lo,tail?16:18],sourceCollectedAt:900,sourceIdCount:15,screenChanged:true,blockedByNavigation:false,
    comparison:{rangeBefore:[lo,tail?16:18],rangeAfter:[2,16],commonRange:[lo,16],commonPairs:n,commonTextMatches:n,commonIdChanges:n,
      anchorIncluded:true,anchorTextMatch:true,textMatches:n,idMatches:0,idMismatches:n,pairedUnknownIds:0,sourceUnknownIds:0,afterUnknownIds:0,
      unobservedBefore:tail?0:2,unobservedAfter:tail?0:2,firstMismatchAfter:null,documentChanged:true,frameChanged:true,rootChanged:false,contextChanged:true,
      limited:false,repeatedAnchor:false,candidate:true,changed:true,decision:tail?'indirect-tail-candidate':'indirect-candidate',
      branchShape:shape,requiresConfirmation:true}}}};
  await mount();const content=host.textContent??'';
  expect(content).toContain(tail?'분기 후보 · 마지막 관찰 메시지':'분기 후보 · 중간 메시지');expect(content).toContain('기준점 유형우클릭 간접 연결');
  expect(content).toContain('실제 비교 기준점16');expect(content).toContain('공통 정상 ID 변경'+n+' / '+n);
  if(tail){expect(content).toContain('양쪽 마지막 관찰 행16');expect(content).toContain('사용자 확인 필요');}
  expect(content).toContain('부모·자식 관계는 미확정');
});

it('채팅 프레임이 준비되지 않으면 3회까지만 재개를 확인하고 수동 재수집과 직접 중지가 가능하다',async()=>{
  view={...view,observationIntent:true,observationStatus:'unavailable',observing:false,capture:null};await mount();
  expect(host.textContent).toContain('자동 재개 중');
  for(let i=0;i<4;i++)await act(async()=>{await vi.advanceTimersByTimeAsync(1850);});
  expect(query).toHaveBeenCalledTimes(3);expect(host.textContent).toContain('대화 준비를 기다리고 있어요.');
  view={...dashboard(),observationIntent:true,observationStatus:'active',newSession:true};await click('수동 새로고침');
  expect(host.textContent).toContain('이전 누적 범위와 분리');await click('관찰 중지');expect(panel.setObservation).toHaveBeenCalledWith(false,2);
});
it('과거 후보와 현재 시도를 분리해 표시하고 최근 후보 지우기는 실시간 기록과 스냅샷을 변경하지 않는다',async()=>{
  view={...view,recentCandidate:{id:'12345678-1234-4123-8123-123456789012',at:Date.now(),shape:'observed-tail',evidence:'indirect-contextmenu',
    anchor:18,before:[4,18],after:[4,18],common:[4,18],pairs:15,textMatches:15,idChanges:15,unknown:0,
    anchorIncluded:true,requiresConfirmation:true,reason:'indirect-tail-candidate'}};
  await mount();expect(host.textContent).toContain('이 탭의 과거 기록');expect(host.textContent).toContain('18번');
  expect(host.textContent).toContain('감지되지 않음');await click('최근 후보 지우기');
  expect(panel.clearReview).toHaveBeenCalledWith(2);expect(panel.resetBranch).not.toHaveBeenCalled();expect(panel.clearSnapshots).not.toHaveBeenCalled();
});

it('열려 있지만 비활성인 패널은 다음 폴링 없이도 10분 경계에서 과거 후보를 숨긴다',async()=>{
  view={...view,observing:false,observationIntent:true,observationStatus:'paused',recentCandidate:{
    id:'12345678-1234-4123-8123-123456789012',at:Date.now()-599800,shape:'middle',evidence:'indirect-contextmenu',reason:'indirect-candidate',
    anchor:16,before:[3,18],after:[2,16],common:[3,16],pairs:14,textMatches:14,idChanges:14,unknown:0,anchorIncluded:true,requiresConfirmation:true}};
  await mount();expect(host.textContent).toContain('이 탭의 과거 기록');await act(async()=>{await vi.advanceTimersByTimeAsync(220);});
  expect(host.textContent).not.toContain('이 탭의 과거 기록');expect(query).toHaveBeenCalledTimes(1);
});

const stalledView=(status:'paused'|'unavailable'):Dashboard=>({...dashboard(),screen:'unknown',observationIntent:true,observationStatus:status,observing:false,
  frames:[],selectedFrameId:null,capture:null,stats:emptyCounts(),events:[]});
const tick=async()=>act(async()=>{await vi.advanceTimersByTimeAsync(1850);});
it.each([['paused',null],['paused','paused'],['unavailable','paused']] as const)('복귀 직후 검증 지연 뒤 추가 입력 없이 활성 화면 재개: %s %s',async(first,second)=>{
  view={...view,observationIntent:true,observationStatus:'active',branch:{active:true,phase:'idle',events:[],attempt:null}};
  await mount();query.mockResolvedValueOnce(stalledView(first));if(second)query.mockResolvedValueOnce(stalledView(second));
  await act(async()=>activations.emit());expect(host.textContent).not.toContain('2 / 7');
  await tick();if(second)await tick();
  expect(host.textContent).toContain('2 / 7');expect(button('관찰 중지')).toBeDefined();expect(host.textContent).toContain('관찰 활성');expect(panel.setObservation).not.toHaveBeenCalled();
});

it('교차 실패가 공통 예산 3회를 소모하면 멈추고 수동 새로고침으로 다시 검증한다',async()=>{
  query.mockResolvedValueOnce(stalledView('paused')).mockResolvedValueOnce(stalledView('unavailable')).mockResolvedValueOnce(stalledView('paused'));
  await mount();for(let n=0;n<5;n++)await tick();
  expect(query).toHaveBeenCalledTimes(3);expect(host.textContent).toContain('대화 준비를 기다리고 있어요.');
  await click('수동 새로고침');expect(host.textContent).toContain('2 / 7');expect(query).toHaveBeenCalledTimes(4);
});
it('다른 창 탭 활성화는 현재 탭 예산을 다시 열지 않으며 포커스 없음에서 원래 창으로 복귀하면 재검증한다',async()=>{
  const g=browserGate();view={...stalledView('paused'),observationReason:'window-not-focused'};await mount();await tick();await tick();
  const n=query.mock.calls.length;await act(async()=>{activations.emit({tabId:90,windowId:9});});
  expect(query).toHaveBeenCalledTimes(n);
  g.focus(false);await act(async()=>{focusEvents.emit(-1);});expect(host.textContent).toContain('일시 정지');const held=query.mock.calls.length;await tick();await tick();expect(query).toHaveBeenCalledTimes(held);
  g.focus(true);view=dashboard();await act(async()=>focusEvents.emit(1));
  expect(host.textContent).toContain('2 / 7');
});
it('빠른 탭 전환으로 무효화된 paused 응답은 새 화면/진단/타이머를 설치하지 않는다',async()=>{
  await mount();let end!:(v:Dashboard)=>void;query.mockImplementationOnce(()=>new Promise<Dashboard>(r=>{end=r;}));
  await tick();view={...dashboard(9),observing:false,observationIntent:false,observationStatus:'stopped'};
  await act(async()=>{activations.emit();activations.emit();});await act(async()=>end(stalledView('paused')));
  expect(host.textContent).toContain('9 / 7');expect(host.textContent).not.toContain('재확인 대기');
  const count=query.mock.calls.length;await tick();expect(query).toHaveBeenCalledTimes(count);
});
it('재시도 조회가 끝나기 전 직접 중지를 전달하고 늦은 성공에서 관찰을 다시 시작하지 않는다',async()=>{
  view=stalledView('paused');await mount();let end!:(v:Dashboard)=>void;
  query.mockImplementationOnce(()=>new Promise<Dashboard>(r=>{end=r;}));
  vi.mocked(panel.setObservation).mockImplementation(async()=>{view={...view,observationIntent:false,observationStatus:'stopped'};});
  await tick();await click('관찰 중지');expect(panel.setObservation).toHaveBeenCalledWith(false,2);
  await act(async()=>end(dashboard()));expect(button('관찰 시작')).toBeDefined();expect(host.textContent).not.toContain('2 / 7');
  const count=query.mock.calls.length;await tick();expect(query).toHaveBeenCalledTimes(count);
});
it('숨긴 패널은 재시도하지 않고 다시 보일 때만 새 세대로 조회한다',async()=>{
  view=stalledView('paused');await mount();const visibility=vi.spyOn(document,'hidden','get');
  try{
    visibility.mockReturnValue(true);await act(async()=>document.dispatchEvent(new Event('visibilitychange')));
    await tick();await tick();expect(query).toHaveBeenCalledTimes(1);
    view=dashboard();visibility.mockReturnValue(false);await act(async()=>document.dispatchEvent(new Event('visibilitychange')));
    expect(query).toHaveBeenCalledTimes(2);expect(host.textContent).toContain('2 / 7');
  }finally{visibility.mockRestore();}
});

it('재열린 패널에 active가 먼저 표시된 뒤 닫힌 패널의 paused가 도착해도 새 상태를 덮지 않는다',async()=>{
  let finish!:(v:Dashboard)=>void;query.mockImplementationOnce(()=>new Promise<Dashboard>(r=>{finish=r;}));
  await mount();await act(async()=>root.unmount());
  view={...dashboard(9),observationIntent:true,observationStatus:'active'};
  root=createRoot(host);await mount();expect(host.textContent).toContain('9 / 7');
  await act(async()=>finish(stalledView('paused')));
  expect(host.textContent).toContain('9 / 7');expect(host.textContent).not.toContain('재확인 대기');
  await tick();expect(query).toHaveBeenCalledTimes(3);
});

function browserGate(){
  let focused=true,activeTab=2;
  const get=vi.fn(async()=>({id:1,focused})),tabs=vi.fn(async()=>[{id:activeTab,windowId:1}]);
  Object.assign(chrome.windows,{getCurrent:get});Object.assign(chrome.tabs,{query:tabs});
  return {get,tabs,focus:(v:boolean)=>{focused=v;},tab:(v:number)=>{activeTab=v;}};
}
const away=():Dashboard=>({...stalledView('paused'),observationReason:'window-not-focused'});
const waitMs=async(ms:number)=>act(async()=>{await vi.advanceTimersByTimeAsync(ms);});
it.each([10_000,60_000,300_000])('실제 창 이탈 %i ms는 실패가 아니며 복귀 이벤트가 누락돼도 재개한다',async duration=>{
  const g=browserGate();await mount();g.focus(false);view=away();
  // 이탈 초기에 ownerWindow 이벤트가 없거나 visible 이벤트가 뒤따른 경우를 재현한다.
  await act(async()=>document.dispatchEvent(new Event('visibilitychange')));const calls=query.mock.calls.length;
  await tick();await tick();await waitMs(duration);
  expect(host.textContent).not.toContain('대화 준비를 기다리고 있어요.');expect(query).toHaveBeenCalledTimes(calls);
  expect(host.textContent).toContain('창 복귀 대기');
  g.focus(true);view=dashboard();await waitMs(15_000);
  expect(host.textContent).toContain('2 / 7');expect(panel.setObservation).not.toHaveBeenCalled();
});

it('외부 앱으로 나간 동안 탭·가시성 신호가 엇갈려도 비활성 창을 실패로 쓰지 않는다',async()=>{
  const g=browserGate();await mount();view=away();g.focus(false);
  await act(async()=>focusEvents.emit(-1));await act(async()=>activations.emit());
  await act(async()=>document.dispatchEvent(new Event('visibilitychange')));
  const held=query.mock.calls.length;await waitMs(60_000);
  expect(query).toHaveBeenCalledTimes(held);expect(g.tabs).not.toHaveBeenCalled();expect(host.textContent).toContain('창 복귀 대기');
  // 복귀 이벤트가 먼저 와도 실제 검증이 여전히 false이면 관찰을 켜지 않는다.
  await act(async()=>focusEvents.emit(1));expect(host.textContent).toContain('창 복귀 대기');
  g.focus(true);view=dashboard();await waitMs(15_000);expect(host.textContent).toContain('2 / 7');
});
it.each(['focus','pageshow'])('활성 프레임 검증 3/3 이후 별도 패널 %s 신호로 새 검증을 시작한다',async event=>{
  browserGate();view={...stalledView('unavailable'),observationReason:'frame-unavailable'};await mount();
  await tick();await tick();expect(host.textContent).toContain('대화 준비를 기다리고 있어요.');const calls=query.mock.calls.length;
  await waitMs(60_000);expect(query.mock.calls.length).toBeGreaterThan(calls);expect(query.mock.calls.length).toBeLessThanOrEqual(calls+5);
  view=dashboard();await act(async()=>window.dispatchEvent(new Event(event)));expect(host.textContent).toContain('2 / 7');
});
it('소유 창 초기화 전 이탈한 뒤 동일한 포커스 번호가 반복돼도 실제 검증으로 복귀한다',async()=>{
  const g=browserGate();let finish!:(v:{id:number;focused:boolean})=>void;
  g.get.mockImplementationOnce(()=>new Promise(resolve=>{finish=resolve;}));await mount();
  g.focus(false);view=away();await act(async()=>focusEvents.emit(9));
  await act(async()=>finish({id:1,focused:false}));await tick();await tick();
  await act(async()=>focusEvents.emit(1));expect(host.textContent).toContain('창 복귀 대기');
  g.focus(true);view=dashboard();await act(async()=>focusEvents.emit(1));expect(host.textContent).toContain('2 / 7');
});
it('대기 보조 확인의 지연 응답은 직접 중지나 언마운트 뒤 조회를 예약하지 않는다',async()=>{
  const g=browserGate();view=away();await mount();
  let finish!:(v:{id:number;focused:boolean})=>void;
  g.get.mockImplementationOnce(()=>new Promise(resolve=>{finish=resolve;}));await tick();
  vi.mocked(panel.setObservation).mockImplementation(async()=>{view={...stalledView('paused'),observationIntent:false,observationStatus:'stopped'};});
  await click('관찰 중지');const n=query.mock.calls.length;await act(async()=>finish({id:1,focused:true}));
  await waitMs(60_000);expect(query).toHaveBeenCalledTimes(n);expect(button('관찰 시작')).toBeDefined();
  view=away();await act(async()=>focusEvents.emit(1));const after=query.mock.calls.length;
  await act(async()=>root.unmount());const probes=g.get.mock.calls.length;
  await waitMs(60_000);expect(g.get).toHaveBeenCalledTimes(probes);expect(query).toHaveBeenCalledTimes(after);root=createRoot(host);
});
it('패널 보조 확인은 소유 창의 활성 탭만 사용하고 불일치·검증 실패를 성공으로 바꾸지 않는다',async()=>{
  const g=browserGate();expect(await panel.panelGate(2)).toBe('ready');
  expect(g.tabs).toHaveBeenCalledWith({active:true,windowId:1});
  g.tab(8);expect(await panel.panelGate(2)).toBe('tab-changed');
  g.tabs.mockResolvedValueOnce([{id:2,windowId:9}]);expect(await panel.panelGate(2)).toBe('unverified');
  g.get.mockRejectedValueOnce(Error('test'));expect(await panel.panelGate(2)).toBe('unverified');
  g.focus(false);const n=g.tabs.mock.calls.length;expect(await panel.panelGate(2)).toBe('away');expect(g.tabs).toHaveBeenCalledTimes(n);
});
it('소유 창 포커스와 배경의 비활성 판정이 잠시 엇갈리면 저빈도 재확인 후 정상 재개한다',async()=>{
  browserGate();view=away();await mount();await tick();const after=query.mock.calls.length;expect(after).toBe(2);
  await tick();await tick();expect(query).toHaveBeenCalledTimes(after);expect(host.textContent).not.toContain('대화 준비를 기다리고 있어요.');
  view=dashboard();await waitMs(12_000);expect(host.textContent).toContain('2 / 7');
});

it('세 번의 보조 상태 확인이 불가해도 배경의 독립된 재검증 기회가 남는다',async()=>{
  const g=browserGate();g.focus(false);view=away();await mount();const n=query.mock.calls.length;
  for(let i=0;i<3;i++)g.get.mockRejectedValueOnce(Error('synthetic-window-probe'));g.focus(true);view=dashboard();
  await waitMs(20_000);expect(query).toHaveBeenCalledTimes(n);
  await waitMs(7_000);expect(query).toHaveBeenCalledTimes(n+1);expect(host.textContent).toContain('2 / 7');
});

function productScene(seed:number,screen:Dashboard['screen']='chat',shift=0){
  const base=dashboard();base.screen=screen;base.frames=[{frameId:7,screen,visible:true,documentId:'test-document-'+seed}];
  base.capture={...cap(1),screen,rows:Array.from({length:8},(_,j)=>({...cap(1).rows[0],index:j+1+shift,idHash:hash(seed*100+j+1)}))};return base;
}
function productStorage(seed?:Book){
  const data:Record<string,unknown>=seed?{[KEY]:seed}:{},session:Record<string,unknown>={};
  const area=(state:Record<string,unknown>)=>({get:async(k:string)=>({[k]:structuredClone(state[k])}),set:async(v:Record<string,unknown>)=>{Object.assign(state,structuredClone(v));}});
  Object.assign(chrome.storage,{local:area(data),session:area(session)});
  vi.stubGlobal('navigator',{locks:{request:async(_k:string,f:()=>unknown)=>f()}});
  sessionStorage.clear();return data;
}
async function productMount(){host.style.width='320px';await act(async()=>root.render(<App product/>));}
const bookmark=async(label:string)=>{const el=host.querySelector('.story-bookmarks button[aria-label="'+label+'"]');expect(el,label).toBeTruthy();await act(async()=>el!.dispatchEvent(new MouseEvent('click',{bubbles:true})));};
const treeNode=async(label:string)=>{const el=host.querySelector('svg [aria-label="'+label+'"]');expect(el).toBeTruthy();await act(async()=>el!.dispatchEvent(new MouseEvent('click',{bubbles:true})));};
it('제품 기본 진입에서 원본·명시적 분기 확인·선택·목적지 재확인·패널 복원을 연결한다',async()=>{
  const data=productStorage();view=productScene(1);await productMount();
  expect(host.querySelector('[role=tab]')).toBeNull();expect(host.textContent).toContain('첫 번째 이야기');
  await click('현재 대화 등록');expect(data[KEY]).toBeUndefined();await click('저장');
  const before=parseBook(data[KEY]),source=before.plots[0].nodes[0];expect(before.revision).toBe(1);
  view=productScene(2);view.productBinding={sourceAt:Date.now(),id:crypto.randomUUID(),source:source.marks,dest:evidence(view.capture),anchor:8,shape:'observed-tail',basis:'indirect-contextmenu'};
  await click('다시 확인');expect(host.textContent).toContain('새로운 분기를 감지했어요');expect(parseBook(data[KEY]).revision).toBe(1);
  await click('분기 확인');expect(host.textContent).toContain('감지한 분기 등록');expect(parseBook(data[KEY]).revision).toBe(1);
  await click('분기 등록');const graph=parseBook(data[KEY]).plots[0];expect(graph.edges[0]).toMatchObject({parent:source.id,anchor:8,shape:'observed-tail',method:'confirmed'});expect(graph.nodes).toHaveLength(2);
  expect(host.querySelectorAll('svg .node')).toHaveLength(2);expect(host.querySelectorAll('svg .route.live')).toHaveLength(1);
  await treeNode('원본');expect(host.querySelector('.node.live')?.getAttribute('aria-label')).toContain('분기 1');
  await click('이 대화로 이동');if(host.querySelector('[aria-label="책갈피 저장 대화 찾기"]'))await click('수동 찾기');expect(host.textContent).toContain('보존 상태');expect(host.textContent).not.toContain('목적지 대화를 다시 확인했어요');
  view=productScene(2,'saved-rooms');await click('다시 확인');expect(host.textContent).toContain('저장 항목을 선택해');
  view=productScene(3,'preview');await click('다시 확인');expect(host.textContent).toContain('다른 이야기입니다');
  view=productScene(1,'preview',1);await click('다시 확인');expect(host.textContent).toContain('선택한 대화가 일치합니다');
  view=productScene(2);await click('다시 확인');expect(host.textContent).toContain('보존 상태');
  view=productScene(1,'preview',1);await click('다시 확인');
  view=productScene(1);await click('다시 확인');expect(host.textContent).toContain('목적지 대화를 다시 확인했어요');
  await act(async()=>host.querySelector<HTMLElement>('.product-settings > summary')!.click());await click('개발자 진단 열기');expect(host.querySelectorAll('[role=tab]')).toHaveLength(4);
  await click('이야기 트리로 돌아가기');expect(host.querySelectorAll('svg .node')).toHaveLength(2);
  await act(async()=>root.unmount());root=createRoot(host);await productMount();expect(host.textContent).toContain('현재 · 원본');expect(host.querySelectorAll('svg .route')).toHaveLength(1);
});
it('제품의 오래된 등록 폼은 쓰지 않고, 취소와 무시는 기존 트리를 바꾸지 않는다',async()=>{
  const data=productStorage();view=productScene(1);await productMount();await click('현재 대화 등록');
  view=productScene(2);await click('저장');expect(data[KEY]).toBeUndefined();expect(host.textContent).toContain('현재 대화가 바뀌었거나');await click('취소');
  view=productScene(1);await click('다시 확인');await click('현재 대화 등록');await click('저장');
  const p=parseBook(data[KEY]).plots[0];view=productScene(2);view.productBinding={sourceAt:Date.now(),id:crypto.randomUUID(),source:p.nodes[0].marks,dest:evidence(view.capture),anchor:6,shape:'middle',basis:'direct'};
  await click('다시 확인');await click('무시');expect(host.textContent).not.toContain('새로운 분기를 감지했어요');expect(parseBook(data[KEY]).revision).toBe(1);
  expect(host.querySelector('svg .node')).toBeNull();
  expect(host.textContent).not.toContain('기존 대화 연결');expect(parseBook(data[KEY]).plots[0].edges).toHaveLength(0);
  view=productScene(1);await click('다시 확인');await click('이야기 모음 삭제');await click('취소');expect(parseBook(data[KEY]).plots).toHaveLength(1);
});
it('제품의 실제 SVG에 A–G 구조와 긴 이름을 렌더하고 선택·확대·패닝·현재 위치·전체 맞춤을 구분한다',async()=>{
  let book=apply(parseBook(undefined),{kind:'root',name:'A–G',title:'A',marks:evidence(productScene(1).capture)});
  for(const [parent,seed] of [[0,2],[0,3],[2,4],[3,5],[4,6],[5,7]]){
    const p=book.plots[0];book=apply(book,{kind:'branch',plot:p.id,parent:p.nodes[parent].id,title:seed===7?'아주 긴 이름의 일곱 번째 이야기':String.fromCharCode(64+seed),choice:'',marks:evidence(productScene(seed).capture)});
  }
  productStorage(book);view=productScene(7);await productMount();const svg=host.querySelector<SVGSVGElement>('.tree > svg')!,camera=svg.firstElementChild!;
  expect(svg.querySelectorAll('g.node')).toHaveLength(7);expect(svg.querySelectorAll('path.route')).toHaveLength(6);expect(svg.querySelectorAll('.route.live')).toHaveLength(5);
  const initial=camera.getAttribute('transform');await treeNode('B');expect(camera.getAttribute('transform')).toBe(initial);
  await click('＋');expect(camera.getAttribute('transform')).not.toBe(initial);const zoom=camera.getAttribute('transform');
  for(const [event,x] of [['pointerdown',10],['pointermove',45],['pointerup',45]] as const)await act(async()=>{svg.dispatchEvent(Object.assign(new Event(event,{bubbles:true}),{pointerId:4,button:0,clientX:x,clientY:x}));});
  expect(camera.getAttribute('transform')).not.toBe(zoom);await click('현재 위치');await click('전체 맞춤');
  expect(host.textContent).toContain('아주 긴 이름의 일곱 번째 이야기');expect(svg.querySelector('.node.live')?.getAttribute('aria-pressed')).toBe('false');
});

it('미리보기가 겹치지 않거나 정보가 부족하면 일치로 표시하지 않고 타 탭 결과는 목적지를 완료하지 않는다',async()=>{
  let b=apply(parseBook(undefined),{kind:'root',name:'플롯',title:'A',marks:evidence(productScene(1).capture)});const p=b.plots[0];
  b=apply(b,{kind:'branch',plot:p.id,parent:p.nodes[0].id,title:'B',choice:'',marks:evidence(productScene(2).capture)});
  const data=productStorage(b);view=productScene(2);await productMount();await treeNode('A');await click('이 대화로 이동');if(host.querySelector('[aria-label="책갈피 저장 대화 찾기"]'))await click('수동 찾기');
  view=productScene(1,'preview');view.capture!.rows=view.capture!.rows.slice(0,2);await click('다시 확인');expect(host.textContent).toContain('등록한 이야기와 같은 대화인지 아직 확인할 수 없어요.');
  view=productScene(1,'preview');await click('다시 확인');expect(host.textContent).toContain('일치합니다');
  view={...productScene(1),tabId:9};await act(async()=>activations.emit({tabId:9,windowId:1}));
  expect(host.textContent).not.toContain('목적지 대화를 다시 확인했어요');expect(host.textContent).not.toContain('찾는 중');expect(parseBook(data[KEY])).toEqual(b);
});
it('명령 이후에 등록한 출발 노드나 10분 진단 요약만으로는 후보를 등록하지 않는다',async()=>{
  const data=productStorage();view=productScene(1);await productMount();await click('현재 대화 등록');await click('저장');const p=parseBook(data[KEY]).plots[0];
  view=productScene(2);view.productBinding={id:crypto.randomUUID(),sourceAt:p.nodes[0].created-1,source:p.nodes[0].marks,dest:evidence(view.capture),anchor:5,shape:'middle',basis:'direct'};
  await click('다시 확인');expect(host.textContent).not.toContain('새로운 분기를 감지했어요');
  view={...view,productBinding:undefined};await click('다시 확인');expect(host.textContent).not.toContain('분기 확인');expect(parseBook(data[KEY]).revision).toBe(1);
});
it('실제 현재 대화가 바뀌면 교체하고 미확인 범위에서는 직전 표시만 유지한다',async()=>{
  let b=apply(parseBook(undefined),{kind:'root',name:'첫 플롯',title:'A',marks:evidence(productScene(1).capture)});
  b=apply(b,{kind:'root',name:'둘째 플롯',title:'B',marks:evidence(productScene(2).capture)});productStorage(b);
  view=productScene(1);await productMount();expect(host.querySelector('[aria-label="이야기 모음 선택"]')).toBeNull();
  expect(host.textContent).toContain('첫 플롯');expect(host.textContent).not.toContain('둘째 플롯');
  view=productScene(2);await click('다시 확인');expect(host.querySelector('svg .node.live')?.textContent).toContain('B');expect(host.textContent).not.toContain('첫 플롯');
  view=productScene(3,'chat',50);await click('다시 확인');expect(host.querySelector('svg .node.live')?.textContent).toContain('B');expect(host.textContent).not.toContain('기존 대화 연결');
  expect(host.textContent).toContain('전에 등록한 대화라면 당시 메시지');
});
it('320px 실제 제품 패널에서 마지막·과거 우클릭 장면을 기록하고 장면 선택은 이동하지 않는다',async()=>{
  const data=productStorage();view=productScene(1);await productMount();await click('현재 대화 등록');await click('저장');
  expect(host.querySelector('.scene-tools button')?.textContent).toBe('책갈피 추가');expect(host.textContent).not.toContain('STORY ATLAS');
  await click('책갈피 추가');expect(host.textContent).toContain('현재 관찰된 마지막 메시지');await click('책갈피 저장');
  const row=view.capture!.rows[2];view.sceneSelection={at:0,proof:{index:row.index,idHash:row.idHash!,textHash:row.textHash!}};await click('다시 확인');
  await click('이 메시지를 책갈피로 저장');await act(async()=>{await vi.advanceTimersByTimeAsync(6500);});await click('책갈피 저장');
  const p=parseBook(data[KEY]).plots[0];expect(p.scenes.map(s=>s.index)).toEqual([8,3]);expect(p.scenes[1].title).toBe('책갈피 2');
  await treeNode('원본 · 현재');await bookmark('책갈피 2 · #3');expect(panel.jumpScene).not.toHaveBeenCalled();
  vi.mocked(panel.jumpScene).mockResolvedValue('offscreen');await click('이 책갈피로 이동');expect(host.textContent).toContain('목표 #3');
  expect(panel.jumpScene).toHaveBeenCalledWith(p.scenes[1].id,2,'test-document-1');expect(host.querySelectorAll('svg .node')).toHaveLength(1);expect(host.querySelectorAll('svg .scene')).toHaveLength(0);
  await click('책갈피 삭제');await click('책갈피 삭제 확인');expect(parseBook(data[KEY]).plots[0].scenes).toHaveLength(1);
});
it('책갈피 저장 직전 행 재생성, 미확인 마지막 ID, 타 대화에서 같은 인덱스 재사용을 거부한다',async()=>{
  const data=productStorage();view=productScene(1);await productMount();await click('현재 대화 등록');await click('저장');await click('책갈피 추가');
  view.capture!.rows[7].textHash=hash(9888);await click('책갈피 저장');expect(host.textContent).toContain('선택한 메시지나 답변이 바뀌었어요. 다시 선택해 주세요.');expect(parseBook(data[KEY]).plots[0].scenes).toHaveLength(0);
  await click('취소');view.capture!.rows[7].normalized=false;await click('다시 확인');await click('책갈피 추가');expect(host.textContent).toContain('책갈피로 남길 메시지를 확인할 수 없어요. 원하는 메시지가 보이도록 스크롤한 뒤 다시 시도해 주세요.');
  view=productScene(1);await click('다시 확인');await click('책갈피 추가');view=productScene(2);await click('책갈피 저장');
  expect(parseBook(data[KEY]).plots[0].scenes).toHaveLength(0);
});
it('같은 모음 내 등록된 자식은 명시적으로 책갈피에 다시 연결하고 이동한다',async()=>{
  let b=apply(parseBook(undefined),{kind:'root',name:'모음',title:'A',marks:evidence(productScene(1).capture)});const original=b.plots[0];
  b=apply(b,{kind:'branch',plot:original.id,parent:original.nodes[0].id,title:'B',choice:'',marks:evidence(productScene(2).capture)});
  const data=productStorage(b);view=productScene(1);await productMount();await click('책갈피 추가');await click('책갈피 저장');
  await treeNode('A · 현재');await bookmark('책갈피 1 · #8');await click('기존 이야기 연결');view=productScene(2);await click('다시 확인');await click('열린 대화를 목적지로 확인');
  expect(parseBook(data[KEY]).plots[0].nodes).toHaveLength(2);await click('이 관계로 연결 확인');const p=parseBook(data[KEY]).plots[0];
  expect(p.edges[0]).toMatchObject({checkpoint:p.scenes[0].id,method:'manual',anchor:8});expect(p.nodes).toHaveLength(2);
  await treeNode('A');await bookmark('책갈피 1 · #8');await click('이 책갈피로 이동');expect(host.textContent).toContain('저장 대화 찾기');expect(panel.jumpScene).not.toHaveBeenCalled();
  view=productScene(1,'preview');await click('다시 확인');view=productScene(1);await click('다시 확인');expect(host.textContent).toContain('목적지 대화를 다시 확인했어요');
  vi.mocked(panel.jumpScene).mockResolvedValue('moved');await click('이 책갈피로 이동');expect(panel.jumpScene).toHaveBeenCalledTimes(1);
});

it('관찰 진행 최고점이 패널 재열기 후에도 유지되고 과거 스크롤로 내려가지 않는다',async()=>{
  const data=productStorage();view=productScene(1);await productMount();await click('현재 대화 등록');await click('저장');
  view.capture!.rows.push({...view.capture!.rows[7],index:9,idHash:hash(109)});await click('다시 확인');await act(async()=>{await vi.advanceTimersByTimeAsync(350);});
  expect(parseBook(data[KEY]).plots[0].nodes[0].high).toBe(9);
  view.capture!.rows=view.capture!.rows.slice(0,5);await click('다시 확인');await act(async()=>{await vi.advanceTimersByTimeAsync(350);});
  await act(async()=>root.unmount());root=createRoot(host);await productMount();expect(host.querySelector('.node.live')).not.toBeNull();expect(parseBook(data[KEY]).plots[0].nodes[0].high).toBe(9);
});

it('실제 제품 패널에서 단순 선택은 탐색하지 않고 이동을 한 번만 누르면 같은 요청·책갈피로 단계 진행한다',async()=>{
  let b=apply(parseBook(undefined),{kind:'root',name:'모음',title:'A',marks:evidence(productScene(1).capture)});const original=b.plots[0];
  b=apply(b,{kind:'branch',plot:original.id,parent:original.nodes[0].id,title:'B',choice:'',marks:evidence(productScene(2).capture)});
  const data=productStorage(b);view=productScene(1);await productMount();await click('책갈피 추가');await click('책갈피 저장');
  view=productScene(2);await click('다시 확인');
  view.frames.unshift({frameId:0,documentId:'verified-top',screen:'main',visible:true});await click('다시 확인');
  await treeNode('A');await bookmark('책갈피 1 · #8');expect(panel.savedTravel).not.toHaveBeenCalled();
  vi.mocked(panel.savedTravel).mockResolvedValueOnce({stage:'preview',count:1}).mockResolvedValueOnce({stage:'found',count:1}).mockResolvedValueOnce({stage:'moved',count:1}).mockResolvedValue(null);
  await click('이 책갈피로 이동');await act(async()=>{await vi.advanceTimersByTimeAsync(1);});expect(host.textContent).not.toContain('현재 대화 보존 확인 · 열린 목록에서 찾기');const req=vi.mocked(panel.savedTravel).mock.calls[0][1],before=JSON.stringify(data[KEY]);
  expect(req).toMatchObject({checkpoint:parseBook(data[KEY]).plots[0].scenes[0].id,expectedDoc:'verified-top'});
  await act(async()=>{await vi.advanceTimersByTimeAsync(1200);});expect(host.textContent).toContain('제타에서 대화 이어하기를 직접');
  await act(async()=>{await vi.advanceTimersByTimeAsync(1200);});expect(host.textContent).toContain('책갈피 이동 완료');
  expect(vi.mocked(panel.savedTravel).mock.calls.map(c=>c[0])).toEqual(['saved-start','saved-step','saved-step']);
  expect(vi.mocked(panel.savedTravel).mock.calls.every(c=>c[1].run===req.run)).toBe(true);expect(JSON.stringify(data[KEY])).toBe(before);
});

it('방 노드의 이동은 단일 saved-start로 시작하고 중단된 화면의 비식별 진단을 계속 표시한다',async()=>{
  let b=apply(parseBook(undefined),{kind:'root',name:'시험',title:'A',marks:evidence(productScene(1).capture)});const p=b.plots[0];
  b=apply(b,{kind:'branch',plot:p.id,parent:p.nodes[0].id,title:'B',choice:'',marks:evidence(productScene(2).capture)});
  productStorage(b);view=productScene(2);view.frames.unshift({frameId:0,visible:true,screen:'main',documentId:'top-proof'});await productMount();await treeNode('A');
  vi.mocked(panel.savedTravel).mockResolvedValueOnce({stage:'manual-menu',count:0,diagnostic:{dialogs:1,actions:3,menus:0,list:false,clicks:[],notice:'clear'}}).mockResolvedValueOnce({stage:'stopped',count:0,reason:'검증 중단'}).mockResolvedValue(null);
  await click('이 대화로 이동');await act(async()=>{await vi.advanceTimersByTimeAsync(1);});expect(vi.mocked(panel.savedTravel).mock.calls[0]).toMatchObject(['saved-start',{node:p.nodes[0].id,checkpoint:undefined}]);
  await act(async()=>{await vi.advanceTimersByTimeAsync(1250);});expect(host.textContent).toContain('검증 중단');expect(host.textContent).toContain('비식별 화면 진단');expect(host.textContent).toContain('추가 알림 1');
  expect(panel.jumpScene).not.toHaveBeenCalled();
});
it('☰ 판정 사유는 후속 목록 진단이 도착한 뒤 중단되어도 닫기 전까지 남는다',async()=>{
  let b=apply(parseBook(undefined),{kind:'root',name:'시험',title:'A',marks:evidence(productScene(1).capture)});const plot=b.plots[0];
  b=apply(b,{kind:'branch',plot:plot.id,parent:plot.nodes[0].id,title:'B',choice:'',marks:evidence(productScene(2).capture)});
  productStorage(b);view=productScene(2);view.frames.unshift({frameId:0,visible:true,screen:'main',documentId:'top-proof'});
  await productMount();await treeNode('A');const clear={dialogs:0 as const,actions:0 as const,menus:0 as const,list:true,clicks:[],notice:'clear' as const};
  vi.mocked(panel.savedTravel).mockResolvedValueOnce({stage:'opening',count:0,diagnostic:{...clear,list:false,dialogs:1,structure:{
    items:[null,null,null,null,null],wholeCategories:[0,1,0,1,1],categories:[1,1,1,1,1],leafNames:[1,1,1,1,1],surface:'dialog',total:8,distinctParents:5,reason:'verified-leaf-menu',verified:true}}})
    .mockResolvedValueOnce({stage:'stopped',count:1,reason:'목록 변경',diagnostic:clear}).mockResolvedValue(null);
  await click('이 대화로 이동');await act(async()=>{await vi.advanceTimersByTimeAsync(1);});await act(async()=>{await vi.advanceTimersByTimeAsync(1250);});
  expect(host.textContent).toContain('목록 변경');expect(host.textContent).toContain('최근 메뉴 판정: verified-leaf-menu');
});
it('최근 복귀 결과와 확인 수는 후속 중단 메시지에서도 유지한다',async()=>{
  let b=apply(parseBook(undefined),{kind:'root',name:'시험',title:'A',marks:evidence(productScene(1).capture)});const plot=b.plots[0];
  b=apply(b,{kind:'branch',plot:plot.id,parent:plot.nodes[0].id,title:'B',choice:'',marks:evidence(productScene(2).capture)});
  productStorage(b);view=productScene(2);view.frames.unshift({frameId:0,visible:true,screen:'main',documentId:'top-proof'});
  await productMount();await treeNode('A');
  vi.mocked(panel.savedTravel).mockResolvedValueOnce({stage:'finding',count:2,returnTrace:{attempt:2,result:'rebuilt-list',mode:'manual',click:{scope:'top',native:true,semantic:false,toolbar:true,labelled:false,icon:true}}})
    .mockResolvedValueOnce({stage:'stopped',count:0,reason:'탭 변경'}).mockResolvedValue(null);
  await click('이 대화로 이동');await act(async()=>{await vi.advanceTimersByTimeAsync(1);});await act(async()=>{await vi.advanceTimersByTimeAsync(1250);});
  expect(host.textContent).toContain('탭 변경');expect(host.textContent).toContain('2개 항목 확인');expect(host.textContent).toContain('최근 목록 복귀 · rebuilt-list');
});

it.each([false,true])('자동 동기화를 끄면 등록 패널의 제타 제목 적용은 기본 해제이고 체크한 경우만 대기로 저장한다: %s',async enabled=>{
  const data=productStorage();view=productScene(1);await productMount();
  const sync=host.querySelector<HTMLInputElement>('.product-settings label input[type=checkbox]')!;
  expect(sync.checked).toBe(true);await act(async()=>sync.click());await click('현재 대화 등록');
  const form=host.querySelector('[aria-label="등록 및 편집"]')!,option=form.querySelector('input[type="checkbox"]') as HTMLInputElement;
  expect(option.checked).toBe(false);if(enabled)await act(async()=>option.click());
  await click('저장');const n=parseBook(data[KEY]).plots[0].nodes[0];
  expect(n.titles).toEqual(enabled?{pending:'원본'}:undefined);
  expect(host.textContent!.includes('제타 제목 적용 대기')).toBe(enabled);
});

it('관찰을 켜지 않고 로그의 현재 구조 버튼으로 읽고 선택한 비식별 진단만 복사한다',async()=>{
 view={...dashboard(),observing:false};const write=vi.fn().mockResolvedValue(undefined);
 Object.defineProperty(navigator,'clipboard',{configurable:true,value:{writeText:write}});
 try{
  vi.mocked(panel.titleProbe).mockResolvedValue({top:{screen:'unknown',reason:'no-visible-markers',private:'PRIVATE-TOP'},frame:{screen:'title-dialog',fields:1,reason:'PRIVATE-REASON',source:'PRIVATE-SOURCE'},frameReason:'sampled',protection:{before:null,after:{surface:'dialog',save:1,raw:'PRIVATE-CHOICE'},outcome:'save-prompt-candidate',preservation:'unverified'}} as unknown as Awaited<ReturnType<typeof panel.titleProbe>>);
  await mount();await click('로그');await click('현재 구조만 확인');expect(panel.titleProbe).toHaveBeenCalledWith(2);expect(panel.setObservation).not.toHaveBeenCalled();expect(write).not.toHaveBeenCalled();
  const copy=async(label:string)=>act(async()=>host.querySelector<HTMLButtonElement>('button[aria-label="'+label+' 복사"]')!.click());
  await copy('제목 진단');const a=write.mock.calls[0][0];expect(a).toContain('title-dialog');expect(a).not.toMatch(/PRIVATE|preservation/);
  await copy('저장 보호 진단');const b=write.mock.calls[1][0];expect(b).toContain('save-prompt-candidate');expect(b).not.toMatch(/PRIVATE|frameReason/);expect(host.textContent).not.toContain('PRIVATE');
 } finally {Reflect.deleteProperty(navigator,'clipboard');}
});

it('2.3.2 제품 패널의 구·신 제목 승인 버튼만 쓰기 단계를 요청하고 단발 완료를 유지한다',async()=>{
 const b=apply(parseBook({version:2,revision:0,plots:[]}),{kind:'root',name:'시험',title:'노드',marks:evidence(productScene(1).capture),titles:{pending:'변경'}});
 productStorage(b);view=productScene(1);view.frames.unshift({frameId:0,visible:true,screen:'main',documentId:'top-proof'});await productMount();
 vi.mocked(panel.savedTravel).mockResolvedValueOnce({stage:'title-review',count:2,oldTitle:'기존',newTitle:'변경'}).mockResolvedValueOnce({stage:'title-working',count:2}).mockResolvedValueOnce({stage:'title-confirmed',count:3}).mockResolvedValue(null);
 await click('대상 확인 및 제목 적용 안내');await act(async()=>{await vi.advanceTimersByTimeAsync(1)});expect(host.textContent).toContain('현재 제목: 기존');
 expect(vi.mocked(panel.savedTravel).mock.calls.map(x=>x[0])).toEqual(['saved-start']);await click('이 대화의 제목 변경 승인');
 expect(vi.mocked(panel.savedTravel).mock.calls[1]).toMatchObject(['saved-approve-title',{run:vi.mocked(panel.savedTravel).mock.calls[0][1].run},{approvedOld:'기존',approvedNew:'변경'}]);
 await act(async()=>{await vi.advanceTimersByTimeAsync(1300)});expect(host.textContent).toContain('제타 제목 재확인 및 연결 완료');
 await act(async()=>window.dispatchEvent(new Event('pagehide')));expect(host.textContent).toContain('3개 항목 확인');expect(host.textContent).not.toContain('패널이 숨겨져');
});
it('2.3.2 같은 방 이동 요청의 일시적인 탭 미확인과 후속 중단 응답이 검증된 도착을 덮지 않는다',async()=>{
 let b=apply(parseBook(undefined),{kind:'root',name:'시험',title:'A',marks:evidence(productScene(1).capture)});const p=b.plots[0];
 b=apply(b,{kind:'branch',plot:p.id,parent:p.nodes[0].id,title:'B',choice:'',marks:evidence(productScene(2).capture)});
 productStorage(b);view=productScene(2);view.frames.unshift({frameId:0,visible:true,screen:'main',documentId:'first'});await productMount();await treeNode('A');
 vi.mocked(panel.savedTravel).mockResolvedValueOnce({stage:'found',count:2}).mockResolvedValueOnce({stage:'stopped',count:0}).mockResolvedValueOnce({stage:'arrived',count:2}).mockResolvedValue(null);
 await click('이 대화로 이동');await act(async()=>{await vi.advanceTimersByTimeAsync(1)});
 const last=view;view={...view,tabId:null,screen:'unknown',frames:[],capture:null};await click('다시 확인');view=last;await click('다시 확인');
 await act(async()=>{await vi.advanceTimersByTimeAsync(1250)});expect(host.textContent).toContain('목적지 대화 도착 확인');expect(host.textContent).toContain('2개 항목 확인');
 expect(vi.mocked(panel.savedTravel).mock.calls.map(c=>c[0])).toEqual(['saved-start','saved-step','saved-result']);
});

it('열린 메뉴 및 종료 직전 구조만 선별 복사하며 제품 탐색/입력은 시작하지 않는다',async()=>{
  view={...dashboard(),observing:false};const write=vi.fn().mockResolvedValue(undefined);
  Object.defineProperty(navigator,'clipboard',{configurable:true,value:{writeText:write}});
  try{vi.mocked(panel.titleProbe).mockResolvedValue({top:null,frame:null,frameReason:'no-visible-frame',membership:{current:{version:1,basis:'unbound',parents:[{tag:'PRIVATE-TAG',role:'PRIVATE-ROLE',children:4,age:'unknown'}],id:'PRIVATE-ID'},lastFailure:{version:1,basis:'accepted-input',gates:{host:'origin',wrapper:'PRIVATE-WRAPPER'},hits:[{member:'shade-candidate',coordinate:12345678}]}}} as unknown as Awaited<ReturnType<typeof panel.titleProbe>>);
    await mount();await click('로그');await click('현재 구조만 확인');expect(write).not.toHaveBeenCalled();
    await act(async()=>host.querySelector<HTMLButtonElement>('button[aria-label="메뉴 소속 구조 복사"]')!.click());
    const sample=JSON.parse(write.mock.calls[0][0]);expect(sample.current.parents).toEqual([{tag:'other',role:'other',children:4,age:'unknown'}]);
    expect(sample.lastFailure.gates).toMatchObject({host:'origin',wrapper:'unknown'});expect(sample.lastFailure.hits[0].member).toBe('shade-candidate');
    expect(write.mock.calls[0][0]).not.toMatch(/PRIVATE|12345678/);expect(host.textContent).not.toContain('PRIVATE');expect(panel.savedTravel).not.toHaveBeenCalled();expect(panel.setObservation).not.toHaveBeenCalled();
  }finally{Reflect.deleteProperty(navigator,'clipboard');}
});

it('2.4 실제 제품 패널: 네이티브 명령 뒤 예약 중간 A→B, 같은 위치 말단 A→C, B→D가 등록 클릭 없이 남는다',async()=>{
  const {Product}=await import('../src/ui/product/Product');
  const {BranchObservation,branchSample}=await import('../src/domain/branch/diagnostics');
  const {toReview}=await import('../src/domain/branch/review');
  const slot=crypto.randomUUID(),start=Date.now(),data=productStorage(apply(parseBook({version:2,revision:0,plots:[]}),{kind:'root',name:'모음',title:'원본',marks:evidence(productScene(1).capture)},start-2000));
  let at=start;
  function sample(seed:number,end:number,time:number){
    const v=productScene(seed);v.autoSlot=slot;v.observationIntent=true;
    v.frames.unshift({frameId:0,visible:true,screen:'main',documentId:'test-top'});
    v.capture={...v.capture!,collectedAt:time,contextHash:hash(800+seed),rows:v.capture!.rows.slice(0,end).map(r=>({...r,textHash:hash(1000+r.index)}))};return v;
  }
  async function render(v:Dashboard){view=v;await act(async()=>{root.render(<Product view={view} busy={false} refresh={()=>{}} toggle={()=>{}} diagnostics={()=>{}} warning=""/>);});}
  let forcedReads=0;query.mockImplementation(async(force)=>{if(!force)return view;forcedReads++;const time=view.capture!.collectedAt+1;return {...view,manualCollectedAt:time,capture:{...view.capture!,collectedAt:time}};});
  function fork(from:number,to:number,end:number,row:number){
    at+=1000;vi.setSystemTime(at+130);
    const tracker=new BranchObservation(),left=sample(from,end,at),right=sample(to,row,at+110);
    const cut=(v:Dashboard)=>branchSample(v.capture!,{root:'test-top',documentId:v.frames[1].documentId,frameId:7,session:'s'+v.frames[1].documentId},v.capture!.collectedAt)!;
    const sig={token:slot,kind:'contextmenu' as const,seq:1,scope:'chat' as const,tag:'button' as const,role:'none' as const,command:false,at:at+5,row:{index:row,idHash:left.capture!.rows[row-1].idHash,special:false,activeSlide:true}};
    tracker.record(sig,'chat',cut(left),sig.at);tracker.record({...sig,at:at+10,seq:2,kind:'click',command:true,row:null},'chat',cut(left),at+10,true);
    tracker.accept('chat',cut(right),at+120);right.branch=tracker.view(at+120);const review=toReview(right.branch,at+120)!;
    expect(review).not.toBeNull();right.productBinding={id:review.id,sourceAt:at+10,source:evidence(left.capture),dest:evidence(right.capture),anchor:row,shape:review.shape==='diverged'?'unknown':review.shape,basis:review.evidence};return right;
  }
  const initial=sample(1,8,at);await render(initial);const field=host.querySelector('.next-branch input:not([type])') as HTMLInputElement;
  await act(async()=>{Object.getOwnPropertyDescriptor(HTMLInputElement.prototype,'value')!.set!.call(field,'협상');field.dispatchEvent(new Event('input',{bubbles:true}));});
  await act(async()=>{(host.querySelector('.next-branch input[type=checkbox]') as HTMLInputElement).click();});
  const get=()=>parseBook(data[KEY]).plots[0];expect(get().nodes[0].plans?.[0]).toMatchObject({name:'협상',link:true});
  await render({...initial,productBinding:undefined});expect(get().edges).toHaveLength(0);expect(get().nodes[0].plans?.[0].name).toBe('협상');
  const b=fork(1,2,8,6);const {automaticOperation}=await import('../src/product/autoBranch');
  const after={...b,manualCollectedAt:b.capture!.collectedAt+1,capture:{...b.capture!,collectedAt:b.capture!.collectedAt+1}},base=parseBook(data[KEY]);
  expect(automaticOperation(base,b,after)).not.toBeNull();
  const dropped=(patch:Partial<NonNullable<NonNullable<Dashboard['branch']>['attempt']>>)=>({...b,branch:{...b.branch!,attempt:{...b.branch!.attempt!,...patch}}});
  expect(automaticOperation(base,dropped({rightClickVerified:false}),after)).toBeNull();expect(automaticOperation(base,dropped({blockedByNavigation:true}),after)).toBeNull();
  expect(automaticOperation(base,dropped({comparison:{...b.branch!.attempt!.comparison!,documentChanged:false}}),after)).toBeNull();
  expect(automaticOperation(base,b,{...after,screen:'preview'})).toBeNull();expect(automaticOperation(base,b,{...after,tabId:33})).toBeNull();
  expect(automaticOperation(base,b,{...after,capture:{...after.capture,rows:after.capture.rows.map((r,i)=>i===3?{...r,textHash:hash(99999)}:r)}})).toBeNull();
  const paused=apply(base,{kind:'observe-choice',plot:base.plots[0].id,node:base.plots[0].nodes[0].id,enabled:false});expect(automaticOperation(paused,b,after)).toBeNull();
  const existing=apply(base,{kind:'branch',plot:base.plots[0].id,parent:base.plots[0].nodes[0].id,marks:evidence(b.capture),title:'이미 등록됨',choice:''});expect(automaticOperation(existing,b,after)).toBeNull();
  await render(b);
  expect(get().edges[0]).toMatchObject({method:'auto',shape:'middle',anchor:6,parent:get().nodes[0].id});expect(get().nodes[1]).toMatchObject({title:'협상',titles:{pending:'협상'}});
  expect(get().nodes[0].plans).toBeUndefined();expect(host.querySelector('svg .node.live')?.getAttribute('aria-label')).toContain('협상');expect(panel.savedTravel).not.toHaveBeenCalled();
  const count=forcedReads;await render({...b});expect(forcedReads).toBe(count);expect(get().edges).toHaveLength(1);
  vi.mocked(panel.savedTravel).mockResolvedValue({stage:'stopped',count:1,reason:'제목 확인 중단'});
  await click('대상 확인 및 제목 적용 안내');await act(async()=>{await vi.advanceTimersByTimeAsync(1);});expect(host.textContent).toContain('제타 제목 연동 중단');
  await render(initial);await render(fork(1,3,6,6));expect(get().edges[1]).toMatchObject({method:'auto',shape:'observed-tail',anchor:6,parent:get().nodes[0].id});expect(get().nodes[2].title).toBe('분기 1');
  await render(sample(2,6,at));await render(fork(2,4,6,5));
  expect(get().edges[2]).toMatchObject({parent:get().nodes[1].id,anchor:5,method:'auto'});expect(get().nodes[3].title).toBe('분기 2');expect(get().scenes).toHaveLength(0);
  expect(get().nodes[0].high).toBe(8);expect(host.querySelectorAll('svg .story-point.fork')).toHaveLength(0);expect(host.querySelectorAll('svg .node')).toHaveLength(4);expect(host.querySelectorAll('svg .entry')).toHaveLength(0);
  await click('실행 취소');expect(get().nodes.map(n=>n.title)).toEqual(['원본','협상','분기 1']);expect(get().edges).toHaveLength(2);
});

it('2.6.1 현재 동기화 범위는 단일 체크박스로 고르고 이전 좁은 동의는 다시 켜야 한다',async()=>{
  view=productScene(1);let book=apply(parseBook(undefined),{kind:'root',title:'원본',name:'그룹',marks:evidence(view.capture)});
  const data=productStorage({...book,syncAllTitles:undefined,syncNames:true,syncDatePattern:true} as Book);await productMount();
  const settings=()=>host.querySelector('.product-settings')!;
  const toggle=()=>settings().querySelector('label input[type=checkbox]') as HTMLInputElement;
  expect(toggle().checked).toBe(false);
  expect(settings().textContent).toContain('제타에서 직접 지은 제목도 트리의 이야기 이름으로 변경');
  expect(settings().textContent).not.toContain('기존 날짜 제목도 포함');
  expect(settings().textContent).not.toContain('이 이야기의 현재 제타 제목');
  await act(async()=>toggle().click());book=parseBook(data[KEY]);expect(book.syncAllTitles).toBe(true);expect(toggle().checked).toBe(true);
  await act(async()=>toggle().click());expect(parseBook(data[KEY]).syncAllTitles).toBeUndefined();expect(toggle().checked).toBe(false);
});

it('후보·최종 판정은 일반 안내에서 분리되어 고급 패널에 보이고 같은 JSON이 복사된다',async()=>{
 const candidateTrace={ordinal:2,targetCount:9,previewCount:9,commonIds:9,target:'same',locate:'target',ambiguous:false,insufficient:false,otherInsufficient:true,partialCollision:false,shortApplied:false,decision:'target'} as const;
 const finalTrace={iframeCount:3,visibleIframes:2,destinationBindings:1,otherDocumentBindings:1,duplicateDestination:false,pendingOther:false,unresolved:0,roomCompetitors:1,auxiliaryFrames:1,frameDecision:'room-competitor',finalFramesBound:false,sourceNode:true,sourceTitle:true,destinationVerified:true,nativeButtonVerified:true,frameBound:true,frameConnected:true,competingFrame:true,roomContainsFrame:true,titleFramesBound:false,preservationReady:false,finalDecision:'manual',automatic:false,reason:'competing-frame'} as const;
 const titleTrace={reason:'title-opener-missing',started:false,submitted:false,submissionUncertain:false,targetBound:true,otherVisible:false,otherSameRoom:false,competing:false,skip:true,recheck:'blocked',stop:'competing-frame'} as const;
 vi.mocked(panel.savedTravel).mockResolvedValue({stage:'found',count:2,candidateTrace,finalTrace,titleTrace});
 const writeText=vi.fn(async(_s:string)=>{});Object.defineProperty(navigator,'clipboard',{configurable:true,value:{writeText}});
 await act(async()=>root.render(<CheckpointSearch request={{expectedTabId:2,expectedDoc:'top',node:'local',run:'fixture'}} close={()=>{}} manual={()=>{}}/>));
 await act(async()=>{await vi.advanceTimersByTimeAsync(1);});
 const advanced=[...host.querySelectorAll('details')].find(d=>d.querySelector('summary')?.textContent==='고급 진단')!;advanced.open=true;
 for(const [name,trace] of [['후보 비교 진단',candidateTrace],['최종 이어하기 진단',finalTrace],['제목 처리 진단',titleTrace]] as const){
   const b=advanced.querySelector<HTMLButtonElement>('button[aria-label="'+name+' 복사"]')!,d=b.closest('details')!;d.open=true;
   expect(JSON.parse(d.querySelector('pre')!.textContent!)).toEqual(trace);
   await act(async()=>b.click());expect(JSON.parse(writeText.mock.lastCall![0])).toEqual(trace);
 }
});
