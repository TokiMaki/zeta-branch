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
  return {...actual, queryDashboard:vi.fn(),setObservation:vi.fn(),resetBranch:vi.fn(),listSnapshots:vi.fn(),clearSnapshots:vi.fn(),deleteSnapshot:vi.fn()};
});
const hash=(n:number)=>n.toString(16).padStart(64,'0');
const cap=(n:number)=>({screen:'chat' as const,rows:[{index:1,idHash:hash(1),textHash:hash(n),textLength:4,slideCount:0,activeSlide:false,normalized:true,special:false}],
  rooms:[],collectedAt:123,visible:true,contextHash:null,warnings:[]});
const snap=(i:number):Snapshot=>({id:'s'+i,name:'로컬 이름 '+i,createdAt:i,capture:cap(i)});
const dashboard=(i=2):Dashboard=>({tabId:i,screen:'chat',frames:[],selectedFrameId:7,capture:cap(1),observing:true,stats:{...emptyCounts(),unique:1},events:[],warnings:[]});
const events=()=>{const fns=new Set<()=>void>();return {addListener:(f:()=>void)=>fns.add(f),removeListener:(f:()=>void)=>fns.delete(f),emit:()=>fns.forEach(f=>f())};};
let activations:ReturnType<typeof events>,host:HTMLDivElement,root:Root;
let view:Dashboard,items:Snapshot[];
const query=vi.mocked(panel.queryDashboard);
async function mount(){await act(async()=>root.render(<App/>));}
const button=(s:string)=>{const b=[...host.querySelectorAll('button')].find(x=>x.textContent===s);if(!b)throw Error('버튼 없음: '+s);return b;};
const click=async(s:string)=>{await act(async()=>button(s).click());};
beforeEach(()=>{
  vi.useFakeTimers();vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT',true);
  activations=events();vi.stubGlobal('chrome',{tabs:{onActivated:activations,onUpdated:events()},storage:{onChanged:events()}});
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
