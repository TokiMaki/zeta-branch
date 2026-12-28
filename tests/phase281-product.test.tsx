// @vitest-environment jsdom
import {act} from 'react';
import {createRoot} from 'react-dom/client';
import {afterEach,expect,it,vi} from 'vitest';
import {App} from '../src/ui/diagnostics/App';
import {evidence} from '../src/product/identity';
import {apply,parseBook,KEY} from '../src/product/model';
import {roomFingerprint} from '../src/product/room';
import {setup} from './backgroundFixture';

const address=(n:number)=>'https://zeta-ai.io/ko/rooms/00000000-0000-4000-8000-'+n.toString().padStart(12,'0');
const hash=(n:number)=>n.toString(16).padStart(64,'0');
afterEach(()=>{vi.useRealTimers();vi.unstubAllGlobals();vi.resetModules();document.body.replaceChildren();});
it.each([0,1,2,8])('실제 App/저장/배경: 혼합 기록에서 새 방의 일반 메시지 %d개도 등록한다',async count=>{
  const x=await setup(),start=(await x.panel()).value!,m=evidence(start.capture);
  let book=apply(parseBook(undefined),{kind:'root',name:'이전 세계',title:'원본 A',marks:m,roomKey:(await roomFingerprint(address(1)))!},9000);
  const old=book.plots[0],shift=(n:number)=>m.map(r=>({...r,h:hash(r.i+n)}));
  book=apply(book,{kind:'branch',plot:old.id,parent:old.nodes[0].id,title:'기존 갈래',choice:'보존',marks:shift(1000)},9001);
  book=apply(book,{kind:'root',name:'미연결 모음',title:'레거시 C',marks:shift(2000)},9002);
  const original=structuredClone(book);
  let live=address(1),listener:(id:number,info:chrome.tabs.TabChangeInfo)=>void=()=>{};
  const orig=x.sent.getMockImplementation()!;x.sent.mockImplementation(async(id,msg,target)=>
    msg.kind==='room-active-key'?{ok:true,value:await roomFingerprint(live)}:msg.kind==='room-chat-clear'?{ok:true,value:true}:orig(id,msg,target));
  const storeListeners=new Set<(d:Record<string,unknown>,area:string)=>void>();
  Object.assign(chrome.storage.local,{get:async()=>({[KEY]:book}),set:async(o:Record<string,unknown>)=>{book=parseBook(o[KEY]);for(const changed of storeListeners)changed({[KEY]:{}},'local');}});
  Object.assign(chrome.storage,{onChanged:{addListener:(f:typeof storeListeners extends Set<infer T>?T:never)=>storeListeners.add(f),removeListener:(f:typeof storeListeners extends Set<infer T>?T:never)=>storeListeners.delete(f)}});
  Object.assign(chrome.windows,{getCurrent:async()=>({id:1,focused:true})});
  Object.assign(chrome.tabs,{onUpdated:{addListener:(f:typeof listener)=>listener=f,removeListener:vi.fn()}});
  for(const e of [chrome.tabs.onRemoved,chrome.tabs.onActivated,chrome.windows.onFocusChanged])Object.assign(e,{removeListener:vi.fn()});
  let latestQuery:Promise<unknown>|undefined;
  Object.assign(chrome.runtime,{sendMessage:(v:{kind?:string})=>{const response=x.send(v,{id:'ext',url:'chrome-extension://ext/sidepanel.html'});if(v.kind==='query')latestQuery=response;return response;}});
  Object.defineProperty(navigator,'locks',{configurable:true,value:{request:async(_k:string,fn:()=>unknown)=>fn()}});
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT',true);
  const host=document.createElement('div'),root=createRoot(host);
  const poll=async()=>act(async()=>{await vi.advanceTimersByTimeAsync(6100);
    // 실제 Node webcrypto는 fake timer 시각으로 끝나지 않는다. 최신 배경 응답까지 기다린 뒤 UI를 검증한다.
    for(let n=0;n<4;n++){const pending=latestQuery;await pending;await vi.advanceTimersByTimeAsync(1);if(pending===latestQuery)break;}
  });
  const click=async(label:string)=>{const b=[...host.querySelectorAll('button')].find(e=>e.textContent===label);expect(b,label+' · '+host.textContent).toBeDefined();expect(b!.disabled,label).toBe(false);await act(async()=>b!.click());};
  const active=()=>host.querySelector('.node.live')?.getAttribute('aria-label');
  try{
    x.address(live);await act(async()=>root.render(<App product/>));await poll();expect(active()).toBe('원본 A · 현재');
    live=address(3);await act(async()=>{x.address(live);x.replace(0,count-1);x.mapRows(r=>({...r,idHash:hash(r.index+3000)}));listener(1,{url:live});});await poll();
    expect(host.querySelector('svg .node')).toBeNull();
    await click('현재 대화 등록');await poll();if(count<3)expect(host.textContent).toContain('새 대화가 맞으면 그대로 저장');await click('저장');await poll();
    expect(book.plots).toHaveLength(3);expect(book.plots.slice(0,2)).toEqual(original.plots);expect(book.plots[2].nodes[0].roomKey).toBe(await roomFingerprint(live));
    expect(active()).toBe('원본 · 현재');expect(host.querySelectorAll('svg .node')).toHaveLength(1);
    expect(host.querySelector('[aria-label="이야기 모음 선택"]')).toBeNull();
    if(count===8){
      const second=book.plots[2].id,move=async(which:number,tab=1)=>{live=address(which);await act(async()=>{
        x.related();x.setTop('main');x.setScreen('chat');x.show();x.activate(tab);x.changeRoot(live);x.replace(0,which===1?12:count-1);x.mapRows(row=>({...row,idHash:hash(row.index+(which===1?0:3000))}));listener(tab,{url:live});});await poll();};
      await move(1);expect(active()).toBe('원본 A · 현재');expect(host.querySelectorAll('svg .node')).toHaveLength(2);
      const node=host.querySelector('.node.live');await poll();expect(host.querySelector('.node.live')).toBe(node);
      const child=host.querySelector<SVGGElement>('.node[aria-label="기존 갈래"]')!;await act(async()=>child.dispatchEvent(new MouseEvent('click',{bubbles:true})));await click('이름 및 메모 편집');expect(host.querySelector('[aria-label="등록 및 편집"]')).not.toBeNull();
      await move(3,2);expect(active()).toBe('원본 · 현재');expect(host.querySelector('[aria-label="등록 및 편집"]')).toBeNull();expect(host.textContent).not.toContain('기존 갈래');
      await move(1,1);expect(active()).toBe('원본 A · 현재');expect(host.querySelector('[aria-label="등록 및 편집"]')).not.toBeNull();
      const field=host.querySelector<HTMLInputElement>('[aria-label="등록 및 편집"] input')!;await act(async()=>{Object.getOwnPropertyDescriptor(HTMLInputElement.prototype,'value')!.set!.call(field,'편집 중 이름');field.dispatchEvent(new Event('input',{bubbles:true}));});
      await click('＋');const camera=host.querySelector('.tree svg g')?.getAttribute('transform');
      await act(async()=>window.dispatchEvent(new Event('focus')));await poll();expect(host.querySelector<HTMLInputElement>('[aria-label="등록 및 편집"] input')?.value).toBe('편집 중 이름');
      await act(async()=>x.focus(-1));await poll();expect(active()).toBe('원본 A · 현재');expect(host.querySelectorAll('svg .node')).toHaveLength(2);expect(host.textContent).not.toContain('현재 대화 등록');
      expect(host.querySelector<HTMLInputElement>('[aria-label="등록 및 편집"] input')?.value).toBe('편집 중 이름');expect(host.querySelector('.tree svg g')?.getAttribute('transform')).toBe(camera);expect(host.querySelector('.node[aria-pressed="true"]')?.getAttribute('aria-label')).toBe('기존 갈래');
      const moveButton=[...host.querySelectorAll('button')].find(b=>b.textContent==='이 대화로 이동');expect(moveButton?.disabled).toBe(true);
      await act(async()=>x.focus(1));await poll();expect(active()).toBe('원본 A · 현재');expect(host.querySelector('[role="alert"]')).toBeNull();expect(host.querySelector<HTMLInputElement>('[aria-label="등록 및 편집"] input')?.value).toBe('편집 중 이름');expect(host.querySelector('.tree svg g')?.getAttribute('transform')).toBe(camera);
      // 진행 중인 이전 탭의 오래된 수집을 보류하고 새 탭 전환과 경합시킨다.
      const pause=x.holdCapture();await act(async()=>{const old=vi.advanceTimersByTimeAsync(1801);await pause.entered;
        live=address(3);x.activate(2);x.changeRoot(live);x.replace(0,count-1);x.mapRows(row=>({...row,idHash:hash(row.index+3000)}));pause.release();await old;});await poll();expect(active()).toBe('원본 · 현재');expect(host.textContent).not.toContain('원본 A');
      await act(async()=>{x.address('https://zeta-ai.io/');x.hide();x.setTop('main');listener(2,{url:'https://zeta-ai.io/'});});await poll();expect(host.querySelector('svg .node')).toBeNull();expect(host.textContent).toContain('제타에서 대화방에 들어가 주세요');
      await act(async()=>{x.unrelated();listener(2,{url:'https://example.invalid/'});});await poll();expect(host.querySelector('svg .node')).toBeNull();expect(host.querySelector('[aria-label="등록 및 편집"]')).toBeNull();
      await move(3,2);expect(active()).toBe('원본 · 현재');expect(book.plots).toHaveLength(3);expect(book.plots[2].id).toBe(second);expect(host.textContent).not.toContain('현재 대화 등록');
    }
  }finally{await act(async()=>root.unmount());}
});
