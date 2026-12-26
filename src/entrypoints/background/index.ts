import {appendEvent,emptyCounts,selectFrame,transition,type Dashboard,type FrameInfo,type RuntimeEvent,type Counts,type ObservationReason} from '../../application/observation';
import type {FrameCapture,Screen} from '../../domain/message/model';
import {BranchObservation,BRANCH_LEASE,branchSample,emptyBranch,parseBranchSignal,type BranchSample,type BranchScope,type BranchSignal} from '../../domain/branch/diagnostics';

import {parseReview,toReview,REVIEW_TTL,type Review} from '../../domain/branch/review';

const TOP='https://zeta-ai.io',CHILD='https://frame.pingpong.ai';
const protocol='zeta-branch-runtime-1';
type Nav={frameId:number;documentId:string;parentFrameId:number;url:string;documentLifecycle?:string};
type Seen={root:string;docs:string[];selection:string|null;screen?:Screen;events:RuntimeEvent[]; seenSession?:string; seenSeq?:number};
const history=new Map<number,Seen>();
const chains=new Map<number,Promise<unknown>>();
function exclusive<T>(id:number,fn:()=>Promise<T>):Promise<T> {
  const next=(chains.get(id)??Promise.resolve()).catch(()=>{}).then(fn);
  chains.set(id,next);const done=()=>{if(chains.get(id)===next) chains.delete(id);};
  void next.then(done,done);return next;
}
const key=(id:number)=>'zeta.observe.'+id;
const empty=(tabId:number|null,screen:Screen='not-connected',warning?:string):Dashboard=>({
  tabId,screen,frames:[],selectedFrameId:null,capture:null,observing:false,stats:emptyCounts(),events:[],warnings:warning?[warning]:[]});
function origin(url:string) {try{return new URL(url).origin;}catch{return '';}}
async function send<T>(id:number,target:{frameId:number}|{documentId:string},kind:string,extra:Record<string,unknown>={}):Promise<T|null> {
  try {
    const r=await chrome.tabs.sendMessage(id,{protocol,kind,...extra},target);
    return r?.ok?r.value as T:null;
  } catch {return null;}
}
async function stopDoc(id:number,doc:string|null,owner?:string) {if(doc) await send(id,{documentId:doc},'stop',owner?{owner}:{});}
async function activeId(windowId:number) {return (await chrome.tabs.query({active:true,windowId}))[0]?.id??null;}
type Grant={token:string;documentId:string;frameId:number;scope:BranchScope;captureSession:string;probe:string|null;seq:number};
type BranchTab={tracker:BranchObservation;grants:Map<string,Grant>;windowId:number;root:string;screen:Screen;source:BranchSample|null;
  reviewed?:number;renewed:number;lastSignalAt:number;timer:ReturnType<typeof setTimeout>|null};
const branches=new Map<number,BranchTab>();
function revokeGrant(id:number,g:Grant){void send(id,{documentId:g.documentId},'branch-disarm',{token:g.token});}
function clearBranch(id:number){
  const b=branches.get(id);if(!b)return;
  branches.delete(id);if(b.timer!==null)clearTimeout(b.timer);
  for(const g of b.grants.values())revokeGrant(id,g);b.grants.clear();b.tracker.clear();b.source=null;
}
function branchTab(id:number,windowId:number,root:string):BranchTab{
  let b=branches.get(id);
  if(b && (b.windowId!==windowId || Date.now()-b.renewed>=BRANCH_LEASE)){clearBranch(id);b=undefined;}
  if(!b){b={tracker:new BranchObservation(),grants:new Map(),windowId,root,screen:'unknown',source:null,renewed:Date.now(),lastSignalAt:0,timer:null};branches.set(id,b);}
  return b;
}
async function renewBranch(id:number,windowId:number,top:Nav,choice:FrameInfo|null,capture:FrameCapture|null,session:string,
  screen:Screen,observed:boolean,verified:boolean,probe:string|null,recheck:()=>Promise<boolean>){
  if(!observed){clearBranch(id);return {view:emptyBranch(),valid:verified};}
  const b=branchTab(id,windowId,top.documentId),now=Date.now();
  b.root=top.documentId;
  b.renewed=now;
  if(b.timer!==null)clearTimeout(b.timer);
  b.timer=setTimeout(()=>{if(branches.get(id)===b && Date.now()-b.renewed>=BRANCH_LEASE)clearBranch(id);},BRANCH_LEASE+50);
  const desired:Omit<Grant,'token'|'seq'>[]=verified?[{documentId:top.documentId,frameId:0,scope:'top',captureSession:'',probe:null}]:[];
  if(verified && choice?.screen==='chat' && choice.frameId!==0 && probe)
    desired.push({documentId:choice.documentId,frameId:choice.frameId,scope:'chat',captureSession:session,probe});
  for(const [doc,g] of b.grants) if(!desired.some(d=>d.documentId===doc && d.captureSession===g.captureSession)){
    revokeGrant(id,g);b.grants.delete(doc);
  }
  for(const d of desired){
    let g=b.grants.get(d.documentId);
    if(!g){g={...d,token:crypto.randomUUID(),seq:0};b.grants.set(d.documentId,g);}
    else g.probe=d.probe;
    // 선택 검증을 통과한 문서에만 별도 짧은 리스를 부여한다.
    const armed=await send(id,{documentId:g.documentId},'branch-arm',{token:g.token,scope:g.scope});
    if(armed!==true){b.grants.delete(d.documentId);}
  }
  // 리스 부여 과정에서도 문서가 교체될 수 있다. 마지막 확인 이후에만 전후 표본을 반영한다.
  const valid=verified && await recheck();
  if(branches.get(id)!==b)return {view:emptyBranch(),valid:false};
  if(!valid){for(const g of b.grants.values())revokeGrant(id,g);b.grants.clear();}
  const source=valid && choice && capture?branchSample(capture,{root:top.documentId,documentId:choice.documentId,frameId:choice.frameId,session},Date.now()):null;
  b.tracker.accept(valid?screen:'unknown',source,Date.now());b.source=source;b.screen=valid?screen:'unknown';
  return {view:{...b.tracker.view(Date.now()),active:b.grants.size>0},valid};
}
function currentDoc(f:{documentId?:string;url:string;documentLifecycle?:string;parentFrameId:number}|null|undefined,doc:string,expected:string,parent:number){
  return !!f && f.documentId===doc && origin(f.url)===expected && f.parentFrameId===parent && (!f.documentLifecycle || f.documentLifecycle==='active');
}
async function acceptSignal(sig:BranchSignal,sender:chrome.runtime.MessageSender):Promise<boolean>{
  const id=sender.tab?.id;
  if(id==null || !Number.isInteger(id) || !sender.documentId || !Number.isInteger(sender.frameId))return false;
  const b=branches.get(id),grant=b?.grants.get(sender.documentId);
  if(!b || !grant || grant.token!==sig.token || grant.scope!==sig.scope || grant.frameId!==sender.frameId ||
     sender.tab?.windowId!==b.windowId || (sender.documentLifecycle && sender.documentLifecycle!=='active'))return false;
  const expected=grant.scope==='top'?TOP:CHILD;
  if(!sender.url || origin(sender.url)!==expected || (sender.origin && sender.origin!==expected))return false;
  const root=b.root,probe=grant.probe;
  // 수집과 관찰 신호는 독립 메시지다. 기존 프레임/탭 검증을 다시 수행하며 시점이 바뀌면 버린다.
  return exclusive(id,async()=>{
    const valid=()=>branches.get(id)===b && b.grants.get(grant.documentId)===grant && b.root===root && grant.probe===probe &&
      Date.now()-b.renewed<BRANCH_LEASE && sig.at<=Date.now() && Date.now()-sig.at<BRANCH_LEASE &&
      sig.seq>grant.seq && sig.at>=b.lastSignalAt;
    if(!valid() || !await focused(b.windowId) || (await chrome.storage.session.get(key(id)))[key(id)]!==true || await activeId(b.windowId)!==id)return false;
    const [rootFrame,frame]=await Promise.all([chrome.webNavigation.getFrame({tabId:id,frameId:0}),
      chrome.webNavigation.getFrame({tabId:id,frameId:grant.frameId})]);
    if(!currentDoc(rootFrame,root,TOP,-1) || !currentDoc(frame,grant.documentId,expected,grant.scope==='top'?-1:0))return false;
    if(grant.scope==='chat'){
      const bound=await send<{hits:string[];unbound:boolean}>(id,{documentId:root},'bound');
      if(!probe || !bound || bound.unbound || bound.hits.length!==1 || !bound.hits.includes(probe))return false;
      if(!b.source || b.source.scope.documentId!==grant.documentId || b.source.scope.session!==grant.captureSession)return false;
    }
    // 다른 문서/상위 메뉴는 시간 근접성만으로 묶지 않는다. 같은 문서라도 클릭 시점의 현재 표본을 재검증한다.
    const basis=b.tracker.indirectBasis(sig,b.screen,b.source,Date.now());
    const liveBasisVerified=!!basis && await send(id,{documentId:grant.documentId},'branch-verify-row',{
      token:grant.token,session:grant.captureSession,contextHash:b.source?.capture.contextHash,basis})===true;
    const again=await chrome.webNavigation.getFrame({tabId:id,frameId:grant.frameId});
    const rootAgain=await chrome.webNavigation.getFrame({tabId:id,frameId:0});
    if(!currentDoc(again,grant.documentId,expected,grant.scope==='top'?-1:0) || !currentDoc(rootAgain,root,TOP,-1) ||
      await activeId(b.windowId)!==id || !await focused(b.windowId) || !valid())return false;
    grant.seq=sig.seq;b.lastSignalAt=sig.at;
    b.tracker.record(sig,b.screen,b.source,Date.now(),liveBasisVerified);return true;
  });
}

type Context={windowId:number;last:number;owner:string};
const contexts=new Map<number,Context>();
const reviewKey=(id:number)=>'zeta.review.'+id;
const reviewTimers=new Map<number,ReturnType<typeof setTimeout>>();
const intent=async(id:number)=>(await chrome.storage.session.get(key(id)))[key(id)]===true;
async function focused(windowId:number){try{return (await chrome.windows.get(windowId)).focused===true;}catch{return false;}}
async function gateReason(windowId:number,id:number):Promise<ObservationReason|null>{
  try{if(!(await chrome.windows.get(windowId)).focused)return 'window-not-focused';}catch{return 'window-unverified';}
  return await activeId(windowId)===id?null:'tab-not-active';
}
const staleDashboard=(reason:'stale-response'|'tab-not-active'='stale-response'):Dashboard=>({...empty(null,'unknown','전환 전 응답은 폐기했습니다.'),observationStatus:'paused',observationReason:reason});
async function readReview(id:number):Promise<Review|null>{
  const k=reviewKey(id),raw=(await chrome.storage.session.get(k))[k],v=parseReview(raw);
  if(raw!==undefined && !v)await chrome.storage.session.remove(k);
  if(v && !reviewTimers.has(id))armReviewExpiry(id,v);
  return v;
}
function cancelExpiry(id:number){const t=reviewTimers.get(id);if(t!==undefined)clearTimeout(t);reviewTimers.delete(id);}
function armReviewExpiry(id:number,v:Review){
  cancelExpiry(id);
  const timer=setTimeout(()=>{if(reviewTimers.get(id)!==timer)return;reviewTimers.delete(id);
    void exclusive(id,()=>readReview(id)).catch(()=>{});},Math.max(1,v.at+REVIEW_TTL-Date.now()));
  reviewTimers.set(id,timer);
}
// 세대는 비동기 응답의 선후가 뒤집혀도 되살아나지 않는다. 같은 탭·프레임 번호 재사용만으로 이어 붙이지 않는다.
function pause(id:number,expected?:Context){
  const old=contexts.get(id);
  if(expected && old!==expected)return;
  contexts.delete(id);clearBranch(id);
  const h=history.get(id);history.delete(id);if(h?.selection && old)void stopDoc(id,h.selection,old.owner);
}
function forget(id:number){
  pause(id);cancelExpiry(id);
  void exclusive(id,()=>chrome.storage.session.remove([key(id),reviewKey(id)])).catch(()=>{});
}
async function collect(id:number,windowId:number,force:boolean,manual:boolean,observed:boolean,ctx:Context,fresh:boolean):Promise<Dashboard> {
  const valid=async()=>contexts.get(id)===ctx && await activeId(windowId)===id && await focused(windowId) && contexts.get(id)===ctx;
  // 일반 탭의 프레임 목록과 주소는 조회하지 않는다.
  const hello=await send<{top:boolean}>(id,{frameId:0},'hello');
  if(!hello?.top) {
    const tab=await chrome.tabs.get(id).catch(()=>null);
    history.delete(id);clearBranch(id);
    if(tab?.url && origin(tab.url)!==TOP && await valid()){await chrome.storage.session.remove([key(id),reviewKey(id)]);cancelExpiry(id);}
    return tab?.url && origin(tab.url)===TOP ? empty(id,'unknown','제타 탭의 콘텐츠 스크립트가 응답하지 않습니다. 페이지를 새로고침하세요.') : empty(id);
  }
  const nav=await chrome.webNavigation.getAllFrames({tabId:id});
  const docs=(nav??[]).filter(f=>!f.documentLifecycle || f.documentLifecycle==='active');
  const top=docs.find(f=>f.frameId===0 && origin(f.url)===TOP);
  if(!top) {clearBranch(id);return empty(id,'unknown','최상위 문서가 전환 중입니다.');}
  const root={documentId:top.documentId};
  const children:Nav[]=docs.filter(f=>f.parentFrameId===0 && origin(f.url)===CHILD);
  const records=children.map(f=>({f,token:crypto.randomUUID()}));
  await send(id,root,'arm',{tokens:records.map(r=>r.token)});
  await Promise.all(records.map(r=>send(id,{documentId:r.f.documentId},'probe',{token:r.token})));
  const bound=await send<{hits:string[];unbound:boolean}>(id,root,'bound');
  const info=async (f:Nav,visible:boolean):Promise<FrameInfo>=>{
    const m=visible?await send<{screen:Screen;visible:boolean}>(id,{documentId:f.documentId},'meta',{force}):null;
    return {frameId:f.frameId,documentId:f.documentId,screen:m?.screen??'unknown',visible:visible && (m?.visible??true)};
  };
  const frames=await Promise.all([info(top,true),...records.map(r=>info(r.f,!!bound?.hits.includes(r.token)))]);
  const choice=!bound || bound.unbound?null:selectFrame(frames);
  if(!await valid())return empty(id,'unknown','대상 탭이나 창이 바뀌었습니다.');
  let h=history.get(id);
  if(!h || h.root!==top.documentId) {
    h={root:top.documentId,docs:children.map(f=>f.documentId),selection:null,events:[]};history.set(id,h);
  }
  const current=children.map(f=>f.documentId);
  let screen:Screen=choice?.screen??'unknown';
  if(observed) {
    appendEvent(h.events,'프레임 생성',current.filter(d=>!h.docs.includes(d)).length);
    appendEvent(h.events,'프레임 제거',h.docs.filter(d=>!current.includes(d)).length);
    transition(h.events,h.screen,screen);
  }
  h.docs=current;h.screen=screen;
  if(h.selection!==choice?.documentId) await stopDoc(id,h.selection);
  h.selection=choice?.documentId??null;
  const canObserve=observed && !!choice && !['unknown','loading','not-connected'].includes(choice.screen);
  if(!await valid())return empty(null,'unknown','활성 문서 확인을 다시 요청하세요.');
  const reply=choice?await send<{session:string;forced?:boolean;capture:FrameCapture;stats:Counts;events:RuntimeEvent[]}>(id,{documentId:choice.documentId},'capture',{observe:canObserve,force,restart:canObserve && fresh,owner:ctx.owner}):null;
  if(!await valid()) {
    await stopDoc(id,h.selection,ctx.owner);pause(id,ctx);return empty(null,'unknown','활성 탭이 바뀌었습니다. 다시 수집하세요.');
  }
  const capture=reply?.capture??null;
  // 비동기 수집 도중 화면이 바뀐 경우 이전 후보를 현재 화면으로 보고하지 않는다.
  const [latest,confirmed]=await Promise.all([chrome.webNavigation.getFrame({tabId:id,frameId:0}),send<{hits:string[];unbound:boolean}>(id,root,'bound')]);
  const sameHits=!!confirmed && !!bound && !confirmed.unbound && confirmed.hits.length===bound.hits.length && confirmed.hits.every(token=>bound.hits.includes(token));
  const finalChoice=choice?await chrome.webNavigation.getFrame({tabId:id,frameId:choice.frameId}):null;
  if(!await valid()) {
    await stopDoc(id,h.selection,ctx.owner);pause(id,ctx);return empty(null,'unknown','활성 탭이 바뀌었습니다. 다시 수집하세요.');
  }
  let verified=(!force || reply?.forced===true) && !!choice && finalChoice?.documentId===choice.documentId && capture?.visible===true && capture.screen===choice.screen && sameHits && latest?.documentId===top.documentId;
  if(!verified) {screen='unknown';
    // 같은 문서의 일시적 재수집 실패는 누적 관찰을 지우지 않는다.
    const sameScope=!!choice && finalChoice?.documentId===choice.documentId && latest?.documentId===top.documentId && sameHits;
    if(observed && !(force && sameScope && !reply)){await stopDoc(id,h.selection);h.selection=null;}}
  const renewed=await renewBranch(id,windowId,top,choice,capture,reply?.session??'',screen,observed,verified && (!observed || canObserve),records.find(r=>r.f.documentId===choice?.documentId)?.token??null,async()=>{
    if(!choice || !bound)return false;
    const [currentTop,currentChoice,hits]=await Promise.all([chrome.webNavigation.getFrame({tabId:id,frameId:0}),
      chrome.webNavigation.getFrame({tabId:id,frameId:choice.frameId}),send<{hits:string[];unbound:boolean}>(id,root,'bound')]);
    return currentDoc(currentTop,top.documentId,TOP,-1) && currentDoc(currentChoice,choice.documentId,choice.frameId===0?TOP:CHILD,choice.frameId===0?-1:0) &&
      !!hits && !hits.unbound && hits.hits.length===bound.hits.length && hits.hits.every(token=>bound.hits.includes(token)) && await valid();
  });
  if(!await valid()){await stopDoc(id,h.selection,ctx.owner);pause(id,ctx);return empty(null,'unknown','활성 탭이 바뀌었습니다. 다시 수집하세요.');}
  if(verified && !renewed.valid){verified=false;screen='unknown';await stopDoc(id,h.selection);h.selection=null;}
  const branch=renewed.view;
  if(verified && reply && observed) {
    if(h.seenSession!==reply.session) {h.seenSession=reply.session;h.seenSeq=0;}
    for(const e of reply.events) if((e.seq??0)>(h.seenSeq??0)) {
      if(!['화면 종류 변경','이어하기 목록 열림','이어하기 목록 닫힘','미리보기 진입','미리보기 종료'].includes(e.type)) appendEvent(h.events,e.type,e.count,e.at);
      h.seenSeq=e.seq;
    }
  }
  return {branch,manualCollectedAt:manual && verified ? capture!.collectedAt : null,tabId:id,screen,frames,selectedFrameId:verified && choice?choice.frameId:null,capture:verified?capture:null,observing:observed && verified,
    stats:verified && reply?reply.stats:emptyCounts(),events:[...h.events].sort((a,b)=>a.at-b.at).slice(-160),
    warnings:verified?capture?.warnings??[]:['표시된 프레임을 확정할 수 없습니다. 겹친 창을 닫거나 다시 수집하세요.']};
}
async function query(id:number,windowId:number,manual=false):Promise<Dashboard>{
  const requested=await intent(id);
  const gate=await gateReason(windowId,id);
  if(gate){
    pause(id);
    if(gate==='tab-not-active')return staleDashboard(gate);
    return {...empty(id,'unknown','이 패널의 창 또는 탭이 활성 상태가 아닙니다.'),observationIntent:requested,
      observationStatus:requested?'paused':'stopped',observationReason:gate,recentCandidate:await readReview(id)};
  }
  let ctx=contexts.get(id);
  if(!ctx || ctx.windowId!==windowId || Date.now()-ctx.last>=BRANCH_LEASE){
    pause(id);ctx={windowId,last:0,owner:crypto.randomUUID()};contexts.set(id,ctx);
  }
  const fresh=requested && !ctx.last;
  const v=await collect(id,windowId,manual||fresh,manual,requested,ctx,fresh);
  if(contexts.get(id)!==ctx || await activeId(windowId)!==id || !await focused(windowId) || contexts.get(id)!==ctx){
    pause(id,ctx);return staleDashboard();
  }
  const stillRequested=requested && await intent(id);
  const usable=!!v.capture && !['unknown','loading','not-connected'].includes(v.screen);
  if(stillRequested && !usable){
    // 일시적인 프레임 누락에는 입력 리스를 유지하지 않는다. 이어하기 목록/미리보기의 확인된 전환은 기존 판정기가 처리한다.
    const h=history.get(id);if(h?.selection){await stopDoc(id,h.selection);h.selection=null;}
    ctx.last=0;clearBranch(id);v.branch=emptyBranch();v.observing=false;
  }else ctx.last=usable?Date.now():0;
  let recent=await readReview(id);
  const b=branches.get(id),attempt=v.branch?.attempt;
  if(stillRequested && usable && contexts.get(id)===ctx && b && v.branch && attempt?.comparison?.candidate && b.reviewed!==attempt.alias){
    const value=toReview(v.branch);
    if(value){await chrome.storage.session.set({[reviewKey(id)]:value});b.reviewed=attempt.alias;recent=value;armReviewExpiry(id,value);}
  }
  if(contexts.get(id)!==ctx)return staleDashboard();
  return {...v,observationIntent:stillRequested,observationStatus:!stillRequested?'stopped':v.observing?'active':'unavailable',
    observationReason:stillRequested && !usable?'frame-unavailable':undefined,newSession:fresh && v.observing,recentCandidate:recent};
}
async function handle(m:{kind:string;windowId:number;enabled?:boolean;expectedTabId?:number;force?:boolean}) {
  const id=await activeId(m.windowId);
  if(m.kind==='toggle' && m.enabled===false && typeof m.expectedTabId==='number'){
    // 클릭 시점에 확인한 대상만 중지한다. 그 사이에 바뀐 활성 탭으로 중지를 돌리지 않는다.
    const target=m.expectedTabId;
    if(target!==id && (await chrome.tabs.get(target)).windowId!==m.windowId)throw Error();
    pause(target);
    return exclusive(target,async()=>{pause(target);cancelExpiry(target);await chrome.storage.session.remove([key(target),reviewKey(target)]);return null;});
  }
  if(id===null){if(m.kind==='query')return staleDashboard('tab-not-active');throw Error();}
  return exclusive(id,async()=>{
    if(m.kind==='query') {
      if(m.force && m.expectedTabId!=null && id!==m.expectedTabId) throw Error();
      return query(id,m.windowId,m.force===true);
    }
    if(id!==m.expectedTabId || (await activeId(m.windowId))!==id) throw Error();
    if(m.kind==='review-clear'){cancelExpiry(id);await chrome.storage.session.remove(reviewKey(id));return null;}
    if(m.kind==='branch-reset'){clearBranch(id);return null;}
    if(m.kind==='reset'){
      const h=history.get(id);
      if(h?.selection && !(await send(id,{documentId:h.selection},'clear-log'))) throw Error();
      if(h){h.events=[];h.seenSeq=0;}
      return null;
    }
    if(m.kind==='toggle') {
      if(typeof m.enabled!=='boolean') throw Error();
      if(m.enabled){
        if(!await focused(m.windowId) || !(await send<{top:boolean}>(id,{frameId:0},'hello'))?.top || await activeId(m.windowId)!==id)throw Error();
        if(!await intent(id)){pause(id);await chrome.storage.session.set({[key(id)]:true});}
        await query(id,m.windowId);
      }
      return null;
    }
    throw Error();
  });
}
chrome.runtime.onMessage.addListener((m,sender,respond)=>{
  if(sender.id===chrome.runtime.id && sender.tab && m?.protocol==='zeta-branch-signal-1'){
    const signal=Object.keys(m).length===2?parseBranchSignal(m.signal):null;
    if(!signal)return false;
    void acceptSignal(signal,sender).then(ok=>respond({ok}),()=>respond({ok:false}));return true;
  }
  if(sender.id!==chrome.runtime.id || sender.tab || !sender.url?.startsWith(chrome.runtime.getURL('')) ||
     m?.protocol!=='zeta-branch-panel-1' || !Number.isInteger(m.windowId)) return false;
  void handle(m).then(value=>respond({ok:true,value}),()=>respond({ok:false}));return true;
});
chrome.tabs.onRemoved.addListener(id=>forget(id));
chrome.tabs.onActivated.addListener(({tabId,windowId})=>{
  for(const [id,ctx] of contexts)if(ctx.windowId===windowId && id!==tabId)pause(id);
});
chrome.windows.onFocusChanged.addListener(windowId=>{
  for(const [id,ctx] of contexts)if(ctx.windowId!==windowId)pause(id);
});
chrome.webNavigation.onCommitted.addListener(({tabId,frameId,url})=>{
  if(frameId!==0)return;
  // 외부 문서는 수집하지 않고 탭별 두 키만 지운다. 브라우저가 공개한 이동 주소는 저장하지 않는다.
  if(origin(url)!==TOP)forget(tabId);else pause(tabId);
});
void chrome.storage.local.setAccessLevel({accessLevel:'TRUSTED_CONTEXTS'});
void chrome.sidePanel.setPanelBehavior({openPanelOnActionClick:true});
