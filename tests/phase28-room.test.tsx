// @vitest-environment jsdom
// @vitest-environment-options {"url":"https://zeta-ai.io/ko/rooms/00000000-0000-4000-8000-00000000000a"}
import {act} from 'react';
import {createRoot} from 'react-dom/client';
import {afterEach,expect,it,vi} from 'vitest';
import {roomUuid,roomFingerprint,activeRoom,rootRegistration,branchDestination} from '../src/product/room';
import {apply,parseBook,KEY,type Binding} from '../src/product/model';
import {Product} from '../src/ui/product/Product';
import {queryDashboard,makeSafeExport} from '../src/application/panel';
import {evidence} from '../src/product/identity';
import {setup} from './backgroundFixture';

const uuid='00000000-0000-4000-8000-00000000000a',prefix='https://zeta-ai.io/ko/rooms/',a=prefix+uuid,b=prefix+uuid.slice(0,-1)+'b';
const hash=(n:number)=>n.toString(16).padStart(64,'0');
afterEach(()=>{vi.useRealTimers();vi.unstubAllGlobals();vi.resetModules();});
it('실제 상위 content 핸들러: 유일한 대화 iframe, 빈 영역 표식, 미확인 메뉴/목록 차단',async()=>{
  type Handler=(m:Record<string,unknown>,sender:{id:string},out:(r:{ok:boolean;value?:unknown})=>void)=>boolean;
  let handler!:Handler;
  vi.stubGlobal('chrome',{runtime:{id:'unit',onMessage:{addListener:(f:Handler)=>{handler=f;}}}});
  document.body.innerHTML='<main data-chat-room=""><iframe></iframe></main>';const frame=document.querySelector('iframe')!;
  const box={left:0,right:200,top:0,bottom:200,width:200,height:200,x:0,y:0,toJSON:()=>({})};
  vi.spyOn(frame,'getBoundingClientRect').mockReturnValue(box);
  Object.defineProperty(document,'elementFromPoint',{configurable:true,value:()=>frame});
  // jsdom 기본 투명도는 실브라우저의 1과 달리 빈 문자열이라 실제 가시성 분기를 명시한다.
  for(const e of [frame,document.querySelector('main')!,document.body,document.documentElement]){e.style.opacity='1';e.style.visibility='visible';}
  const send=(kind:string,extra={})=>new Promise<unknown>(resolve=>handler({kind,protocol:'zeta-branch-runtime-1',...extra},{id:'unit'},r=>resolve(r.value)));
  try{await import('../src/entrypoints/content/index');expect(await send('room-active-key')).toBeNull();
    await send('arm',{tokens:['nonce'],documents:['child']});
    window.dispatchEvent(new MessageEvent('message',{origin:'https://frame.pingpong.ai',source:frame.contentWindow,data:{zetaFrameProbe:'nonce'}}));
    expect(await send('room-active-key')).toBe(await roomFingerprint(a));
    const menu=document.createElement('div');menu.setAttribute('role','menu');document.body.append(menu);
    expect(await send('room-active-key')).toBeNull();menu.remove();const h=document.createElement('h5');h.textContent='여기서부터 새로 할까요?';document.body.append(h);expect(await send('room-active-key')).toBeNull();h.remove();frame.parentElement!.removeAttribute('data-chat-room');
    expect(await send('room-active-key')).toBeNull();
  }finally{document.body.replaceChildren();vi.restoreAllMocks();Reflect.deleteProperty(document,'elementFromPoint');}
});
it('실측 상위 주소만 수락하고 정규화 지문만 보관한다',async()=>{
  expect(await roomFingerprint(prefix+uuid.toUpperCase())).toBe(await roomFingerprint(a));
  for(const url of [a+'?',a+'#',a+'/',a+'?x=1',a+'#frame',a+'\n',a.replace('https:','http:'),a.replace('.io','.io.example'),a.replace('ko/','ja/'),a.replace('/ko/','/x/../ko/'),a.replace('zeta-ai.io','frame.pingpong.ai'),a.replace('rooms','room'),a.replace('0000-','zzzz-'),prefix+'bad'])expect(roomUuid(url),url).toBeNull();
  const marks=[0,1,2].map(i=>({i,h:hash(i+200)})),book=apply(parseBook(undefined),{kind:'root',title:'기존',name:'모음',marks});
  const orig=book.plots[0],node=orig.nodes[0],key=(await roomFingerprint(a))!;
  const unused=(await roomFingerprint(b))!;expect(rootRegistration(book.plots,[],unused)).toMatchObject({allowed:true,legacyUncertain:true});
  expect(rootRegistration(book.plots,marks.slice(0,1),unused).allowed).toBe(false); // 기존 일반 ID의 양성 겹침
  const linked=apply(book,{kind:'bind-room',plot:orig.id,node:node.id,marks,roomKey:key});
  expect(linked.plots[0].nodes[0]).toEqual({...node,roomKey:key});expect(JSON.stringify(linked)).not.toContain(uuid);
  const independent=apply(linked,{kind:'root',title:'다른 방',name:'다른 모음',roomKey:(await roomFingerprint(b))!,marks:[]});
  expect(activeRoom(independent.plots,[],key).id).toBe(node.id);
  expect(()=>apply(linked,{kind:'bind-room',plot:orig.id,node:node.id,marks,roomKey:hash(999)})).toThrow();
  expect(()=>apply(linked,{kind:'root',name:'중복',title:'중복',marks:[],roomKey:key})).toThrow();
  independent.plots[1].nodes[0].roomKey=key;
  expect(activeRoom(independent.plots,[],key)).toMatchObject({id:null,ambiguous:true});
});
it('확정 분기 검증은 무관한 기존 범위 부족만 구분하며 일반·수동 등록과 양성 충돌은 완화하지 않는다',()=>{
  const now=20000,source=[0,1,2,3].map(i=>({i,h:hash(i+100)})),dest=[0,1,2,3].map(i=>({i,h:hash(i+200)})),legacy=[70,71,72,73].map(i=>({i,h:hash(i+300)}));
  const root=apply(parseBook(undefined),{kind:'root',name:'원본',title:'A',marks:source,roomKey:hash(1000)},now-100);
  const other=apply(parseBook(undefined),{kind:'root',name:'다른',title:'다른 이야기',marks:legacy},now-100);
  const book=parseBook({...root,plots:[root.plots[0],other.plots[0]]}),plot=book.plots[0],parent=plot.nodes[0];
  const binding:Binding={id:crypto.randomUUID(),sourceAt:now,source,sourceRoomKey:parent.roomKey,dest,destRoomKey:hash(1001),anchor:3,shape:'observed-tail',basis:'indirect-contextmenu',confirmed:true};
  const op={kind:'branch' as const,plot:plot.id,parent:parent.id,marks:dest,binding,title:'',choice:''};
  expect(activeRoom(book.plots,dest).insufficient).toBe(true);expect(rootRegistration(book.plots,dest).allowed).toBe(false);
  expect(branchDestination(book.plots,dest)).toMatchObject({allowed:false,reason:'legacy-insufficient'});
  expect(branchDestination(book.plots,dest,{confirmed:true,requireRoom:true})).toMatchObject({allowed:false,reason:'destination-unverified'});
  expect(branchDestination(book.plots,dest,{confirmed:true,roomKey:binding.destRoomKey})).toMatchObject({allowed:true,reason:'unrelated-insufficient',legacyInsufficient:true});
  expect(()=>apply(book,op,now+1)).toThrow();
  expect(()=>apply(book,{...op,autoSlot:crypto.randomUUID(),binding:{...binding,confirmed:undefined}},now+1)).toThrow();
  const next=apply(book,{...op,autoSlot:crypto.randomUUID()},now+1);
  expect(next.plots[0].edges).toHaveLength(1);expect(next.plots[0].nodes[1].roomKey).toBe(binding.destRoomKey);expect(next.plots[1]).toEqual(book.plots[1]);
  expect(branchDestination(next.plots,dest,{confirmed:true,roomKey:binding.destRoomKey}).reason).toBe('existing-room');
  expect(branchDestination(book.plots,legacy,{confirmed:true,roomKey:hash(1002)}).reason).toBe('existing-messages');
  expect(branchDestination(book.plots,[...dest.slice(0,3),{i:3,h:legacy[0].h}],{confirmed:true,roomKey:hash(1002)}).reason).toBe('collision');
  expect(()=>apply(next,{...op,autoSlot:crypto.randomUUID(),binding:{...binding,id:crypto.randomUUID()}},now+2)).toThrow();
});
it('활성 상위 문서, frame 바인딩 및 패널: 기존 방 연결 → 독립 방 → 서로 복귀·화면 격리·탭/창·미리보기',async()=>{
  const x=await setup(),old=(await x.panel()).value!,marks=evidence(old.capture);
  let book=apply(parseBook(undefined),{kind:'root',name:'모음 A',title:'이야기 A',marks},9000);
  book=apply(book,{kind:'rename',plot:book.plots[0].id,node:book.plots[0].nodes[0].id,title:'이야기 A',memo:'남길 메모'});
  const keyA=(await roomFingerprint(a))!,keyB=(await roomFingerprint(b))!;let live=a,overlay=false,childPopup=false;
  const orig=x.sent.getMockImplementation()!;x.sent.mockImplementation(async(id,m,target)=>
    m.kind==='room-active-key'?{ok:true,value:overlay?null:await roomFingerprint(live)}:m.kind==='room-chat-clear'?{ok:true,value:!childPopup}:orig(id,m,target));
  // 가상 시계는 방 재조회만 시작한다. 실제 비동기 지문 계산과 첫 저장이 끝난 뒤 읽는다.
  let saved!:()=>void;
  const firstWrite=new Promise<void>(resolve=>{saved=resolve;});
  Object.assign(chrome.storage.local,{get:async()=>({[KEY]:book}),set:async(o:Record<string,unknown>)=>{book=parseBook(o[KEY]);saved();}});
  Object.assign(chrome.storage,{onChanged:{addListener:vi.fn(),removeListener:vi.fn()}});
  Object.assign(chrome.windows,{getCurrent:async()=>({id:1,focused:true})});
  Object.assign(chrome.runtime,{sendMessage:(m:unknown)=>x.send(m,{id:'ext',url:'chrome-extension://ext/sidepanel.html'})});
  Object.defineProperty(navigator,'locks',{configurable:true,value:{request:async(_k:string,fn:()=>unknown)=>fn()}});
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT',true);const host=document.createElement('div');let root=createRoot(host);
  const show=async()=>{const view=await queryDashboard();await act(async()=>root.render(<Product view={view} busy={false} warning="" diagnostics={()=>{}} refresh={()=>{}} toggle={()=>{}}/>));return view;};
  const current=()=>host.querySelector('.node.live')?.getAttribute('aria-label'),select=()=>host.querySelector<HTMLSelectElement>('[aria-label="이야기 모음 선택"]');
  const click=async(t:string)=>{const btn=[...host.querySelectorAll('button')].find(b=>b.textContent===t)!;expect(btn?.disabled,t).toBe(false);await act(async()=>btn.click());};
  try{
    x.changeRoot(a);const view=await show();expect(view.roomKey).toBe(keyA);expect(JSON.stringify(makeSafeExport(view,[]))).not.toContain(keyA);expect(current()).toBe('이야기 A · 현재');
    await act(async()=>{await vi.advanceTimersByTimeAsync(300);await firstWrite;});
    expect(book.plots[0].nodes[0]).toMatchObject({memo:'남길 메모',roomKey:keyA});
    live=b;x.address(b);const early=await show();expect(early.roomKey).toBeUndefined();expect(early.roomBlocked).toBe(true);expect(book.plots).toHaveLength(1);
    x.replace(0,1);await show();expect(current()).toBeFalsy();expect(host.textContent).not.toContain('남길 메모');expect(host.textContent).not.toContain('이 대화로 이동');
    await click('현재 대화 등록');await click('저장');
    // 저장 직후 실제 관찰 준비 Promise까지 완료해야 성공 화면을 표시한다.
    await act(async()=>{for(let n=0;n<100&&host.querySelector('[aria-label="등록 및 편집"]');n++)await vi.advanceTimersByTimeAsync(1);});
    await show();expect(book.plots.length).toBe(2);expect(book.plots[1].nodes[0].roomKey).toBe(keyB);
    expect(select()).toBeNull();expect(host.textContent).not.toContain('남길 메모');expect(host.querySelectorAll('svg .node')).toHaveLength(1);
    live=a;x.activate(2);x.changeRoot(a);x.replace(90,91);const aView=await show();expect(current()).toBe('이야기 A · 현재');expect(host.textContent).toContain('모음 A');
    x.focus(-1);expect((await show()).roomKey).toBeUndefined();expect(current()).toBe('이야기 A · 현재');x.focus(1);await show();expect(current()).toBe('이야기 A · 현재');
    live=b;x.activate(1);x.changeRoot(b);x.replace(45,46);await show();expect(host.textContent).not.toContain('모음 A');expect(current()).toBe('원본 · 현재');
    await act(async()=>root.render(<Product view={aView} panelTab={1} busy={false} warning="" diagnostics={()=>{}} refresh={()=>{}} toggle={()=>{}}/>));expect(current()).toBe('원본 · 현재');expect(host.textContent).not.toContain('모음 A');expect([...host.querySelectorAll('button')].filter(b=>b.textContent==='이 대화로 이동').every(b=>b.disabled)).toBe(true);await show();
    x.replace(60,61);const earlyFrame=await show();expect(earlyFrame.roomKey).toBeUndefined();expect(earlyFrame.roomBlocked).toBe(true);
    x.changeRoot(b);await show();childPopup=true;expect((await show()).roomKey).toBeUndefined();childPopup=false;overlay=true;expect((await show()).roomKey).toBeUndefined();overlay=false;x.setTop('saved-rooms');x.setScreen('preview');expect((await show()).roomKey).toBeUndefined();x.setTop('main');x.setScreen('chat');
    await act(async()=>root.unmount());root=createRoot(host);await show();expect(current()).toBe('원본 · 현재');
    expect(book.plots.map(p=>p.nodes.length)).toEqual([1,1]);expect(JSON.stringify(book)).not.toContain(uuid);
  }finally{await act(async()=>root.unmount());}
});

it('저장 이동 진입: 미확인 활성 방, 교차 모음, UUID만 확인된 짧은 출발을 차단하고 기존 증거가 있는 같은 모음 요청만 시작한다',async()=>{
  const x=await setup(),base=evidence((await x.panel()).value?.capture),keyA=(await roomFingerprint(a))!,keyB=(await roomFingerprint(b))!;
  let book=apply(parseBook(undefined),{kind:'root',title:'출발',name:'A',marks:base,roomKey:keyA});
  const plot=book.plots[0],source=plot.nodes[0].id,marks=base.map(m=>({...m,h:hash(m.i+1000)}));
  book=apply(book,{kind:'branch',plot:plot.id,parent:source,title:'목적지',choice:'',marks});
  const target=book.plots[0].nodes[1].id;
  book=apply(book,{kind:'root',title:'독립',name:'B',roomKey:keyB,marks:base.map(m=>({...m,h:hash(m.i+2000)}))});
  const other=book.plots[1].nodes[0].id;
  const original=JSON.stringify(book);Object.assign(chrome.storage.local,{get:async()=>({[KEY]:book})});
  let clear=false,live=a;
  const orig=x.sent.getMockImplementation()!;x.sent.mockImplementation(async(id,m,target)=>{
    if(m.kind==='room-active-key')return {ok:true,value:clear?await roomFingerprint(live):null};
    if(m.kind==='room-chat-clear')return {ok:true,value:clear};
    if(m.kind==='saved-surface'&&target.documentId!=='top-doc')return {ok:true,value:{notice:'clear',rightMenu:false,dialogs:0,menus:0,actions:0,list:false,clicks:[]}};
    return orig(id,m,target);});
  const send=async(kind:string,node:string,run:string)=>x.send({protocol:'zeta-branch-panel-1',kind,windowId:1,expectedTabId:1,expectedDoc:'top-doc',node,run,automatic:true},{id:'ext',url:'chrome-extension://ext/sidepanel.html'});
  const marksForWrites=()=>x.sent.mock.calls.filter(q=>['saved-open','saved-next','saved-final','saved-first-step','saved-title-apply'].includes(q[1].kind));
  async function stopped(node:string,reason:RegExp){const result=(await send('saved-start',node,crypto.randomUUID())).value as unknown as {stage:string;reason:string};
    expect(result.stage).toBe('stopped');expect(result.reason).toMatch(reason);expect(marksForWrites()).toHaveLength(0);}
  x.address(a);await stopped(target,/현재 대화를 확인/);clear=true;
  await stopped(other,/현재 대화의 이야기 모음/);
  x.move(90,91);await stopped(target,/등록한 메시지 ID/);
  x.move(0,12);const run=crypto.randomUUID(),ok=(await send('saved-start',target,run)).value as unknown as {stage:string};
  expect(ok.stage).toBe('manual-menu');expect(marksForWrites().map(c=>c[1].kind)).toEqual(['saved-open']);
  // 중간 주소 바뀜은 진행 중 메뉴에서 다음 실행으로 이어지지 않는다.
  live=b;x.address(b);x.right(true);
  // 이미 수동 안내 중인 메뉴는 표시만 하고, 검증된 자동 메뉴 경로에서도 다시 열지 않는다.
  const later=(await send('saved-step',target,run)).value as unknown as {stage:string;reason:string};
  expect(later.stage).toBe('stopped');expect(later.reason).toMatch(/출발 대화가 바뀌었어요/);
  expect(marksForWrites().map(c=>c[1].kind)).toEqual(['saved-open']);
  expect(JSON.stringify(book)).toBe(original);expect(x.localSet).not.toHaveBeenCalled();
});
