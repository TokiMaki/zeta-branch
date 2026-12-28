// @vitest-environment jsdom
import {act} from 'react';
import {createRoot} from 'react-dom/client';
import {afterEach,expect,it,vi} from 'vitest';
import {Product} from '../src/ui/product/Product';
import {queryDashboard} from '../src/application/panel';
import {apply,KEY,parseBook} from '../src/product/model';
import {evidence} from '../src/product/identity';
import {roomFingerprint,verifiedRoomMarks} from '../src/product/room';
import {tryLearn} from '../src/product/repository';
import {setup} from './backgroundFixture';

const h=(n:number)=>n.toString(16).padStart(64,'0');
const series=(from:number,to:number,seed=0)=>Array.from({length:to-from+1},(_,j)=>({i:from+j,h:h(from+j+seed)}));
afterEach(()=>{vi.useRealTimers();vi.unstubAllGlobals();vi.resetModules();});

it('등록된 실제 활성 방의 진행 → 패널 강제 재수집 → 새 창 보강 → 재시작; 미리보기·중지·독립 표본 변경은 저장 안 함',async()=>{
  const x=await setup(0,13),address='https://zeta-ai.io/ko/rooms/00000000-0000-4000-8000-00000000000a',key=(await roomFingerprint(address))!;
  const initial=series(0,13);let book=apply(parseBook(undefined),{kind:'root',name:'모음',title:'현재',marks:initial,roomKey:key}),writes=0;
  // 구버전: 최신 범위를 이미 봤지만 높은 위치만 기록된 상태도 다시 복구해야 한다.
  book.plots[0].nodes[0].high=49;
  const orig=x.sent.getMockImplementation()!;
  x.sent.mockImplementation(async(id,m,target)=>m.kind==='room-active-key'?{ok:true,value:key}:
    m.kind==='room-chat-clear'?{ok:true,value:true}:orig(id,m,target));
  Object.assign(chrome.storage.local,{get:async()=>({[KEY]:book}),set:async(o:Record<string,unknown>)=>{book=parseBook(o[KEY]);writes++;}});
  Object.assign(chrome.storage,{onChanged:{addListener:vi.fn(),removeListener:vi.fn()}});
  Object.assign(chrome.windows,{getCurrent:async()=>({id:1,focused:true})});
  Object.assign(chrome.runtime,{sendMessage:(m:unknown)=>x.send(m,{id:'ext',url:'chrome-extension://ext/sidepanel.html'})});
  Object.defineProperty(navigator,'locks',{configurable:true,value:{request:async(_k:string,fn:()=>unknown)=>fn()}});
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT',true);
  const host=document.createElement('div');let root=createRoot(host);
  const render=async(v:Awaited<ReturnType<typeof queryDashboard>>)=>act(async()=>root.render(<Product view={v} busy={false} warning="" diagnostics={()=>{}} refresh={()=>{}} toggle={()=>{}}/>));
  const tick=()=>act(async()=>{await vi.advanceTimersByTimeAsync(350);});
  try{
    x.changeRoot(address);x.move(35,49);
    const before=await queryDashboard();expect(before.roomKey).toBe(key);expect(evidence(before.capture)).toEqual(series(35,49));
    await render(before);await tick();await act(async()=>{await vi.waitFor(()=>expect(writes).toBe(1));});
    const retained=book.plots[0].nodes[0].marks;expect(retained).toHaveLength(24);
    expect(retained.slice(0,6)).toEqual(initial.slice(0,6));expect(retained.slice(-15)).toEqual(series(35,49));
    await act(async()=>root.unmount());root=createRoot(host);await render(await queryDashboard());await tick();
    expect(writes).toBe(1);expect(host.querySelector('.node.live')?.getAttribute('aria-label')).toBe('현재 · 현재');
    x.move(50,63);const ahead=await queryDashboard();await render({...ahead,observationIntent:false});await tick();expect(writes).toBe(1);
    await render({...ahead,branchPending:'pending'});await tick();expect(writes).toBe(1);
    x.setTop('saved-rooms');x.setScreen('preview');await render(await queryDashboard());await tick();expect(writes).toBe(1);
    x.setTop('main');x.setScreen('chat');await render(await queryDashboard());x.move(51,64);await tick();
    // 두 채팅 창에서 서로 다른 부분을 봤다면 첫 표본과 둘째 표본을 합치지 않는다.
    expect(writes).toBe(1);expect(book.plots[0].nodes[0].marks).toEqual(retained);
    // 같은 활성 방에서 장기간 대화: 압축된 과거의 빈 구간은 덮지 않고 확실한 최신 꼬리만 전진한다.
    for(const [i,[first,last]] of [[36,50],[15,60],[51,90],[190,200]].entries()){
      x.move(first,last);const visible=await queryDashboard(true);expect(evidence(visible.capture).at(-1)?.i).toBe(last);
      await render(visible);await tick();await act(async()=>{await vi.waitFor(()=>expect(writes).toBe(i+2));});
      const n=book.plots[0].nodes[0];expect(n.high).toBe(last);expect(n.marks.length).toBeLessThanOrEqual(24);
      expect(n.marks.slice(0,6)).toEqual(initial.slice(0,6));expect(n.marks.at(-1)).toEqual({i:last,h:h(last)});
      if(i===1)expect(n.marks.every(m=>m.i<15||m.i>=35)).toBe(true);
    }
    const latest=book.plots[0].nodes[0].marks;
    x.move(0,5);await render(await queryDashboard());await tick();
    x.move(190,200);await render(await queryDashboard());await tick();
    expect(writes).toBe(5);expect(book.plots[0].nodes[0].marks).toEqual(latest);
  }finally{await act(async()=>root.unmount());}
});

it('현재 방의 안전한 최신 꼬리만 보강하고, 과거 노드·책갈피 위치와 타 소유자 보호를 유지한다',()=>{
  const root=apply(parseBook(undefined),{kind:'root',name:'모음',title:'원본',marks:series(0,13),roomKey:h(999)});
  const p=root.plots[0];const b=apply(root,{kind:'branch',plot:p.id,parent:p.nodes[0].id,title:'다른 방',choice:'',marks:series(0,5,1000)});
  const [n,other]=b.plots[0].nodes;
  b.plots[0].scenes.push({id:crypto.randomUUID(),node:other.id,title:'책갈피',memo:'',index:50,idHash:h(500),textHash:h(1234),witness:series(0,5,1000),created:1});
  const accept=(cur:typeof n.marks,prior=cur,key=n.roomKey!)=>verifiedRoomMarks(b.plots,n.id,key,prior,cur);
  expect(accept(series(11,15))).toEqual(series(0,15));
  const replaced=series(11,16);replaced[0].h=h(900);
  expect(accept(replaced)).toEqual(series(0,16)); // 오래된 #11을 새 ID로 덮지 않고 최신 #14..16만 추가
  const shifted=[{i:20,h:h(12)},...series(21,23,700)];
  expect(accept(shifted)).toEqual([...n.marks,...series(21,23,700)]); // 과거 #12의 ID를 #20에 복제하지 않음
  const mixed=[{i:11,h:h(12)},{i:12,h:h(13)},{i:13,h:h(900)},...series(14,16,700)];
  expect(accept(mixed)).toBeNull(); // 서로 다른 시점의 위치를 연결해 허위 공백을 만들지 않음
  b.plots[0].scenes.push({id:crypto.randomUUID(),node:n.id,title:'옛 위치',memo:'보존',index:20,idHash:h(220),textHash:h(1236),witness:series(17,19,200),created:1});
  const oldScene=structuredClone(b.plots[0].scenes[1]),fresh=series(20,23,700);
  const updated=apply(b,{kind:'learn',plot:p.id,node:n.id,roomKey:n.roomKey,prior:fresh,marks:fresh});
  expect(updated.plots[0].nodes[0].marks).toEqual([...n.marks,...fresh.slice(1)]);
  expect(updated.plots[0].scenes[1]).toEqual(oldScene);
  for(const collision of [h(12),h(1001),h(500)]){
    const now=series(11,16);now[5].h=collision;expect(accept(now)).toBeNull();
  }
  const disjoint=series(40,55);expect(accept(disjoint,series(41,56))).toBeNull();expect(accept(disjoint,disjoint,h(777))).toBeNull();
  expect(accept([...disjoint,disjoint[0]])).toBeNull();
  const old=JSON.stringify(b);
  expect(()=>apply(b,{kind:'learn',plot:p.id,node:n.id,roomKey:n.roomKey,prior:disjoint,marks:series(41,56)})).toThrow();
  expect(JSON.stringify(b)).toBe(old);
});

it('현재 이동의 로컬 보강: 저장 잠금 정체와 revision 경합은 기다리거나 과거 기록을 덮지 않는다',async()=>{
  const key=h(998),marks=series(0,4),current=series(110,115);
  let book=apply(parseBook(undefined),{kind:'root',name:'모음',title:'원본',marks,roomKey:key});
  let busy=true,fail=false,writes=0;
  vi.stubGlobal('chrome',{storage:{local:{get:async()=>({[KEY]:book}),set:async(o:Record<string,unknown>)=>{if(fail)throw Error();book=parseBook(o[KEY]);writes++;}}}});
  Object.defineProperty(navigator,'locks',{configurable:true,value:{request:async(_name:string,options:{ifAvailable:boolean},fn:(lock:object|null)=>unknown)=>{
    expect(options).toEqual({ifAvailable:true});return fn(busy?null:{name:KEY,mode:'exclusive'});
  }}});
  const p=book.plots[0],op=vi.fn(async()=>({kind:'learn' as const,plot:p.id,node:p.nodes[0].id,prior:current,marks:current,roomKey:key}));
  expect((await tryLearn(book.revision,op)).status).toBe('busy');expect(op).not.toHaveBeenCalled();
  busy=false;expect((await tryLearn(book.revision-1,op)).status).toBe('changed');expect(op).not.toHaveBeenCalled();expect(writes).toBe(0);
  fail=true;expect((await tryLearn(book.revision,op)).status).toBe('failed');expect(writes).toBe(0);expect(book.plots[0].nodes[0].marks).toEqual(marks);
  fail=false;expect((await tryLearn(book.revision,op)).status).toBe('saved');expect(writes).toBe(1);
  expect(book.plots[0].nodes[0].marks).toEqual([...marks,...current]);
});
