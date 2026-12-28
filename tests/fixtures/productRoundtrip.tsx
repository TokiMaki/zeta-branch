// 실제 제품 패널, 서비스 워커 및 상위 DOM 어댑터를 한 기록으로 연결한다. 네이티브 사용자 입력·자식 프레임·Chrome API만 합성한다.
import {act} from 'react';
import {createRoot} from 'react-dom/client';
import {expect,vi} from 'vitest';
import type {setup} from '../backgroundFixture';
import {Product} from '../../src/ui/product/Product';
import {queryDashboard} from '../../src/application/panel';
import {KEY,type Book} from '../../src/product/model';

type Trip={title:string;source:string;offset:number;first:boolean};
export async function productRoundtrip(x:Awaited<ReturnType<typeof setup>>,read:()=>Book,setTrip:(t:Trip)=>void,counters:()=>Record<string,number>,shortRoom?:(offset:number)=>void){
  const hash=(n:number)=>n.toString(16).padStart(64,'0'),tick=(n=10)=>vi.setSystemTime(Date.now()+n);
  const sender={id:'ext',url:'chrome-extension://ext/sidepanel.html'},requests:string[]=[];
  Object.assign(chrome.windows,{getCurrent:async()=>({id:1,focused:true})});
  type Listener=(d:Record<string,unknown>,area:string)=>void;
  const listeners=new Set<Listener>(),persist=chrome.storage.local.set.bind(chrome.storage.local);
  Object.assign(chrome.storage,{onChanged:{addListener:(fn:Listener)=>listeners.add(fn),removeListener:(fn:Listener)=>listeners.delete(fn)}});
  Object.assign(chrome.storage.local,{set:async(items:Record<string,unknown>)=>{await persist(items);if(KEY in items)listeners.forEach(fn=>fn({[KEY]:{newValue:items[KEY]}},'local'));}});
  Object.assign(chrome.runtime,{sendMessage:async(m:{kind:string;protocol:string})=>{
    if(m.protocol!=='zeta-branch-panel-1')return {ok:true};
    requests.push(m.kind);return x.send(m,sender);
  }});
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT',true);
  const host=document.createElement('div');let root=createRoot(host);
  const poll=async()=>{const v=await queryDashboard();await act(async()=>root.render(<Product view={v} busy={false} warning="" diagnostics={()=>{}} refresh={()=>{}} toggle={()=>{throw Error('관찰 버튼은 기본 흐름이 아니다');}}/>));return v;};
  const click=async(label:string)=>{const button=[...host.querySelectorAll('button')].find(b=>b.textContent===label);expect(button,label).toBeDefined();expect(button!.disabled,label).toBe(false);await act(async()=>button!.click());};
  const choose=async(label:string)=>{const el=[...host.querySelectorAll('[role=button]')].find(e=>e.getAttribute('aria-label')===label);expect(el,label).toBeDefined();await act(async()=>{el!.dispatchEvent(new MouseEvent('click',{bubbles:true}));});};
  const live=()=>host.querySelector('.node.live')?.getAttribute('aria-label'),plot=()=>read().plots[0],active=(name:string)=>expect(live(),host.textContent??name).toBe(name+' · 현재');
  const fork=async(anchor:number,offset:number,title:string)=>{
    const prev=plot().edges.length;tick();const input=x.signal(),f=x.sender(),c=x.capture(),r=c.rows.find(q=>q.index===anchor)!;
    const owner={...f,tab:{...f.tab!,active:true}},row={index:r.index,idHash:r.idHash,special:false,activeSlide:false};
    expect((await x.send({protocol:'zeta-branch-pair-1',right:{...input,kind:'contextmenu',seq:1,command:false,row},command:{...input,seq:2,row:null},session:'s-'+f.documentId,contextHash:c.contextHash,textHash:r.textHash},owner)).ok,'사용자가 입력한 명령 쌍').toBe(true);
    const watch=x.sent.mock.calls.filter(q=>q[1].kind==='branch-popup-watch'&&q[2].documentId===f.documentId).at(-1)![1] as unknown as {run:string};
    for(const step of ['shown','confirm'])expect((await x.send({protocol:'zeta-restart-popup-1',run:watch.run,at:Date.now(),step},owner)).ok).toBe(true);
    tick();shortRoom?.(offset);x.replace(0,anchor);x.mapRows(a=>({...a,idHash:hash(offset+a.index)}));x.childCommit();
    for(let i=0;i<4&&plot().edges.length===prev;i++){tick(40);await poll();}
    expect(plot().edges,host.querySelector('details pre')?.textContent??title).toHaveLength(prev+1);await poll();active(title);
  };
  const move=async(dest:Trip)=>{
    setTrip(dest);const before=requests.filter(n=>n==='saved-start').length;
    await choose(dest.title);expect(requests.filter(n=>n==='saved-start')).toHaveLength(before);
    await click('이 대화로 이동');
    await act(async()=>{await vi.advanceTimersByTimeAsync(1200);});await poll();expect(host.querySelector('.node.live')).toBeTruthy();expect(host.textContent).not.toContain('현재 대화 등록');
    x.focus(-1);await poll();expect(host.querySelector('.node.live')).toBeTruthy();const writes=x.sent.mock.calls.filter(c=>['saved-next','saved-open','saved-final','saved-first-step','saved-title-apply'].includes(c[1].kind)).length;
    await act(async()=>{await vi.advanceTimersByTimeAsync(3600);});expect(x.sent.mock.calls.filter(c=>['saved-next','saved-open','saved-final','saved-first-step','saved-title-apply'].includes(c[1].kind))).toHaveLength(writes);x.focus(1);await poll();
    for(let i=0;i<26&&!host.textContent?.includes('목적지 대화 도착 확인');i++){await act(async()=>{await vi.advanceTimersByTimeAsync(1200);});await poll();expect(host.querySelector('.node.live')).toBeTruthy();expect(host.textContent).not.toContain('현재 대화 등록');}
    expect(host.textContent,'목적지 도착').toContain('목적지 대화 도착 확인');expect(requests.filter(n=>n==='saved-start')).toHaveLength(before+1);
    await poll();active(dest.title);
  };
  try{
    await poll();await click('현재 대화 등록');await click('저장');for(let i=0;i<20&&!live();i++){await act(async()=>{await vi.advanceTimersByTimeAsync(25);});await poll();}active('원본');
    expect(x.session['zeta.observe.1']).toBe(true);expect(requests).not.toContain('toggle');
    if(shortRoom){
      await fork(0,100,'분기 1');await move({title:'원본',source:'분기 1',offset:0,first:true});
      expect(counters()).toEqual({save:1,done:1,discard:0,final:1});
      await move({title:'분기 1',source:'원본',offset:100,first:false});
      expect(counters()).toEqual({save:1,done:1,discard:0,final:2});return;
    }
    tick();x.move(0,14);await poll();await act(async()=>{await vi.advanceTimersByTimeAsync(280);});
    await fork(10,100,'분기 1');await fork(10,200,'분기 2');
    expect(plot().edges.map(e=>[e.anchor,e.shape])).toEqual([[10,'middle'],[10,'observed-tail']]);
    await move({title:'원본',source:'분기 2',offset:0,first:true});
    expect(counters()).toEqual({save:1,done:1,discard:0,final:1});
    expect(plot().nodes[2].firstSave).toEqual({name:'분기 2',status:'submitted'});
    await fork(10,300,'분기 3');expect(plot().edges.map(e=>e.parent)).toEqual([plot().nodes[0].id,plot().nodes[1].id,plot().nodes[0].id]);
    await move({title:'분기 2',source:'분기 3',offset:200,first:false});
    expect(plot().nodes[2]).toMatchObject({firstSave:{name:'분기 2',status:'verified'},titles:{hint:'분기 2'}});
    expect(counters()).toEqual({save:1,done:1,discard:0,final:2});
    await click('책갈피 추가');await click('책갈피 저장');expect(plot().scenes,host.querySelector('[role=alert]')?.textContent??'책갈피').toHaveLength(1);const mark=plot().scenes[0];expect(mark.node).toBe(plot().nodes[2].id);
    await choose('분기 2 · 현재');const bookmark=host.querySelector('.story-bookmarks button[aria-label="'+mark.title+' · #'+mark.index+'"]');expect(bookmark).not.toBeNull();await act(async()=>bookmark!.dispatchEvent(new MouseEvent('click',{bubbles:true})));expect(x.sent.mock.calls.filter(q=>q[1].kind==='scene-jump')).toHaveLength(0);
    await click('이 책갈피로 이동');expect(host.textContent).toContain('검증한 메시지로 스크롤했어요');
    expect(x.sent.mock.calls.filter(q=>q[1].kind==='scene-jump')).toHaveLength(1);
    const saved=JSON.stringify(read());await act(async()=>root.unmount());root=createRoot(host);await poll();active('분기 2');
    expect(host.querySelectorAll('.node')).toHaveLength(4);expect(host.querySelectorAll('svg .scene')).toHaveLength(0);expect(host.querySelectorAll('.node.live .bookmark-badge')).toHaveLength(1);
    expect(JSON.stringify(read())).toBe(saved);expect(plot().nodes[0].high).toBe(14);expect(requests).not.toContain('toggle');
  }finally{await act(async()=>root.unmount());}
}
