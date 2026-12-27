import {afterEach,expect,it,vi} from 'vitest';
import {apply,parseBook,KEY} from '../src/product/model';
import {evidence} from '../src/product/identity';
import {atRow,nearby} from '../src/product/scenes';
import {makeSafeExport} from '../src/application/panel';
import type {Dashboard} from '../src/application/observation';
import type {BranchSignal} from '../src/domain/branch/diagnostics';
import {normalizeId,type FrameCapture,type Row} from '../src/domain/message/model';
import {diagnoseUnknownId} from '../src/domain/message/idDiagnostics';
import {compareSnapshots} from '../src/domain/branch/compare';
const hash=(n:number)=>n.toString(16).padStart(64,'0');
afterEach(()=>{vi.useRealTimers();vi.unstubAllGlobals();vi.resetModules();});
async function setup(start=0,sourceEnd=12){
  vi.useFakeTimers();vi.setSystemTime(10000);
  const top={frameId:0,documentId:'top-doc',url:'https://zeta-ai.io/',parentFrameId:-1,documentLifecycle:'active'};
  let child={frameId:2,documentId:'child-doc',url:'https://frame.pingpong.ai/',parentFrameId:0,documentLifecycle:'active'};
  let active=1,hit=true,screen='chat',probe='',end=sourceEnd,offset=0,collectedAt=9900;
  let armAction=()=>{},liveRow=true,focus=1,block=async()=>{},connected=true;
  let pickedTitle='새 제목',actualFinal=false,writerStep='manual-opener';
  let localEnabled=true,topScreen='main',notice='clear',adapter=false,rightMenu=false,hint=false;
  const session:Record<string,unknown>={'zeta.observe.1':true};
  let activated=(_v:{tabId:number;windowId:number})=>{},focusChanged=(_v:number)=>{},removed=(_v:number)=>{},committed=(_v:{frameId:number;tabId:number;url:string})=>{};
  let handler!:(m:unknown,s:chrome.runtime.MessageSender,r:(v:{ok:boolean;value?:Dashboard})=>void)=>boolean;
  const tokens=new Map<string,string>();
  let mapRow:(r:Row)=>Row=r=>r;
  function capture():FrameCapture{return {screen:'chat',rows:Array.from({length:end-start+1},(_,i)=>({index:start+i,idHash:hash(start+i+offset),textHash:hash(1000+start+i),normalized:true,
    textLength:5,slideCount:0,special:false,activeSlide:false})).map(mapRow),rooms:[],visible:true,collectedAt,contextHash:hash(offset),warnings:[]};}
  const sent=vi.fn(async(_id:number,m:{kind:string;force?:boolean;tokens?:string[];token?:string},target:{documentId?:string})=>{
    let value:unknown;
    switch(m.kind){
      case 'saved-title-probe':value={screen:target.documentId===top.documentId?'unknown':'title-dialog'};break;
      case 'hello':value={top:localEnabled};break;
      case 'diag-arm':case 'arm':probe=m.tokens![0];value=true;break;
      case 'diag-bound':case 'bound':value={hits:hit?[probe]:[],unbound:false};break;
      case 'meta':value={screen:target.documentId===top.documentId?topScreen:screen,visible:true};break;
      case 'capture':await block();if(!connected)return {ok:false};value={session:'s-'+child.documentId,capture:{...capture(),screen:target.documentId===top.documentId?topScreen:screen},forced:m.force===true,stats:{current:end-start+1,unique:end-start+1,min:start,max:end,gaps:[]},events:[]};break;
      case 'scene-jump':value='moved';break;
      case 'saved-surface':value={notice,manualMenuHint:hint&&target.documentId===top.documentId,rightMenu:rightMenu&&target.documentId===top.documentId,dialogs:rightMenu?1:notice==='clear'?0:1,actions:rightMenu?3:0,menus:0,list:topScreen==='saved-rooms',clicks:[]};break;
      case 'saved-open':value=adapter?'started':'manual';break;
      case 'saved-back-auto':value=adapter;break;
      case 'saved-rebind':value='rebuilt-list';break;
      case 'saved-plan':value={matches:1,source:2,title:pickedTitle};break;
      case 'saved-next':value='picked';break;
      case 'saved-title-apply':value=writerStep;break;
      case 'saved-final':value={decision:adapter?'started':'manual',shape:{unexpectedNotice:false,labels:1,control:actualFinal?'verified-structure':'unverified',preservation:'unverified'}};break;
      case 'branch-verify-row':value=liveRow;break;
      case 'branch-arm':tokens.set(target.documentId!,m.token!);armAction();value=true;break;
      default:value=true;
    }
    return {ok:true,value};
  });
  const localSet=vi.fn(),sessionSet=vi.fn(async(values:Record<string,unknown>)=>{Object.assign(session,structuredClone(values));}),sessionRemove=vi.fn(async(keys:string|string[])=>{for(const k of [keys].flat())delete session[k];});
  vi.stubGlobal('chrome',{tabs:{get:async()=>({windowId:1,url:localEnabled?top.url:'https://else.invalid/'}),query:async()=>[{id:active}],sendMessage:sent,onActivated:{addListener:(f:typeof activated)=>{activated=f;}},onRemoved:{addListener:(f:typeof removed)=>{removed=f;}}},
    windows:{get:async(id:number)=>({id,focused:id===focus}),onFocusChanged:{addListener:(f:typeof focusChanged)=>{focusChanged=f;}}},
    runtime:{id:'ext',getURL:(path:string)=> 'chrome-extension://ext/'+path,onMessage:{addListener:(f:typeof handler)=>{handler=f;}}},
    storage:{session:{get:async()=>({...session}),remove:sessionRemove,set:sessionSet},local:{setAccessLevel:vi.fn(),set:localSet}},
    sidePanel:{setPanelBehavior:vi.fn()},webNavigation:{onCommitted:{addListener:(f:typeof committed)=>{committed=f;}},getAllFrames:async()=>[top,child],getFrame:async({frameId}:{frameId:number})=>frameId===0?top:child}});
  await import('../src/entrypoints/background/index');
  const send=(message:unknown,sender:chrome.runtime.MessageSender)=>new Promise<{ok:boolean;value?:Dashboard}>(done=>{if(!handler(message,sender,done))done({ok:false});});
  const panel=(kind='query',enabled?:boolean)=>send({protocol:'zeta-branch-panel-1',kind,windowId:1,expectedTabId:active,enabled},{id:'ext',url:'chrome-extension://ext/sidepanel.html'});
  const sender=(scope:'chat'|'top'='chat'):chrome.runtime.MessageSender=>({id:'ext',url:scope==='chat'?child.url:top.url,frameId:scope==='chat'?child.frameId:0,
    documentId:scope==='chat'?child.documentId:top.documentId,documentLifecycle:'active',tab:{id:1,windowId:1} as chrome.tabs.Tab});
  const signal=(scope:'chat'|'top'='chat',seq=1,command=true)=>({kind:'click',scope,seq,at:Date.now(),command,token:tokens.get(scope==='chat'?child.documentId:top.documentId)!,
    tag:'button',role:'none',row:scope==='chat'?{index:10,idHash:hash(10+offset),special:false,activeSlide:false}:null} satisfies BranchSignal);
  const emit=(s:BranchSignal=signal(),from:chrome.runtime.MessageSender=sender())=>send({protocol:'zeta-branch-signal-1',signal:s},from);
  return {session,verifiedManual:()=>{actualFinal=true;},writer:(step:string)=>{writerStep=step;},changeRoot:(url=top.url,kind='link')=>{top.documentId+='-new';top.url=url;committed({tabId:1,frameId:0,url,documentId:top.documentId,transitionType:kind,transitionQualifiers:[]} as Parameters<typeof committed>[0]);},setTitle:(s:string)=>{pickedTitle=s;},setTop:(s:string)=>{topScreen=s;},connection:(v:boolean)=>{connected=v;},unrelated:()=>{localEnabled=false;},holdCapture:()=>{
    let release!:()=>void,enter!:()=>void;const entered=new Promise<void>(r=>{enter=r;});
    const gate=new Promise<void>(r=>{release=r;});block=async()=>{block=async()=>{};enter();await gate;};return {entered,release};
  },activate:(id:number)=>{active=id;activated({tabId:id,windowId:1});},focus:(id:number)=>{focus=id;focusChanged(id);},
    close:(id:number)=>removed(id),navigate:(id:number,url:string)=>committed({tabId:id,frameId:0,url}),restart:async()=>{vi.resetModules();await import('../src/entrypoints/background/index');},mapRows:(f:(r:Row)=>Row)=>{mapRow=f;},move:(from:number,to:number)=>{start=from;end=to;collectedAt=Date.now();},invalidateLiveRow:()=>{liveRow=false;},panel,emit,signal,sender,send,sent,localSet,tokens,sessionSet,sessionRemove,armSwitch:()=>{armAction=()=>{child={...child,documentId:'swapped-after-arm'};};},setActive:(v:number)=>{active=v;},hide:()=>{hit=false;},show:()=>{hit=true;},
    replace:(from=0,to=10,frameId=child.frameId)=>{offset+=100;child={...child,frameId,documentId:offset===100?'new-child':'replacement-'+offset};start=from;end=to;collectedAt=Date.now();},setScreen:(v:string)=>{screen=v;},notice:(n:string)=>{notice=n;},verified:()=>{adapter=true;},right:(on:boolean)=>{rightMenu=on;},hint:(on:boolean)=>{hint=on;}};
}
it('기존 패널 발신자 검증을 유지하고 선택 문서/상위 문서에만 리스를 준다',async()=>{
  const x=await setup();expect((await x.panel()).value?.branch?.active).toBe(true);
  expect([...x.tokens.keys()].sort()).toEqual(['child-doc','top-doc']);
  expect(await x.send({protocol:'zeta-branch-panel-1',kind:'query',windowId:1},x.sender())).toEqual({ok:false});
  expect(await x.emit(x.signal(),{...x.sender(),id:'web-page'})).toEqual({ok:false});
  expect(await x.emit(x.signal(),{...x.sender(),tab:{id:99,windowId:1} as chrome.tabs.Tab})).toEqual({ok:false});
  expect(await x.emit(x.signal(),{...x.sender(),documentId:'old-doc'})).toEqual({ok:false});
  expect(await x.emit(x.signal(),{...x.sender(),url:'https://wrong.example/'})).toEqual({ok:false});
  expect(await x.emit(x.signal(),{...x.sender(),documentLifecycle:'cached'})).toEqual({ok:false});
  x.hide();expect(await x.emit()).toEqual({ok:false});x.show();
  expect(await x.emit()).toEqual({ok:true});expect(await x.emit()).toEqual({ok:false});
  await x.panel('toggle',false);
});
it('선택 문서 교체 전 신호를 즉시 등록하고 다음 검증 화면에서 전후 비교, 이전 문서의 늦은 신호는 거부한다',async()=>{
  const x=await setup();await x.panel();
  const old=x.sender(),s=x.signal();
  expect(await x.emit(s,old)).toEqual({ok:true});
  vi.setSystemTime(11000);x.replace();
  expect(await x.emit({...s,seq:2,at:11000},old)).toEqual({ok:false});
  const after=await x.panel();expect(after.value?.branch).toMatchObject({phase:'comparable',attempt:{anchorIndex:10,comparison:{candidate:true,documentChanged:true,idMismatches:11}}});
  expect(x.localSet).not.toHaveBeenCalled();expect(x.sessionSet).toHaveBeenCalledTimes(1);expect(Object.keys(x.sessionSet.mock.calls[0][0])).toEqual(['zeta.review.1']);
  await x.panel('toggle',false);
});
it('탭 전환, 중지, 만료, 초기화 처리와 이전 리스 토큰 거부',async()=>{
  const x=await setup();await x.panel();const first=x.signal();
  x.setActive(2);expect(await x.emit()).toEqual({ok:false});x.setActive(1);
  expect(await x.emit()).toEqual({ok:true});
  expect((await x.panel('branch-reset')).ok).toBe(true);const again=await x.panel();
  expect(again.value?.branch).toMatchObject({phase:'idle',attempt:null,events:[]});expect(again.value?.stats.unique).toBe(13);
  expect(await x.emit({...first,seq:2})).toEqual({ok:false});
  const s=x.signal();await vi.advanceTimersByTimeAsync(8100);expect(await x.emit({...s,at:Date.now()})).toEqual({ok:false});
  await x.panel();expect((await x.panel('toggle',false)).ok).toBe(true);expect(await x.emit()).toEqual({ok:false});
});
it('상위 문서 명령은 선택 프레임의 최근 클릭과 자동 연결하지 않는다',async()=>{
  const x=await setup();await x.panel();expect(await x.emit(x.signal('chat',1,false))).toEqual({ok:true});
  vi.setSystemTime(10600);expect(await x.emit(x.signal('top'),x.sender('top'))).toEqual({ok:true});
  const r=await x.panel();expect(r.value?.branch?.attempt).toMatchObject({anchorIndex:null,commandScope:'top',link:'none'});
  await x.panel('toggle',false);
});

it('분기 리스 부여 중 선택 문서가 교체되면 기존 캡처 및 진단 표본을 버린다',async()=>{
  const x=await setup();x.armSwitch();
  const result=await x.panel();
  expect(result.value).toMatchObject({capture:null,selectedFrameId:null,branch:{active:false,attempt:null}});
  await x.panel('toggle',false);
});


it('실제 background 경유: 같은 문서 행 외부 명령은 재검증 후 간접 근거만, 다른 탭·이전 문서 신호는 거부',async()=>{
  const x=await setup();await x.panel();
  const r={...x.signal('chat',1,false),kind:'contextmenu' as const};
  expect(await x.emit(r,{...x.sender(),tab:{id:99,windowId:1} as chrome.tabs.Tab})).toEqual({ok:false});
  expect(await x.emit(r)).toEqual({ok:true});expect((await x.panel()).value?.branch).toMatchObject({recentRightClick:{rowIndex:10},attempt:null});
  vi.setSystemTime(10200);
  expect(await x.emit({...x.signal('chat',2),row:null})).toEqual({ok:true});
  expect(x.sent.mock.calls.filter(([,m])=>m.kind==='branch-verify-row')).toHaveLength(1);
  expect((await x.panel()).value?.branch?.attempt).toMatchObject({link:'none',anchorIndex:null,indirectRowIndex:10});
  vi.setSystemTime(10500);const old=x.sender();expect(await x.emit({...r,seq:3,at:10500})).toEqual({ok:true});
  vi.setSystemTime(11000);x.replace();await x.panel();
  expect(await x.emit({...r,seq:4,at:11000},old)).toEqual({ok:false});
  expect(await x.emit({...x.signal('chat',1),row:null})).toEqual({ok:true});
  expect((await x.panel()).value?.branch?.attempt?.indirectRowIndex).toBeNull();await x.panel('toggle',false);
});
it('행 재검증 실패 또는 상위 문서 명령은 직전 우클릭이 있어도 간접 후보 미확인',async()=>{
  const x=await setup();await x.panel();x.invalidateLiveRow();
  const r={...x.signal('chat',1,false),kind:'contextmenu' as const};expect(await x.emit(r)).toEqual({ok:true});
  vi.setSystemTime(10100);expect(await x.emit({...x.signal('chat',2),row:null})).toEqual({ok:true});
  expect((await x.panel()).value?.branch?.attempt?.indirectRowIndex).toBeNull();
  vi.setSystemTime(10400);expect(await x.emit({...r,seq:3,at:10400})).toEqual({ok:true});
  vi.setSystemTime(10600);expect(await x.emit(x.signal('top'),x.sender('top'))).toEqual({ok:true});
  expect((await x.panel()).value?.branch?.attempt).toMatchObject({link:'none',anchorIndex:null,indirectRowIndex:null});
  expect(x.localSet).not.toHaveBeenCalled();await x.panel('toggle',false);
});

it('C→D 합성: 실제 background 입력·현재 행 검증·프레임 재선택·패널 안전 JSON을 함께 검증한다',async()=>{
  const x=await setup(4,18);await x.panel();
  const right={...x.signal('chat',1,false),kind:'contextmenu' as const,row:{index:16,idHash:hash(16),special:false,activeSlide:false}};
  expect(await x.emit(right)).toEqual({ok:true});
  expect((await x.panel()).value?.branch).toMatchObject({recentRightClick:{rowIndex:16},attempt:null});
  vi.setSystemTime(12423);expect(await x.emit({...x.signal('chat',2),row:null})).toEqual({ok:true});
  expect(x.sent.mock.calls.filter(([,m])=>m.kind==='branch-verify-row')).toHaveLength(1);
  vi.setSystemTime(13554);expect(await x.emit(x.signal('top',1,false),x.sender('top'))).toEqual({ok:true});
  vi.setSystemTime(16000);x.replace(2,16,3);
  const after=(await x.panel()).value!;const safe=makeSafeExport(after,[]);
  expect(safe).toMatchObject({version:3,branch:{phase:'comparable',attempt:{alias:'T1',sourceStatus:'fresh',sourceIdCount:15,
    anchorIndex:null,link:'none',indirectRowIndex:16,effectiveAnchorIndex:16,anchorEvidence:'indirect-contextmenu',
    blockedByNavigation:false,comparison:{rangeBefore:[4,18],rangeAfter:[2,16],commonRange:[4,16],commonPairs:13,
    commonTextMatches:13,commonIdChanges:13,textMatches:13,idMatches:0,idMismatches:13,pairedUnknownIds:0,sourceUnknownIds:0,afterUnknownIds:0,
    unobservedBefore:2,unobservedAfter:2,documentChanged:true,frameChanged:true,contextChanged:true,rootChanged:false,
    anchorIncluded:true,anchorTextMatch:true,repeatedAnchor:false,limited:false,candidate:true,branchShape:'middle',requiresConfirmation:true,decision:'indirect-candidate'}}}});
  expect(safe.branch.events.map(v=>[v.kind,v.scope,v.command])).toEqual([['contextmenu','chat',false],['click','chat',true],['click','top',false]]);
  expect(JSON.stringify(safe.branch)).not.toMatch(/top-doc|new-child|child-doc|[0-9a-f]{64}|https?:|parent|claim_token/);
  expect(x.localSet).not.toHaveBeenCalled();expect(x.sessionSet).toHaveBeenCalledTimes(1);expect(Object.keys(x.sessionSet.mock.calls[0][0])).toEqual(['zeta.review.1']);
  expect(makeSafeExport((await x.panel()).value!,[]).branch.attempt).toEqual(safe.branch.attempt);
  await x.panel('toggle',false);
});

it('실제 background에서 서로 다른 직접 행과 직전 우클릭의 충돌은 직접 후보로 덮지 않는다',async()=>{
  const x=await setup();await x.panel();
  expect(await x.emit({...x.signal('chat',1,false),kind:'contextmenu'})).toEqual({ok:true});
  vi.setSystemTime(10400);const direct={...x.signal('chat',2),row:{index:8,idHash:hash(8),special:false,activeSlide:false}};
  expect(await x.emit(direct)).toEqual({ok:true});
  vi.setSystemTime(11200);x.replace(0,8);
  expect((await x.panel()).value?.branch?.attempt).toMatchObject({anchorIndex:8,indirectRowIndex:null,effectiveAnchorIndex:null,anchorEvidence:'conflict',
    comparison:{candidate:false,decision:'anchor-conflict'}});
  await x.panel('toggle',false);
});

it('D→E 마지막 관찰 행: 우클릭→행 외부 명령→상위 일반 클릭→교체 표본→패널 안전 JSON, 만료 뒤 E 한 턴은 독립이다',async()=>{
  const x=await setup(2,16);x.mapRows(r=>({...r,activeSlide:r.index===16}));const d=(await x.panel()).value!;
  const right={...x.signal('chat',1,false),kind:'contextmenu' as const,tag:'div' as const,
    row:{index:16,idHash:hash(16),special:false,activeSlide:true}};
  expect(await x.emit(right)).toEqual({ok:true});
  vi.setSystemTime(12797);expect(await x.emit({...x.signal('chat',2),row:null})).toEqual({ok:true});
  expect(x.sent.mock.calls.filter(([,m])=>m.kind==='branch-verify-row')).toHaveLength(1);
  vi.setSystemTime(14677);expect(await x.emit(x.signal('top',1,false),x.sender('top'))).toEqual({ok:true});
  vi.setSystemTime(15300);expect(await x.emit(x.signal('top',2,false),x.sender('top'))).toEqual({ok:true});
  vi.setSystemTime(16000);x.replace(2,16,3);
  const e=(await x.panel()).value!,safe=makeSafeExport(e,[]);
  expect(safe).toMatchObject({version:3,branch:{phase:'comparable',attempt:{alias:'T1',at:12797,sourceStatus:'fresh',sourceScreen:'chat',
    commandScope:'chat',anchorIndex:null,link:'none',indirectRowIndex:16,effectiveAnchorIndex:16,anchorEvidence:'indirect-contextmenu',
    sourceIdCount:15,screenChanged:true,blockedByNavigation:false,comparison:{rangeBefore:[2,16],rangeAfter:[2,16],commonRange:[2,16],commonPairs:15,
    commonTextMatches:15,commonIdChanges:15,textMatches:15,idMatches:0,idMismatches:15,pairedUnknownIds:0,sourceUnknownIds:0,afterUnknownIds:0,
    unobservedBefore:0,unobservedAfter:0,documentChanged:true,frameChanged:true,contextChanged:true,rootChanged:false,firstMismatchAfter:null,
    anchorIncluded:true,anchorTextMatch:true,limited:false,repeatedAnchor:false,changed:true,candidate:true,decision:'indirect-tail-candidate',
    branchShape:'observed-tail',requiresConfirmation:true}}}});
  expect(safe.branch.events.map(v=>[v.at,v.scope,v.command])).toEqual([[10000,'chat',false],[12797,'chat',true],[14677,'top',false],[15300,'top',false]]);
  expect(safe.branch.events[0]).toMatchObject({kind:'contextmenu',idObserved:true,textObserved:true,activeSlide:true});
  expect(makeSafeExport((await x.panel()).value!,[]).branch).toEqual(safe.branch);
  expect(JSON.stringify(safe.branch)).not.toMatch(/top-doc|new-child|child-doc|[0-9a-f]{64}|https?:|capturedIdHash|parent|claim_token/);

  // 패널 리스를 유지해, 리스 초기화가 아니라 30초 시도 만료를 확인한다.
  for(let t=21000;t<=116000;t+=5000){vi.setSystemTime(t);await x.panel();}
  x.move(4,18);const unknown='x'.repeat(12);
  const norm=normalizeId(unknown,'chat');expect(norm.id).toBeNull();
  x.mapRows(r=>r.index!==18?r:{...r,idHash:null,normalized:norm.normalized,activeSlide:true,idDiagnostic:diagnoseUnknownId(unknown,'chat')});
  const later=(await x.panel()).value!,next=makeSafeExport(later,[]);
  expect(next.branch).toMatchObject({phase:'expired',attempt:null,events:[]});
  expect(next.diagnostics).toMatchObject([{index:18,rawLength:12,activeSlide:true}]);
  expect(later.capture!.rows.at(-1)).toMatchObject({index:18,normalized:false,idHash:null,textHash:hash(1018)});
  expect(later.capture!.rows.at(-2)).toMatchObject({index:17,normalized:true});
  const snapshot=(capture:FrameCapture)=>({id:'synthetic',name:'',createdAt:capture.collectedAt,capture});
  const continued=compareSnapshots(snapshot(e.capture!),snapshot(later.capture!));
  expect(continued).toMatchObject({idMatches:13,textMatches:13,firstMismatch:null,onlyA:[2,3],onlyB:[17,18]});
  expect(compareSnapshots(snapshot(d.capture!),snapshot(later.capture!))).toMatchObject({idMatches:0,textMatches:13,firstMismatch:null,onlyB:[17,18]});
  expect(x.localSet).not.toHaveBeenCalled();expect(x.sessionSet).toHaveBeenCalledTimes(1);expect(Object.keys(x.sessionSet.mock.calls[0][0])).toEqual(['zeta.review.1']);
  await x.panel('toggle',false);
});

async function observedFork(x:Awaited<ReturnType<typeof setup>>,anchor:number,delay:number,from:number,to:number) {
  await x.panel();
  expect(await x.emit({...x.signal('chat',1,false),kind:'contextmenu',row:{index:anchor,idHash:hash(anchor),special:false,activeSlide:true}})).toEqual({ok:true});
  vi.setSystemTime(Date.now()+delay);
  expect(await x.emit({...x.signal('chat',2),row:null})).toEqual({ok:true});
  vi.setSystemTime(Date.now()+500);x.replace(from,to,3);
  return (await x.panel()).value!;
}
it.each([
  {label:'E→F 마지막',start:4,anchor:18,delay:669,from:4,to:18,n:15,shape:'observed-tail',reason:'indirect-tail-candidate'},
  {label:'F→G 중간',start:3,anchor:16,delay:4346,from:2,to:16,n:14,shape:'middle',reason:'indirect-candidate'}
])('$label: 실제 배경→검토용 집계와 안전 JSON, 30초 뒤 실시간 시도와 분리',async v=>{
  const x=await setup(v.start,18),d=await observedFork(x,v.anchor,v.delay,v.from,v.to);
  const review=d.recentCandidate!;
  expect(review).toMatchObject({shape:v.shape,reason:v.reason,anchor:v.anchor,pairs:v.n,textMatches:v.n,idChanges:v.n,
    before:[v.start,18],after:[v.from,v.to],common:[Math.max(v.start,v.from),v.anchor],evidence:'indirect-contextmenu',requiresConfirmation:true});
  expect(d.productBinding).toMatchObject({id:review.id,shape:v.shape,anchor:v.anchor,basis:'indirect-contextmenu'});
  expect(d.productBinding!.source.length).toBeGreaterThanOrEqual(3);expect(d.productBinding!.dest.length).toBeGreaterThanOrEqual(3);
  expect(d.productBinding!.source.map(m=>m.h)).not.toEqual(d.productBinding!.dest.map(m=>m.h));
  const forced=await x.send({protocol:'zeta-branch-panel-1',kind:'query',force:true,expectedTabId:1,windowId:1},{id:'ext',url:'chrome-extension://ext/sidepanel.html'});
  expect(forced.value?.productBinding).toEqual(d.productBinding);
  expect(makeSafeExport(d,[])).not.toHaveProperty('productBinding');
  expect(makeSafeExport(d,[]).recentCandidate).toEqual(review);expect(x.session['zeta.review.1']).toEqual(review);
  expect(JSON.stringify(review)).not.toMatch(/https?:|top-doc|new-child|child-doc|[a-f0-9]{64}|token|rows|capture|html|contextHash/i);
  for(let i=0;i<7;i++){vi.setSystemTime(Date.now()+5000);await x.panel();}
  const after=(await x.panel()).value!;expect(after.branch?.attempt).toBeNull();expect(after.recentCandidate).toEqual(review);expect(after.productBinding).toBeUndefined();
  expect(x.sessionSet.mock.calls).toHaveLength(1);await x.panel('toggle',false);
});
it('서로 다른 탭의 의사·수집·후보를 분리하고 같은 창 복귀 시 강제 표본과 새 세션을 요청한다',async()=>{
  const x=await setup(4,18),a=await observedFork(x,18,669,4,18);
  expect(a.productBinding).toBeDefined();x.setScreen('preview');expect((await x.panel()).value?.productBinding).toBeUndefined();x.setScreen('chat');expect((await x.panel()).value?.productBinding).toBeUndefined();
  x.activate(2);x.move(31,32);const b=(await x.panel()).value!;
  expect(b).toMatchObject({tabId:2,observationIntent:false,observing:false,recentCandidate:null});expect(x.session['zeta.observe.1']).toBe(true);
  expect(x.sent.mock.calls.some(([id,m])=>id===1&&m.kind==='stop')).toBe(true);
  await x.panel('toggle',true);expect((await x.panel()).value).toMatchObject({tabId:2,observing:true,stats:{min:31,max:32},recentCandidate:null});
  x.activate(1);x.move(4,18);const back=(await x.panel()).value!;
  expect(back.productBinding).toBeUndefined();expect(back).toMatchObject({tabId:1,observationStatus:'active',newSession:true,stats:{min:4,max:18},recentCandidate:a.recentCandidate,branch:{attempt:null}});
  expect(x.sent.mock.calls.filter(([,m])=>m.kind==='capture').at(-1)?.[1]).toMatchObject({force:true,restart:true});
  await x.panel('toggle',false);x.activate(2);expect((await x.panel()).value?.observing).toBe(true);
  x.activate(1);expect((await x.panel()).value).toMatchObject({observing:false,observationIntent:false,recentCandidate:null});
});
it('포커스를 잃은 창과 외부 앱에서 실제 수집하지 않고 예전 입력을 거부하며 원래 창에서만 재개한다',async()=>{
  const x=await setup();await x.panel();const old=x.signal();
  expect(await x.emit({...old,command:false,kind:'contextmenu'})).toEqual({ok:true});
  for(const focus of [2,-1]){x.focus(focus);const before=x.sent.mock.calls.length;
    expect((await x.panel()).value).toMatchObject({observing:false,observationIntent:true,observationStatus:'paused',capture:null});
    expect(x.sent.mock.calls.length).toBe(before);expect(await x.emit({...old,seq:2})).toEqual({ok:false});}
  x.focus(1);await x.panel();expect(await x.emit({...x.signal(),row:null})).toEqual({ok:true});
  expect((await x.panel()).value?.branch?.attempt).toMatchObject({effectiveAnchorIndex:null});
});
it('빠른 A→B→A 전환 중 늦게 끝난 이전 capture를 표시하지 않고 명령의 연속성도 버린다',async()=>{
  const x=await setup();await x.panel();await x.emit();
  const g=x.holdCapture(),late=x.panel();await g.entered;x.activate(2);x.activate(1);g.release();
  expect((await late).value?.capture).toBeNull();expect((await x.panel()).value).toMatchObject({newSession:true,observing:true,branch:{attempt:null}});
});
it('재개 도중 직접 중지가 늦은 응답을 무효화하며 F5, 포커스와 패널 재열기가 중지를 뒤집지 않는다',async()=>{
  const x=await setup();await x.panel();x.activate(2);x.activate(1);
  const g=x.holdCapture(),late=x.panel();await g.entered;const stop=x.panel('toggle',false);
  await Promise.resolve();await Promise.resolve();g.release();await stop;
  expect((await late).value?.capture).toBeNull();x.navigate(1,'https://zeta-ai.io/');x.focus(-1);x.focus(1);
  expect((await x.panel()).value).toMatchObject({observing:false,observationStatus:'stopped',branch:{active:false}});
});
it('F5·패널 종료 리스·워커 재시작은 새 문서·새 세션만 수집하고 검토용 후보는 보존한다',async()=>{
  const x=await setup(4,18),first=await observedFork(x,18,669,4,18);
  x.navigate(1,'https://zeta-ai.io/');const refreshed=(await x.panel()).value!;
  expect(refreshed).toMatchObject({newSession:true,observationStatus:'active',branch:{phase:'idle',attempt:null},recentCandidate:first.recentCandidate});
  const old=x.signal();await vi.advanceTimersByTimeAsync(8100);expect(await x.emit({...old,at:Date.now()})).toEqual({ok:false});
  expect((await x.panel()).value).toMatchObject({newSession:true,recentCandidate:first.recentCandidate,branch:{attempt:null}});
  const clock=Date.now();vi.clearAllTimers();vi.setSystemTime(clock);await x.restart();const restored=(await x.panel()).value!;
  expect(restored).toMatchObject({newSession:true,observationIntent:true,recentCandidate:first.recentCandidate,branch:{attempt:null}});
});
it('최근 후보 삭제는 같은 시도에서 취소되지 않으며 임시 시도 및 독립 저장 키와 분리한다',async()=>{
  const x=await setup(4,18);await observedFork(x,18,669,4,18);x.session['unrelated']=1;
  const before=(await x.panel()).value!;
  await x.panel('branch-reset');expect((await x.panel()).value).toMatchObject({recentCandidate:before.recentCandidate,branch:{attempt:null}});
  expect(x.session['unrelated']).toBe(1);expect(x.localSet).not.toHaveBeenCalled();
});
it('새 시도는 이전 후보를 교체하고 최근 후보 삭제 뒤 같은 실시간 시도는 다시 저장하지 않는다',async()=>{
  const x=await setup(4,18);const first=await observedFork(x,18,669,4,18);vi.setSystemTime(Date.now()+100);
  expect(await x.emit({...x.signal('chat',1,false),kind:'contextmenu',row:{index:16,idHash:hash(116),special:false,activeSlide:true}})).toEqual({ok:true});
  vi.setSystemTime(Date.now()+100);await x.emit({...x.signal('chat',2),row:null});vi.setSystemTime(Date.now()+100);x.replace(2,16);
  const v=(await x.panel()).value!;expect(v.recentCandidate).toMatchObject({shape:'middle',anchor:16});
  expect(v.recentCandidate!.id).not.toBe(first.recentCandidate!.id);expect(x.sessionSet).toHaveBeenCalledTimes(2);
  await x.panel('review-clear');expect((await x.panel()).value).toMatchObject({recentCandidate:null,branch:{attempt:{comparison:{candidate:true}}}});
  expect(x.sessionSet).toHaveBeenCalledTimes(2);expect(x.localSet).not.toHaveBeenCalled();
});
it('중단된 타이머가 없어도 재시작한 첫 읽기에서 만료·손상 값을 실제로 지우며 다른 탭은 건드리지 않는다',async()=>{
  const x=await setup(4,18);const v=await observedFork(x,18,669,4,18);
  vi.clearAllTimers();await x.restart();vi.setSystemTime(v.recentCandidate!.at+600000);
  x.session['zeta.review.2']='untouched';expect((await x.panel()).value?.recentCandidate).toBeNull();
  expect(x.session).not.toHaveProperty('zeta.review.1');expect(x.session['zeta.review.2']).toBe('untouched');
  x.session['zeta.review.1']={...v.recentCandidate,at:Date.now(),url:'SECRET'};expect((await x.panel()).value?.recentCandidate).toBeNull();
  expect(Object.keys(x.session)).not.toContain('zeta.review.1');
});
it('허용 밖 최상위 이동과 탭 종료는 의사·후보만 정리하고 원래 열린 다른 탭은 보존한다',async()=>{
  const x=await setup(4,18);await observedFork(x,18,669,4,18);x.session['zeta.observe.2']=true;
  x.navigate(1,'https://else.invalid/');x.unrelated();expect((await x.panel()).value).toMatchObject({capture:null,observing:false,recentCandidate:null});
  expect(Object.keys(x.session)).toEqual(['zeta.observe.2']);x.close(2);x.activate(2);await x.panel();expect(Object.keys(x.session)).toEqual([]);
});
it('재생성·슬라이드 복귀는 같은 ID 아래 표시 내용만 바뀌며 단순 목록/미리보기 재진입도 새 후보를 만들지 않는다',async()=>{
  const x=await setup(2,16);x.mapRows(r=>r.index===16?{...r,textLength:432,slideCount:2,activeSlide:true}:r);
  const original=(await x.panel()).value!;
  await x.emit({...x.signal('chat',1,false),row:{index:16,idHash:hash(16),special:false,activeSlide:true}});
  x.mapRows(r=>r.index===16?{...r,textLength:421,textHash:hash(777),slideCount:3,activeSlide:true}:r);
  const regen=(await x.panel()).value!;
  const snap=(v:Dashboard)=>({id:'fixture',name:'',createdAt:0,capture:v.capture!});
  expect(compareSnapshots(snap(original),snap(regen))).toMatchObject({idMatches:15,textMatches:14});
  x.mapRows(r=>r.index===16?{...r,textLength:432,slideCount:3,activeSlide:true}:r);
  const back=(await x.panel()).value!;expect(compareSnapshots(snap(original),snap(back))).toMatchObject({idMatches:15,textMatches:15});
  expect(back).toMatchObject({branch:{attempt:null},recentCandidate:null});x.setScreen('preview');await x.panel();x.setScreen('chat');
  expect((await x.panel()).value).toMatchObject({branch:{attempt:null},recentCandidate:null});expect(x.sessionSet).not.toHaveBeenCalled();
});

it('프레임 응답 실패는 실제 수집 중지로 표시하고 같은 탭에서 수동 재수집하면 새 표본을 읽는다',async()=>{
  const x=await setup();await x.panel();
  x.connection(false);const failed=(await x.panel()).value!;
  expect(failed).toMatchObject({observing:false,observationIntent:true,observationStatus:'unavailable',branch:{active:false},capture:null});
  x.connection(true);
  const r=await x.send({protocol:'zeta-branch-panel-1',kind:'query',force:true,expectedTabId:1,windowId:1},{id:'ext',url:'chrome-extension://ext/sidepanel.html'});
  expect(r.value).toMatchObject({newSession:true,observing:true,manualCollectedAt:9900});expect(x.sessionSet).not.toHaveBeenCalled();
});
it('단순 메뉴와 근거 없는 명령은 저장하지 않으며 잘못된 의사 값은 활성으로 복원하지 않는다',async()=>{
  const x=await setup();x.session['zeta.observe.1']='true';expect((await x.panel()).value).toMatchObject({observing:false,observationIntent:false});
  await x.panel('toggle',true);await x.emit({...x.signal('chat',1,false),kind:'contextmenu'});expect((await x.panel()).value?.recentCandidate).toBeNull();
  vi.setSystemTime(15200);await x.emit({...x.signal('chat',2),row:null});vi.setSystemTime(15400);x.replace();
  const v=(await x.panel()).value!;expect(v.branch?.attempt?.comparison?.candidate).not.toBe(true);expect(v.recentCandidate).toBeNull();
  expect(Object.keys(x.session)).toEqual(['zeta.observe.1']);
});

it('창 포커스 없는 동안 상태만 확인하고 복귀 후 첫 검증 성공과 기존 후보를 제공한다',async()=>{
  const x=await setup(4,18),a=await observedFork(x,18,669,4,18);x.focus(-1);const calls=x.sent.mock.calls.length;
  for(let i=0;i<3;i++){const res=(await x.panel()).value!;
    expect(makeSafeExport(res,[])).toMatchObject({observing:false,observationReason:'window-not-focused',recentCandidate:a.recentCandidate});}
  expect(x.sent).toHaveBeenCalledTimes(calls);x.focus(1);
  expect((await x.panel()).value).toMatchObject({observing:true,newSession:true,branch:{active:true,attempt:null},recentCandidate:a.recentCandidate});
});
it('중지 요청 직전에 활성 탭이 바뀌어도 만료/정리는 원래 탭만 대상으로 한다',async()=>{
  const x=await setup();await x.panel();x.activate(2);await x.panel('toggle',true);
  expect((await x.send({protocol:'zeta-branch-panel-1',kind:'toggle',windowId:1,expectedTabId:1,enabled:false},
    {id:'ext',url:'chrome-extension://ext/sidepanel.html'})).ok).toBe(true);
  expect(x.session['zeta.observe.2']).toBe(true);x.activate(1);
  expect((await x.panel()).value).toMatchObject({observationIntent:false,observing:false,branch:{active:false}});
});
it('검증 사유/예산을 안전 JSON으로 내보낼 때 임의 문자열과 범위 밖 수치는 거부한다',async()=>{
  const x=await setup();x.focus(-1);const source=(await x.panel()).value!;
  const safe=makeSafeExport({...source,recoveryChecks:3},[]);
  expect(safe).toMatchObject({observationStatus:'paused',observationReason:'window-not-focused',recoveryChecks:3,recoveryExhausted:true});
  const dirty=Object.assign({},source,{observationReason:'SECRET URL TOKEN',recoveryChecks:200});
  const filtered=makeSafeExport(dirty as Dashboard,[]);expect(filtered).toMatchObject({observationReason:null,recoveryChecks:null,recoveryExhausted:false});
  expect(JSON.stringify(filtered)).not.toMatch(/SECRET|top-doc|child-doc|chrome-extension:/);
});

it('별도 창 장기 이탈 중 입력·리스 재발급 없이 후보 유효기간과 두 창의 관찰 의사를 독립적으로 확인한다',async()=>{
  const x=await setup(4,18),candidate=await observedFork(x,18,669,4,18);
  const original=x.signal();const other=(kind='query',enabled?:boolean)=>x.send({protocol:'zeta-branch-panel-1',kind,enabled,windowId:2,expectedTabId:9},{id:'ext',url:'chrome-extension://ext/sidepanel.html'});
  Object.assign(chrome.tabs,{query:async({windowId}:{windowId:number})=>[{id:windowId===1?1:9,windowId}]});
  x.focus(2);const base=x.sent.mock.calls.length;
  for(const duration of [10_000,60_000,300_000]){
    await vi.advanceTimersByTimeAsync(duration);
    expect(makeSafeExport((await x.panel()).value!,[])).toMatchObject({observationIntent:true,observationStatus:'paused',observationReason:'window-not-focused',observing:false,
      branch:{active:false,attempt:null},recentCandidate:candidate.recentCandidate});
    expect(await x.emit({...original,at:Date.now(),seq:99})).toEqual({ok:false});
  }
  expect(x.sent).toHaveBeenCalledTimes(base);expect((await other()).value).toMatchObject({tabId:9,observationIntent:false,branch:{active:false},recentCandidate:null});
  await other('toggle',true);await other('toggle',false);expect(x.session['zeta.observe.1']).toBe(true);
  await vi.advanceTimersByTimeAsync(230_000);x.focus(1);
  expect((await x.panel()).value).toMatchObject({tabId:1,observationStatus:'active',newSession:true,branch:{active:true,attempt:null},recentCandidate:null});
});
it('정상 창 이탈 안전 JSON은 대기와 예산 소진을 분리하며 창·탭 식별자를 포함하지 않는다',async()=>{
  const x=await setup();x.focus(-1);const v=(await x.panel()).value!;
  const safe=makeSafeExport({...v,waitingForWindow:true,recoveryChecks:0},[]);
  expect(safe).toMatchObject({waitingForWindow:true,observationStatus:'paused',observationReason:'window-not-focused',recoveryChecks:0,recoveryExhausted:false,observing:false});
  expect(safe).not.toHaveProperty('tabId');expect(safe).not.toHaveProperty('windowId');
  expect(JSON.stringify(safe)).not.toMatch(/top-doc|child-doc|chrome-extension:/);
});

it('우클릭한 체크포인트 선택은 분기 명령용 5초 뒤에도 남고 문서 교체 시 해제된다',async()=>{
  const x=await setup();await x.panel();
  expect(await x.emit({...x.signal(),kind:'contextmenu',command:false})).toEqual({ok:true});
  vi.setSystemTime(16100);const a=await x.panel();expect(a.value?.sceneSelection?.proof).toMatchObject({index:10,idHash:hash(10),textHash:hash(1010)});
  expect(a.value?.branch?.recentRightClick??null).toBeNull();expect(x.localSet).not.toHaveBeenCalled();
  x.replace();expect((await x.panel()).value?.sceneSelection).toBeUndefined();await x.panel('toggle',false);
});

it('배경의 장면 요청은 저장된 체크포인트를 조회하고 활성 문서와 대화를 확인한 경우에만 콘텐츠에 전달한다',async()=>{
  const x=await setup(),v=(await x.panel()).value!,m=evidence(v.capture),a=apply(parseBook(undefined),{kind:'root',name:'테스트',title:'원본',marks:m}),p=a.plots[0];
  const b=apply(a,{kind:'scene',plot:p.id,node:p.nodes[0].id,title:'장면',memo:'',proof:atRow(v.capture,4)!,witness:nearby(m,4)});
  Object.assign(chrome.storage.local,{get:async()=>({[KEY]:b})});
  const req={protocol:'zeta-branch-panel-1',kind:'scene-jump',windowId:1,expectedTabId:1,checkpoint:b.plots[0].scenes[0].id,expectedDoc:'child-doc'};
  const panel={id:'ext',url:'chrome-extension://ext/sidepanel.html'};
  expect(await x.send(req,x.sender())).toEqual({ok:false});expect((await x.send({...req,expectedDoc:'bad'},panel)).value).toBe('unverified');
  expect((await x.send(req,panel)).value).toBe('moved');expect(x.sent.mock.calls.filter(c=>c[1].kind==='scene-jump')).toHaveLength(1);
  x.mapRows(r=>r.index===4?{...r,textHash:hash(999)}:r);expect((await x.send(req,panel)).value).toBe('changed');
  x.move(5,12);expect((await x.send(req,panel)).value).toBe('offscreen');x.replace();expect((await x.send(req,panel)).value).toBe('unverified');
  expect(x.sent.mock.calls.filter(c=>c[1].kind==='scene-jump')).toHaveLength(1);await x.panel('toggle',false);
});
it('일반 행 우클릭의 불확실한 ID는 저장 가능한 증거 대신 미확인 번호만 안내한다',async()=>{
  const x=await setup();await x.panel();
  const raw=x.signal();expect(await x.emit({...raw,kind:'contextmenu',command:false,row:{...raw.row!,idHash:null}})).toEqual({ok:true});
  const v=(await x.panel()).value;expect(v?.sceneSelection).toBeUndefined();expect(v?.sceneRejectedIndex).toBe(10);
  expect(x.localSet).not.toHaveBeenCalled();await x.panel('toggle',false);
});

it('실제 배경 메시지 진입에서 저장 목록→후보→직접 이어가기→목적지→원래 행 단발 이동을 검증한다',async()=>{
  const x=await setup(),v=(await x.panel()).value!,m=evidence(v.capture),a=apply(parseBook(undefined),{kind:'root',name:'검증',title:'원본',marks:m}),p=a.plots[0];
  const b=apply(a,{kind:'scene',plot:p.id,node:p.nodes[0].id,title:'장면',memo:'',proof:atRow(v.capture,4)!,witness:nearby(m,4)});
  Object.assign(chrome.storage.local,{get:async()=>({[KEY]:b})});
  const req={protocol:'zeta-branch-panel-1',windowId:1,expectedTabId:1,expectedDoc:'top-doc',checkpoint:b.plots[0].scenes[0].id,run:crypto.randomUUID()};
  const sender={id:'ext',url:'chrome-extension://ext/sidepanel.html'};
  const call=async(kind:string,extra={})=>(await x.send({...req,kind,...extra},sender)).value as unknown as {stage:string};
  x.setTop('saved-rooms');x.setScreen('preview');x.mapRows(r=>({...r,idHash:hash(r.index+300)}));
  expect((await call('saved-start')).stage).toBe('stopped');expect(x.sent.mock.calls.filter(c=>c[1].kind==='saved-next')).toHaveLength(0);
  expect((await call('saved-start',{preserved:true})).stage).toBe('preview');
  vi.setSystemTime(11200);expect((await call('saved-step')).stage).toBe('preview');
  x.replace(0,12);x.mapRows(r=>({...r,idHash:hash(r.index)}));vi.setSystemTime(12400);await call('saved-step');
  vi.setSystemTime(13600);expect((await call('saved-step')).stage).toBe('found');
  expect(x.sent.mock.calls.filter(c=>c[1].kind==='scene-jump')).toHaveLength(0);
  vi.setSystemTime(14800);expect((await call('saved-step')).stage).toBe('found');
  x.setTop('main');x.setScreen('chat');vi.setSystemTime(16000);expect((await call('saved-step')).stage).toBe('moved');
  expect((await call('saved-step')).stage).toBe('stopped');expect(x.sent.mock.calls.filter(c=>c[1].kind==='scene-jump')).toHaveLength(1);
  expect(x.sent.mock.calls.filter(c=>c[1].kind==='saved-next')).toHaveLength(1);expect(x.localSet).not.toHaveBeenCalled();
});
it('실제 배경에서 직접 조작 알림·취소·탭 변경이 늦은 단계를 차단한다',async()=>{
  const x=await setup(),v=(await x.panel()).value!,m=evidence(v.capture),a=apply(parseBook(undefined),{kind:'root',name:'검증',title:'원본',marks:m}),p=a.plots[0];
  const b=apply(a,{kind:'scene',plot:p.id,node:p.nodes[0].id,title:'장면',memo:'',proof:atRow(v.capture,4)!,witness:nearby(m,4)});
  Object.assign(chrome.storage.local,{get:async()=>({[KEY]:b})});x.setTop('saved-rooms');x.setScreen('preview');
  const base={protocol:'zeta-branch-panel-1',windowId:1,expectedTabId:1,expectedDoc:'top-doc',checkpoint:b.plots[0].scenes[0].id,preserved:true};
  const sender={id:'ext',url:'chrome-extension://ext/sidepanel.html'};
  for(const mode of ['input','cancel','tab']){
    const run=crypto.randomUUID();expect((await x.send({...base,run,kind:'saved-start'},sender)).value).toMatchObject({stage:'preview'});
    if(mode==='input')await x.send({protocol:'zeta-saved-interrupt-1',run},x.sender());
    if(mode==='cancel')await x.send({...base,run,kind:'saved-cancel'},sender);
    if(mode==='tab'){x.activate(2);x.activate(1);}
    expect((await x.send({...base,run,kind:'saved-step'},sender)).value).toMatchObject({stage:'stopped'});
  }
  expect(x.sent.mock.calls.filter(c=>c[1].kind==='scene-jump'||c[1].kind==='saved-next')).toHaveLength(0);
});

it.each(['confirmed','unknown','cancel','wrong','no-adapter'])('단일 체크포인트 요청의 메뉴·보호창·실제 도착: %s',async mode=>{
  const x=await setup(),v=(await x.panel()).value!,marks=evidence(v.capture),a=apply(parseBook(undefined),{kind:'root',name:'시험',title:'출발',marks}),p=a.plots[0];
  const b=apply(a,{kind:'scene',plot:p.id,node:p.nodes[0].id,title:'합성 장면',memo:'',proof:atRow(v.capture,4)!,witness:nearby(marks,4)});
  Object.assign(chrome.storage.local,{get:async()=>({[KEY]:b})});
  const base={protocol:'zeta-branch-panel-1',windowId:1,expectedTabId:1,expectedDoc:'top-doc',checkpoint:b.plots[0].scenes[0].id,run:crypto.randomUUID(),automatic:true};
  const sender={id:'ext',url:'chrome-extension://ext/sidepanel.html'},call=async(kind:string)=>(await x.send({...base,kind},sender)).value as unknown as {stage:string};
  if(mode!=='no-adapter')x.verified();x.mapRows(r=>({...r,idHash:hash(300+r.index)}));
  expect((await call('saved-start')).stage).toBe(mode==='no-adapter'?'manual-menu':'opening');
  expect(x.sent.mock.calls.filter(c=>c[1].kind==='saved-next')).toHaveLength(0);
  x.setTop('saved-rooms');x.setScreen('preview');vi.setSystemTime(11200);expect((await call('saved-step')).stage).toBe('preview');
  x.replace(0,12);x.mapRows(r=>({...r,idHash:hash(r.index)}));vi.setSystemTime(12400);await call('saved-step');
  vi.setSystemTime(13600);expect((await call('saved-step')).stage).toBe(mode==='no-adapter'?'found':'transition');
  x.notice(mode==='unknown'?'unclassified':'save');vi.setSystemTime(14800);expect((await call('saved-step')).stage).toBe('save-check');
  vi.setSystemTime(16000);expect((await call('saved-step')).stage).toBe('save-check');expect(x.sent.mock.calls.filter(c=>c[1].kind==='scene-jump')).toHaveLength(0);
  x.notice('clear');if(mode!=='cancel'){x.setTop('main');x.setScreen('chat');}if(mode==='wrong')x.mapRows(r=>({...r,idHash:hash(400+r.index)}));
  const landed=mode!=='cancel'&&mode!=='wrong'&&mode!=='unknown';vi.setSystemTime(17200);expect((await call('saved-step')).stage).toBe(landed?'moved':'stopped');
  expect((await call('saved-step')).stage).toBe('stopped');expect(x.sent.mock.calls.filter(c=>c[1].kind==='scene-jump')).toHaveLength(landed?1:0);
  expect(x.sent.mock.calls.filter(c=>c[1].kind==='saved-final')).toHaveLength(1);expect(x.localSet).not.toHaveBeenCalled();
});

it.each(['room','checkpoint','swapped','unclassified','manual-hint'])('직접 ☰ → 우측 dialog가 출발 iframe을 덮은 실측 경로: %s',async mode=>{
  const x=await setup(),v=(await x.panel()).value!,marks=evidence(v.capture),a=apply(parseBook(undefined),{kind:'root',name:'시험',title:'목적지',marks}),p=a.plots[0];
  const b=apply(a,{kind:'scene',plot:p.id,node:p.nodes[0].id,title:'장면',memo:'',proof:atRow(v.capture,4)!,witness:nearby(marks,4)});
  Object.assign(chrome.storage.local,{get:async()=>({[KEY]:b})});
  const base={protocol:'zeta-branch-panel-1',windowId:1,expectedTabId:1,expectedDoc:'top-doc',run:crypto.randomUUID(),automatic:true,
    ...(mode==='checkpoint'?{checkpoint:b.plots[0].scenes[0].id}:{node:p.nodes[0].id})};
  const sender={id:'ext',url:'chrome-extension://ext/sidepanel.html'},call=async(kind:string)=>(await x.send({...base,kind},sender)).value as unknown as {stage:string;diagnostic?:{dialogs:number}};
  x.mapRows(r=>({...r,idHash:hash(300+r.index)}));expect((await call('saved-start')).stage).toBe('manual-menu');
  x.hide();x.right(mode!=='unclassified'&&mode!=='manual-hint');x.verified();if(mode==='unclassified'||mode==='manual-hint')x.notice('unclassified');if(mode==='manual-hint')x.hint(true);
  if(mode==='swapped')x.replace();vi.setSystemTime(10500);const menu=await call('saved-step');
  if(mode==='swapped'||mode==='unclassified'){expect(menu).toMatchObject({stage:'stopped',diagnostic:{dialogs:1}});return;}
  expect(menu).toMatchObject({stage:mode==='manual-hint'?'manual-menu':'opening',diagnostic:{dialogs:1}});if(mode==='manual-hint')expect(x.sent.mock.calls.filter(c=>c[1].kind==='saved-open')).toHaveLength(1);x.notice('clear');x.hint(false);x.right(false);x.show();
  x.setTop('saved-rooms');x.setScreen('preview');vi.setSystemTime(11200);expect((await call('saved-step')).stage).toBe('preview');
  x.replace(0,12);x.mapRows(r=>({...r,idHash:hash(r.index)}));vi.setSystemTime(12400);await call('saved-step');vi.setSystemTime(13600);expect((await call('saved-step')).stage).toBe('transition');
  x.setTop('main');x.setScreen('chat');vi.setSystemTime(15000);expect((await call('saved-step')).stage).toBe(mode==='checkpoint'?'moved':'arrived');
  expect(x.sent.mock.calls.filter(c=>c[1].kind==='scene-jump')).toHaveLength(mode==='checkpoint'?1:0);
  expect((await call('saved-step')).stage).toBe('stopped');expect(x.localSet).not.toHaveBeenCalled();
});
it.each(['manual','auto','cancel','changed-preview'])('실제 배경 단일 요청: 두 번 복귀 후 세 번째 방 찾기, %s',async mode=>{
  const x=await setup(),v=(await x.panel()).value!,m=evidence(v.capture);
  const b=apply(parseBook(undefined),{kind:'root',title:'목표',name:'시험',marks:m}),node=b.plots[0].nodes[0];
  Object.assign(chrome.storage.local,{get:async()=>({[KEY]:b})});
  const req={protocol:'zeta-branch-panel-1',windowId:1,expectedTabId:1,expectedDoc:'top-doc',run:crypto.randomUUID(),node:node.id,automatic:true};
  const sender={id:'ext',url:'chrome-extension://ext/sidepanel.html'},call=async(kind='saved-step')=>(await x.send({...req,kind},sender)).value as unknown as {stage:string;count:number;returnTrace?:{result:string;mode:string;click?:unknown}};
  if(mode==='auto')x.verified();x.hide();x.setTop('saved-rooms');
  expect(await call('saved-start')).toMatchObject({stage:'preview',count:1});let t=10000;
  for(let i=0;i<3;i++){
    x.setTop('main');x.show();x.replace(0,12);x.setScreen('preview');x.mapRows(row=>({...row,idHash:hash(row.index+(i===2?0:(i+1)*300))}));
    vi.setSystemTime(t+=1200);await call();vi.setSystemTime(t+=1200);const stable=await call();
    if(i===2){expect(stable.stage).toBe(mode==='auto'?'transition':'found');break;}
    expect(stable).toMatchObject({stage:mode==='auto'?'opening':'manual-return',count:i+1});
    if(mode==='cancel'){await x.send({...req,kind:'saved-cancel'},sender);expect((await call()).stage).toBe('stopped');return;}
    if(mode==='changed-preview'){x.replace();expect((await call()).returnTrace?.result).toBe('preview-changed');return;}
    if(mode==='manual'){
      await x.send({protocol:'zeta-return-click-1',run:req.run,attempt:i+1,click:{native:true,semantic:false,icon:true,labelled:false,toolbar:true}},x.sender('top'));
    }
    x.hide();x.setTop('saved-rooms');vi.setSystemTime(t+=1200);
    expect(await call()).toMatchObject({stage:'finding',returnTrace:{result:'rebuilt-list',mode:mode==='auto'?'auto':'manual',...(mode==='manual'?{click:{icon:true,scope:'top'}}:{})}});
    vi.setSystemTime(t+=1200);expect(await call()).toMatchObject({stage:'preview',count:i+2});
  }
  const kinds=x.sent.mock.calls.map(c=>c[1].kind);expect(kinds.filter(k=>k==='saved-begin')).toHaveLength(1);expect(kinds.filter(k=>k==='saved-rebind')).toHaveLength(2);
  expect(kinds.filter(k=>k==='saved-next')).toHaveLength(3);expect(kinds.filter(k=>k==='saved-final')).toHaveLength(1);
});

it.each(['unopted','old','new','cancel','wrong-id','commit-fails'])('제목 검토 실제 배경: %s',async mode=>{
  const x=await setup(),m=evidence((await x.panel()).value!.capture),b=apply(parseBook(undefined),{kind:'root',title:'새 제목',name:'시험',marks:m,...(mode==='unopted'?{}:{titles:{hint:'기존 별칭',pending:'새 제목'}})});
  Object.assign(chrome.storage.local,{get:async()=>({[KEY]:b})});
  vi.stubGlobal('navigator',{locks:{request:async(_key:string,fn:()=>Promise<unknown>)=>fn()}});
  if(mode==='commit-fails')x.localSet.mockRejectedValueOnce(Error('quota'));
  const req={protocol:'zeta-branch-panel-1',windowId:1,expectedTabId:1,expectedDoc:'top-doc',run:crypto.randomUUID(),node:b.plots[0].nodes[0].id,automatic:true,reviewTitle:true};
  const sender={id:'ext',url:'chrome-extension://ext/sidepanel.html'},call=async(kind='saved-step')=>(await x.send({...req,kind},sender)).value as unknown as {stage:string};
  x.hide();x.setTop('saved-rooms');if(mode==='old')x.setTitle('이전 표시 제목');
  const first=await call('saved-start');if(mode==='unopted'){expect(first.stage).toBe('stopped');return;}
  expect(first.stage).toBe('preview');expect(x.sent.mock.calls.filter(c=>c[1].kind==='saved-begin')[0][1]).toMatchObject({hint:'새 제목'});
  if(mode==='cancel'){await call('saved-cancel');expect((await call()).stage).toBe('stopped');expect(x.localSet).not.toHaveBeenCalled();return;}
  x.show();x.replace(0,12);x.setTop('main');x.setScreen('preview');x.mapRows(r=>({...r,idHash:hash(r.index+(mode==='wrong-id'?400:0))}));
  vi.setSystemTime(11200);await call();vi.setSystemTime(12400);const result=await call();
  if(mode==='old')expect(result).toMatchObject({stage:'title-review',oldTitle:'이전 표시 제목',newTitle:'새 제목'});
  if(mode==='new'){expect(result.stage).toBe('title-confirmed');expect(parseBook(x.localSet.mock.calls[0][0][KEY]).plots[0].nodes[0].titles).toEqual({hint:'새 제목'});}
  if(mode==='commit-fails')expect(result.stage).toBe('stopped');
  if(mode==='wrong-id')expect(result.stage).toBe('manual-return');
  if(mode!=='new'&&mode!=='commit-fails')expect(x.localSet).not.toHaveBeenCalled();
  expect(x.sent.mock.calls.map(c=>c[1].kind)).not.toContain('saved-final');
});

it('제목 진단은 관찰이 꺼져도 상위 및 유일한 가시 자식 문서를 읽고 리스나 캡처를 시작하지 않는다',async()=>{
 const x=await setup();x.session['zeta.observe.1']=false;const v=await x.panel('saved-title-probe');
 expect(v.value).toMatchObject({top:{screen:'unknown'},frame:{screen:'title-dialog'},frameReason:'sampled'});
 expect(x.sent.mock.calls.some(c=>['capture','meta','branch-arm'].includes(c[1].kind))).toBe(false);
});
it('가려진 자식을 진단하지 않는다',async()=>{const x=await setup();x.hide();const v=await x.panel('saved-title-probe');expect(v.value).toMatchObject({frame:null,frameReason:'no-visible-frame'});expect(x.sent.mock.calls.filter(c=>c[1].kind==='saved-title-probe')).toHaveLength(1);});

it.each(['room','checkpoint','cancel-before-rebind','wrong-destination','reload','old-frame','late'])('2.3.2 단일 직접 전환 → 문서 교체 → 확정 결과/개수: %s',async mode=>{
 const x=await setup(),v=(await x.panel()).value!,marks=evidence(v.capture),a=apply(parseBook(undefined),{kind:'root',name:'시험',title:'대상',marks}),p=a.plots[0];
 const b=apply(a,{kind:'scene',plot:p.id,node:p.nodes[0].id,title:'장면',memo:'',proof:atRow(v.capture,4)!,witness:nearby(marks,4)});
 Object.assign(chrome.storage.local,{get:async()=>({[KEY]:b})});
 const run=crypto.randomUUID(),req={protocol:'zeta-branch-panel-1',run,automatic:true,windowId:1,expectedDoc:'top-doc',expectedTabId:1,...(mode==='checkpoint'?{checkpoint:b.plots[0].scenes[0].id}:{node:p.nodes[0].id})};
 const sender={id:'ext',url:'chrome-extension://ext/sidepanel.html'},call=async(kind='saved-step')=>(await x.send({...req,kind},sender)).value;
 x.verifiedManual();x.hide();x.setTop('saved-rooms');expect(await call('saved-start')).toMatchObject({stage:'preview',count:1});
 x.setTop('main');x.show();x.replace(0,12);x.setScreen('preview');x.mapRows(r=>({...r,idHash:hash(r.index)}));vi.setSystemTime(11200);await call();vi.setSystemTime(12400);expect(await call()).toMatchObject({stage:'found',count:1});
 const cur=x.sender('top');await x.send({protocol:'zeta-manual-hop-1',run,kind:'click',trace:{before:{surface:'none'},after:null,destinationVerified:false,outcome:'transition-unconfirmed',preservation:'unverified',private:'NEVER'}},mode==='old-frame'?{...cur,documentId:'old'}:cur);
 if(mode==='cancel-before-rebind')await call('saved-cancel');if(mode==='late')vi.setSystemTime(20000);
 x.changeRoot(undefined,mode==='reload'?'reload':'link');x.replace(0,12);x.setScreen('chat');if(mode==='wrong-destination')x.mapRows(r=>({...r,idHash:hash(r.index+500)}));
 const expected=mode==='room'?'arrived':mode==='checkpoint'?'moved':'stopped';
 expect(await call()).toMatchObject({stage:expected,count:1});expect(await call('saved-result')).toMatchObject({stage:expected,count:1});
 expect(x.sent.mock.calls.filter(c=>c[1].kind==='scene-jump')).toHaveLength(mode==='checkpoint'?1:0);
 if(expected!=='stopped'){await x.send({protocol:'zeta-saved-interrupt-1',run},cur);expect(await call()).toMatchObject({stage:expected,count:1});
  const output=await call('saved-title-probe');expect(output).toMatchObject({protection:{destinationVerified:true,preservation:'unverified',outcome:'arrival-without-observed-prompt'}});expect(JSON.stringify(output)).not.toContain('NEVER');}
});
it.each(['success','wrong-old-approval','wrong-new-approval','identity-changed','save-not-reflected'])('2.3.2 명시적 승인→단발 제출→새 목록 재진입과 ID 재확인: %s',async mode=>{
 const x=await setup(),m=evidence((await x.panel()).value!.capture),b=apply(parseBook(undefined),{kind:'root',title:'새 제목',name:'시험',marks:m,titles:{pending:'새 제목'}});
 Object.assign(chrome.storage.local,{get:async()=>({[KEY]:b})});vi.stubGlobal('navigator',{locks:{request:async(_k:string,fn:()=>Promise<unknown>)=>fn()}});
 const req={protocol:'zeta-branch-panel-1',windowId:1,expectedTabId:1,expectedDoc:'top-doc',run:crypto.randomUUID(),node:b.plots[0].nodes[0].id,automatic:true,reviewTitle:true};
 const sender={id:'ext',url:'chrome-extension://ext/sidepanel.html'},call=async(kind='saved-step',rest={})=>(await x.send({...req,kind,...rest},sender)).value;
 x.setTitle('기존');x.hide();x.setTop('saved-rooms');await call('saved-start');x.show();x.replace(0,12);x.setTop('main');x.setScreen('preview');x.mapRows(r=>({...r,idHash:hash(r.index)}));
 vi.setSystemTime(11200);await call();vi.setSystemTime(12400);expect(await call()).toMatchObject({stage:'title-review'});expect(await call()).toMatchObject({stage:'title-review'});
 const stage=await call('saved-approve-title',{approvedOld:mode==='wrong-old-approval'?'다름':'기존',approvedNew:mode==='wrong-new-approval'?'다름':'새 제목'});
 if(mode.includes('approval')){expect(stage).toMatchObject({stage:'stopped'});expect(x.sent.mock.calls.some(c=>c[1].kind==='saved-title-apply')).toBe(false);return;}
 expect(stage).toMatchObject({stage:'title-working'});x.writer('submitted');
 if(mode==='identity-changed'){x.mapRows(r=>({...r,idHash:hash(r.index+999)}));expect(await call()).toMatchObject({stage:'stopped'});expect(x.localSet).not.toHaveBeenCalled();return;}
 expect(await call()).toMatchObject({stage:'title-working'});expect(x.localSet).not.toHaveBeenCalled();
 x.hide();x.setTop('saved-rooms');await call();vi.setSystemTime(14800);expect(await call()).toMatchObject({stage:'preview',count:2});
 if(mode==='success')x.setTitle('새 제목');x.show();x.replace(0,12);x.setTop('main');vi.setSystemTime(16000);await call();vi.setSystemTime(17200);
 expect(await call()).toMatchObject({stage:mode==='success'?'title-confirmed':'stopped',count:2});expect(x.localSet).toHaveBeenCalledTimes(mode==='success'?1:0);
 expect(x.sent.mock.calls.filter(c=>c[1].kind==='saved-title-authorize')).toHaveLength(1);expect(x.sent.mock.calls.some(c=>c[1].kind==='saved-final')).toBe(false);
});
