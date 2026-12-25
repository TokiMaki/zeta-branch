import {afterEach,expect,it,vi} from 'vitest';
import {makeSafeExport} from '../src/application/panel';
import type {Dashboard} from '../src/application/observation';
import type {BranchSignal} from '../src/domain/branch/diagnostics';
import type {FrameCapture} from '../src/domain/message/model';
const hash=(n:number)=>n.toString(16).padStart(64,'0');
afterEach(()=>{vi.useRealTimers();vi.unstubAllGlobals();vi.resetModules();});
async function setup(start=0,sourceEnd=12){
  vi.useFakeTimers();vi.setSystemTime(10000);
  const top={frameId:0,documentId:'top-doc',url:'https://zeta-ai.io/',parentFrameId:-1,documentLifecycle:'active'};
  let child={frameId:2,documentId:'child-doc',url:'https://frame.pingpong.ai/',parentFrameId:0,documentLifecycle:'active'};
  let active=1,hit=true,observing=true,screen='chat',probe='',end=sourceEnd,offset=0,collectedAt=9900;
  let armAction=()=>{},liveRow=true;
  let handler!:(m:unknown,s:chrome.runtime.MessageSender,r:(v:{ok:boolean;value?:Dashboard})=>void)=>boolean;
  const tokens=new Map<string,string>();
  function capture():FrameCapture{return {screen:'chat',rows:Array.from({length:end-start+1},(_,i)=>({index:start+i,idHash:hash(start+i+offset),textHash:hash(1000+start+i),normalized:true,
    textLength:5,slideCount:0,special:false,activeSlide:false})),rooms:[],visible:true,collectedAt,contextHash:hash(offset),warnings:[]};}
  const sent=vi.fn(async(_id:number,m:{kind:string;force?:boolean;tokens?:string[];token?:string},target:{documentId?:string})=>{
    let value:unknown;
    switch(m.kind){
      case 'hello':value={top:true};break;
      case 'arm':probe=m.tokens![0];value=true;break;
      case 'bound':value={hits:hit?[probe]:[],unbound:false};break;
      case 'meta':value={screen:target.documentId===top.documentId?'main':screen,visible:true};break;
      case 'capture':value={session:'s-'+child.documentId,capture:capture(),forced:m.force===true,stats:{current:end-start+1,unique:end-start+1,min:start,max:end,gaps:[]},events:[]};break;
      case 'branch-verify-row':value=liveRow;break;
      case 'branch-arm':tokens.set(target.documentId!,m.token!);armAction();value=true;break;
      default:value=true;
    }
    return {ok:true,value};
  });
  const localSet=vi.fn(),sessionSet=vi.fn(async()=>{observing=true;}),sessionRemove=vi.fn(async()=>{observing=false;});
  vi.stubGlobal('chrome',{tabs:{query:async()=>[{id:active}],sendMessage:sent,onActivated:{addListener:vi.fn()},onRemoved:{addListener:vi.fn()}},
    runtime:{id:'ext',getURL:()=> 'chrome-extension://ext/',onMessage:{addListener:(f:typeof handler)=>{handler=f;}}},
    storage:{session:{get:async()=>({'zeta.observe.1':observing}),remove:sessionRemove,set:sessionSet},local:{setAccessLevel:vi.fn(),set:localSet}},
    sidePanel:{setPanelBehavior:vi.fn()},webNavigation:{getAllFrames:async()=>[top,child],getFrame:async({frameId}:{frameId:number})=>frameId===0?top:child}});
  await import('../src/entrypoints/background/index');
  const send=(message:unknown,sender:chrome.runtime.MessageSender)=>new Promise<{ok:boolean;value?:Dashboard}>(done=>{if(!handler(message,sender,done))done({ok:false});});
  const panel=(kind='query',enabled?:boolean)=>send({protocol:'zeta-branch-panel-1',kind,windowId:1,expectedTabId:1,enabled},{id:'ext',url:'chrome-extension://ext/sidepanel.html'});
  const sender=(scope:'chat'|'top'='chat'):chrome.runtime.MessageSender=>({id:'ext',url:scope==='chat'?child.url:top.url,frameId:scope==='chat'?child.frameId:0,
    documentId:scope==='chat'?child.documentId:top.documentId,documentLifecycle:'active',tab:{id:1,windowId:1} as chrome.tabs.Tab});
  const signal=(scope:'chat'|'top'='chat',seq=1,command=true)=>({kind:'click',scope,seq,at:Date.now(),command,token:tokens.get(scope==='chat'?child.documentId:top.documentId)!,
    tag:'button',role:'none',row:scope==='chat'?{index:10,idHash:hash(10+offset),special:false,activeSlide:false}:null} satisfies BranchSignal);
  const emit=(s:BranchSignal=signal(),from:chrome.runtime.MessageSender=sender())=>send({protocol:'zeta-branch-signal-1',signal:s},from);
  return {invalidateLiveRow:()=>{liveRow=false;},panel,emit,signal,sender,send,sent,localSet,tokens,sessionSet,sessionRemove,armSwitch:()=>{armAction=()=>{child={...child,documentId:'swapped-after-arm'};};},setActive:(v:number)=>{active=v;},hide:()=>{hit=false;},show:()=>{hit=true;},
    replace:(from=0,to=10,frameId=child.frameId)=>{child={...child,frameId,documentId:'new-child'};offset=100;start=from;end=to;collectedAt=Date.now();},setScreen:(v:string)=>{screen=v;}};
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
  expect(x.localSet).not.toHaveBeenCalled();expect(x.sessionSet).not.toHaveBeenCalled();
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
    anchorIncluded:true,anchorTextMatch:true,repeatedAnchor:false,limited:false,candidate:true,decision:'indirect-candidate'}}}});
  expect(safe.branch.events.map(v=>[v.kind,v.scope,v.command])).toEqual([['contextmenu','chat',false],['click','chat',true],['click','top',false]]);
  expect(JSON.stringify(safe.branch)).not.toMatch(/top-doc|new-child|child-doc|[0-9a-f]{64}|https?:|parent|claim_token/);
  expect(x.localSet).not.toHaveBeenCalled();expect(x.sessionSet).not.toHaveBeenCalled();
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
