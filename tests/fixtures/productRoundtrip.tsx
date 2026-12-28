// 실제 제품 패널, 서비스 워커 및 상위 DOM 어댑터를 한 기록으로 연결한다. 네이티브 사용자 입력·자식 프레임·Chrome API만 합성한다.
import {act} from 'react';
import {createRoot} from 'react-dom/client';
import {expect,vi} from 'vitest';
import type {setup} from '../backgroundFixture';
import {Product} from '../../src/ui/product/Product';
import {queryDashboard} from '../../src/application/panel';
import type {Status} from '../../src/product/savedJourney';
import {KEY,type Book} from '../../src/product/model';

// 실제 패널의 현재 위치 표시가 마지막 이동 상태와 독립적으로 가리키는 노드를 검사한다.
export async function checkLandingHighlight(x:Awaited<ReturnType<typeof setup>>,title:string){
  const v=(await x.panel()).value;
  expect(v?.screen).toBe('chat');expect(v?.roomKey).toBeTruthy();
  Object.assign(chrome.storage,{onChanged:{addListener:()=>{},removeListener:()=>{}}});
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT',true);
  const host=document.createElement('div'),root=createRoot(host);
  try{
    await act(async()=>root.render(<Product view={v!} panelTab={1} busy={false} warning="" diagnostics={()=>{}} refresh={()=>{}} toggle={()=>{}}/>));
    expect(host.querySelector('.node.live')?.getAttribute('aria-label'),host.textContent??'현재 위치').toBe(title+' · 현재');
  }finally{await act(async()=>root.unmount());}
}

export type Trip={title:string;source:string;offset:number;first:boolean;window?:[number,number,number];tokens?:number[];scenario?:string};
export async function productRoundtrip(x:Awaited<ReturnType<typeof setup>>,read:()=>Book,setTrip:(t:Trip)=>void,counters:()=>Record<string,number>,shortRoom?:(offset:number)=>void,evolving=false,departureRoom?:(offset:number)=>void,departureMode='',onStart?:()=>void|Promise<void>){
  const hash=(n:number)=>n.toString(16).padStart(64,'0'),tick=(n=10)=>vi.setSystemTime(Date.now()+n);
  const sender={id:'ext',url:'chrome-extension://ext/sidepanel.html'},requests:string[]=[],departureTraces:NonNullable<Status['sourceTrace']>[]=[];
  Object.assign(chrome.windows,{getCurrent:async()=>({id:1,focused:true})});
  type Listener=(d:Record<string,unknown>,area:string)=>void;
  const listeners=new Set<Listener>(),persist=chrome.storage.local.set.bind(chrome.storage.local);
  Object.assign(chrome.storage,{onChanged:{addListener:(fn:Listener)=>listeners.add(fn),removeListener:(fn:Listener)=>listeners.delete(fn)}});
  Object.assign(chrome.storage.local,{set:async(items:Record<string,unknown>)=>{await persist(items);if(KEY in items)listeners.forEach(fn=>fn({[KEY]:{newValue:items[KEY]}},'local'));}});
  Object.assign(chrome.runtime,{sendMessage:async(m:{kind:string;protocol:string})=>{
    if(m.protocol!=='zeta-branch-panel-1')return {ok:true};
    requests.push(m.kind);if(m.kind==='saved-start')await onStart?.();const reply=await x.send(m,sender);
    const trace=(reply.value as unknown as Status|undefined)?.sourceTrace;if(trace)departureTraces.push(structuredClone(trace));return reply;
  }});
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT',true);
  const host=document.createElement('div');let root=createRoot(host);
  const poll=async()=>{const v=await queryDashboard();await act(async()=>root.render(<Product view={v} busy={false} warning="" diagnostics={()=>{}} refresh={()=>{}} toggle={()=>{throw Error('관찰 버튼은 기본 흐름이 아니다');}}/>));return v;};
  const click=async(label:string)=>{const button=[...host.querySelectorAll('button')].find(b=>b.textContent===label);expect(button,label).toBeDefined();expect(button!.disabled,label).toBe(false);await act(async()=>button!.click());};
  const choose=async(label:string)=>{const el=[...host.querySelectorAll('[role=button]')].find(e=>e.getAttribute('aria-label')===label);expect(el,label).toBeDefined();await act(async()=>{el!.dispatchEvent(new MouseEvent('click',{bubbles:true}));});};
  const live=()=>host.querySelector('.node.live')?.getAttribute('aria-label'),plot=()=>read().plots[0],active=(name:string)=>expect(live(),host.textContent??name).toBe(name+' · 현재');
  const measured=departureMode.startsWith('history');
  const fork=async(anchor:number,offset:number,title:string)=>{
    const prev=plot().edges.length;tick();const input=x.signal(),f=x.sender(),c=x.capture(),r=c.rows.find(q=>q.index===anchor)!;
    const owner={...f,tab:{...f.tab!,active:true}},row={index:r.index,idHash:r.idHash,special:false,activeSlide:false};
    expect((await x.send({protocol:'zeta-branch-pair-1',right:{...input,kind:'contextmenu',seq:1,command:false,row},command:{...input,seq:2,row:null},session:'s-'+f.documentId,contextHash:c.contextHash,textHash:r.textHash},owner)).ok,'사용자가 입력한 명령 쌍').toBe(true);
    const watch=x.sent.mock.calls.filter(q=>q[1].kind==='branch-popup-watch'&&q[2].documentId===f.documentId).at(-1)![1] as unknown as {run:string};
    for(const step of ['shown','confirm'])expect((await x.send({protocol:'zeta-restart-popup-1',run:watch.run,at:Date.now(),step},owner)).ok).toBe(true);
    tick();shortRoom?.(offset);departureRoom?.(offset);x.replace(measured?10:0,anchor);x.mapRows(a=>({...a,idHash:hash(offset+a.index)}));x.childCommit();
    for(let i=0;i<(departureRoom?12:4)&&plot().edges.length===prev;i++){if(departureRoom)await act(async()=>{await vi.advanceTimersByTimeAsync(40);});else tick(40);await poll();}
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
    if(measured){x.move(10,24);x.omit([13]);x.mapRows(r=>({...r,idHash:hash(r.index)}));}
    await poll();await click('현재 대화 등록');await click('저장');for(let i=0;i<20&&!live();i++){await act(async()=>{await vi.advanceTimersByTimeAsync(25);});await poll();}active('원본');
    expect(x.session['zeta.observe.1']).toBe(true);expect(requests).not.toContain('toggle');
    if(shortRoom&&!departureRoom){
      await fork(0,100,'분기 1');await move({title:'원본',source:'분기 1',offset:0,first:true});
      expect(counters()).toEqual({save:1,done:1,discard:0,final:1});
      await move({title:'분기 1',source:'원본',offset:100,first:false});
      expect(counters()).toEqual({save:1,done:1,discard:0,final:2});return;
    }
    tick();if(!shortRoom&&!measured)x.move(0,14);await poll();await act(async()=>{await vi.advanceTimersByTimeAsync(280);});
    if(departureRoom){
      // 새로하기 제스처 전에는 등록 직후의 진행 표본과 입력 리스가 같은 활성 방에 결속돼야 한다. 아래 즉시 이동에는 이 전처리를 사용하지 않는다.
      let ready=await poll();for(let i=0;i<6&&(!ready.branchInputReady||!ready.roomKey);i++){await act(async()=>{await vi.advanceTimersByTimeAsync(30);});ready=await poll();}
      expect(ready.roomKey).toBe(plot().nodes[0].roomKey);expect(ready.branchInputReady).toBe(true);
      await fork(measured?24:shortRoom?0:10,100,'분기 1');
      await move({title:'원본',source:'분기 1',offset:0,first:true,...(measured?{window:[10,24,0] as [number,number,number]}:{})});
      if(measured){
        const beforeTrip=departureTraces.length,branch=plot().edges[0],slotOnly=departureMode==='history-slot',movedOnly=departureMode==='history-moved';
        await click('책갈피 추가');await click('책갈피 저장');for(let i=0;i<12&&!plot().scenes.length;i++){await act(async()=>{await vi.advanceTimersByTimeAsync(25);});await poll();}expect(plot().scenes,host.textContent??'기존 책갈피').toHaveLength(1);
        const oldScene=structuredClone(plot().scenes[0]);
        expect(oldScene.index).toBe(24);expect(plot().nodes[0].marks).toHaveLength(14);
        const from=movedOnly?40:14,to=from+14;
        const ids=Array.from({length:15},(_,j)=>j<10?(slotOnly?14+j:15+j):5000+from+j);
        tick();x.omit([]);x.move(from,to);x.mapRows(r=>({...r,idHash:hash(ids[r.index-from])}));await poll();active('원본');
        // 같은 렌더 주기에서 바로 요청. 메시지 보강 타이머나 수동 재등록을 기다리지 않는다.
        await move({title:'분기 1',source:'원본',offset:100,first:true,window:[15,24,100]});
        const trace=departureTraces.slice(beforeTrip).find(t=>t.savedCount===14&&t.currentCount===15&&t.commonIds===10&&t.decision==='approved');
        expect(trace,'최초 저장 이전의 독립 출발 판정').toMatchObject({nodeFound:true,keyStored:true,keyMatched:true,keyUnique:true,activeRoom:'source',savedCount:14,currentCount:15,commonIds:10,foreignIds:0,positionConflict:true,historicalIdMoved:!slotOnly,historicalSlotChanged:!movedOnly,savedRange:[10,24],currentRange:[from,to],tabBound:true,rootBound:true,childBound:true,independent:'unchanged',decision:'approved'});
        expect(plot().scenes).toEqual([oldScene]);expect(plot().edges).toEqual([branch]);
        if(slotOnly||movedOnly)return;
        expect(trace).toMatchObject({locate:'ambiguous',journeyMatch:'ambiguous'});
        // B에서 교집합이 없는 먼 창으로 이동한 후 A는 방금 관찰한 동일한 14..28 창으로 재방문한다.
        const b:[number,number,number]=[61,75,8000];tick();x.move(b[0],b[1]);x.mapRows(r=>({...r,idHash:hash(b[2]+r.index)}));await poll();active('분기 1');
        const beforeB=departureTraces.length;
        await move({title:'원본',source:'분기 1',offset:0,first:false,window:[from,to,0],tokens:ids});
        expect(departureTraces.slice(beforeB)).toContainEqual(expect.objectContaining({commonIds:0,foreignIds:0,independent:'unchanged',decision:'approved'}));
        // 출발·미리보기 판단을 통과해도 변경된 원래 책갈피 행은 스크롤하거나 재작성하지 않는다.
        await choose('원본 · 현재');const mark=host.querySelector('.story-bookmarks button[aria-label="'+oldScene.title+' · #'+oldScene.index+'"]');expect(mark).not.toBeNull();
        await act(async()=>mark!.dispatchEvent(new MouseEvent('click',{bubbles:true})));const jumps=x.sent.mock.calls.filter(c=>c[1].kind==='scene-jump').length;
        await click('이 책갈피로 이동');for(let i=0;i<12&&!host.textContent?.includes('이동하지 않았어요');i++){await act(async()=>{await vi.advanceTimersByTimeAsync(25);});await poll();}
        expect(host.textContent).toContain('이동하지 않았어요');expect(host.textContent).not.toContain('검증한 메시지로 스크롤했어요');
        expect(x.sent.mock.calls.filter(c=>c[1].kind==='scene-jump')).toHaveLength(jumps);expect(plot().scenes).toEqual([oldScene]);
        // A도 교집합 0인 새 창으로 성장. 최신 B를 거쳐 새 A로 재방문한다.
        const a:[number,number,number]=[90,104,9000];tick();x.move(a[0],a[1]);x.mapRows(r=>({...r,idHash:hash(a[2]+r.index)}));await poll();active('원본');
        await move({title:'분기 1',source:'원본',offset:100,first:false,window:b});
        await move({title:'원본',source:'분기 1',offset:0,first:false,window:a});
        expect(counters()).toEqual({save:2,done:2,discard:0,final:5});expect(requests.filter(k=>k==='saved-start')).toHaveLength(5);
        expect(plot().scenes).toEqual([oldScene]);expect(plot().edges).toEqual([branch]);return;
      }
      const grow=async(w:[number,number,number],who:string)=>{tick();x.move(w[0],w[1]);x.mapRows(r=>({...r,idHash:hash(w[2]+r.index)}));await poll();active(who);};
      const a:[number,number,number]=[108,120,2000],b:[number,number,number]=[30,40,4000];
      // 닫아 둔 패널 밖에서 대화한 다음 다시 열기. 패널의 learn 타이머를 진행시키지 않는다.
      await act(async()=>root.unmount());root=createRoot(host);await grow(a,'원본');
      expect(plot().nodes[0].marks.some(m=>x.capture().rows.some(r=>m.h===r.idHash))).toBe(false);
      if(departureMode.startsWith('reject-')){
        const before=requests.filter(k=>k==='saved-start').length,oldCounts=counters();
        const native=()=>x.sent.mock.calls.filter(c=>['saved-open','saved-next','saved-final','saved-title-apply','saved-first-step'].includes(c[1].kind)).length,priorNative=native();
        setTrip({title:'분기 1',source:'원본',offset:100,first:true,scenario:departureMode});
        await choose('분기 1');await click('이 대화로 이동');
        for(let i=0;i<7&&!host.textContent?.includes('대상 미확인');i++){await act(async()=>{await vi.advanceTimersByTimeAsync(1200);});await poll();}
        expect(host.textContent,departureMode).toContain('대상 미확인');expect(requests.filter(k=>k==='saved-start')).toHaveLength(before+1);
        expect(native(),'거절된 새 요청에서는 메뉴·후보·제목·이어하기·최초저장 호출 모두 0').toBe(priorNative);
        expect(counters()).toEqual(oldCounts);const trace=[...host.querySelectorAll('details')].find(el=>el.querySelector(':scope > summary')?.textContent?.includes('출발 이야기'));
        expect(trace?.textContent,host.textContent??'').toBeTruthy();
        expect(trace?.textContent).not.toMatch(/https?:\/\/|[a-f0-9]{64}|[a-f0-9]{8}-[a-f0-9]{4}-/i);return;
      }
      const beforeTraces=departureTraces.length;
      const scenario=departureMode==='roundtrip'||departureMode==='short'?undefined:departureMode;
      await move({title:'분기 1',source:'원본',offset:100,first:true,scenario}); // 최초 저장 팝업의 입력 값은 click 핸들러에서도 확인한다.
      const trace=departureTraces.slice(beforeTraces).find(s=>s.decision==='approved'&&s.keyUnique&&s.commonIds===0&&s.independent==='unchanged');expect(trace,'이동 요청 자체에서 이전 ID 없이 승인').toBeTruthy();
      if(scenario==='lock-busy')expect(trace?.learn).toBe('busy');
      if(scenario==='lock-once'){
        expect(plot().nodes[0].marks.some(m=>m.i===120&&m.h===hash(2120)),'가려지기 전 같은 요청에서 검증된 이후 보강').toBe(true);
        await move({title:'원본',source:'분기 1',offset:0,first:false,window:a});
        expect(counters()).toEqual({save:2,done:2,discard:0,final:3});return;
      }
      if(scenario){expect(counters()).toEqual({save:2,done:2,discard:0,final:2});return;}
      await grow(b,'분기 1');expect(plot().nodes[1].marks.some(m=>x.capture().rows.some(r=>m.h===r.idHash))).toBe(false);
      await move({title:'원본',source:'분기 1',offset:0,first:false,window:a});
      // 다시 공통0인 별도 최신 창(+100 이상)으로 진행하고, 반대 방의 최신 창으로 이동한다.
      const nextA:[number,number,number]=[220,230,2000];await grow(nextA,'원본');
      await move({title:'분기 1',source:'원본',offset:100,first:false,window:b});
      // 직전 진행 범위 일부 + 새 한 행, 이어서 과거 창을 잠깐 보았다 최신 창으로 복귀한다.
      const nextB:[number,number,number]=[31,41,4000];await grow([30,33,4000],'분기 1');await grow(nextB,'분기 1');
      await move({title:'원본',source:'분기 1',offset:0,first:false,window:nextA});
      expect(counters()).toEqual({save:2,done:2,discard:0,final:5});expect(plot().nodes).toHaveLength(2);expect(plot().edges).toHaveLength(1);
      expect(requests.filter(k=>k==='saved-start')).toHaveLength(5);expect(requests).not.toContain('toggle');return;
    }
    if(evolving){
      await fork(13,100,'분기 1');expect(plot().edges).toHaveLength(1);
      // 분기에서 대화가 계속됐다. 라이브 표본은 6..13 + 이전에 존재하지 않던 14..16이다.
      tick();x.move(6,16);x.mapRows(r=>({...r,idHash:hash(r.index<=13?100+r.index:700+r.index-14)}));
      await poll();await act(async()=>{await vi.advanceTimersByTimeAsync(1200);});await poll();active('분기 1');
      await move({title:'원본',source:'분기 1',offset:0,first:true});expect(plot().nodes[1].firstSave?.status).toBe('submitted');
      await act(async()=>root.unmount());root=createRoot(host);await poll();active('원본');
      await move({title:'분기 1',source:'원본',offset:100,first:false});
      expect(plot().edges).toHaveLength(1);expect(plot().nodes[1].firstSave?.status).toBe('verified');
      expect(counters()).toEqual({save:1,done:1,discard:0,final:2});return;
    }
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
