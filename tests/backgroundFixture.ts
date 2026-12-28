import {vi} from 'vitest';
import type {Dashboard} from '../src/application/observation';
import type {BranchSignal} from '../src/domain/branch/diagnostics';
import type {Row,FrameCapture} from '../src/domain/message/model';
const hash=(n:number)=>n.toString(16).padStart(64,'0');
export async function setup(start=0,sourceEnd=12){
  vi.useFakeTimers();vi.setSystemTime(10000);
  const top={frameId:0,documentId:'top-doc',url:'https://zeta-ai.io/',parentFrameId:-1,documentLifecycle:'active'};
  let child={frameId:2,documentId:'child-doc',url:'https://frame.pingpong.ai/',parentFrameId:0,documentLifecycle:'active'};
  let active=1,hit=true,screen='chat',probe='',end=sourceEnd,offset=0,collectedAt=9900;
  let unboundVisible=0;
  // 승인 출처의 실제 Chrome 문서 목록과 최상위 DOM 결속은 독립적으로 변한다.
  let mixedFrames=false,reverseOrder=false,extra:{frame:typeof child;visible:boolean}[]=[],armedDocs:string[]=[],armedTokens:string[]=[];
  const addFrame=(frameId:number,documentId:string,visible=false)=>{extra.push({frame:{...child,frameId,documentId},visible});};
  const frameList=()=>{const list=[child,...extra.map(e=>e.frame)];if(mixedFrames&&(reverseOrder=!reverseOrder))list.reverse();return [top,...list];};
  const boundFrames=()=>{const activeDocs=new Set([...(hit?[child.documentId]:[]),...extra.filter(e=>e.visible).map(e=>e.frame.documentId)]);
    const attachedDocs=new Set([child.documentId,...extra.map(e=>e.frame.documentId)]),attached=armedTokens.filter((_,i)=>attachedDocs.has(armedDocs[i]));
    const hits=armedTokens.filter((_,i)=>activeDocs.has(armedDocs[i]));return {hits,attached,visibleChildren:activeDocs.size,unbound:unboundVisible>0};};
  let armAction=()=>{},liveRow=true,focus=1,block=async()=>{},connected=true;
  let pickedTitle='새 제목',actualFinal=false,writerStep='manual-opener';
  let localEnabled=true,topScreen='main',notice='clear',adapter=false,rightMenu=false,hint=false;
  const session:Record<string,unknown>={'zeta.observe.1':true};
  let activated=(_v:{tabId:number;windowId:number})=>{},focusChanged=(_v:number)=>{},removed=(_v:number)=>{},committed=(_v:{frameId:number;tabId:number;url:string})=>{};
  let handler!:(m:unknown,s:chrome.runtime.MessageSender,r:(v:{ok:boolean;value?:Dashboard})=>void)=>boolean;
  let onPort=(_port:chrome.runtime.Port)=>{};
  const panelPort=()=>{let receive=(_v:unknown)=>{},closed=()=>{};const postMessage=vi.fn();
    onPort({name:'zeta-product-owner',sender:{id:'ext',url:'chrome-extension://ext/sidepanel.html'},onMessage:{addListener:(f:typeof receive)=>{receive=f;}},onDisconnect:{addListener:(f:typeof closed)=>{closed=f;}},postMessage} as unknown as chrome.runtime.Port);
    receive(1);return {postMessage,close:()=>closed()};};
  const connect=()=>{let ownerRead=(_v:unknown)=>{},panelRead=(_v:unknown)=>{},ownerClosed=()=>{},panelClosed=()=>{};
    onPort({name:'zeta-product-owner',sender:{id:'ext',url:'chrome-extension://ext/sidepanel.html'},onMessage:{addListener:(f:typeof ownerRead)=>{ownerRead=f;}},onDisconnect:{addListener:(f:typeof ownerClosed)=>{ownerClosed=f;}},postMessage:(v:unknown)=>panelRead(v)} as unknown as chrome.runtime.Port);
    return {onMessage:{addListener:(f:typeof panelRead)=>{panelRead=f;}},onDisconnect:{addListener:(f:typeof panelClosed)=>{panelClosed=f;}},postMessage:(v:unknown)=>ownerRead(v),disconnect:()=>{ownerClosed();panelClosed();}};};
  const tokens=new Map<string,string>();
  let omitIndices:number[]=[];
  let mapRow:(r:Row)=>Row=r=>r;
  function capture():FrameCapture{return {screen:'chat',rows:Array.from({length:end-start+1},(_,i)=>({index:start+i,idHash:hash(start+i+offset),textHash:hash(1000+start+i),normalized:true,
    textLength:5,slideCount:0,special:false,activeSlide:false})).map(mapRow).filter(r=>!omitIndices.includes(r.index)),rooms:[],visible:true,collectedAt,contextHash:hash(offset),warnings:[]};}
  const sent=vi.fn(async(_id:number,m:{kind:string;force?:boolean;tokens?:string[];documents?:string[];token?:string},target:{documentId?:string})=>{
    let value:unknown;
    switch(m.kind){
      case 'saved-title-probe':value={screen:target.documentId===top.documentId?'unknown':'title-dialog'};break;
      case 'hello':value={top:localEnabled};break;
      case 'diag-arm':case 'arm':probe=m.tokens![0];armedDocs=m.documents??[];armedTokens=m.tokens!;value=true;break;
      case 'diag-bound':case 'bound':value=mixedFrames&&armedDocs.length?boundFrames():{hits:hit&&!unboundVisible?[probe]:[],unbound:unboundVisible>0,visibleChildren:unboundVisible||(hit?1:0),attached:[probe]};break;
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
    runtime:{onConnect:{addListener:(f:typeof onPort)=>{onPort=f;}},id:'ext',getURL:(path:string)=> 'chrome-extension://ext/'+path,onMessage:{addListener:(f:typeof handler)=>{handler=f;}}},
    storage:{session:{get:async()=>({...session}),remove:sessionRemove,set:sessionSet},local:{setAccessLevel:vi.fn(),set:localSet}},
    sidePanel:{setPanelBehavior:vi.fn()},webNavigation:{onCommitted:{addListener:(f:typeof committed)=>{committed=f;}},getAllFrames:async()=>frameList(),getFrame:async({frameId}:{frameId:number})=>frameId===0?top:!mixedFrames||frameId===child.frameId?child:extra.find(e=>e.frame.frameId===frameId)?.frame??null}});
  await import('../src/entrypoints/background/index');
  const send=(message:unknown,sender:chrome.runtime.MessageSender)=>new Promise<{ok:boolean;value?:Dashboard}>(done=>{if(!handler(message,sender,done))done({ok:false});});
  const panel=(kind='query',enabled?:boolean)=>send({protocol:'zeta-branch-panel-1',kind,windowId:1,expectedTabId:active,enabled},{id:'ext',url:'chrome-extension://ext/sidepanel.html'});
  const sender=(scope:'chat'|'top'='chat'):chrome.runtime.MessageSender=>({id:'ext',url:scope==='chat'?child.url:top.url,frameId:scope==='chat'?child.frameId:0,
    documentId:scope==='chat'?child.documentId:top.documentId,documentLifecycle:'active',tab:{id:1,windowId:1} as chrome.tabs.Tab});
  const signal=(scope:'chat'|'top'='chat',seq=1,command=true)=>({kind:'click',scope,seq,at:Date.now(),command,token:tokens.get(scope==='chat'?child.documentId:top.documentId)!,
    tag:'button',role:'none',row:scope==='chat'?{index:10,idHash:hash(10+offset),special:false,activeSlide:false}:null} satisfies BranchSignal);
  const emit=(s:BranchSignal=signal(),from:chrome.runtime.MessageSender=sender())=>send({protocol:'zeta-branch-signal-1',signal:s},from);
  return {rememberChild:()=>{const previous=child;return ()=>{child=previous;};},address:(url:string)=>{top.url=url;},capture,connect,panelPort,session,verifiedManual:()=>{actualFinal=true;},writer:(step:string)=>{writerStep=step;},changeRoot:(url=top.url,kind='link')=>{top.documentId+='-new';top.url=url;committed({tabId:1,frameId:0,url,documentId:top.documentId,transitionType:kind,transitionQualifiers:[]} as Parameters<typeof committed>[0]);},setTitle:(s:string)=>{pickedTitle=s;},setTop:(s:string)=>{topScreen=s;},connection:(v:boolean)=>{connected=v;},unrelated:()=>{localEnabled=false;},related:()=>{localEnabled=true;},holdCapture:()=>{
    let release!:()=>void,enter!:()=>void;const entered=new Promise<void>(r=>{enter=r;});
    const gate=new Promise<void>(r=>{release=r;});block=async()=>{block=async()=>{};enter();await gate;};return {entered,release};
  },activate:(id:number)=>{active=id;activated({tabId:id,windowId:1});},focus:(id:number)=>{focus=id;focusChanged(id);},
    close:(id:number)=>removed(id),navigate:(id:number,url:string)=>committed({tabId:id,frameId:0,url}),restart:async()=>{vi.resetModules();await import('../src/entrypoints/background/index');},omit:(indices:number[])=>{omitIndices=indices;},mapRows:(f:(r:Row)=>Row)=>{mapRow=f;},move:(from:number,to:number)=>{start=from;end=to;collectedAt=Date.now();},invalidateLiveRow:()=>{liveRow=false;},panel,emit,signal,sender,send,sent,localSet,tokens,sessionSet,sessionRemove,armSwitch:()=>{armAction=()=>{child={...child,documentId:'swapped-after-arm'};};},setActive:(v:number)=>{active=v;},hide:()=>{hit=false;},show:()=>{hit=true;},
    mixedFrames:()=>{mixedFrames=true;addFrame(87,'auxiliary-87');addFrame(88,'auxiliary-88');},
    addFrame,keepCurrent:(visible=false)=>{extra.push({frame:{...child},visible});},
    dropFrame:(doc:string)=>{extra=extra.filter(e=>e.frame.documentId!==doc);},
    unbound:(count:number)=>{unboundVisible=count;},
    childCommit:(qualifiers:string[]=[])=>committed({tabId:1,frameId:child.frameId,url:child.url,documentId:child.documentId,transitionType:'auto_subframe',transitionQualifiers:qualifiers} as Parameters<typeof committed>[0]),
    replace:(from=0,to=10,frameId=child.frameId)=>{offset+=100;child={...child,frameId,documentId:offset===100?'new-child':'replacement-'+offset};start=from;end=to;collectedAt=Date.now();},setScreen:(v:string)=>{screen=v;},notice:(n:string)=>{notice=n;},verified:()=>{adapter=true;},right:(on:boolean)=>{rightMenu=on;},hint:(on:boolean)=>{hint=on;}};
}
