// @vitest-environment jsdom
import {act} from 'react';
import {createRoot,type Root} from 'react-dom/client';
import {afterEach,beforeEach,expect,it,vi} from 'vitest';
import {App} from '../src/ui/diagnostics/App';
import * as panel from '../src/application/panel';
import {emptyCounts,type Dashboard} from '../src/application/observation';
import type {Snapshot} from '../src/domain/message/model';

vi.mock('../src/application/panel',async(importOriginal)=>{
  const actual=await importOriginal<typeof import('../src/application/panel')>();
  return {...actual, queryDashboard:vi.fn(),setObservation:vi.fn(),resetBranch:vi.fn(),clearReview:vi.fn(),listSnapshots:vi.fn(),clearSnapshots:vi.fn(),deleteSnapshot:vi.fn()};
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
  await mount();expect(host.textContent).toContain('contextmenu');expect(host.textContent).toContain('우클릭 기준점 후보 (5초)6');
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
  if(tail){expect(content).toContain('관찰 행 수 감소없음');expect(content).toContain('사용자 확인 필요');}
  expect(content).toContain('부모·자식 관계는 미확정');
});

it('채팅 프레임이 준비되지 않으면 3회까지만 재개를 확인하고 수동 재수집과 직접 중지가 가능하다',async()=>{
  view={...view,observationIntent:true,observationStatus:'unavailable',observing:false,capture:null};await mount();
  expect(host.textContent).toContain('자동 재개 중');
  for(let i=0;i<4;i++)await act(async()=>{await vi.advanceTimersByTimeAsync(1850);});
  expect(query).toHaveBeenCalledTimes(3);expect(host.textContent).toContain('자동 재개 실패');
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
  expect(query).toHaveBeenCalledTimes(3);expect(host.textContent).toContain('자동 재개 실패');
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
  expect(host.textContent).not.toContain('자동 재개 실패');expect(query).toHaveBeenCalledTimes(calls);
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
  await tick();await tick();expect(host.textContent).toContain('자동 재개 실패');const calls=query.mock.calls.length;
  await waitMs(60_000);expect(query).toHaveBeenCalledTimes(calls);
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
  await tick();await tick();expect(query).toHaveBeenCalledTimes(after);expect(host.textContent).not.toContain('자동 재개 실패');
  view=dashboard();await waitMs(12_000);expect(host.textContent).toContain('2 / 7');
});

it('세 번의 보조 상태 확인이 불가해도 배경의 독립된 재검증 기회가 남는다',async()=>{
  const g=browserGate();g.focus(false);view=away();await mount();const n=query.mock.calls.length;
  for(let i=0;i<3;i++)g.get.mockRejectedValueOnce(Error('synthetic-window-probe'));g.focus(true);view=dashboard();
  await waitMs(20_000);expect(query).toHaveBeenCalledTimes(n);
  await waitMs(7_000);expect(query).toHaveBeenCalledTimes(n+1);expect(host.textContent).toContain('2 / 7');
});
