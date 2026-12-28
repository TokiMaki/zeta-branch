import {capturePast} from '../../product/branchPast';
import {classifyBranchFrames} from '../../product/branchFrames';
import {roomUuid,roomFingerprint,activeRoom,verifiedRoomMarks,branchDestination,shortSourceNode} from '../../product/room';
import {searchTitles,syncProposal,skippedSync,skippedOpener} from '../../product/titleSync';
import {siteTitle} from '../../zeta/firstSave';
import {endTrace,freshTrace,mark,observedStages,type BranchTrace} from '../../domain/branch/autoTrace';
import {landingSample,type Landing} from '../../domain/branch/landing';
import {dialogCode,dialogNote} from '../../zeta/titleDialog';
import {safeMembershipPair} from '../../zeta/titleMembership';
import {overlayCode} from '../../zeta/titleOverlay';
import {safeProtection} from '../../ui/diagnostics/safeProbe';
import {safeInputNote,safePost} from '../../zeta/titleInput';
import {safeFrameNote} from '../../zeta/titleFrames';
import type {SafeSurface} from '../../zeta/nativeNavigation';
import {compareSourceHistory,evaluateSource,sameSourceRows,sourceRecord,sourceProofFor,sourceRows,type SourceTrace,type SourceProof} from '../../product/sourceJourney';
import {advance,arrivalWaiting,confirmedContinuation,journeyMatch,sameSample,docOf,rootOf,SAMPLE_GAP,GUARD_LEASE,loadingStalled,safePickerTrace,type Run,type Status} from '../../product/savedJourney';
import {atRow,sameRow,locate,type Proof} from '../../product/scenes';
import {readBook,commit,tryLearn} from '../../product/repository';
import {digest,evidence,compareMarks,sameShortMarks} from '../../product/identity';
import type {Binding} from '../../product/model';
import {appendEvent,emptyCounts,selectFrame,transition,type Dashboard,type FrameInfo,type RuntimeEvent,type Counts,type ObservationReason} from '../../application/observation';
import type {FrameCapture,Screen} from '../../domain/message/model';
import {BranchObservation,BRANCH_LEASE,BRANCH_SOURCE_AGE,shortWindow,inputFailures,branchSample,emptyBranch,parseBranchSignal,type BranchSample,type BranchScope,type BranchSignal} from '../../domain/branch/diagnostics';

import {parseReview,toReview,REVIEW_TTL,type Review} from '../../domain/branch/review';

const TOP='https://zeta-ai.io',CHILD='https://frame.pingpong.ai';
const protocol='zeta-branch-runtime-1';
type Nav={frameId:number;documentId:string;parentFrameId:number;url:string;documentLifecycle?:string};
type Seen={room?:{key:string;doc:string;marks:ReturnType<typeof evidence>};root:string;docs:string[];selection:string|null;screen?:Screen;events:RuntimeEvent[]; seenSession?:string; seenSeq?:number};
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
function knownHome(url:string){try{const u=new URL(url);return u.origin===TOP&&['/','/ko','/ko/'].includes(u.pathname);}catch{return false;}}
async function transport<T>(id:number,target:{frameId:number}|{documentId:string},kind:string,extra:Record<string,unknown>={}):Promise<T|null> {
  try {
    const r=await chrome.tabs.sendMessage(id,{protocol,kind,...extra},target);
    return r?.ok?r.value as T:null;
  } catch {return null;}
}
const send=transport;
async function stopDoc(id:number,doc:string|null,owner?:string) {if(doc) await send(id,{documentId:doc},'stop',owner?{owner}:{});}
async function activeId(windowId:number) {return (await chrome.tabs.query({active:true,windowId}))[0]?.id??null;}
type InputSource={sample:BranchSample;roomKey?:string};
type Grant={samples:InputSource[];right?:InputSource&{at:number;seq:number};token:string;documentId:string;frameId:number;scope:BranchScope;captureSession:string;probe:string|null;seq:number};
type BranchTab={verifiedDocs?:string[];sourceIdentity?:{key:string;sample:BranchSample};tracker:BranchObservation;grants:Map<string,Grant>;windowId:number;root:string;screen:Screen;source:BranchSample|null;
  popup?:PopupGate;saved?:boolean;closedInput?:{doc:string;at:number;competing:boolean;nextDoc?:string};landing:Landing;registeredSource?:'unique'|'unverified';shortSource?:true;skipAlias?:number;gap?:boolean;selection?:{context:string|null;doc:string;session:string;proof:Proof|null;index:number;at:number};product?:{binding:Binding;root:string;doc:string;alias:number};reviewed?:number;renewed:number;lastSignalAt:number;timer:ReturnType<typeof setTimeout>|null};
const traceTabs=new Map<number,BranchTrace>();
function traceFor(id:number){let t=traceTabs.get(id);if(!t){t=freshTrace(0);traceTabs.set(id,t);}return t;}
const branches=new Map<number,BranchTab>();
// 실행 리스와 별도의 비영속적 사용자 분기 의도. 실패해도 임의 신규 등록 권한이 되지 않는다.
type BranchIntent={root:string;doc:string;frame:number;oldDocs:Set<string>;window:number;at:number;sourceKey?:string;sourceNode?:string;confirmed:boolean;state:'pending'|'recovery';order?:'url-first'|'frame-first'|'together';roomChanged?:boolean;frameChanged?:boolean;recoveryRoomKey?:string;recoveryDoc?:string};
const branchIntents=new Map<number,BranchIntent>();
const recoverBranch=(id:number)=>{const p=branchIntents.get(id);if(p)p.state='recovery';};
const finishBranch=(id:number)=>{branchIntents.delete(id);};
function startIntent(id:number,b:BranchTab,s:BranchSample,at:number){
  const key=b.sourceIdentity?.sample===s?b.sourceIdentity.key:(b.grants.get(s.scope.documentId)?.samples.find(x=>x.sample===s)?.roomKey??(b.grants.get(s.scope.documentId)?.right?.sample===s?b.grants.get(s.scope.documentId)?.right?.roomKey:undefined));
  branchIntents.set(id,{root:b.root,doc:s.scope.documentId,frame:s.scope.frameId,oldDocs:new Set(b.verifiedDocs??[s.scope.documentId]),window:b.windowId,at,sourceKey:key,confirmed:false,state:'pending'});
}
function identifyIntent(id:number,b:BranchTab,book:Awaited<ReturnType<typeof readBook>>|null,s:BranchSample){
  const p=branchIntents.get(id);if(!p||p.doc!==s.scope.documentId||p.root!==s.scope.root)return;
  const found=book?activeRoom(book.plots,evidence(s.capture),p.sourceKey).id:null;
  p.sourceNode=found??undefined;b.registeredSource=found?'unique':'unverified';
  b.shortSource=book&&found&&shortWindow(s)&&shortSourceNode(book.plots,evidence(s.capture),p.sourceKey)===found?true:undefined;
}
function branchState(id:number,windowId:number){const p=branchIntents.get(id);return p&&p.window===windowId?{branchPending:p.state,branchSource:p.sourceNode}:{};}
function revokeGrant(id:number,g:Grant){void send(id,{documentId:g.documentId},'branch-disarm',{token:g.token});}
type ChildCommit={doc:string;at:number;allowed:boolean;beforeConfirmation:boolean};
type PopupGate={run:string;at:number;root:string;source:string;frame:number;owner?:string;state:'unseen'|'shown'|'confirm';shownAt?:number;commitAt?:number;commitDoc?:string;
  confirmedAt?:number;candidates:Map<number,ChildCommit>;observed?:{at:number;doc:string;frame:number;click?:number}};
// 도착 시간이 아니라 원래 직접 입력의 발생 시점과 같은 실행의 첫 문서 교체 경계를 비교한다.
function popupBoundary(g:PopupGate){return Math.min(g.observed?.at??Infinity,g.commitAt??Infinity);}
function confirmPopup(id:number,b:BranchTab,g:PopupGate,at:number){
  const boundary=popupBoundary(g),t=traceFor(id);
  if(g.state!=='shown'||g.shownAt===undefined||at<g.shownAt)return false;
  if(at>=boundary){t.confirmation='late-input';return false;}
  if(g.observed&&g.commitAt===undefined){
    if(g.observed.click!==undefined)return false;
    g.observed.click=at;t.confirmation='delivered-after';return true; // 문서의 정상 커밋 전까지는 입력 사실만 보관한다.
  }
  if(g.commitAt!==undefined&&(!g.commitDoc||g.observed&&g.observed.doc!==g.commitDoc))return false;
  g.state='confirm';g.confirmedAt=at;const p=branchIntents.get(id);if(p)p.confirmed=true;
  t.confirmation=Number.isFinite(boundary)?'delivered-after':'received';
  mark(t,'사용자 확인','사용자 새로하기 확정');notifyLanding(b.windowId,id);return true;
}
function stopPopup(id:number,b:BranchTab){
  const gate=b.popup;if(!gate)return;b.popup=undefined;
  for(const doc of [gate.root,gate.source])void send(id,{documentId:doc},'branch-popup-end',{run:gate.run});
}
function watchPopup(id:number,b:BranchTab,at:number,run:string){
  stopPopup(id,b);const s=b.tracker.originSample();if(!s||!b.tracker.holdable(Date.now()))return;
  const gate:PopupGate={run,at,candidates:new Map(),commitAt:b.closedInput?.doc===s.scope.documentId?b.closedInput.at:undefined,commitDoc:b.closedInput?.doc===s.scope.documentId?b.closedInput.nextDoc:undefined,root:b.root,source:s.scope.documentId,frame:s.scope.frameId,state:'unseen'};b.popup=gate;
  for(const doc of [gate.root,gate.source]){const g=b.grants.get(doc);if(g)void send(id,{documentId:doc},'branch-popup-watch',{run:gate.run,token:g.token,since:at});}
}
function popupEvent(m:{run?:unknown;step?:unknown;at?:unknown},sender:chrome.runtime.MessageSender){
  const id=sender.tab?.id,b=id==null?undefined:branches.get(id),g=b?.popup,doc=sender.documentId;
  if(id==null||!b||!g||!doc||!sender.tab?.active||sender.tab.windowId!==b.windowId||g.run!==m.run||
    !sender.url||sender.documentLifecycle&&sender.documentLifecycle!=='active'||typeof m.at!=='number'||!Number.isSafeInteger(m.at)||
    m.at<g.at||m.at>Date.now()||!(doc===g.root&&sender.frameId===0&&origin(sender.url)===TOP||doc===g.source&&sender.frameId===g.frame&&origin(sender.url)===CHILD))return false;
  const t=traceFor(id);
  const abort=(reason:string,failed=true)=>{if(failed)recoverBranch(id);stopPopup(id,b);b.tracker.clear();b.landing={};b.selection=undefined;b.product=undefined;b.reviewed=undefined;b.skipAlias=undefined;
    mark(t,'사용자 확인',reason,failed);t.terminal='사용자 확인: '+reason;notifyLanding(b.windowId,id);};
  if(g.owner&&g.owner!==doc){finishBranch(id);abort('다른 문서의 확인창');return false;}
  if(m.step==='competing'||m.step==='reused'){finishBranch(id);abort(m.step==='competing'?'경쟁 확인창 감지':'이전 확인창 재사용');return false;}
  // 같은 관찰기가 이미 신뢰된 클릭을 확정했다면 닫기 중의 구조 상태는 실행 취소가 아니다.
  // 독립된 팝업·다른 문서는 위에서 별도로 차단한다.
  if(m.step==='conflict'){if(g.state==='confirm'&&g.owner===doc)return true;abort('확인창 구조 검증 실패');return false;}
  if(m.step==='shown'&&g.state!=='unseen'){
    if(g.owner===doc&&g.shownAt===m.at)return true;
    abort('다른 확인창 표시 신호');return false;
  }
  if(m.step==='shown'&&g.state==='unseen'){
    if(g.commitAt!==undefined&&m.at>g.commitAt){abort('문서 전환 뒤 확인창 표시');return false;}
    g.state='shown';g.shownAt=m.at;g.owner=doc;mark(t,'새로하기 확인창','확인창 감지');notifyLanding(b.windowId,id);return true;}
  if(g.owner!==doc||g.state!=='shown')return false;
  if(m.step==='cancel'||m.step==='closed'){finishBranch(id);abort(m.step==='cancel'?'사용자 취소':'확인 없이 닫힘',false);return true;}
  if(m.step==='confirm')return confirmPopup(id,b,g,m.at);
  return false;
}
function clearBranch(id:number){
  const b=branches.get(id);if(!b)return;
  stopPopup(id,b);branches.delete(id);if(b.timer!==null)clearTimeout(b.timer);
  for(const g of b.grants.values())revokeGrant(id,g);b.grants.clear();b.tracker.clear();b.source=null;
}
// 짧은 입력 권한만 회수한다. 검증한 명령과 출발점은 탭/상위 문서의 작업이다.
function disarmBranch(id:number){
  const b=branches.get(id);if(!b)return;
  if(!b.tracker.holdable(Date.now())){recoverBranch(id);clearBranch(id);return;}
  if(b.timer!==null)clearTimeout(b.timer);b.timer=null;
  for(const g of b.grants.values())revokeGrant(id,g);b.grants.clear();b.source=null;b.selection=undefined;b.tracker.disarm();
}
function branchTab(id:number,windowId:number,root:string):BranchTab{
  let b=branches.get(id);
  if(b && (b.windowId!==windowId || b.root!==root)){if(b.tracker.holdable(Date.now()))endTrace(traceFor(id),'대화 전환','상위 문서 이동');recoverBranch(id);clearBranch(id);b=undefined;}
  if(!b){b={landing:{},tracker:new BranchObservation(),grants:new Map(),windowId,root,screen:'unknown',source:null,renewed:Date.now(),lastSignalAt:0,timer:null};branches.set(id,b);}
  return b;
}
function extendInputLease(id:number,b:BranchTab){
  b.renewed=Date.now();
  if(b.timer!==null)clearTimeout(b.timer);
  b.timer=setTimeout(()=>{if(branches.get(id)===b&&Date.now()-b.renewed>=BRANCH_LEASE)disarmBranch(id);},BRANCH_LEASE+50);
}
async function renewBranch(id:number,windowId:number,top:Nav,choice:FrameInfo|null,capture:FrameCapture|null,session:string,
  screen:Screen,observed:boolean,verified:boolean,forced:boolean,probe:string|null,recheck:()=>Promise<boolean>){
  if(!observed){clearBranch(id);return {view:emptyBranch(),valid:verified};}
  const b=branchTab(id,windowId,top.documentId),now=Date.now();
  b.root=top.documentId;
  extendInputLease(id,b);
  const desired:Omit<Grant,'token'|'seq'|'samples'|'right'>[]=verified?[{documentId:top.documentId,frameId:0,scope:'top',captureSession:'',probe:null}]:[];
  if(verified && choice?.screen==='chat' && choice.frameId!==0 && probe)
    desired.push({documentId:choice.documentId,frameId:choice.frameId,scope:'chat',captureSession:session,probe});
  for(const [doc,g] of b.grants) if(!desired.some(d=>d.documentId===doc && d.captureSession===g.captureSession)){
    revokeGrant(id,g);b.grants.delete(doc);
  }
  for(const d of desired){
    let g=b.grants.get(d.documentId);
    if(!g){g={...d,token:crypto.randomUUID(),seq:0,samples:[]};b.grants.set(d.documentId,g);}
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
  let waiting=false;
  const before=b.tracker.originSample();
  if(b.popup?.state==='confirm'&&b.registeredSource==='unique')b.tracker.confirm(b.popup.at,b.shortSource===true);
  // 주소 선행 자체는 승인이 아니다. 새 문서에 결속된 현재 주소와 고유 채팅을 확인하고 저장 시 다시 검증한다.
  const intent=branchIntents.get(id),attempt=b.tracker.view(now).attempt;
  const anchor=attempt?.effectiveAnchorIndex,sourceAnchor=before?.capture.rows.find(r=>r.index===anchor),destAnchor=source?.capture.rows.find(r=>r.index===anchor);
  const firstWindow=!b.landing.confirmedWindow&&!b.landing.draft;
  // 본문이 빠진 정상 행은 식별 근거로 세지 않는다. 부분 일치를 평가할 때도
  // 인덱스 이동 경로와 같은 실제 방 변경·고유 활성 목적지 검증을 먼저 거친다.
  const partialWindow=(s:BranchSample|null)=>s?.capture.rows.some(r=>!r.special&&(!r.textHash||r.textLength===0))===true;
  const needKey=!!b.tracker.alignmentRetry()||sourceAnchor&&sourceAnchor.textHash!==destAnchor?.textHash||partialWindow(before)||partialWindow(source);
  let alignmentKey:string|undefined;
  if(needKey&&!b.saved&&source&&before&&valid&&attempt?.userConfirmed&&!attempt.shortConfirmed&&intent?.confirmed&&intent.state==='pending'&&intent.sourceKey&&intent.root===top.documentId&&intent.doc===before.scope.documentId&&source.scope.documentId!==intent.doc&&roomUuid(top.url)){
    const key=await roomFingerprint(top.url);
    if(key&&key!==intent.sourceKey){const [shown,clear,currentTop]=await Promise.all([send<string>(id,{documentId:top.documentId},'room-active-key'),send<boolean>(id,{documentId:source.scope.documentId},'room-chat-clear'),chrome.webNavigation.getFrame({tabId:id,frameId:0})]);
      if(shown===key&&clear===true&&currentTop?.url===top.url&&currentTop.documentId===top.documentId&&await recheck()&&branches.get(id)===b)alignmentKey=key;}
  }
  if(b.popup?.state==='shown'||b.popup?.state==='confirm'&&b.registeredSource===undefined){waiting=true;}else if(!b.saved&&valid&&source&&before&&b.tracker.holdable(now)){
    // 저장 확인 이후 같은 방의 가상 목록 이동은 새 입력 표본이다. 이전 분기의 도착 대기로 되돌리지 않는다.
    const first=b.tracker.alignmentRetry()?.sample;
    // 최초 전체 불일치 표본과 합치지 않는다. 같은 도착의 독립 강제수집만 새 표본 자체로 비교한다.
    const separate=!!first&&!!alignmentKey&&forced&&source.capture.collectedAt>first.capture.collectedAt&&source.scope.documentId===first.scope.documentId&&source.scope.frameId===first.scope.frameId&&source.scope.session===first.scope.session&&source.capture.contextHash===first.capture.contextHash;
    const landing=separate?{...b.landing,confirmedWindow:undefined}:b.landing;
    const decision=landingSample(landing,before,source,b.tracker.view(now).attempt?.effectiveAnchorIndex??null,b.tracker.view(now).attempt?.userConfirmed===true);
    if(separate&&decision==='compare')b.landing=landing;
    if(decision==='wait')waiting=true;
    else if(decision==='compare'&&source.scope.documentId!==before.scope.documentId){stopPopup(id,b);}
    else if(decision!=='compare'){stopPopup(id,b);
      endTrace(traceFor(id),'대화 전환',decision);recoverBranch(id);b.tracker.clear();b.reviewed=undefined;b.skipAlias=undefined;b.product=undefined;b.landing={};
    }
  }
  if(valid&&(screen==='saved-rooms'||screen==='preview')&&b.tracker.view(now).attempt?.comparison?.candidate){
    endTrace(traceFor(id),'대화 전환','목록 또는 미리보기 경유');finishBranch(id);b.tracker.clear();b.product=undefined;b.reviewed=undefined;b.skipAlias=undefined;b.landing={};
  }
  b.tracker.accept(waiting||!valid?'unknown':screen,waiting?null:source,Date.now(),alignmentKey,forced,firstWindow);
  if(b.tracker.terminal())recoverBranch(id);
  if(b.tracker.view(Date.now()).attempt?.blockedByNavigation)finishBranch(id);
  b.sourceIdentity=undefined;b.source=waiting?null:source;b.screen=valid&&!waiting?screen:'unknown';
  if(b.source){
    const g=b.grants.get(b.source.scope.documentId);
    if(g&&g.captureSession===b.source.scope.session){
      // 같은 리스·문서·세션에서 실제 재검증한 출발 표본만 짧게 보관한다.
      // 재수집 완료보다 먼저 발생한 신뢰 입력은 당시 유효했던 표본을 사용한다.
      g.samples=[...g.samples.filter(x=>now-x.sample.verifiedAt<=BRANCH_SOURCE_AGE),{sample:b.source}].slice(-8);
    }
  }
  return {view:{...b.tracker.view(Date.now()),active:b.grants.size>0},valid,waiting};
}
function currentDoc(f:{documentId?:string;url:string;documentLifecycle?:string;parentFrameId:number}|null|undefined,doc:string,expected:string,parent:number){
  return !!f && f.documentId===doc && origin(f.url)===expected && f.parentFrameId===parent && (!f.documentLifecycle || f.documentLifecycle==='active');
}
// 수집 당시의 유일한 활성 채팅에 준 리스와 브라우저 발신 문서에만 적용한다.
// 명령 입력과 증거 봉인은 동기적이다. 이후 독립 목적지 수집/부모 검증 없이 쓰는 경로는 없다.
function inputFailure(sender:chrome.runtime.MessageSender,token:unknown,seq:unknown,reason:string,right?:BranchSignal|null){
  const id=sender.tab?.id,doc=sender.documentId,b=id==null?undefined:branches.get(id),g=doc?b?.grants.get(doc):undefined;
  if(id==null||!b||!g||g.scope!=='chat'||g.token!==token||g.frameId!==sender.frameId||b.windowId!==sender.tab?.windowId||
    !sender.url||origin(sender.url)!==CHILD||sender.documentLifecycle&&sender.documentLifecycle!=='active'||typeof seq!=='number'||!Number.isSafeInteger(seq)||seq<=g.seq)return;
  if(reason!=='background 수신 거부'){g.seq=seq;g.right=undefined;b.tracker.disarm();b.selection=undefined;}
  if(reason==='background 수신 거부'&&right?.kind==='contextmenu'&&right.token===g.token&&right.row&&right.seq+1===seq){
    const sample=g.right?.seq===right.seq&&g.right.at===right.at?g.right.sample:sourceAtInput(b,g,right.at);
    if(!sample)reason='입력 시점에 검증된 출발 관찰창 없음';
    else if(!sample.capture.rows.some(r=>r.index===right.row!.index))reason='우클릭 기준 행이 출발 관찰창 밖';
  }
  const t=traceFor(id);mark(t,'새로하기 명령',reason,reason!=='메뉴 닫기 입력');
}
function sourceAtInput(b:BranchTab,g:Grant,at:number){
  const current=b.source;
  if(!current||current.scope.documentId!==g.documentId||current.scope.session!==g.captureSession||current.scope.root!==b.root)return null;
  // 입력 이후 새로 수집한 표본으로 과거 입력을 추측하지 않는다. 마지막으로 검증된 입력 이전 표본만 고른다.
  return g.samples.filter(x=>x.sample.verifiedAt<=at&&x.sample.capture.collectedAt<=at&&at-x.sample.verifiedAt<=BRANCH_SOURCE_AGE).at(-1)?.sample??null;
}
function acceptPair(m:Record<string,unknown>,sender:chrome.runtime.MessageSender){
  const right=parseBranchSignal(m.right),command=parseBranchSignal(m.command),id=sender.tab?.id,doc=sender.documentId;
  if(Object.keys(m).length!==6||id==null||!doc||!sender.tab?.active||!sender.url||origin(sender.url)!==CHILD||
    sender.origin&&sender.origin!==CHILD||sender.documentLifecycle&&sender.documentLifecycle!=='active'||!right||!command||
    !digest(m.contextHash)||!digest(m.textHash)||typeof m.session!=='string'||right.scope!=='chat'||command.scope!=='chat'||
    right.kind!=='contextmenu'||!right.row||right.row.special||command.kind!=='click'||!command.command||
    right.seq+1!==command.seq||right.token!==command.token||right.at>command.at)return false;
  const b=branches.get(id),ctx=contexts.get(id),g=b?.grants.get(doc),s=b&&g?(g.right?.at===right.at&&g.right.seq===right.seq?g.right.sample:sourceAtInput(b,g,right.at)):null,now=Date.now();
  if(!b||!ctx||!g||!s||!b.source||b.source.scope.documentId!==g.documentId||b.source.scope.session!==g.captureSession||b.screen!=='chat'||ctx.windowId!==sender.tab.windowId||b.windowId!==ctx.windowId||
    g.scope!=='chat'||g.documentId!==doc||g.frameId!==sender.frameId||g.token!==command.token||g.seq>right.seq||
    g.captureSession!==m.session||s.scope.session!==m.session||s.scope.root!==b.root||s.scope.documentId!==doc||
    s.scope.frameId!==sender.frameId||!g.probe||b.closedInput?.doc===doc&&(b.closedInput.competing||command.at>b.closedInput.at)||s.capture.contextHash!==m.contextHash||
    s.capture.collectedAt>right.at||command.at>now||now-command.at>=BRANCH_LEASE||now-b.renewed>=BRANCH_LEASE||b.lastSignalAt>right.at)return false;
  const row=s.capture.rows.find(r=>r.index===right.row!.index);
  if(!row||row.special||row.idHash!==right.row.idHash||row.textHash!==m.textHash||row.activeSlide!==right.row.activeSlide||
    !row.idHash&&(!row.activeSlide||row.index!==s.range?.[1]||s.capture.rows.filter(r=>r.normalized&&r.idHash&&r.index<row.index).length<3)||
    command.row&&(command.row.special||command.row.index!==row.index||command.row.idHash!==row.idHash||command.row.activeSlide!==row.activeSlide))return false;
  // 명령 이전에 재검증한 최신 행에 반증이 있다면 보관한 이전 표본만으로 진행하지 않는다.
  const latest=sourceAtInput(b,g,command.at);
  if(latest&&(latest.capture.contextHash!==s.capture.contextHash||!latest.capture.rows.some(r=>r.index===row.index&&!r.special&&r.idHash===row.idHash&&r.textHash===row.textHash&&r.activeSlide===row.activeSlide)))return false;
  const tracker=b.tracker,recent=tracker.view(now).recentRightClick;
  const alreadyObserved=g.seq===right.seq&&recent?.at===right.at&&recent.rowIndex===row.index;
  g.seq=command.seq;b.lastSignalAt=command.at;
  if(!alreadyObserved)tracker.record(right,'chat',s,now,true);
  tracker.record(command,'chat',s,now,true);
  if(!tracker.holdable(now)||tracker.originSample()!==s)return false;
  const old=traceFor(id),t=freshTrace(old.serial+1);t.lastFailure=old.lastFailure;traceTabs.set(id,t);
  b.skipAlias=undefined;b.product=undefined;b.selection=undefined;b.gap=false;b.landing={};b.saved=false;b.registeredSource=undefined;b.shortSource=undefined;
  t.commandObserved=true;t.inputSource=s===b.source?'current':'prior-verified';mark(t,'우클릭','일반 행 확인');mark(t,'새로하기 명령','채팅 명령 감지');mark(t,'출발 이야기','출발 표본·분기 위치 확보');
  startIntent(id,b,s,command.at);g.right=undefined;watchPopup(id,b,command.at,command.token+':'+command.seq);
  void readBook().then(book=>{if(branches.get(id)===b&&tracker.originSample()===s&&traceFor(id)===t){
    identifyIntent(id,b,book,s);
    mark(t,'출발 이야기',b.registeredSource==='unique'?'등록 이야기 한 개 확인':'등록 이야기 식별 불충분',b.registeredSource!=='unique');
  }}).catch(()=>{});return true;
}
async function acceptSignal(sig:BranchSignal,sender:chrome.runtime.MessageSender):Promise<boolean>{
  const id=sender.tab?.id;
  if(id==null || !Number.isInteger(id) || !sender.documentId || !Number.isInteger(sender.frameId))return false;
  const b=branches.get(id),grant=b?.grants.get(sender.documentId);
  if(!b || !grant || grant.token!==sig.token || grant.scope!==sig.scope || grant.frameId!==sender.frameId ||
     sender.tab?.windowId!==b.windowId || (sender.documentLifecycle && sender.documentLifecycle!=='active'))return false;
  const expected=grant.scope==='top'?TOP:CHILD;
  if(!sender.url || origin(sender.url)!==expected || (sender.origin && sender.origin!==expected))return false;
  const root=b.root;
  // 수집과 관찰 신호는 독립 메시지다. 기존 프레임/탭 검증을 다시 수행하며 시점이 바뀌면 버린다.
  return exclusive(id,async()=>{
    const probe=grant.probe;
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
    const source=grant.scope==='chat'?(sourceAtInput(b,grant,sig.at)??(sig.kind==='click'&&grant.right?.seq===sig.seq-1?grant.right.sample:null)):b.source;
    const basis=b.tracker.indirectBasis(sig,b.screen,source,Date.now());
    const liveBasisVerified=!!basis && await send(id,{documentId:grant.documentId},'branch-verify-row',{
      token:grant.token,session:grant.captureSession,contextHash:source?.capture.contextHash,basis})===true;
    const again=await chrome.webNavigation.getFrame({tabId:id,frameId:grant.frameId});
    const rootAgain=await chrome.webNavigation.getFrame({tabId:id,frameId:0});
    if(!currentDoc(again,grant.documentId,expected,grant.scope==='top'?-1:0) || !currentDoc(rootAgain,root,TOP,-1) ||
      await activeId(b.windowId)!==id || !await focused(b.windowId) || !valid())return false;
    grant.seq=sig.seq;b.lastSignalAt=sig.at;
    if(sig.kind==='contextmenu'&&sig.scope==='chat'){
      const row=sig.row&&atRow(source?.capture,sig.row.index);
      b.selection=source&&sig.row?{context:source.capture.contextHash,doc:grant.documentId,session:grant.captureSession,index:sig.row.index,proof:row&&sig.row.idHash===row.idHash?row:null,at:sig.at}:undefined;
    }
    b.tracker.record(sig,b.screen,source,Date.now(),liveBasisVerified);
    if(sig.kind==='contextmenu'){
      finishBranch(id);b.skipAlias=b.tracker.view(Date.now()).attempt?.alias;b.product=undefined;
      const old=traceFor(id),t=freshTrace(old.serial+1);t.lastFailure=old.lastFailure;traceTabs.set(id,t);
      const paired=!!b.tracker.view(Date.now()).recentRightClick;t.inputSource=source?(source===b.source?'current':'prior-verified'):'unavailable';
      const saved=grant.samples.find(x=>x.sample===source);
      grant.right=paired&&saved?{...saved,at:sig.at,seq:sig.seq}:undefined;
      mark(t,'우클릭',paired?'일반 행 확인':'행 식별 또는 신선도 부족',!paired);
    }
    if(sig.kind==='click'&&sig.command){
      const t=traceFor(id);t.commandObserved=true;mark(t,'새로하기 명령',sig.scope==='chat'?'채팅 명령 감지':'채팅 밖 명령',sig.scope!=='chat');
      b.product=undefined;b.gap=false;b.landing={};b.saved=false;
      const basis=b.tracker.originCapture();b.registeredSource=undefined;b.shortSource=undefined;
      if(b.tracker.holdable(Date.now())&&basis){
        mark(t,'출발 이야기','출발 표본·분기 위치 확보');const sample=b.tracker.originSample()!;startIntent(id,b,sample,sig.at);watchPopup(id,b,sig.at,sig.token+':'+sig.seq);
        const book=await readBook().catch(()=>null);
        // 승인 입력의 seq는 이미 소비했다. 새 입력 유효성 대신 같은 작업의 불변 출발 표본을 확인한다.
        if(branches.get(id)===b&&b.tracker.originCapture()===basis&&traceFor(id)===t){
          identifyIntent(id,b,book,b.tracker.originSample()!);
          grant.right=undefined;
          mark(t,'출발 이야기',b.registeredSource==='unique'?'등록 이야기 한 개 확인':'등록 이야기 식별 불충분',b.registeredSource!=='unique');
        }
      }else mark(t,'출발 이야기','검증된 명령 또는 출발 근거 없음',true);
    }return true;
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
function pause(id:number,expected?:Context,terminal=false){
  const old=contexts.get(id);
  if(expected && old!==expected)return;
  contexts.delete(id);if(terminal)clearBranch(id);else disarmBranch(id);
  const h=history.get(id);history.delete(id);if(h?.selection && old)void stopDoc(id,h.selection,old.owner);
}
function forget(id:number,closed=true){
  finishBranch(id);pause(id,undefined,true);traceTabs.delete(id);cancelExpiry(id);
  void exclusive(id,async()=>{const stopped=(await chrome.storage.session.get(key(id)))[key(id)]===false;await chrome.storage.session.remove([...(closed||!stopped?[key(id)]:[]),reviewKey(id),'zeta.slot.'+id]);}).catch(()=>{});
}
async function collect(id:number,windowId:number,force:boolean,manual:boolean,observed:boolean,ctx:Context,fresh:boolean):Promise<Dashboard> {
  const valid=async()=>contexts.get(id)===ctx && await activeId(windowId)===id && await focused(windowId) && contexts.get(id)===ctx;
  const send=async <T>(tab:number,to:{documentId:string}|{frameId:number},kind:string,extra:Record<string,unknown>={}):Promise<T|null>=>{
    if(!await valid())return null;
    return transport<T>(tab,to,kind,extra);
  };
  // 일반 탭의 프레임 목록과 주소는 조회하지 않는다.
  const hello=await send<{top:boolean}>(id,{frameId:0},'hello');
  if(!hello?.top) {
    const tab=await chrome.tabs.get(id).catch(()=>null);
    if(!await valid())return staleDashboard();
    if(tab?.url && origin(tab.url)===TOP && branchIntents.has(id))return {...empty(id,'loading'),loadingGap:true};
    history.delete(id);clearBranch(id);
    if(tab?.url && origin(tab.url)!==TOP && await valid()){finishBranch(id);const off=(await chrome.storage.session.get(key(id)))[key(id)]===false;await chrome.storage.session.remove([...(off?[]:[key(id)]),reviewKey(id)]);cancelExpiry(id);}
    return tab?.url && origin(tab.url)===TOP ? empty(id,'unknown','제타 탭의 콘텐츠 스크립트가 응답하지 않습니다. 페이지를 새로고침하세요.') : empty(id);
  }
  const nav=await chrome.webNavigation.getAllFrames({tabId:id});
  const docs=(nav??[]).filter(f=>!f.documentLifecycle || f.documentLifecycle==='active');
  const top=docs.find(f=>f.frameId===0 && origin(f.url)===TOP);
  if(!top) return {...empty(id,'loading'),loadingGap:branches.get(id)?.tracker.holdable(Date.now())};
  if(!await valid())return staleDashboard();
  const root={documentId:top.documentId};
  if(branchIntents.get(id)?.sourceKey&&knownHome(top.url)){finishBranch(id);clearBranch(id);}
  const children:Nav[]=docs.filter(f=>f.parentFrameId===0 && origin(f.url)===CHILD),listedAt=Date.now();
  const records=children.map(f=>({f,token:crypto.randomUUID()}));
  await send(id,root,'arm',{tokens:records.map(r=>r.token),documents:records.map(r=>r.f.documentId)});
  await Promise.all(records.map(r=>send(id,{documentId:r.f.documentId},'probe',{token:r.token})));
  type BindingProbe={hits:string[];unbound:boolean;visibleChildren?:number;attached?:string[]};
  const bound=await send<BindingProbe>(id,root,'bound');
  if(!await valid())return staleDashboard();
  const waiting=branches.get(id),gate=waiting?.popup,intentAtProbe=branchIntents.get(id);
  const originFrame=intentAtProbe?.state==='pending'&&intentAtProbe.root===top.documentId?{frameId:intentAtProbe.frame,documentId:intentAtProbe.doc}:undefined;
  const policy=(binding:BindingProbe|null)=>originFrame?classifyBranchFrames(records,binding,originFrame):undefined;
  const role=policy(bound),unsafe=(r:typeof role)=>!!r&&(r.competing||r.reason==='unbound-visible'&&r.visibleCount>1);
  if(role&&originFrame){
    const oldSlot=records.find(r=>r.f.frameId===originFrame.frameId);
    traceFor(id).frameState={total:role.total,visible:role.visibleCount,sourceConnected:!!oldSlot&&!!bound?.attached?.includes(oldSlot.token),
      sourceDocument:!!role.sourceRecord,destinations:role.destinationCount,hidden:role.hiddenAux,
      competing:role.competing?role.destinationCount:0,reason:role.reason};
  }
  if(observed&&waiting&&gate&&gate.state!=='unseen'&&role&&gate.root===top.documentId&&waiting.windowId===windowId){
    // 같은 슬롯의 문서 교체는 가려진 상태에서도 식별한다. 다른 슬롯은 실제로 결속된 유일 목적지만 채택한다.
    const sameSlot=records.find(r=>r.f.frameId===gate.frame&&r.f.documentId!==gate.source);
    // 원본과 신규 하나가 함께 보여도 독립된 신규 문서 관측은 입력 선후 경계가 된다. 수집 대상의 단독 결속은 별도로 기다린다.
    const overlapping=role.complete&&role.reason==='source-and-destination'&&role.destinationCount===1?
      records.find(r=>r!==role.sourceRecord&&bound?.hits.includes(r.token)):undefined;
    const candidate=sameSlot??role.activeDestination??overlapping,other=candidate?.f;
    if(other&&!gate.observed&&!intentAtProbe?.oldDocs.has(other.documentId))gate.observed={at:listedAt,doc:other.documentId,frame:other.frameId};
    const seen=gate.observed,commit=seen&&gate.candidates.get(seen.frame);
    if(commit&&seen&&commit.doc===seen.doc&&gate.commitAt===undefined){gate.commitAt=commit.at;if(commit.allowed)gate.commitDoc=commit.doc;}
    // 다른 슬롯의 선행 커밋이 뒤늦게 실제 목적지와 결속된 경우에도, 커밋 후 새로 누른 입력에는 권한이 없다.
    const belated=!!(commit&&seen&&commit.doc===seen.doc&&commit.beforeConfirmation&&gate.confirmedAt!==undefined&&gate.confirmedAt>=commit.at);
    if(belated)traceFor(id).confirmation='late-input';
    const failure=belated?'확정 전 대상 변경':unsafe(role)?(role.competing?'실제 가시 목적지 경쟁':'활성 프레임 바인딩 불명확'):
      gate.commitAt!==undefined&&!gate.commitDoc?'확정 대기 중 허용되지 않은 이동':
      seen&&(gate.commitDoc&&seen.doc!==gate.commitDoc||other&&seen.doc!==other.documentId||role.activeDestination&&seen.doc!==role.activeDestination.f.documentId)?'확정 대기 중 목적지 재교체':
      role.activeDestination&&intentAtProbe?.oldDocs.has(role.activeDestination.f.documentId)?'기존 다른 채팅 활성':null;
    if(failure){endTrace(traceFor(id),'사용자 확인',failure);recoverBranch(id);clearBranch(id);return {...empty(id,'unknown')};}
    if(gate.state==='shown'&&seen?.click!==undefined&&gate.commitAt!==undefined)confirmPopup(id,waiting,gate,seen.click);
    if(gate.state==='shown'){
      return {...empty(id,'unknown'),menuPending:true,branch:waiting.tracker.view(Date.now()),
        frames:[top,...children].map(f=>({frameId:f.frameId,documentId:f.documentId,screen:'unknown',visible:false}))};
    }
    if(gate.state==='confirm'&&seen&&traceFor(id).confirmation==='received')traceFor(id).confirmation='before-change';
  }
  const info=async (f:Nav,visible:boolean,freshMeta=force):Promise<FrameInfo>=>{
    const m=visible?await send<{screen:Screen;visible:boolean}>(id,{documentId:f.documentId},'meta',{force:freshMeta}):null;
    return {frameId:f.frameId,documentId:f.documentId,screen:m?.screen??'unknown',visible:visible && (m?.visible??true)};
  };
  const sampleFrames=(freshMeta=force)=>Promise.all([info(top,true,freshMeta),...records.map(r=>info(r.f,!!bound?.hits.includes(r.token),freshMeta))]);
  let frames=await sampleFrames(),choice=!bound||bound.unbound?null:selectFrame(frames);
  const navigation=(screen:Screen|undefined)=>screen==='saved-rooms'||screen==='preview';
  // 사용자 확정 뒤 이전 문서의 늦은 화면 분류 하나로 분기를 폐기하지 않는다.
  // 같은 현재 문서들의 독립 강제 재분류/수집을 하고 실제로 계속 표시되는 목록·미리보기만 기존 차단기로 전달한다.
  const intentForNav=branchIntents.get(id),navPrior=branches.get(id);
  const navHint=navigation(choice?.screen)?choice:!choice?frames.find(f=>f.visible&&navigation(f.screen)):null;
  const navSuspect=!!(intentForNav?.confirmed&&intentForNav.state==='pending'&&navPrior?.tracker.holdable(Date.now())&&navHint);
  if(navSuspect&&navPrior){
    const t=traceFor(id),doc=navHint?.documentId,ready=navPrior.landing.ready;
    t.navigation={when:navPrior.tracker.view(Date.now()).attempt?.comparison?.candidate?'after':'before',
      document:navHint?.frameId===0?'top':doc===intentForNav.doc?'source':doc===ready?.doc?'destination':'unverified',result:'unverified'};
    frames=await sampleFrames(true);choice=!bound||bound.unbound?null:selectFrame(frames);force=true;
    if(!navigation(choice?.screen))t.navigation.result='reclassified';
  }
  if(!await valid())return empty(id,'unknown','대상 탭이나 창이 바뀌었습니다.');
  // 입력과 수집 권한은 다르다. 이미 검증한 한 채팅 iframe에서 실제 메뉴와 우클릭 행을
  // 다시 확인할 수 있으면 기존 짧은 입력 리스만 연장한다. 화면/외부 조작용 표본은 반환하지 않는다.
  const prior=branches.get(id),source=prior?.source,inputRole=source?classifyBranchFrames(records,bound,source.scope):undefined,record=inputRole?.sourceRecord;
  const grant=source?prior?.grants.get(source.scope.documentId):undefined;
  if(observed&&prior&&source&&record&&grant&&prior.root===top.documentId&&prior.windowId===windowId&&prior.screen==='chat'&&
    record.f.documentId===source.scope.documentId&&record.f.frameId===source.scope.frameId&&grant.scope==='chat'&&grant.captureSession===source.scope.session&&
    inputRole?.sourceInputEligible&&
    frames.some(f=>f.frameId===0&&f.visible&&f.screen==='main')&&(!choice||choice.frameId===0||choice.documentId===record.f.documentId&&['chat','unknown','loading'].includes(choice.screen))){
    const held=await send<{at:number;seq:number;index:number}>(id,{documentId:grant.documentId},'branch-menu-hold',{token:grant.token});
    const [rootNow,childNow,bindingNow]=await Promise.all([chrome.webNavigation.getFrame({tabId:id,frameId:0}),chrome.webNavigation.getFrame({tabId:id,frameId:record.f.frameId}),
      send<typeof bound>(id,root,'bound')]);
    if(held&&Number.isSafeInteger(held.seq)&&held.seq>=grant.seq&&Number.isSafeInteger(held.at)&&held.at>=source.capture.collectedAt&&held.at>=prior.lastSignalAt&&held.at<=Date.now()&&
      source.capture.rows.some(r=>r.index===held.index&&!r.special)&&branches.get(id)===prior&&prior.source===source&&prior.grants.get(grant.documentId)===grant&&
      currentDoc(rootNow,prior.root,TOP,-1)&&currentDoc(childNow,grant.documentId,CHILD,0)&&
      classifyBranchFrames(records,bindingNow,source.scope).sourceInputEligible&&await valid()){
      extendInputLease(id,prior);grant.probe=record.token;
      return {...empty(id,'unknown'),frames,branch:prior.tracker.view(Date.now()),menuPending:true};
    }
  }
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
  const [latest,confirmed]=await Promise.all([chrome.webNavigation.getFrame({tabId:id,frameId:0}),send<typeof bound>(id,root,'bound')]);
  const sameHits=!!confirmed && !!bound && !confirmed.unbound && confirmed.hits.length===bound.hits.length && confirmed.hits.every(token=>bound.hits.includes(token));
  // 배경 iframe의 존재와 화면 가시성은 다르다. 가림 증거는 같은 probe의 결속이 두 번 유지된 경우만 사용한다.
  if(bound&&!bound.unbound&&confirmed&&!confirmed.unbound&&bound.hits.length===0&&confirmed.hits.length===0&&
    bound.visibleChildren===0&&confirmed.visibleChildren===0){
    for(const r of records){const f=frames.find(x=>x.documentId===r.f.documentId);
      if(f&&bound.attached?.includes(r.token)&&confirmed.attached?.includes(r.token))f.covered=true;}
  }
  const finalChoice=choice?await chrome.webNavigation.getFrame({tabId:id,frameId:choice.frameId}):null;
  if(!await valid()) {
    await stopDoc(id,h.selection,ctx.owner);pause(id,ctx);return empty(null,'unknown','활성 탭이 바뀌었습니다. 다시 수집하세요.');
  }
  // 활동 중인 분기에서는 두 번 모두 같은 유일 가시 문서여야 한다. 메타 응답 하나가 빠져도 경쟁자를 숨기지 않는다.
  const roleAllows=(binding:BindingProbe|null)=>{
    if(!choice)return false;
    const found=policy(binding);
    // 일반 표시/저장 이동/제목 경로는 기존 검증을 유지한다. 이 정책은 자동 분기 시도의 결속만 추가 검증한다.
    if(!found)return true;
    if(choice.frameId===0)return !unsafe(found)&&(navigation(choice.screen)||found.visibleCount===0);
    return found.visibleRecord?.f.documentId===choice.documentId&&(!found.activeDestination||!intentAtProbe?.oldDocs.has(choice.documentId));
  };
  let verified=(!force || reply?.forced===true) && !!choice && finalChoice?.documentId===choice.documentId && capture?.visible===true && capture.screen===choice.screen && sameHits && roleAllows(bound)&&roleAllows(confirmed)&&latest?.documentId===top.documentId && (!navSuspect||latest.url===top.url);
  if(!verified) {screen='unknown';
    // 같은 문서의 일시적 재수집 실패는 누적 관찰을 지우지 않는다.
    const sameScope=!!choice && finalChoice?.documentId===choice.documentId && latest?.documentId===top.documentId && sameHits;
    if(observed && !(force && sameScope && !reply)){await stopDoc(id,h.selection);h.selection=null;}}
  const renewed=await renewBranch(id,windowId,top,choice,capture,reply?.session??'',screen,observed,verified && (!observed || canObserve),force&&reply?.forced===true,records.find(r=>r.f.documentId===choice?.documentId)?.token??null,async()=>{
    if(!choice || !bound)return false;
    const [currentTop,currentChoice,hits]=await Promise.all([chrome.webNavigation.getFrame({tabId:id,frameId:0}),
      chrome.webNavigation.getFrame({tabId:id,frameId:choice.frameId}),send<BindingProbe>(id,root,'bound')]);
    return currentDoc(currentTop,top.documentId,TOP,-1) && (!navSuspect||currentTop?.url===top.url) && currentDoc(currentChoice,choice.documentId,choice.frameId===0?TOP:CHILD,choice.frameId===0?-1:0) &&
      !!hits && !hits.unbound && hits.hits.length===bound.hits.length && hits.hits.every(token=>bound.hits.includes(token)) &&roleAllows(hits)&& await valid();
  });
  if(!await valid()){await stopDoc(id,h.selection,ctx.owner);pause(id,ctx);return empty(null,'unknown','활성 탭이 바뀌었습니다. 다시 수집하세요.');}
  if(verified && !renewed.valid){verified=false;screen='unknown';await stopDoc(id,h.selection);h.selection=null;}
  if(verified&&renewed.valid&&observed&&choice?.frameId!==0){const b=branches.get(id);if(b)b.verifiedDocs=records.map(r=>r.f.documentId);}
  const branch=renewed.view;
  if(navSuspect){const t=traceFor(id);
    if(t.navigation){t.navigation.result=!verified?'unverified':navigation(screen)?'confirmed':t.navigation.result;}
  }
  // 대기에는 쓰기 권한이 없다. 숨은 보조 문서 수가 아니라 서로 경쟁하는 가시 목적지만 중단 근거로 쓴다.
  const pending=branches.get(id)?.tracker.holdable(Date.now())===true,afterRole=policy(confirmed);
  const transitional=!!(pending&&role&&afterRole&&!unsafe(role)&&!unsafe(afterRole));
  const single=(binding:typeof bound)=>!!binding&&binding.hits.length<=1&&(!binding.unbound||binding.visibleChildren===1&&binding.hits.length===0);
  const topMain=frames.some(f=>f.frameId===0&&f.visible&&f.screen==='main');
  const emptyChatFrame=choice?.frameId===0&&choice.screen==='main'&&confirmed?.hits.length===0&&pending;
  const childTurnover=!!choice&&choice.frameId!==0&&(!finalChoice||finalChoice.documentId!==choice.documentId&&origin(finalChoice.url)===CHILD&&finalChoice.parentFrameId===0);
  const uncertainFrame=(!bound||!confirmed)&&transitional;
  const staleNavGap=navSuspect&&!renewed.valid&&transitional&&currentDoc(latest,top.documentId,TOP,-1)&&(!navPrior?.landing.ready||children.some(c=>c.documentId===navPrior.landing.ready?.doc));
  const loadingGap=staleNavGap||observed&&topMain&&currentDoc(latest,top.documentId,TOP,-1)&&!unsafe(role)&&!unsafe(afterRole)&&(single(bound)&&single(confirmed)||uncertainFrame||transitional)&&
    ((!renewed.valid||emptyChatFrame||screen==='loading'||renewed.waiting===true)&&
     (emptyChatFrame||!choice||choice.frameId!==0&&['chat','loading','unknown'].includes(choice.screen))&&
     (sameHits||transitional)&&(emptyChatFrame||!choice||childTurnover||currentDoc(finalChoice,choice.documentId,CHILD,0)));
  if(verified && reply && observed) {
    if(h.seenSession!==reply.session) {h.seenSession=reply.session;h.seenSeq=0;}
    for(const e of reply.events) if((e.seq??0)>(h.seenSeq??0)) {
      if(!['화면 종류 변경','이어하기 목록 열림','이어하기 목록 닫힘','미리보기 진입','미리보기 종료'].includes(e.type)) appendEvent(h.events,e.type,e.count,e.at);
      h.seenSeq=e.seq;
    }
  }
  // 실제 탭 주소, 활성 상위 문서, 그 문서에서 확인한 유일한 채팅 iframe이 같은 수집에 속해야 한다.
  // 새로하기나 저장 이동 중엔 주소와 목적지의 순서를 모르므로 UUID를 발급하지 않는다.
  const roomAddress=roomUuid(top.url);
  const p=branchIntents.get(id);
  if(p&&p.root===top.documentId&&p.sourceKey&&roomAddress){const addressKey=await roomFingerprint(top.url),roomChanged=addressKey!==p.sourceKey,
    frameChanged=!!choice&&choice.frameId!==0&&choice.documentId!==p.doc;
    if(!p.order&&(roomChanged||frameChanged))p.order=roomChanged&&frameChanged?'together':roomChanged?'url-first':'frame-first';
    p.roomChanged=roomChanged;p.frameChanged=frameChanged;const t=traceFor(id);t.roomOrder=p.order;t.roomRelation=roomChanged?'changed':'same';}
  let roomKey:string|undefined,branchRoomKey:string|undefined;
  const arrival=p?.state==='pending'&&p.confirmed&&!!p.sourceKey&&p.roomChanged&&p.frameChanged&&p.root===top.documentId&&
    branch.attempt?.userConfirmed===true&&branch.attempt.comparison?.candidate===true;
  if(roomAddress&&(arrival||p?.state!=='pending')&&verified&&screen==='chat'&&choice&&choice.frameId!==0&&topMain&&!loadingGap&&(arrival||!pending||branches.get(id)?.saved)&&!runs.has(id)&&
    latest?.url===top.url&&currentDoc(finalChoice,choice.documentId,CHILD,0)){
    const [expected,observedKey,clearChild]=await Promise.all([roomFingerprint(top.url),send<string>(id,root,'room-active-key'),send<boolean>(id,{documentId:choice.documentId},'room-chat-clear')]);
    const [tab,topNow,childNow,roomBinding]=await Promise.all([chrome.tabs.get(id),chrome.webNavigation.getFrame({tabId:id,frameId:0}),chrome.webNavigation.getFrame({tabId:id,frameId:choice.frameId}),arrival?send<BindingProbe>(id,root,'bound'):null]);
    if(expected&&clearChild===true&&observedKey===expected&&tab.url===top.url&&(!tab.pendingUrl||tab.pendingUrl===top.url)&&tab.windowId===windowId&&topNow?.url===top.url&&
      currentDoc(topNow,top.documentId,TOP,-1)&&currentDoc(childNow,choice.documentId,CHILD,0)&&(!arrival||roleAllows(roomBinding))&&await valid()){
      // 현재 채팅에 결속된 목적지 지문은 분기 후보 전용이다. 실제 노드 저장 전 일반 current 권한이 아니다.
      if(arrival&&p.sourceKey!==expected&&p.doc!==choice.documentId)branchRoomKey=expected;
      else if(!arrival){
      const last=h.room,marks=evidence(capture),sameDoc=last?.doc===choice.documentId,sameKey=last?.key===expected;
      // 상위 URL만 먼저 바뀌거나, 이전 URL 아래에 새 iframe만 먼저 도착한 경우를 새 방으로 연결하지 않는다.
      // 같은 방의 iframe 재생성은 종전 메시지가 별도로 일치할 때만 인정한다.
      if(!last||sameDoc===sameKey||sameKey&&compareMarks(last.marks,marks)==='same'){
        roomKey=expected;h.room={key:expected,doc:choice.documentId,marks};
        const recovery=branchIntents.get(id);if(recovery?.state==='recovery'){
          if(recovery.recoveryRoomKey&&recovery.recoveryRoomKey!==expected&&recovery.recoveryDoc!==choice.documentId)finishBranch(id);
          else{recovery.recoveryRoomKey??=expected;recovery.recoveryDoc??=choice.documentId;}}

        const b=branches.get(id);if(b?.source&&b.source.scope.documentId===choice.documentId&&b.source.capture.collectedAt===capture?.collectedAt){
          b.sourceIdentity={key:expected,sample:b.source};
          const entry=b.grants.get(choice.documentId)?.samples.find(x=>x.sample===b.source);
          if(entry)entry.roomKey=expected;
        }
      }}
    }
  }
  return {...(roomKey?{roomKey}:roomAddress?{roomBlocked:true as const}:{}),...(branchRoomKey?{branchRoomKey}:{}),branch,loadingGap,manualCollectedAt:manual && verified ? capture!.collectedAt : null,tabId:id,screen,frames,selectedFrameId:verified && choice?choice.frameId:null,capture:verified?capture:null,observing:observed && verified,
    stats:verified && reply?reply.stats:emptyCounts(),events:[...h.events].sort((a,b)=>a.at-b.at).slice(-160),
    warnings:verified?capture?.warnings??[]:['표시된 프레임을 확정할 수 없습니다. 겹친 창을 닫거나 다시 수집하세요.']};
}
// 현재 문서 목록을 위조하지 않고 같은 분기 시도의 마지막 표시만 이어 준다.
function displayOrigin(id:number,windowId:number){
  const b=branches.get(id);if(!b||b.windowId!==windowId||b.saved||!b.tracker.holdable(Date.now()))return undefined;
  const scope=b.tracker.originSample()?.scope;return scope&&scope.root===b.root?{root:b.root,doc:scope.documentId}:undefined;
}
async function query(id:number,windowId:number,manual=false,mayStart=true):Promise<Dashboard>{
  const requested=await intent(id);
  const gate=await gateReason(windowId,id);
  if(gate){
    if(traceTabs.has(id))traceFor(id).focus='paused';pause(id);
    if(gate==='tab-not-active')return staleDashboard(gate);
    return {...empty(id,'unknown'),...branchState(id,windowId),displayOrigin:requested?displayOrigin(id,windowId):undefined,branchTrace:traceTabs.get(id),observationIntent:requested,
      observationStatus:requested?'paused':'stopped',observationReason:gate,recentCandidate:await readReview(id)};
  }
  let ctx=contexts.get(id);
  if(!ctx || ctx.windowId!==windowId || Date.now()-ctx.last>=BRANCH_LEASE){
    pause(id);ctx={windowId,last:0,owner:crypto.randomUUID()};contexts.set(id,ctx);
  }
  const pending=branches.get(id)?.gap;
  if(traceTabs.get(id)?.focus==='paused')traceFor(id).focus='resumed';
  const fresh=requested && !ctx.last;
  const v=await collect(id,windowId,manual||fresh||!!pending||!!branches.get(id)?.tracker.retrying(),manual,requested,ctx,fresh);
  if(contexts.get(id)!==ctx || await activeId(windowId)!==id || !await focused(windowId) || contexts.get(id)!==ctx){
    pause(id,ctx);return staleDashboard();
  }
  // 사용자의 명시적 중지는 세션 내 재방문·새로고침에서도 우선한다.
  const bookForIntent=v.screen==='chat'&&v.capture?await readBook().catch(()=>null):null;
  const knownId=bookForIntent&&!v.roomBlocked?activeRoom(bookForIntent.plots,evidence(v.capture),v.roomKey).id:null;
  const known=knownId?bookForIntent?.plots.flatMap(p=>p.nodes).find(n=>n.id===knownId):undefined;
  const intentState=branchIntents.get(id);if(known&&intentState?.state==='recovery'&&intentState.sourceNode&&known.id!==intentState.sourceNode)finishBranch(id);
  if(requested&&known?.autoOff){await chrome.storage.session.set({[key(id)]:false});pause(id,ctx,true);return {...v,branch:emptyBranch(),observing:false,observationIntent:false,observationStatus:'stopped'};}
  if(mayStart&&!requested&&known&&!known.autoOff&&(await chrome.storage.session.get(key(id)))[key(id)]===undefined){
    if(contexts.get(id)===ctx&&await activeId(windowId)===id&&await focused(windowId)){
      await chrome.storage.session.set({[key(id)]:true});return query(id,windowId,manual,false);
    }
  }
  const stillRequested=requested && await intent(id);
  if(stillRequested&&v.menuPending){ctx.last=Date.now();const t=traceTabs.get(id);
    return {...v,...branchState(id,windowId),displayOrigin:displayOrigin(id,windowId),observationIntent:true,observationStatus:'active',branchTrace:t?structuredClone(t):undefined};
  }
  const usable=!v.loadingGap&&!!v.capture && !['unknown','loading','not-connected'].includes(v.screen);
  if(stillRequested && !usable){
    // 일시적인 프레임 누락에는 입력 리스를 유지하지 않는다. 이어하기 목록/미리보기의 확인된 전환은 기존 판정기가 처리한다.
    const h=history.get(id);if(h?.selection){await stopDoc(id,h.selection);h.selection=null;}
    const b=branches.get(id),hold=!!b&&v.loadingGap===true&&b.tracker.holdable(Date.now());
    if(hold){
      for(const g of b.grants.values())revokeGrant(id,g);b.grants.clear();b.source=null;v.branch={...b.tracker.view(Date.now()),active:false};
      v.capture=null;v.selectedFrameId=null;v.screen='unknown';b.gap=true;ctx.last=Date.now();mark(traceFor(id),'대화 전환','일시 수집 누락 · 재확인',true);
    }else{
      if(b?.tracker.view(Date.now()).attempt&&!traceFor(id).terminal)endTrace(traceFor(id),'대화 전환',b.tracker.holdable(Date.now())?'활성 프레임 바인딩 불명확':'검증된 명령 또는 출발 근거 없음');
      ctx.last=0;recoverBranch(id);clearBranch(id);v.branch=emptyBranch();
    }v.observing=false;
  }else ctx.last=usable?Date.now():0;
  let recent=await readReview(id);
  let b=branches.get(id);
  if(b?.gap&&usable)b.gap=false;
  const attempt=v.branch?.attempt?.alias===b?.skipAlias?undefined:v.branch?.attempt;
  if(stillRequested && usable && contexts.get(id)===ctx && b && v.branch && attempt?.comparison?.candidate && b.reviewed!==attempt.alias){
    const value=toReview(v.branch);
    if(value){await chrome.storage.session.set({[reviewKey(id)]:value});b.reviewed=attempt.alias;recent=value;
      const source=evidence(b.tracker.confirmedOrigin()),dest=evidence(v.capture);
      const doc=v.frames.find(f=>f.frameId===v.selectedFrameId)?.documentId;
      const past=attempt.userConfirmed&&attempt.comparison.confirmed?capturePast(b.tracker.confirmedOrigin(),v.capture,value.anchor,(attempt.comparison.mappedAnchor??value.anchor)-value.anchor):undefined;
      const short=attempt.comparison.short===true&&attempt.shortConfirmed===true&&branchIntents.get(id)?.sourceKey;
      b.product=doc && (short?sameShortMarks(source,source)&&sameShortMarks(dest,dest):source.length>=3&&dest.length>=3) ? {root:b.root,doc,alias:attempt.alias,binding:{...(past?{past}:{}),id:value.id,sourceAt:attempt.at,...(short?{short:true as const}:{}),...(attempt.userConfirmed&&attempt.comparison.confirmed?{confirmed:true as const}:{}),...(branchIntents.get(id)?.sourceKey?{sourceRoomKey:branchIntents.get(id)!.sourceKey}:{}),source,dest,anchor:value.anchor,shape:value.shape==='diverged'?'unknown':value.shape,basis:value.evidence}}:undefined;armReviewExpiry(id,value);}
  }
  if(contexts.get(id)!==ctx)return staleDashboard();
  let bound=b?.product;
  if(b&&bound?.binding.confirmed&&v.branchRoomKey){
    if(!b.tracker.matchesRoom(v.branchRoomKey)||bound.binding.destRoomKey&&bound.binding.destRoomKey!==v.branchRoomKey){
      endTrace(traceFor(id),'목적지','확정 목적지 방 변경');recoverBranch(id);b.product=undefined;b.tracker.clear();bound=undefined;
    }else if(!bound.binding.destRoomKey)bound.binding={...bound.binding,destRoomKey:v.branchRoomKey};
  }
  if(b&&bound&&bookForIntent?.plots.some(p=>p.edges.some(edge=>edge.candidate===bound.binding.id))){b.saved=true;finishBranch(id);}
  const currentBinding=stillRequested && v.observing && v.screen==='chat' && bound && b?.root===bound.root &&
    bound.doc===v.frames.find(f=>f.frameId===v.selectedFrameId)?.documentId && bound.alias===attempt?.alias &&
    attempt.comparison?.candidate && b?.tracker.matchesCurrent(b.source,manual&&v.manualCollectedAt===v.capture?.collectedAt) && (!recent||recent.id===bound.binding.id) && (bound.binding.short?sameShortMarks(bound.binding.dest,evidence(v.capture)):compareMarks(bound.binding.dest,evidence(v.capture))==='same')?bound.binding:undefined;
  let productBinding=currentBinding&&(!currentBinding.destRoomKey||currentBinding.destRoomKey===v.branchRoomKey||b?.saved)?currentBinding:undefined;
  // 지문이 잠시 미확인되어도 같은 채팅 후보를 버리지 않는다. 지문 변경과 다른 채팅 표본은 위/기존 검사에서 차단한다.
  if(b?.product && !currentBinding&&!b.gap&&usable)b.product=undefined;
  const sel=b?.selection;
  const activeSel=!!sel&&stillRequested&&v.observing&&v.screen==='chat'&&sel.doc===b?.source?.scope.documentId&&sel.session===b.source.scope.session&&sel.context===v.capture?.contextHash;
  if(b&&!activeSel)b.selection=undefined;
  let autoSlot:string|undefined;
  if(stillRequested&&v.screen==='chat'&&v.observing){const k='zeta.slot.'+id;autoSlot=(await chrome.storage.session.get(k))[k];if(!autoSlot){if(known){autoSlot=crypto.randomUUID();await chrome.storage.session.set({[k]:autoSlot});}}}
  const t=traceTabs.get(id);
  if(t){const origin=b?.tracker.originCapture();const registered=bookForIntent&&origin?activeRoom(bookForIntent.plots,evidence(origin),branchIntents.get(id)?.sourceKey).id?'unique':'unverified':null;
    if(attempt)observedStages(t,v.branch,v.screen,registered??b?.registeredSource??null,!!b?.source&&b.grants.has(b.source.scope.documentId));
    if(attempt&&b?.tracker.terminal()&&attempt.comparison&&!t.terminal){recoverBranch(id);endTrace(t,'분기 판정',attempt.comparison.decision);}
    if(attempt?.blockedByNavigation&&!t.terminal)endTrace(t,'대화 전환','목록 또는 미리보기 경유');
    if(attempt?.comparison?.candidate&&currentBinding&&bookForIntent&&!known&&!b?.saved){
      const target=branchDestination(bookForIntent.plots,evidence(v.capture),{confirmed:currentBinding.confirmed,roomKey:productBinding?.destRoomKey,
        requireRoom:currentBinding.short===true||currentBinding.confirmed===true&&!!v.roomBlocked,short:currentBinding.short});
      t.destination={room:target.roomVerified?'verified':'unknown',legacyInsufficient:target.legacyInsufficient,result:target.reason};
      if(!target.allowed){
        const reason=target.reason==='existing-room'?'등록 UUID 중복':target.reason==='existing-messages'?'기존 등록 대화':target.reason==='collision'?'기존 메시지 식별 충돌':target.reason==='destination-unverified'?'활성 목적지 검증 대기':'목적지 식별 불충분';
        if(['existing-room','existing-messages','collision'].includes(target.reason)){
          endTrace(t,'목적지',reason);recoverBranch(id);
          if(b){b.product=undefined;b.tracker.clear();}productBinding=undefined;
        }else mark(t,'목적지',reason,true);
      }else if(target.reason==='unrelated-insufficient')mark(t,'목적지','관련 없는 기존 기록 비교 부족 · 분기 검증 계속');
    }
    const right=v.branch?.recentRightClick;
    if(!attempt&&!t.terminal&&t.commandObserved&&!t.steps['분기 판정'])mark(t,'대화 전환','시도 만료 또는 관찰 종료',true);
    if(!attempt&&t.steps['우클릭']&&!t.steps['새로하기 명령']&&!right)mark(t,'새로하기 명령','대응 명령 미관측',true);}
  const inputReady=stillRequested&&v.observing&&!!known&&!!autoSlot&&!!b?.source&&b.grants.get(b.source.scope.documentId)?.samples.some(x=>x.sample===b.source);
  return {...v,...(inputReady?{branchInputReady:true as const}:{}),...branchState(id,windowId),displayOrigin:stillRequested&&(v.loadingGap||productBinding)?displayOrigin(id,windowId):undefined,branchTrace:t?structuredClone(t):undefined,autoSlot,sceneSelection:activeSel&&sel?.proof?{proof:sel.proof,at:sel.at}:undefined,sceneRejectedIndex:activeSel&&sel&&!sel.proof?sel.index:undefined,productBinding,observationIntent:stillRequested,observationStatus:!stillRequested?'stopped':v.observing?'active':'unavailable',
    observationReason:stillRequested && !usable?'frame-unavailable':undefined,newSession:fresh && v.observing,recentCandidate:recent};
}
// 각 패널 요청은 한 단계만 진행한다. 작업자 재시작·패널 닫힘 이후에는 자동 반복하지 않는다.
type Redacted=NonNullable<ReturnType<typeof import('../../ui/diagnostics/safeProbe').safeProtection>>;
const finishedTraces=new Map<number,{run:string;root:string;until:number;data:Redacted}>();
const runs=new Map<number,Run>();
const deadlines=new Map<number,ReturnType<typeof setTimeout>>();
function expireSaved(id:number,r:Run){if(r.preflight)return;const old=deadlines.get(id);if(old!==undefined)clearTimeout(old);deadlines.set(id,setTimeout(()=>{if(runs.get(id)===r)revoke(id,r.token);},Math.max(1,r.until-Date.now())));}
// 패널이 요청한 단계에서만 실행한다. 포커스 이탈은 입력 리스를 회수하되 방문 순서·판정 표본은 남긴다.
const suspended=Symbol('paused');
const pauseStatus=(r?:Run):Status=>({stage:'waiting',count:r?.count??0,reason:'원래 창으로 돌아오면 계속 진행해요.'});
function suspendRun(id:number,r:Run){
  if(r.paused)return;r.loadingIdle=undefined;r.paused=true;r.generation=(r.generation??0)+1;
  for(const doc of new Set([r.root,r.witness?.doc,r.originDoc,r.found?.doc].filter((x):x is string=>!!x)))void transport(id,{documentId:doc},'saved-pause',{run:r.token});
}
const cleared=new Set<string>();
const returnStops=new Map<string,{id:number;window:number;until:number;out:Status;titleAfter?:{doc:string;frame:number;until:number}}>();
function rememberStop(id:number,r:Run,reason:string,result?:Status){
  const now=Date.now();for(const [k,v] of returnStops)if(v.until<=now)returnStops.delete(k);
  if(returnStops.size>=16)returnStops.delete(returnStops.keys().next().value!);
  returnStops.set(r.token,{id,window:r.window,until:now+120000,out:result??{stage:'stopped',count:r.count,reason,listTrace:r.listTrace,candidateTrace:r.candidateTrace,returnTrace:r.returnTrace}});
}
function clearSaved(id:number,token?:string){
  const r=runs.get(id);if(!r||token&&r.token!==token)return;
  runs.delete(id);const timer=deadlines.get(id);if(timer!==undefined)clearTimeout(timer);deadlines.delete(id);void send(id,{documentId:r.root},'saved-clear',{run:r.token});
  void chrome.webNavigation.getAllFrames({tabId:id}).then(ds=>Promise.all((ds??[]).filter(f=>f.parentFrameId===0&&origin(f.url)===CHILD).map(f=>send(id,{documentId:f.documentId},'saved-clear',{run:r.token})))).catch(()=>{});
}
function revoke(id:number,token:string){
  const r=runs.get(id);if(r?.token===token&&!returnStops.has(token))rememberStop(id,r,'요청이 만료되었거나 취소됐어요.');
  cleared.add(token);if(cleared.size>64)cleared.delete(cleared.values().next().value!);clearSaved(id,token);
}
type SavedMsg={expectedOrigin?:string;expectedOriginDoc?:string;titleIntent?:'checked-save'|'pending-review';approvedOld?:string;approvedNew?:string;kind:string;windowId:number;expectedTabId?:number;expectedDoc?:string;checkpoint?:string;node?:string;run?:string;preserved?:boolean;automatic?:boolean;reviewTitle?:boolean;saveTitle?:string;verifyOnly?:boolean;sequential?:boolean};
async function savedStep(id:number,m:SavedMsg):Promise<Status>{
  const token=m.run;
  let sourceTrace:SourceTrace|undefined;const previous=runs.get(id);sourceTrace=previous?.sourceTrace;const fail=(reason:string):Status=>{
    if(token&&previous?.token===token&&previous.syncNote)reason+=' '+previous.syncNote;
    const out:Status={stage:'stopped',arrivalTrace:previous?.arrivalTrace,sourceTrace,count:previous?.count??0,listTrace:previous?.listTrace,candidateTrace:previous?.candidateTrace,titleTrace:previous?.titleTrace,verifyOnly:previous?.verifyTitleOnly||previous?.titleStep==='populated',reason,...(previous?.returnTrace?{returnTrace:previous.returnTrace}:{})};
    const ended=token?returnStops.get(token):null;if(previous?.token===token&&ended?.out.reason==='요청이 만료되었거나 취소됐어요.')ended.out=out;
    return out;
  };
  const ended=token?returnStops.get(token):null;if(ended&&ended.id===id&&ended.window===m.windowId&&ended.until>Date.now()){
    if(m.kind==='saved-result'||ended.out.stage==='stopped'||ended.out.stage==='title-submitted'||ended.out.stage==='title-confirmed'||finishedTraces.get(id)?.run===token)return ended.out;
    return {...fail('이전 탐색은 종료됐어요.'),count:ended.out.count};
  }
  if(m.kind==='saved-result')return fail('완료 기록이 없어요.');
  if(!token||!/^[a-f0-9-]{36}$/i.test(token)||cleared.has(token))return fail('요청이나 활성 탭을 확인할 수 없어요.');
  if(await gateReason(m.windowId,id)){if(previous?.token===token){suspendRun(id,previous);return pauseStatus(previous);}return fail('원래 창과 탭에서 시작해 주세요.');}
  const generation=previous?.generation??0;
  const checkStarted=Date.now();let book=await readBook(),v=await query(id,m.windowId,true);
  if(m.kind==='saved-start'&&m.expectedOrigin&&!v.capture&&!v.branchPending&&!v.menuPending&&!cleared.has(token)&&
    (!rootOf(v)||rootOf(v)===m.expectedDoc)&&!(await gateReason(m.windowId,id)))v=await query(id,m.windowId,true);
  if(previous?.token===token&&(previous.generation??0)!==generation)return pauseStatus(previous);
  if(m.kind==='saved-start'&&m.expectedOrigin&&!m.reviewTitle){
    const n=book.plots.flatMap(p=>p.nodes).find(n=>n.id===m.expectedOrigin);
    sourceTrace=evaluateSource(book,n,v,id,m.expectedDoc??'',m.expectedOriginDoc,!m.checkpoint).trace;
  }
  const root=rootOf(v);const grace=previous?.token===token&&previous.phase==='arrive'&&previous.manualAt!==undefined&&Date.now()-previous.manualAt<=6000;
  if(!root&&previous?.token===token&&confirmedContinuation(previous)&&!arrivalWaiting(previous,Date.now())){
    revoke(id,token);return fail('도착 대화의 상위 문서를 확인하지 못했어요.');
  }
  if(!root&&(grace||previous?.preflight&&previous.token===token&&v.screen!=='not-connected')&&!cleared.has(token))return {stage:'waiting',count:previous.count};
  if(!root||cleared.has(token)){if(previous?.token===token)revoke(id,token);return returnStops.get(token)?.out??fail('상위 문서를 확인할 수 없어요.');}
  if(m.kind==='saved-start'){
    if(runs.has(id)||root!==m.expectedDoc||!(m.automatic===true?['chat','saved-rooms','preview'].includes(v.screen):
      m.preserved===true&&v.frames.some(f=>f.frameId===0&&f.screen==='saved-rooms')&&['saved-rooms','preview'].includes(v.screen)))return fail('활성 대화와 이동 요청을 확인할 수 없어요.');
    let sc=book.plots.flatMap(p=>p.scenes).find(x=>x.id===m.checkpoint);
    let node=book.plots.flatMap(p=>p.nodes).find(n=>n.id===(m.checkpoint===undefined?m.node:sc?.node));
    if(!node||m.checkpoint!==undefined&&!sc||m.node!==undefined&&m.node!==node.id)return fail('목적지 기록을 확인할 수 없어요.');
    const firstDoc=docOf(v);
    if(m.expectedOrigin&&(v.screen!=='chat'||!firstDoc||!m.expectedOriginDoc||firstDoc!==m.expectedOriginDoc)){
      if(sourceTrace)sourceTrace.reason='document-binding';return fail('요청한 출발 대화 문서가 바뀌어 이동을 시작하지 않았어요.');
    }
    let actual=v.screen==='chat'?activeRoom(book.plots,evidence(v.capture),v.roomKey).id:null;
    const initialNode=book.plots.flatMap(p=>p.nodes).find(n=>n.id===(m.expectedOrigin??actual))??
      (!m.expectedOrigin&&v.roomKey?book.plots.flatMap(p=>p.nodes).find(n=>n.roomKey===v.roomKey):undefined);
    const keyed=m.automatic===true&&!m.reviewTitle&&v.screen==='chat'&&!!(v.roomKey||v.roomBlocked||initialNode?.roomKey);
    let proof:SourceProof|undefined;
    const sourceFail=(why:string)=>{
      if(sourceTrace){sourceTrace.reason=why;sourceTrace.decision='rejected';}
      const detail=why==='source-record'?'현재 대화의 이야기 모음과 등록 기록을 확인하지 못했어요.':why==='short-unverified'?'짧은 출발 대화에서 등록한 메시지 ID를 확인하지 못했어요.':'현재 대화를 확인하지 못해 자동 이동하지 않았어요.';
      return fail(detail+' 출발 이야기 식별 진단을 확인해 주세요.');
    };
    if(keyed&&(initialNode?.id!==node.id||!actual||v.roomBlocked)&&(initialNode?.roomKey||v.roomBlocked||!actual)){
      const initial=evaluateSource(book,initialNode,v,id,root,m.expectedOriginDoc,!sc);
      sourceTrace=initial.trace;
      if(initial.failure||!initialNode||!v.roomKey)return sourceFail(initial.failure??'room-binding');
      if(m.expectedOrigin&&m.expectedOrigin!==actual)return sourceFail('source-changed');
      if(!sourceRecord(book,initialNode.id,initialNode.title,v.roomKey,node.id))return sourceFail('source-record');
      const owner=initialNode.id,name=initialNode.title,roomKey=v.roomKey,frame=v.selectedFrameId;
      const liveSource=async()=>!cleared.has(token)&&!runs.has(id)&&!branchIntents.has(id)&&contexts.get(id)===context&&
        !(await gateReason(m.windowId,id))&&await intent(id)&&!cleared.has(token)&&contexts.get(id)===context;
      const context=contexts.get(id);
      // 같은 문서의 보이지 않는 일시적 응답만 한 번 더 수집한다. 다른 문서·다른 메시지는 재시도하지 않는다.
      let second=await query(id,m.windowId,true);
      if(!sourceRows(second).length&&second.screen!=='preview'&&second.screen!=='saved-rooms'&&rootOf(second)===root&&
        !second.branchPending&&!second.menuPending&&second.frames.some(f=>f.frameId===frame&&f.documentId===firstDoc)&&
        (!docOf(second)||docOf(second)===firstDoc)&&await liveSource())second=await query(id,m.windowId,true);
      const initialProof=sourceProofFor(v,initial.marks);
      const latest=await readBook();
      const evaluate=(current:typeof book)=>{
        const n=current.plots.flatMap(p=>p.nodes).find(x=>x.id===owner);
        const checked=evaluateSource(current,n,second,id,root,firstDoc,!sc);
        const independent=second.selectedFrameId===frame&&second.roomKey===roomKey&&sameSourceRows(initialProof,second);
        const first=sourceTrace!;sourceTrace={...checked.trace,savedCount:initial.trace.savedCount,commonIds:initial.trace.commonIds,savedRange:initial.trace.savedRange,
          locate:initial.trace.locate,journeyMatch:initial.trace.journeyMatch,positionConflict:initial.trace.positionConflict,
          historicalIdMoved:initial.trace.historicalIdMoved,historicalSlotChanged:initial.trace.historicalSlotChanged,
          learn:first.learn,independent:!checked.marks.length?'unavailable':independent?'unchanged':'changed'};
        return checked.failure??(!independent?'sample-changed':!sourceRecord(current,owner,name,roomKey,node!.id)?'source-record':null);
      };
      let why=evaluate(latest);if(why||!await liveSource())return sourceFail(why??'request-changed');
      book=latest;proof=initialProof;
      // 영구 보강은 다음 방문을 위한 부수 효과다. 타 패널 잠금/실패는 이번 요청의 출발 증거를 소거하지 않는다.
      for(let attempt=0;attempt<2;attempt++){
        const plot=book.plots.find(p=>p.nodes.some(n=>n.id===owner))!,current=plot.nodes.find(n=>n.id===owner)!;
        const currentMarks=sourceRows(second),next=verifiedRoomMarks(book.plots,owner,roomKey,initial.marks,currentMarks);
        if(!next||sameSample(current.marks,next)){sourceTrace!.learn=!next?'not-applicable':'not-needed';break;}
        if(!await liveSource())return sourceFail('request-changed');
        const saved=await tryLearn(book.revision,async()=>{
          if(cleared.has(token)||runs.has(id)||branchIntents.has(id)||contexts.get(id)!==context)throw Error();
          return {kind:'learn',plot:plot.id,node:owner,prior:initial.marks,marks:currentMarks,roomKey,high:currentMarks.at(-1)!.i};
        });
        sourceTrace!.learn=saved.status;
        book=saved.book??await readBook();why=evaluate(book);if(why)return sourceFail(why);
        if(saved.status!=='changed')break;
      }
      book=await readBook();why=evaluate(book);
      if(why||!await liveSource())return sourceFail(why??'request-changed');
      sourceTrace!.decision='approved';sourceTrace!.reason=sourceTrace!.commonIds?'bound-current-room':'bound-forward-window';
      const latestScene=m.checkpoint!==undefined?book.plots.flatMap(p=>p.scenes).find(s=>s.id===m.checkpoint):undefined;
      const latestNode=book.plots.flatMap(p=>p.nodes).find(n=>n.id===node!.id);
      if(!latestNode||m.checkpoint!==undefined&&(!latestScene||latestScene.node!==latestNode.id))return sourceFail('destination-record');
      node=latestNode;sc=latestScene;v=second;actual=owner;
    }else if(m.automatic===true&&v.screen==='chat'&&(v.roomBlocked||v.branchPending||m.expectedOrigin&&m.expectedOrigin!==actual))return sourceFail('source-changed');
    if(v.roomKey&& !book.plots.some(p=>p.nodes.some(n=>n.id===actual)&&p.nodes.some(n=>n.id===node.id)))return sourceFail('source-record');
    if(m.reviewTitle&&(!node.titles?.pending||sc||!m.automatic))return fail('제목 변경 요청을 확인할 수 없어요.');
    if(m.titleIntent!==undefined&&(!m.reviewTitle||m.titleIntent!==(m.saveTitle===undefined?'pending-review':'checked-save')))return fail('[title-save-scope-lost] 제목 변경 요청의 승인 출처가 일치하지 않아요.');
    if(m.verifyOnly&&!m.saveTitle)return fail('[title-no-verify-scope] 제목 재검증 대상이 없어요.');
    if(m.saveTitle!==undefined&&(!m.reviewTitle||m.saveTitle!==node.title||m.saveTitle!==node.titles?.pending||m.node!==node.id||sc))return fail('[title-save-mismatch] 방금 저장한 대상과 제목이 일치하지 않아요.');
    const now=Date.now();finishedTraces.delete(id);
    const originId=v.screen==='chat'&&docOf(v)&&m.automatic&&!m.reviewTitle?actual:null;
    // 아직 방 지문이 없는 기존 노드에는 검증된 메시지 정책만 적용한다.
    if(!proof&&v.roomKey&&originId&&originId!==node.id&&journeyMatch(book,originId,v.capture,!sc&&!m.reviewTitle).id!==originId)return sourceFail('legacy-message-mismatch');
    const source=originId&&originId!==node.id?book.plots.flatMap(p=>p.nodes).find(n=>n.id===originId):undefined;
    if(!proof&&source&&sourceTrace){sourceTrace.decision='approved';sourceTrace.reason='legacy-message-match';}
    runs.set(id,{arrivalKey:m.automatic&&!sc&&!m.reviewTitle?node.roomKey:undefined,sourceTrace,sourceProof:proof,originNode:source?.id,originName:source?.title,originRoomKey:v.roomKey,verifyTitleOnly:m.verifyOnly===true,saveTitle:m.saveTitle,began:now,titleHints:m.reviewTitle&&node.titles?.pending?[node.titles.pending]:searchTitles(node),reviewTitle:m.reviewTitle?node.titles?.pending:undefined,token,window:m.windowId,root,checkpoint:sc?.id??null,target:node.id,since:now,until:now+GUARD_LEASE,
      originFrame:v.screen==='chat'?v.selectedFrameId??undefined:undefined,preflight:m.automatic===true,originDoc:v.screen==='chat'?docOf(v):undefined,phase:'pick',base:null,sample:null,found:null,pickedAt:0,count:0});expireSaved(id,runs.get(id)!);
  }
  const r=runs.get(id);
  if(r&&r.token===token&&r.window===m.windowId&&grace&&!r.rebound&&r.nextRoot===root&&r.root!==root){
    r.priorRoot=r.root;r.root=root;r.rebound=true;
  }
  if(!r||r.token!==token||r.window!==m.windowId||r.root!==root){if(r?.token===token)revoke(id,token);return fail('이전 탐색은 종료됐어요.');}
  const rejectSource=(why:string)=>{if(r.sourceTrace){r.sourceTrace.reason=why;r.sourceTrace.decision='rejected';}revoke(id,token);return fail('출발 방 또는 등록 기록이 바뀌어 이동을 중단했어요.');};
  if(r.sourceProof&&!sourceRecord(book,r.originNode,r.originName,r.originRoomKey,r.target,r.sourceProof.marks))return rejectSource('source-record');
  if(r.sourceProof&&(v.branchPending||v.observationIntent===false))return rejectSource(v.branchPending?'branch-pending':'observation-stopped');
  const shortTrip=!!r.originNode&&r.preflight===true&&r.checkpoint===null&&!r.reviewTitle;
  const atTarget=(view:Dashboard)=>{
    const preview=view.screen==='preview',match=journeyMatch(book,r.target,view.capture,shortTrip,preview);
    // 위치 예외로 일치한 미리보기는 시간차 표본과 독립 재수집의 전체 행이 같을 때만 사용한다.
    const needsExact=r.subsetProof||match.subset?.requireExact;
    if(!preview||!r.found)return match.id===r.target;
    const sample=evidence(view.capture),complete=!!view.capture?.visible&&view.capture.screen==='preview'&&sample.length>0&&sample.length===view.capture.rows.filter(row=>!row.special).length;
    const unchanged=complete&&sameSample(r.found.marks,sample);
    const allowed=match.id===r.target&&(!needsExact||unchanged);
    if(r.candidateTrace){
      r.candidateTrace.independentRecheck=!complete?'unavailable':unchanged&&match.id===r.target?'unchanged':'changed';
      r.candidateTrace.decision=allowed?'target':match.subset?.facts.foreignCollision?'collision':'insufficient';
    }
    return allowed;
  };
  const resuming=!!r.paused,old=r.witness;r.paused=false;
  if(r.preflight)r.until=Date.now()+(r.phase==='arrive'?60000:GUARD_LEASE); // 사용자 기한이 아닌 이번 단계의 짧은 콘텐츠 권한.
  const live=()=>{if((r.generation??0)!==generation||r.paused)throw suspended;return runs.get(id)===r&&!cleared.has(token)&&Date.now()<r.until;};
  const actionKinds=new Set(['saved-next','saved-open','saved-back-auto','saved-final','saved-first-step','saved-title-apply','scene-jump']);
  const changedSource=Symbol('changed-source');
  async function send<T>(tab:number,to:{documentId:string}|{frameId:number},kind:string,extra:Record<string,unknown>={}):Promise<T|null>{
    if(!live())return null;
    if(await gateReason(m.windowId,id)){suspendRun(id,r!);throw suspended;}
    if(!live())return null;
    // 조회/팝업 검증 중 다른 패널이 소유권이나 이름을 바꾼 경우, 이전 이름으로 최초 저장하지 않는다.
    if(actionKinds.has(kind)&&r!.sourceProof){
      const latest=await readBook();
      if(!live())return null;
      if(latest.revision!==book.revision){
        if(!sourceRecord(latest,r!.originNode,r!.originName,r!.originRoomKey,r!.target,r!.sourceProof.marks))throw changedSource;
        const before=book.plots.flatMap(p=>p.nodes).find(n=>n.id===r!.target),now=latest.plots.flatMap(p=>p.nodes).find(n=>n.id===r!.target);
        if(!now||before?.title!==now.title||before.roomKey!==now.roomKey||!sameSample(before.marks,now.marks)||
          kind==='saved-title-apply'&&!r!.reviewTitle&&!latest.syncAllTitles)throw changedSource;
      }
      if(await gateReason(m.windowId,id)){suspendRun(id,r!);throw suspended;}if(!live())return null;
    }
    if(actionKinds.has(kind))r!.uncertain=kind;
    const value=await transport<T>(tab,to,kind,extra);
    if(!live())return null;
    if(actionKinds.has(kind)&&value!==null)r!.uncertain=undefined;
    return value;
  }
  async function guard(since:number){
    const docs=v.frames.filter(f=>f.visible||f.frameId===0);
    const ok=await Promise.all(docs.map(f=>send(id,{documentId:f.documentId},'saved-guard',{run:token,since,until:r!.until,titleInput:!!r!.titleSession})));
    return ok.length>0&&ok.every(x=>x===true)&&live()&&!(await gateReason(m.windowId,id))&&live();
  }
  const top=(kind:string,extra={})=>send(id,{documentId:root},kind,{run:token,...extra});
  // 비식별 목록 경과는 요청 메모리에만 보관한다. 제목·방 식별자는 진단으로 복사하지 않는다.
  const stepCode=(packet:unknown)=>{
    if(typeof packet==='string')return packet;
    if(!packet||typeof packet!=='object'||!('decision' in packet)||typeof packet.decision!=='string')return null;
    if('trace' in packet){const trace=safePickerTrace(packet.trace);if(trace)r.listTrace=trace;}
    if(packet.decision==='picked'&&'priority' in packet&&typeof packet.priority==='boolean')r.searchMode=packet.priority?'priority':'sequential';
    return packet.decision;
  };
  try{
    if(!live())return fail('요청 시간이 지났어요.');
    if(resuming){
      const doc=docOf(v),marks=evidence(v.capture),loading=v.screen==='unknown'||v.screen==='loading';
      if(loading){r.paused=true;return {stage:'waiting',count:r.count,reason:'대화를 다시 확인하고 있어요.'};}
      const mismatch=old?.screen==='preview'&&v.screen==='preview'&&(old.doc!==doc||old.marks.length>=3&&!sameSample(old.marks,marks)&&compareMarks(old.marks,marks,true)!=='same')||
        old?.screen==='chat'&&v.screen==='chat'&&(old.doc!==doc||old.marks.length>=3&&compareMarks(old.marks,marks)!=='same');
      const unexpected=old?.screen==='saved-rooms'&&v.screen==='preview'&&r.phase==='pick'&&r.uncertain!=='saved-next'&&!r.pendingReturn||
        old?.screen==='preview'&&v.screen==='saved-rooms'&&!r.pendingReturn&&!r.titleReturning&&r.sync?.phase!=='submitted'&&r.phase!=='preview'||
        old?.screen==='chat'&&v.screen==='preview'&&!r.armed;
      if(mismatch||unexpected){revoke(id,token);return fail('복귀한 대화가 달라 요청을 종료했어요.');}
      if(r.uncertain){
        // 응답이 끊긴 외부 쓰기·이동은 재생하지 않는다. 후보 선택만 같은 picker의 단조 증가 번호로 확인 가능하다.
        if(r.uncertain==='saved-next'&&await guard(r.since)){const p=await top('saved-plan',{reconcile:true}) as {picked?:number}|null;
          const expected=r.count-(r.ordinalBase??0);
          if(p?.picked===expected+1){r.count++;r.phase='preview';r.sample=null;r.pickedAt=Date.now();r.uncertain=undefined;}
          else if(p?.picked===expected&&v.screen==='saved-rooms'&&await top('saved-valid')===true)r.uncertain=undefined;
        }
        if((r.uncertain==='saved-first-step'||r.uncertain==='saved-final')&&r.autoAttempt){r.firstVerifyOnly=true;r.uncertain=undefined;}
        if(r.uncertain){if(r.uncertain==='saved-title-apply')r.verifyTitleOnly=true;
          revoke(id,token);return fail('전환 직전 동작의 결과를 확인할 수 없어 다시 실행하지 않았어요. 먼저 결과를 확인해 주세요.');}
      }
    }
    r.witness={screen:v.screen,doc:docOf(v),marks:evidence(v.capture)};
    const openList=v.frames.some(f=>f.frameId===0&&f.visible&&f.screen==='saved-rooms');
    let diagnostic:SafeSurface|undefined;
    type Context={ready:boolean;targetBound:boolean;otherVisible:boolean;otherSameRoom:boolean;competing:boolean;clear:boolean};
    const titleContext=async()=>await top('saved-title-context',{doc:r.found?.doc}) as Context|null;
    const sameFoundPreview=(view:Dashboard)=>{
      if(view.screen!=='preview'||rootOf(view)!==root||!r.found||docOf(view)!==r.found.doc){
        if(r.candidateTrace){r.candidateTrace.independentRecheck=docOf(view)?'changed':'unavailable';r.candidateTrace.decision='insufficient';}
        return false;
      }
      return atTarget(view);
    };
    const frameProof=async(doc:string,short=false)=>{
      const result=await send(id,{documentId:doc},'saved-title-proof',{run:token,marks:r.found!.marks,exactSubset:r.subsetProof,shortTrip:short,detail:true});
      if(r.candidateTrace){
        if(result===true){if(r.subsetProof)r.candidateTrace.independentRecheck='unchanged';}
        else {r.candidateTrace.independentRecheck=result==='child-id-different'?'changed':'unavailable';r.candidateTrace.decision='insufficient';}
      }
      return result;
    };
    const finishPreview=async()=>{
      let fresh=await query(id,m.windowId,true);
      const valid=()=>live()&&sameFoundPreview(fresh);
      if(!valid()){
        // 최초 probe가 일시적으로 누락된 경우에만 읽기 전용 재수집. 교체되거나 모순된 문서는 거부한다.
        if(!live()||rootOf(fresh)!==root||docOf(fresh)||!r.found||!fresh.frames.some(f=>f.documentId===r.found!.doc))return false;
        fresh=await query(id,m.windowId,true);
      }
      if(!valid()||!await guard(r.since))return false;
      // 외부 동작 전 단 한 번 새 표본을 얻는다. 클릭 시도 또는 불확실한 쓰기 응답은 재시도하지 않는다.
      const initial=await top('saved-final-binding',{doc:r.found!.doc});
      const retry=initial==='pending-other'||initial==='destination-not-bound';
      if(retry){
        fresh=await query(id,m.windowId,true);if(!valid()||!await guard(r.since))return false;
      }
        if(r.titleTrace?.skip&&(!valid()||(await titleContext())?.ready!==true))return false;
        const source=r.originNode&&book.plots.flatMap(p=>p.nodes).find(n=>n.id===r.originNode&&n.title===r.originName);const sourceTitle=source?siteTitle(source.title):'';
        if(sourceTitle){r.manualAt=Date.now();r.autoAttempt=true;}
        const check=await send<{trace?:Status['finalTrace'];automatic?:boolean;shape:import('../../zeta/continueGate').ContinueShape;decision:string}>(id,{documentId:root},'saved-final',{run:token,matched:true,detached:!openList,doc:r.found?.doc,sourceNode:!!source,sourceTitle,requireClearTitle:r.titleTrace?.skip===true});
        if(check?.trace)r.finalTrace={...check.trace,...(retry?{initialFrameDecision:initial as string}:{})};
        if(!check&&r.autoAttempt&&live()){r.firstVerifyOnly=true;r.finalStarted=true;r.uncertain=undefined;return true;}
        if(!check?.shape||check.shape.unexpectedNotice||!live())return false;
        r.shape=check.shape;r.finalStarted=check.decision==='started';r.autoAttempt=check.automatic===true&&!!sourceTitle;if(r.autoAttempt)return true;if(sourceTitle)r.manualAt=undefined;
        const armed=await Promise.all(v.frames.filter(f=>f.visible||f.frameId===0).map(f=>send(id,{documentId:f.documentId},'saved-arrival',{run:token,until:r.until})));return armed.every(x=>x===true)&&live();
    };
    // 제목 수정 후에도 같은 이동 요청이다. 동일 미리보기가 남으면 목록 재탐색 없이 이어간다.
    if(r.sync&&(r.sync.phase==='finish'||r.sync.phase==='submitted')){
      const stop=(why='preview-recheck')=>{if(r.titleTrace){r.titleTrace.stop=why;r.titleTrace.recheck='blocked';}revoke(id,token);return fail('제목 단계 이후 목적지 또는 화면을 검증하지 못해 재제출하지 않았어요.');};
      if(!await guard(r.since))return stop();
      const closed=await top('saved-title-closed');
      if(closed==='dialog'&&r.sync.phase==='submitted')return {stage:'title-working',count:r.count,reason:'응답을 기다려요. 제목을 다시 제출하지 않아요.'};
      if(closed!==true)return stop('surface-open');
      if(openList&&v.screen==='saved-rooms'&&!docOf(v)&&r.sync.phase==='submitted'){
        if(await top('saved-title-release')!==true||!live())return stop();
        const hints=[...new Set([r.sync.next,r.sync.old,...(r.titleHints??[])])].slice(0,4);
        if(await top('saved-replan-verified',{hints})!==true)return stop();
        const plan=await top('saved-plan') as {matches?:number}|null;if(!plan)return stop();
        r.sync.phase='verify-list';r.ordinalBase=r.count;r.base=null;r.sample=null;r.found=null;r.subsetProof=false;r.phase='pick';r.searchMode=plan.matches?'priority':'sequential';
        return {stage:'finding',count:r.count,reason:'저장 목록에서 목적지 ID와 제목을 다시 확인해요.'};
      }
      const saved=r.sync,doc=docOf(v),marks=evidence(v.capture);
      const waiting=():Status=>({stage:'title-working',count:r.count,reason:'같은 목적지의 미리보기와 이어하기 버튼이 준비되는지 확인해요. 제목을 다시 제출하지 않아요.'});
      const pending=()=> (saved.readinessChecks=(saved.readinessChecks??0)+1)<=8?waiting():stop();
      if(!r.found)return stop();
      if(v.screen==='loading'||v.screen==='unknown'||saved.phase==='submitted'&&v.screen==='main'&&!openList&&!doc)return pending();
      if(v.screen!=='preview')return stop();
      if(!doc||marks.length<3){saved.refresh=undefined;return pending();}
      if(!atTarget(v)||!sameSample(r.found.marks,marks)&&compareMarks(r.found.marks,marks,true)!=='same')return stop();
      if(doc!==r.found.doc){
        // 교체를 허용하는 유일한 지점은 제출 후 같은 상위 문서의 목적지 미리보기다.
        if(saved.phase!=='submitted')return stop();
        if(!saved.refresh){saved.refresh={doc,marks,at:Date.now()};return waiting();}
        if(saved.refresh.doc!==doc||!sameSample(saved.refresh.marks,marks)&&compareMarks(saved.refresh.marks,marks,true)!=='same')return stop();
        if(Date.now()-saved.refresh.at<SAMPLE_GAP)return waiting();
        r.found={doc,marks,at:Date.now()};
      }
      if(saved.phase==='submitted'){
        const ready=await top('saved-post-title-ready',{doc});
        if(ready==='pending')return pending();
        if(ready!==true)return stop();
      }
      if(r.sync.phase==='submitted')r.syncNote='제목을 제출했지만 같은 대화에 반영됐는지 확인하지 못했어요.';
      if(r.sync.phase==='submitted'&&await top('saved-title-reflected',{next:r.sync.next,doc})===true){
        const p=book.plots.find(p=>p.nodes.some(n=>n.id===r.target));if(!p||!live())return stop();
        await commit(book.revision,async()=>({kind:'sync-verified',plot:p.id,node:r.target,name:r.sync!.next}));r.syncNote=undefined;
      }
      if(await top('saved-title-release')!==true||!live())return stop();
      r.sync=undefined;
      if(!await finishPreview())return stop();
      if(r.titleTrace){r.titleTrace.recheck=r.firstVerifyOnly?'pending':r.finalStarted?'verified':'blocked';if(r.firstVerifyOnly)r.titleTrace.stop='final-response-unconfirmed';else if(!r.finalStarted)r.titleTrace.stop=r.finalTrace?.reason??'final-unverified';}
      return {stage:r.finalStarted?'transition':'found',count:r.count,shape:r.shape,titleTrace:r.titleTrace,finalTrace:r.finalTrace,candidateTrace:r.candidateTrace};
    }
    if(r.titleReturning){
      const stop=()=>{revoke(id,token);return fail('[title-return-unverified] 변경 제출 후 목록 재진입을 검증하지 못했어요. 기존 연결은 변경하지 않았어요.');};
      if(!await guard(r.since))return stop();
      const closed=await top('saved-title-closed');if(closed!==true){if(closed==='dialog')return {stage:'title-working',count:r.count,reason:'제목 제출 응답을 기다려요. 완료를 다시 누르지 않아요.'};return stop();}
      if(openList&&v.screen==='saved-rooms'&&!docOf(v)){
        await top('saved-back-done',{attempt:r.count,ok:true});
        if(await top('saved-begin',{expanded:true,hint:r.reviewTitle,review:true,recheck:true})!==true||!live())return stop();
        r.ordinalBase=r.count;r.sample=null;r.found=null;r.base=null;r.phase='pick';r.titleReturning=false;r.pendingReturn=false;r.searchMode='priority';r.pickedAt=Date.now();
        return {stage:'title-working',count:r.count,reason:'새 목록에서 변경 제목과 동일 대화 ID를 다시 확인하고 있어요.'};
      }
      if(v.screen==='loading'||v.screen==='unknown')return {stage:'title-working',count:r.count,reason:'목록 응답을 기다려요. 완료를 다시 누르지 않아요.'};
      if(v.screen!=='preview'||docOf(v)!==r.found?.doc||!atTarget(v))return stop();
      if(!r.titleBackArmed){
        const armed=await Promise.all(v.frames.filter(f=>f.visible||f.frameId===0).map(f=>send(id,{documentId:f.documentId},'saved-back-arm',{run:token,attempt:r.count})));
        if(!armed.every(x=>x===true)||!live())return stop();r.titleBackArmed=true;
        const automatic=await top('saved-back-auto',{attempt:r.count});if(typeof automatic!=='boolean'||!live())return stop();
      }
      return {stage:'title-working',count:r.count,reason:'제목을 한 번 제출했어요. 목록이 자동으로 열리지 않으면 목록으로 돌아가 주세요. 저장 여부를 재검증해요.'};
    }
    if(r.titleSession){
      const session=r.titleSession,owner=book.plots.flatMap(p=>p.nodes).find(n=>n.id===r.target);
      const note=async()=>{const d=await top('saved-title-diagnostic',{doc:r.found?.doc});return safeFrameNote(d)+safeInputNote(d&&typeof d==='object'&&'input' in d?d.input:null,'top')+dialogNote(d&&typeof d==='object'&&'dialog' in d?d.dialog:null);};
      const sync=r.sync?.phase==='edit';
      const end=async(code:string,optional=false,reason='제목은 변경하지 못했어요.'):Promise<Status>=>{
        const detail=await note(),ctx=await titleContext();if(ctx?.competing&&code==='title-authorization-invalid')code='title-frame-ambiguous';
        const skip=optional&&sync&&!r.reviewTitle&&!r.uncertain&&r.titleStep!=='populated'&&ctx?.ready===true&&
          live()&&v.screen==='preview'&&docOf(v)===r.found?.doc&&atTarget(v)&&await guard(r.since);
        r.titleTrace={reason:code,started:!!r.titleStep&&r.titleStep!=='manual-opener',submitted:r.titleStep==='submitted',submissionUncertain:r.uncertain==='saved-title-apply'&&r.titleStep==='populated',
          targetBound:ctx?.targetBound===true,otherVisible:ctx?.otherVisible===true,otherSameRoom:ctx?.otherSameRoom===true,competing:ctx?.competing===true,
          skip,recheck:skip?'pending':'blocked',stop:skip?'none':!sync?'title-only':ctx?.competing?'frame-competition':ctx?.clear===false?'surface-open':code};
        if(skip){r.titleSession=undefined;r.sync!.phase='finish';r.syncNote=reason;return {stage:'waiting',count:r.count,titleTrace:r.titleTrace};}
        revoke(id,token);return fail('['+code+'] 제타 제목 적용을 멈췄어요. 로컬 갈래와 탐색 제목은 유지돼요.'+detail);};
      if(sync?!owner||!book.syncAllTitles||siteTitle(owner.title)!==session.next||syncProposal(book,owner,session.old)!==session.next:
        !r.reviewTitle||owner?.titles?.pending!==session.next||r.saveTitle!==undefined&&owner.title!==r.saveTitle)return end('title-approval-changed',true);
      const fd=r.found?.doc, visible=!!fd&&v.screen==='preview'&&docOf(v)===fd&&atTarget(v);
      // frames에는 승인된 실제 출처의 직계 문서만 있다. 다른 웹 출처의 iframe은 개수 제한의 대상이 아니다.
      const childFrames=v.frames.filter(f=>f.frameId!==0),original=childFrames.find(f=>f.documentId===fd);
      if(childFrames.length>1&&!session.active&&(await titleContext())?.targetBound!==true)return end('title-frame-ambiguous',true);
      const covered=session.active&&!docOf(v)&&!!original&&!original.visible;
      if(!fd||!original||!visible&&!covered)return end('title-preview-identity');
      if(!await guard(r.since))return end('title-guard-interrupted');
      if(covered){
        // 덮인 기존 자식 문서로 직접 보내 즉시 ID 표본과 정확한 상위 편집 표면을 모두 재검증한다.
        const upper=await top('saved-title-overlay');if(!live())return end('title-overlay-request-expired');
        if(upper!==true){const why=overlayCode('top',upper);return end('title-'+(why.startsWith('frame-')?why:'overlay-'+why));}
        const proof=await frameProof(fd);
        if(!live())return end('title-overlay-request-expired');
        if(proof!==true)return end('title-overlay-'+overlayCode('child',proof));
      }else if(await send(id,{documentId:fd},'saved-title-frame-clear',{run:token})!==true||!live())return end('title-child-surface');
      if(!session.active){
        if(!sync&&r.saveTitle===undefined&&m.kind!=='saved-approve-title')return {stage:'title-review',count:r.count,oldTitle:session.old,newTitle:session.next};
         if((!sync&&(r.saveTitle!==undefined?r.saveTitle!==session.next:m.approvedOld!==session.old||m.approvedNew!==session.next))||await top('saved-title-authorize',{doc:fd,old:session.old,next:session.next,auto:sync||r.saveTitle!==undefined})!==true||!live()){
           return end('title-authorization-invalid',true);
         }session.active=true;
      }
       const latest=await chrome.webNavigation.getFrame({tabId:id,frameId:original.frameId});
       if(!currentDoc(latest,fd,CHILD,0)||!live())return end('title-preview-identity');
       if(sync&&r.titleStep==='populated'){
         const p=book.plots.find(p=>p.nodes.some(n=>n.id===r.target));if(!p||!owner||!live())return end('title-approval-changed');
         await commit(book.revision,async()=>({kind:'sync-submitting',plot:p.id,node:r.target,old:session.old,next:session.next}));
         if(!live())return end('title-request-expired');
       }
       const next=await top('saved-title-apply',{coveredProof:covered});
       if(sync&&['input-unavailable','old-title-mismatch','titles-invalid','titles-equal','submit-control-unsafe','actions-menu-unsafe','edit-dialog-unsafe','field-unsafe'].includes(String(next)))return end('title-'+String(next),true);
       if(sync&&next==='opening-menu'&&(session.menuChecks=(session.menuChecks??0)+1)>8)return end('title-menu-not-observed',true);
       if(!live()||!['manual-opener','opening-menu','dialog','populated','submitted'].includes(String(next)))return end('title-'+(['manual-pair-expired','manual-menu-scope','actions-menu-unsafe','edit-dialog-unsafe','field-unsafe','old-title-mismatch','input-unavailable','submit-revalidation','run-expired','guard-lost','page-hidden','picker-ownership-lost','frame-replaced','frame-ambiguous','frame-unbound','overlay-top-membership','overlay-top-structure','overlay-top-competing','overlay-top-stage','overlay-proof-missing','overlay-obstruction','titles-invalid','titles-equal','submit-control-unsafe'].includes(String(next))||dialogCode(next)?next:(r.titleStep??'opener')+'-unverified'));r.titleStep=String(next);
      if(sync&&next==='manual-opener'){const diag=await top('saved-title-diagnostic',{doc:fd}),op=diag&&typeof diag==='object'&&'opener' in diag?String(diag.opener):'';
        return end('title-opener-'+(['target','scope','missing','duplicate','name','conflict','control','occluded'].includes(op)?op:'unverified'),true,skippedOpener(diag));}
      if(sync&&next==='submitted'){const ctx=await titleContext();
        r.titleTrace={reason:'submitted',started:true,submitted:true,submissionUncertain:false,targetBound:ctx?.targetBound===true,otherVisible:ctx?.otherVisible===true,otherSameRoom:ctx?.otherSameRoom===true,competing:ctx?.competing===true,skip:false,recheck:'pending',stop:'none'};
        r.titleSession=undefined;r.sync!.phase='submitted';return {stage:'title-working',count:r.count,reason:'제목을 한 번 제출했어요. 이동할 대화를 다시 확인해요.'};}
      if(next==='submitted'){r.titleSession=undefined;r.verifyTitleOnly=true;r.titleReturning=true;r.titleSubmittedAt=Date.now();return {stage:'title-working',count:r.count,reason:'완료를 한 번 눌렀어요. 목록에서 변경 결과를 재검증하기 전에는 기록을 바꾸지 않아요.'};}
       return {stage:'title-working',count:r.count,reason:next==='opening-menu'?'[title-opener-invoked] 검증된 메뉴 버튼을 한 번 눌렀어요.':next==='manual-opener'?'[title-opener-manual] 확인한 저장 항목의 ⋮를 직접 열어 주세요. 버튼이 불분명하면 제목은 변경하지 않아요.'+await note():'['+'title-'+String(next)+'] 같은 대화와 제목 수정창을 다시 확인하고 있어요.'};
    }
    if(r.preflight){
      const surface=await send<SafeSurface>(id,{documentId:root},'saved-surface',{run:token,until:r.until});
      if(!surface&&grace&&live())return {stage:'waiting',count:r.count};
      if(!surface||!['clear','unclassified','save'].includes(surface.notice)||!Array.isArray(surface.clicks)||!live()){revoke(id,token);return fail('화면 진단을 확인할 수 없어요.');}
      const child=docOf(v),sub=child?await send<SafeSurface>(id,{documentId:child},'saved-surface',{run:token,until:r.until}):null;
      if(child&&!sub&&grace&&live())return {stage:'waiting',count:r.count};
      if(child&&(!sub||!['clear','unclassified','save'].includes(sub.notice)||!Array.isArray(sub.clicks))||!live()){revoke(id,token);return fail('현재 표시된 프레임의 안전 상태를 확인할 수 없어요.');}
      diagnostic=sub?{...surface,child:sub}:surface;
      const notices=[surface.notice,sub?.notice],notice=notices.includes('unclassified')?'unclassified':notices.includes('save')?'save':'clear';
      const right=surface.rightMenu===true;
      if((right&&(r.armed||openList||r.phase!=='pick'||!r.originDoc)||sub?.rightMenu)){revoke(id,token);return {...fail('이 단계에서 예상하지 않은 메뉴예요.'),diagnostic};}
      const sourceVisible=!!r.originDoc&&v.screen==='chat'&&child===r.originDoc;
      const originInfo=v.frames.find(f=>f.frameId===r.originFrame&&f.documentId===r.originDoc),subs=v.frames.filter(f=>f.frameId!==0);
      const sourceCovered=!!originInfo?.covered&&!child;
      if(notice==='unclassified'&&surface.manualMenuHint===true&&surface.notice==='unclassified'&&(!sub||sub.notice==='clear')&&
        r.manualOpen&&r.phase==='pick'&&!r.armed&&!openList&&(sourceVisible||sourceCovered)){
        return {stage:'manual-menu',count:r.count,diagnostic,reason:'메뉴 문구는 확인했지만 누를 버튼 구조는 미검증이에요. 제타 메뉴의 이어하기를 직접 누르면 같은 요청을 계속해요.'};
      }
      if(r.firstVerifyOnly&&r.phase==='arrive'&&v.screen!=='chat'){
        if(notice!=='clear'||v.screen==='preview'){revoke(id,token);return fail('이전 동작의 응답이 불명확해 다시 누르지 않았어요. 제타의 현재 대화·저장 목록을 확인해 주세요.');}
        return {stage:'waiting',count:r.count,reason:'응답이 없어 이동 결과만 확인해요.'};
      }
      if(r.autoAttempt&&r.phase==='arrive'&&!r.rebound&&v.screen!=='chat'&&r.found){
        const probe=await top('saved-first-probe');
        if(probe==='blocked'||sub&&sub.notice!=='clear'){revoke(id,token);return fail('저장 공간 또는 예상 밖 확인창을 직접 확인해 주세요. 다시 제출하지 않았어요.');}
        if(probe==='present'){
          const fd=r.found.doc,frames=v.frames.filter(f=>f.frameId!==0),original=frames.find(f=>f.documentId===fd);
          if(!original||frames.some(f=>f!==original&&f.visible)||!await guard(r.since)||await frameProof(fd,shortTrip&&r.found.marks.length<3)!==true||
            !book.plots.some(p=>p.nodes.some(n=>n.id===r.originNode&&n.title===r.originName))){revoke(id,token);return fail('저장 직전 출발 이야기 또는 목적지 미리보기를 확인하지 못했어요.');}
          if(r.firstFilled)r.manualAt=Date.now();
          const step=await top('saved-first-step',{doc:fd,requireBinding:frames.length>1});
          if(step===null){r.firstVerifyOnly=true;r.uncertain=undefined;return {stage:'waiting',count:r.count,reason:'저장 응답이 없어 결과만 확인해요.'};}
          if(step==='filled')r.firstFilled=true;
          if(!['saved','filled','submitted','waiting'].includes(String(step))){revoke(id,token);return fail('저장 결과 또는 확인창 구조를 확인할 수 없어 중단했어요. 다시 제출하지 않아요.');}
          if(step==='submitted'){r.firstSubmitted=true;r.firstFilled=false;}
          return {stage:'transition',count:r.count,reason:step==='submitted'?'출발 제목을 제출했어요. 도착을 확인하고 있어요.':'출발 이야기 보존 절차를 확인하고 있어요.'};
        }
      }
      if(r.phase==='arrive'&&notice!=='clear'){
        if(notice==='unclassified')r.unknownDialog=true;
        if(!r.pausedForDialog){r.pausedForDialog=true;r.until=Date.now()+60000;expireSaved(id,r);}
        return {stage:'save-check',count:r.count,diagnostic,reason:notice==='save'?'제타 저장 확인을 직접 처리해 주세요. 확장은 어느 항목도 선택하지 않아요.':'확인창의 종류는 미검증이에요. 직접 확인해 주세요. 창이 닫혀도 이 요청은 자동으로 재개하지 않아요.'};
      }
      if(r.unknownDialog){revoke(id,token);return {...fail('미확인 창이 닫혀 자동 탐색을 종료했어요. 수동 찾기를 이용해 주세요.'),diagnostic};}
      if(notice!=='clear'){revoke(id,token);return {...fail('예상 밖 확인창이 있어 중단했어요.'),diagnostic};}
      if(!r.armed&&!openList){
        const covered=right&&sourceCovered;
        const connected=!!r.originDoc&&r.originFrame!=null&&currentDoc(await chrome.webNavigation.getFrame({tabId:id,frameId:r.originFrame}),r.originDoc,CHILD,0);
        const diag=(why:string)=>' ['+why+'; origin='+!!r.originDoc+'; connected='+connected+'; child='+(!child?'unknown':child===r.originDoc?'same':'changed')+'; screen='+v.screen+'; menu='+right+'; visible='+sourceVisible+'; covered='+sourceCovered+'; frames='+subs.length+'; candidates='+subs.filter(f=>f.visible).length+'; roomBlocked='+!!v.roomBlocked+'; step='+(r.menuClickedAt!==undefined?'after':'before')+']';
        if(!connected||child&&child!==r.originDoc||subs.some(f=>f.visible&&f.documentId!==r.originDoc)){revoke(id,token);return {...fail('출발 대화 문서가 바뀌었어요.'+diag('source-replaced-or-competing')),diagnostic};}
        if(!covered&&!sourceVisible){
          if((r.sourceMisses=(r.sourceMisses??0)+1)<=8)return {stage:'opening',count:r.count,diagnostic,reason:'같은 출발 문서가 다시 보이거나 메뉴가 열리기를 기다려요.'};
          revoke(id,token);return {...fail('출발 문서는 연결돼 있지만 화면을 확인할 수 없어요.'+diag('source-not-observable')),diagnostic};
        }
        r.sourceMisses=0;
        if(r.originNode&&sourceVisible){
          if(r.sourceProof){if(!sameSourceRows(r.sourceProof,v))return rejectSource('source-sample-changed');}
          else if(journeyMatch(book,r.originNode,v.capture,shortTrip).id!==r.originNode)return rejectSource('legacy-message-mismatch');
        }
        if(r.menuClickedAt!==undefined&&!right){
          // 매 단계 메뉴 구조를 다시 확인한다. 같은 버튼을 다시 누르지 않는다.
          return {stage:'opening',count:r.count,diagnostic,reason:'메뉴 버튼을 한 번 눌렀어요. 우측 메뉴 구성을 확인하고 있어요.'};
        }
        if(r.manualOpen&&!right)return {stage:'manual-menu',count:r.count,diagnostic};
        if(!await guard(Date.now())){revoke(id,token);return fail('직접 조작 또는 화면 변화가 감지됐어요.');}
        // 메뉴를 열기 직전에도 출발 상위 주소가 유지되는지 로컬 지문으로 비교한다.
        // 메뉴/미리보기의 주소를 새로운 활성 방 지문으로 발급하거나 부모 관계로 사용하지 않는다.
        if(r.originRoomKey){const [topNow,tabNow]=await Promise.all([chrome.webNavigation.getFrame({tabId:id,frameId:0}),chrome.tabs.get(id)]);
          if(!currentDoc(topNow,root,TOP,-1)||tabNow.windowId!==r.window||topNow!.url!==tabNow.url||tabNow.pendingUrl&&tabNow.pendingUrl!==tabNow.url||
            (roomUuid(topNow!.url)?await roomFingerprint(topNow!.url)!==r.originRoomKey:!right)||!live()||await gateReason(m.windowId,id)){revoke(id,token);return fail('출발 대화가 바뀌었어요. 현재 대화에서 다시 이동해 주세요.');}}
        // 다음 메뉴 단계에서만 비대기 보강을 한 번 더 시도한다. 덮인 채팅에서 새 증거를 만들지는 않는다.
        const proof=r.sourceProof;
        if(m.kind!=='saved-start'&&proof&&!proof.retried&&r.sourceTrace&&['busy','changed','failed'].includes(r.sourceTrace.learn)){
          proof.retried=true;
          const latest=await readBook(),owner=r.originNode!,key=r.originRoomKey!,plot=latest.plots.find(p=>p.nodes.some(n=>n.id===owner));
          if(!plot||!sourceRecord(latest,owner,r.originName,key,r.target,proof.marks))return rejectSource('source-record');
          const n=plot.nodes.find(n=>n.id===owner)!,next=verifiedRoomMarks(latest.plots,owner,key,proof.marks,proof.marks);
          if(!live()||branchIntents.has(id))return rejectSource('request-changed');
          if(next&&!sameSample(next,n.marks)){
            const result=await tryLearn(latest.revision,async()=>{
              if(!live()||branchIntents.has(id))throw Error();
              return {kind:'learn',node:owner,plot:plot.id,prior:proof.marks,marks:proof.marks,roomKey:key,high:proof.marks.at(-1)!.i};
            });
            r.sourceTrace.learn=result.status;
          }else r.sourceTrace.learn=next?'not-needed':'not-applicable';
        }
        const step=await top('saved-open',{back:null,sourceChat:sourceVisible&&!right,originChecked:sourceVisible||covered});if(!live()||!['started','manual','waiting'].includes(String(step))){revoke(id,token);return fail('메뉴 응답을 확인하지 못했어요.');}
        if(step==='started'&&!right)r.menuClickedAt=Date.now();
        if(step==='manual'){r.manualOpen=true;await Promise.all(v.frames.map(f=>send(id,{documentId:f.documentId},'saved-release',{run:token})));} 
        return {stage:step==='manual'?'manual-menu':'opening',count:r.count,sourceTrace:r.sourceTrace,diagnostic};
      }
    }
    if(!r.armed&&(m.kind==='saved-start'||r.preflight)){
      if(r.preflight)r.since=Date.now();
      if(!await guard(r.since)||await top('saved-begin',{expanded:r.preflight===true,...(r.titleHints?.length?{hint:r.titleHints[0],hints:r.titleHints}:{}),...(r.reviewTitle||book.syncAllTitles&&r.preflight?{review:true}:{})})!==true){revoke(id,token);return {...fail('표시된 본문과 별도 메뉴를 확인할 수 없어요.'),diagnostic};}
      r.armed=true;
      if(r.titleHints?.length){const plan=await top('saved-plan') as {matches:number}|null;r.searchMode=plan&&plan.matches>0?'priority':'sequential';}
    }
    const backStatus=(stage:Status['stage'],reason?:string):Status=>({stage,count:r.count,reason,listTrace:r.listTrace,diagnostic,returnTrace:r.returnTrace,candidateTrace:r.candidateTrace});
    const stopBack=(code:string)=>{if(r.returnTrace)r.returnTrace={...r.returnTrace,result:code};
      const message=code==='return-loading-stalled'?'복귀한 목록 로딩에 변화가 없어 멈췄어요. 추가 대화 유무는 확인하지 못했어요.':'복귀를 확인할 수 없어 중단했어요: '+code;
      const out=backStatus('stopped',message);rememberStop(id,r,message,out);revoke(id,token);return out;};
    async function returnStep():Promise<Status|null>{
      const trace=r!.returnTrace,attempt=r!.count,doc=docOf(v);
      if(!trace||!live())return stopBack('return-expired');
      if(!await guard(r!.since))return stopBack('return-guard-rejected');
      if(openList&&v.screen==='saved-rooms'&&!doc){
        const result=stepCode(await top('saved-rebind',{attempt,details:true}));
        if(result==='loading'&&live())return loadingStalled(r!,Date.now())?stopBack('return-loading-stalled'):backStatus('finding','다음 대화를 불러오고 있어요.');
        r!.loadingIdle=undefined;
        if(!live()||result!=='same-list'&&result!=='rebuilt-list'){
          const known=['return-expired','unsafe-list','ambiguous-rows','changed-rows','reordered-rows'];
          return stopBack(known.includes(String(result))?String(result):'return-rebind-rejected');}
        r!.returnTrace={...trace,result};await top('saved-back-done',{attempt,ok:true});
        if(!live())return stopBack('return-expired');
        r!.pendingReturn=false;r!.backStarted=false;r!.manualBack=false;r!.backClickedAt=undefined;
        return backStatus('finding','저장 목록 복귀를 확인했어요. 다음 항목으로 계속해요.');
      }

      if(v.screen==='loading'||v.screen==='unknown')return backStatus('opening','목록 복귀 화면을 확인하고 있어요.');
      if(v.screen!=='preview'||!doc||doc!==r!.sample?.doc||!r!.sample||
        compareMarks(r!.sample.marks,evidence(v.capture))!=='same')return stopBack('preview-changed');
      if(!r!.backStarted){
        const armed=await Promise.all(v.frames.filter(f=>f.visible||f.frameId===0).map(f=>send(id,{documentId:f.documentId},'saved-back-arm',{run:token,attempt})));
        if(!armed.every(k=>k===true)||!live())return stopBack('return-arm-rejected');
        r!.backStarted=true;
        const auto=await top('saved-back-auto',{attempt});
        if(typeof auto!=='boolean'||!live())return stopBack('return-control-unavailable');
        r!.manualBack=!auto;if(auto)r!.backClickedAt=Date.now();
        r!.returnTrace={...r!.returnTrace!,mode:auto?'auto':'manual',result:auto?'auto-invoked':'await-manual'};
      }
      return backStatus(r!.manualBack?'manual-return':'opening',r!.manualBack?'미리보기가 달라요. 제타에서 목록으로 한 번 돌아가면 같은 요청을 계속해요.':'검증된 복귀 버튼을 한 번 눌렀어요. 목록을 기다려요.');
    }
    if(r.pendingReturn&&r.preflight){const back=await returnStep();if(back)return back;}
    else if(r.pendingReturn&&openList){r.pendingReturn=false;}
    const result=await advance(r,v,book,{
      live,now:Date.now,valid:async()=>{
        if(!await guard(r.since))return false;
        const ok=await top(r.phase==='preview'&&(!openList||r.preflight)?'saved-owned':'saved-valid')===true;
        if(!ok&&r.phase==='pick'&&live()){
          const trace=await top('saved-list-trace');stepCode({decision:'unsafe',trace});
        }
        return ok;
      },
      pick:async ordinal=>live()&&!(await gateReason(m.windowId,id))&&live()?stepCode(await send(id,{documentId:root},'saved-next',{run:token,ordinal:ordinal-(r.ordinalBase??0),details:true})):null,
      release:async()=>{expireSaved(id,r);
        const fresh=await query(id,m.windowId,true);if(!live()||!sameFoundPreview(fresh)||!await guard(r.since))return false;
        if(!r.count&&r.preflight&&!r.reviewTitle&&book.syncAllTitles)r.syncNote='목록에서 이 미리보기의 기존 제목을 확인하지 못해 변경을 건너뛰었어요.';
        if(r.count){const meta=await top('saved-plan',{review:true}) as {source?:number;title?:string}|null;
          const plot=book.plots.find(p=>p.nodes.some(n=>n.id===r.target)),node=plot?.nodes.find(n=>n.id===r.target);
          if(!r.reviewTitle&&r.preflight&&plot&&node&&r.sync?.phase!=='verify-list'){
            const next=meta?.title&&syncProposal(book,node,meta.title);
            if(next&&meta?.title&&r.found!.marks.length>=3){r.sync={phase:'edit',old:meta.title,next};r.titleSession={old:meta.title,next,active:false};return true;}
            r.syncNote=next&&r.found!.marks.length<3?'짧은 미리보기에서는 자동 제목 수정을 건너뛰었어요.':skippedSync(book,node,meta?.title);
          }
          if(r.sync?.phase==='verify-list'){
            if(!plot||!meta?.title||!live())return false;
            if(meta?.title===r.sync.next){await commit(book.revision,async()=>({kind:'sync-verified',plot:plot.id,node:r.target,name:r.sync!.next}));r.syncNote=undefined;}
            else r.syncNote=meta.title===r.sync.old?'같은 대화에서 이전 제목이 확인되어 변경을 재제출하지 않았어요.':'같은 대화에서 다른 제목이 확인되어 변경을 재제출하지 않았어요.';r.sync=undefined;
          }else if(!r.reviewTitle&&r.originNode&&plot&&node&&meta?.title&&meta.title.trim()===meta.title&&!/[\u0000-\u001f\u007f]/.test(meta.title)&&meta.title.length<=120&&
            (node.firstSave?.status!=='verified'||node.firstSave.name!==meta.title||node.titles?.pending===meta.title)&&live())await commit(book.revision,async()=>({kind:'first-save-state',plot:plot.id,node:r.target,name:meta.title!,verified:true}));
          if(!live())return false;if(Number.isSafeInteger(meta?.source)&&meta!.source!>=0)r.sourcePosition=meta!.source!+1;}
        r.matchedMs=Date.now()-(r.began??checkStarted);
        if(r.reviewTitle)return true; // 제목 안내 중에는 이어하기를 호출하지 않는다.
        return finishPreview();},
      jump:async doc=>{
        const sc=book.plots.flatMap(p=>p.scenes).find(s=>s.id===r.checkpoint&&s.node===r.target);
        const n=book.plots.flatMap(p=>p.nodes).find(n=>n.id===r.target);
        const trace=r.arrivalTrace,reject=(reason:string)=>{if(trace){trace.decision='rejected';trace.reason=reason;}return 'unverified' as const;};
        if(!n||!v.capture||!await guard(checkStarted)||await top('saved-landing')!==true||!live())return reject('landing-surface');
        if(r.checkpoint===null){
          const keyed=!!trace,frame=v.selectedFrameId;
          const actual=(d:Dashboard)=>d.tabId===id&&rootOf(d)===root&&d.screen==='chat'&&d.capture?.screen==='chat'&&d.capture.visible&&
            frame!==null&&d.selectedFrameId===frame&&docOf(d)===doc&&d.frames.filter(f=>f.frameId!==0&&f.visible).length===1&&
            !d.branchPending&&!d.loadingGap&&!d.menuPending&&!d.displayOrigin;
          // 일반 query는 탐색 중 roomKey를 발급하지 않는다. 실제 활성 문서에 직접 묶은 지문만 두 번 확인한다.
          const roomBinding=async()=>{
            if(frame===null)return {state:'document',key:null};
            const [topKey,clear,tab,upper,child]=await Promise.all([top('room-active-key'),send(id,{documentId:doc},'room-chat-clear'),chrome.tabs.get(id),
              chrome.webNavigation.getFrame({tabId:id,frameId:0}),chrome.webNavigation.getFrame({tabId:id,frameId:frame})]);
            if(!live()||!currentDoc(upper,root,TOP,-1)||!currentDoc(child,doc,CHILD,0)||tab.windowId!==r.window||tab.pendingUrl&&tab.pendingUrl!==tab.url)return {state:'document',key:null};
            const address=await roomFingerprint(tab.url);
            if(clear===false||address&&digest(topKey)&&topKey!==address)return {state:'conflict',key:null};
            if(clear!==true||!digest(topKey)||!address||upper!.url!==tab.url)return {state:'pending',key:null};
            return {state:'bound',key:topKey};
          };
          const current=keyed?sourceRows(v):[];
          if(trace){
            if(r.arrivalKey&&n.roomKey!==r.arrivalKey)return reject('destination-binding-changed');
            if(!trace.keyUnique)return reject('duplicate-key');
            if(!actual(v)||doc===r.originDoc)return reject('chat-document');
            const {state,key}=await roomBinding();trace.keyMatched=key?key===n.roomKey:null;
            if(state==='pending'){trace.reason='room-binding-pending';return 'waiting';}
            if(!key||!trace.keyMatched)return reject(key?'wrong-room':'room-binding');
            trace.foreignOwner=compareSourceHistory(book,r.target,current).foreign.size>0;
            if(trace.foreignOwner)return reject('foreign-owner');
            if(!current.length||current.length<3&&shortSourceNode(book.plots,current,key)!==n.id)return 'waiting';
          }
          const landed=await query(id,m.windowId,true);
          if(trace&&live()&&rootOf(landed)===root&&!landed.branchPending&&!landed.menuPending&&!landed.displayOrigin&&
            (landed.screen==='loading'||landed.screen==='unknown'||landed.screen==='main'||landed.screen==='chat'&&!landed.capture?.rows.some(row=>!row.special))&&
            (!docOf(landed)||docOf(landed)===doc)&&frame!==null&&currentDoc(await chrome.webNavigation.getFrame({tabId:id,frameId:frame}),doc,CHILD,0)){
            trace.reason='active-render-pending';return 'waiting';
          }
          if(!live()||rootOf(landed)!==root||docOf(landed)!==doc||landed.screen!=='chat')return reject('document-changed');
          if(trace){
            if(!actual(landed))return reject('chat-document');
            trace.independent=sameSourceRows(sourceProofFor(v,current),landed)?'unchanged':'changed';
            if(trace.independent!=='unchanged')return reject('active-sample-changed');
            const latest=await readBook(),owners=latest.plots.flatMap(p=>p.nodes).filter(q=>q.roomKey===n.roomKey);
            trace.keyUnique=owners.length===1&&owners[0].id===n.id;
            if(!trace.keyUnique)return reject('destination-binding-changed');
            trace.foreignOwner=compareSourceHistory(latest,r.target,current).foreign.size>0;
            if(trace.foreignOwner)return reject('foreign-owner');
            if(!confirmedContinuation(r)&&(!atTarget(v)||!atTarget(landed)))return reject('preview-unverified');
            const {state,key}=await roomBinding();trace.keyMatched=key?key===n.roomKey:null;
            if(state==='pending'){trace.reason='room-binding-pending';return 'waiting';}
            if(!key||!trace.keyMatched||activeRoom(latest.plots,current,key).id!==n.id)return reject(key&&!trace.keyMatched?'wrong-room':'active-room-mismatch');
          }else{
            // 지문 없는 기존 기록 및 수동 이동은 기존 메시지 일치 근거를 유지한다.
            if(!atTarget(v)||!atTarget(landed))return reject('message-mismatch');
            if(n.roomKey){
              const {state,key}=await roomBinding();if(state==='document')return reject('document-binding');
              if(key&&key!==n.roomKey)return reject('wrong-room');
            }
          }
          if(await top('saved-landing')!==true||!live())return reject('landing-surface');
          if(trace){trace.decision='arrived';trace.reason='active-room-confirmed';}return 'arrived';
        }
        if(!sc)return 'unverified';
        if(!v.capture.rows.some(row=>row.index===sc.index))return 'offscreen';
        if(!sameRow(atRow(v.capture,sc.index),sc))return 'changed';
        return (await send<'moved'|'offscreen'|'changed'|'unverified'>(id,{documentId:doc},'scene-jump',
          {run:token,marks:compareMarks(sc.witness,evidence(v.capture))==='same'?sc.witness:n.marks,proof:{index:sc.index,idHash:sc.idHash,textHash:sc.textHash}}))??'unverified';
      }
    });
    if(r.preflight&&r.pendingReturn&&result.stage==='finding'){
      r.returnTrace={attempt:r.count,mode:'manual',result:r.candidateTrace?.decision==='unverified-skip'?'unverified-skip':'mismatch-confirmed'};
      return await returnStep()??backStatus('finding');
    }
    if(result.stage==='found'&&r.sync?.phase==='edit')return {stage:'title-working',count:r.count,reason:'같은 미리보기에서 목적지 이야기 이름을 적용해요.'};
    if(result.stage==='found'&&r.reviewTitle){
      const plan=await top('saved-plan',{review:true}) as {title?:string|null;source?:number|null}|null;
      const node=book.plots.flatMap(p=>p.nodes).find(n=>n.id===r.target),approved=r.reviewTitle;
      if(!live()||node?.titles?.pending!==approved||!r.count||!plan?.title){revoke(id,token);return fail('원래 목록에서 이 대화의 제목을 직접 확인할 수 없어요. 저장 목록에서 다시 시작해 주세요.');}
      const owner=book.plots.find(p=>p.nodes.some(n=>n.id===r.target))!;
      if(plan.title===approved){await commit(book.revision,async()=>{
        const currentView=await query(id,m.windowId,true);
        if(!live()||rootOf(currentView)!==root||currentView.screen!=='preview'||docOf(currentView)!==r.found?.doc||!atTarget(currentView)||!await guard(r.since))throw Error();
        return {kind:'title-verified',plot:owner.id,node:r.target,approved};
      });}
      if(r.verifyTitleOnly&&plan.title!==approved){revoke(id,token);return fail('[title-not-reflected] 같은 대화에서 변경 제목이 확인되지 않아 연결을 바꾸지 않았어요. 다시 제출하지 않아요.');}
      if(plan.title===approved){const result:Status={stage:'title-confirmed',count:r.count,searchMode:r.searchMode,elapsedMs:Date.now()-(r.began??checkStarted)};rememberStop(id,r,'',result);revoke(id,token);return result;}
      r.titleSession={old:plan.title,next:approved,active:false};return {stage:r.saveTitle!==undefined?'title-working':'title-review',count:r.count,newTitle:approved,oldTitle:plan.title,searchMode:r.searchMode,elapsedMs:Date.now()-(r.began??checkStarted)};
    }
    if(['moved','arrived','offscreen','changed'].includes(result.stage)&&live()){
      if(r.firstSubmitted&&r.originNode&&r.originName){
        const b=await readBook(),plot=b.plots.find(p=>p.nodes.some(n=>n.id===r.originNode&&n.title===r.originName));
        if(plot&&live())await commit(b.revision,async()=>({kind:'first-save-state',plot:plot.id,node:r.originNode!,name:siteTitle(r.originName!),verified:false}));
      }
      await top('saved-protection-landed');const observed=safeProtection(await top('saved-protection-read'));const previous=finishedTraces.get(id);
      const data=observed?.before?observed:previous?.run===token?previous.data:null;
      if(data&&live()){finishedTraces.set(id,{run:token,root,until:Date.now()+120000,data:{...data,destinationVerified:true,preservation:'unverified',outcome:data.outcome==='transition-unconfirmed'?'arrival-without-observed-prompt':data.outcome}});}
    }
    if(!live())return returnStops.get(token)?.out??fail('요청이 취소됐어요.');
    const out:Status={...result,arrivalTrace:r.arrivalTrace,sourceTrace:r.sourceTrace,listTrace:r.listTrace,titleTrace:r.titleTrace,finalTrace:r.finalTrace,candidateTrace:r.candidateTrace,sequentialPosition:r.sourcePosition,nextPollMs:result.stage==='preview'&&r.sample?800:undefined,elapsedMs:r.matchedMs??(Date.now()-(r.began??checkStarted)),searchMode:r.searchMode??'sequential',...(r.returnTrace?{returnTrace:r.returnTrace}:{}),...(r.finalStarted&&result.stage==='found'?{stage:'transition' as const}:{}),...(diagnostic?{diagnostic}:{})};
    if(['stopped','moved','arrived','changed','offscreen'].includes(out.stage)){if(r.syncNote)out.reason=[out.reason,r.syncNote].filter(Boolean).join(' ');rememberStop(id,r,'',out);revoke(id,token);}return out;
  }catch(error){if(error===changedSource)return rejectSource('source-or-destination-record');if(error===suspended)return pauseStatus(r);revoke(id,token);return fail('화면 검증에 실패해 자동 탐색을 중단했어요.');}
}
async function handle(m:{expectedOrigin?:string;expectedOriginDoc?:string;kind:string;windowId:number;enabled?:boolean;expectedTabId?:number;force?:boolean;checkpoint?:string;node?:string;expectedDoc?:string;run?:string;preserved?:boolean;automatic?:boolean;reviewTitle?:boolean;saveTitle?:string;verifyOnly?:boolean;sequential?:boolean}) {
  if(m.kind==='saved-cancel'&&typeof m.run==='string'&&typeof m.expectedTabId==='number'){revoke(m.expectedTabId,m.run);return null;}
  const id=await activeId(m.windowId);
  if(m.kind==='toggle' && m.enabled===false && typeof m.expectedTabId==='number'){
    // 클릭 시점에 확인한 대상만 중지한다. 그 사이에 바뀐 활성 탭으로 중지를 돌리지 않는다.
    const target=m.expectedTabId;
    if(target!==id && (await chrome.tabs.get(target)).windowId!==m.windowId)throw Error();
    const traveling=runs.get(target);if(traveling)revoke(target,traveling.token);
    if(traceTabs.has(target))endTrace(traceFor(target),'대화 전환','사용자 관찰 중지');finishBranch(target);pause(target,undefined,true);
    return exclusive(target,async()=>{pause(target,undefined,true);cancelExpiry(target);await chrome.storage.session.remove([reviewKey(target)]);await chrome.storage.session.set({[key(target)]:false});return null;});
  }
  if(m.kind.startsWith('saved-')&&m.kind!=='saved-title-probe'&&typeof m.expectedTabId==='number'&&m.expectedTabId!==id){
    const r=runs.get(m.expectedTabId);if(r&&r.token===m.run&&r.window===m.windowId){suspendRun(m.expectedTabId,r);return pauseStatus(r);}
  }
  if(id===null){if(m.kind==='query')return staleDashboard('tab-not-active');throw Error();}
  return exclusive(id,async()=>{
    if(m.kind==='query') {
      if(m.force && m.expectedTabId!=null && id!==m.expectedTabId) throw Error();
      return query(id,m.windowId,m.force===true);
    }
    if(id!==m.expectedTabId || (await activeId(m.windowId))!==id) throw Error();
    if(m.kind==='saved-title-probe'){
      if(await gateReason(m.windowId,id))return null;
      const id0=await chrome.webNavigation.getFrame({tabId:id,frameId:0});
      if(!id0||!currentDoc(id0,id0.documentId,TOP,-1))return null;
      const root={documentId:id0.documentId};
      const docs=await chrome.webNavigation.getAllFrames({tabId:id});
      const children=(docs??[]).filter(f=>currentDoc(f,f.documentId,CHILD,0));
      const recs=children.length<=32?children.map(f=>({f,t:crypto.randomUUID()})):[];
      const top=await send<import('../../zeta/titleProbe').TitleProbe>(id,root,'saved-title-probe');
      let frame:typeof top=null,frameReason='no-visible-frame';
      if(recs.length&&await send(id,root,'diag-arm',{tokens:recs.map(r=>r.t)})){
        await Promise.all(recs.map(({f,t})=>send(id,{documentId:f.documentId},'probe',{token:t})));
        type Hits={hits:string[];unbound:boolean};const found=await send<Hits>(id,root,'diag-bound');
        const chosen=found&&!found.unbound&&found.hits?.length===1?recs.find(r=>r.t===found.hits[0]):null;
        if(chosen){const sample=await send<typeof top>(id,{documentId:chosen.f.documentId},'saved-title-probe');
          const [same,hits]=await Promise.all([chrome.webNavigation.getFrame({tabId:id,frameId:chosen.f.frameId}),send<Hits>(id,root,'diag-bound')]);
          if(currentDoc(same,chosen.f.documentId,CHILD,0)&&hits&&!hits.unbound&&hits.hits?.length===1&&hits.hits[0]===chosen.t){frame=sample;frameReason=sample?'sampled':'content-unavailable';}else frameReason='frame-changed';
        }else frameReason=found?.unbound||Number(found?.hits?.length)>1?'ambiguous-frame':'no-visible-frame';
      }else if(children.length)frameReason='frame-unavailable';
      const sameChild=children.length===1&&currentDoc(await chrome.webNavigation.getFrame({tabId:id,frameId:children[0].frameId}),children[0].documentId,CHILD,0);
      const membership=safeMembershipPair(await send(id,root,'saved-title-membership',{probeToken:sameChild?recs[0]?.t:undefined}));
      const protection=await send<ReturnType<import('../../zeta/protectionTrace').ProtectionTrace['read']>>(id,root,'saved-protection-read');
      const again=await chrome.webNavigation.getFrame({tabId:id,frameId:0});
      return currentDoc(again,id0.documentId,TOP,-1)&&!(await gateReason(m.windowId,id))?{top,frame,frameReason,membership,protection:(()=>{const x=finishedTraces.get(id);return x&&x.root===id0.documentId&&x.until>Date.now()&&(x.data.destinationVerified||!protection)?x.data:protection;})()}:null;
    }
    if(m.kind==='saved-start'||m.kind==='saved-step'||m.kind==='saved-approve-title'||m.kind==='saved-result')return savedStep(id,m);
    if(m.kind==='scene-jump'){
      const book=await readBook(),plot=book.plots.find(p=>p.scenes.some(s=>s.id===m.checkpoint)),s=plot?.scenes.find(s=>s.id===m.checkpoint);
      if(!s||!plot)return 'unverified';
      const fresh=await query(id,m.windowId,true),doc=fresh.frames.find(f=>f.frameId===fresh.selectedFrameId);
      const owner=plot.nodes.find(n=>n.id===s.node);
      if(!doc||doc.frameId===0||doc.documentId!==m.expectedDoc||fresh.screen!=='chat'||fresh.roomBlocked||fresh.branchPending||!owner||
        locate(book.plots,evidence(fresh.capture)).id!==owner.id)return 'unverified';
      if(!fresh.capture?.rows.some(r=>r.index===s.index))return 'offscreen';
      if(!sameRow(atRow(fresh.capture,s.index),s))return 'changed';
      if(await gateReason(m.windowId,id))return 'unverified';
      return (await send(id,{documentId:doc.documentId},'scene-jump',{marks:compareMarks(s.witness,evidence(fresh.capture))==='same'?s.witness:owner.marks,proof:{index:s.index,idHash:s.idHash,textHash:s.textHash}}))??'unverified';
    }
    if(m.kind==='review-clear'){const b=branches.get(id);if(b)b.product=undefined;cancelExpiry(id);await chrome.storage.session.remove(reviewKey(id));return null;}
    if(m.kind==='branch-reset'){finishBranch(id);clearBranch(id);return null;}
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
  if(sender.id===chrome.runtime.id&&sender.tab?.id!=null&&m?.protocol==='zeta-manual-hop-1'){
    const id=sender.tab.id,r=runs.get(id),data=safeProtection(m.trace);
    if(r&&r.token===m.run&&r.window===sender.tab.windowId&&(!sender.documentLifecycle||sender.documentLifecycle==='active')&&r.phase==='arrive'&&!r.reviewTitle&&r.shape?.control==='verified-structure'&&r.until>Date.now()&&sender.frameId===0&&sender.documentId===r.root&&sender.url&&origin(sender.url)===TOP&&data?.before&&data.destinationVerified===false){
      if(m.kind==='click'&&r.manualAt===undefined)r.manualAt=Date.now();
      if(r.manualAt!==undefined&&Date.now()-r.manualAt<=6000&&['click','pagehide','popstate','hashchange','hidden'].includes(m.kind)){
        if(finishedTraces.size>=16&&!finishedTraces.has(id))finishedTraces.delete(finishedTraces.keys().next().value!);
        finishedTraces.set(id,{run:r.token,root:r.root,until:Date.now()+120000,data});
      }
    }respond({ok:true});return false;
  }
  if(sender.id===chrome.runtime.id&&sender.tab?.id!=null&&m?.protocol==='zeta-return-click-1'){
    const r=runs.get(sender.tab.id),c=m.click;
    if(r?.pendingReturn&&r.returnTrace&&r.token===m.run&&m.attempt===r.count&&sender.url&&
       (sender.documentId===r.root&&origin(sender.url)===TOP||sender.documentId===r.sample?.doc&&origin(sender.url)===CHILD)&&
       c?.native===true&&['semantic','icon','labelled','toolbar'].every(k=>typeof c[k]==='boolean')){
      r.backClickedAt=Date.now();r.returnTrace={...r.returnTrace,click:{native:true,semantic:c.semantic,icon:c.icon,labelled:c.labelled,toolbar:c.toolbar,scope:sender.documentId===r.root?'top':'frame'}};
    }respond({ok:true});return false;
  }
  if(sender.id===chrome.runtime.id&&sender.tab?.id!=null&&m?.protocol==='zeta-title-input-after-1'){
    const old=returnStops.get(m.run),a=old?.titleAfter,post=safePost(m.post);
    if(old&&a&&post&&old.id===sender.tab.id&&old.window===sender.tab.windowId&&sender.documentId===a.doc&&sender.frameId===a.frame&&
      sender.url&&origin(sender.url)===(a.frame===0?TOP:CHILD)&&(!sender.documentLifecycle||sender.documentLifecycle==='active')&&Date.now()<a.until&&!runs.has(old.id)){
      old.out={...old.out,reason:old.out.reason?.replace('post=pending','post='+post)};delete old.titleAfter;
    }respond({ok:true});return false;
  }
  if(sender.id===chrome.runtime.id&&sender.tab?.id!=null&&m?.protocol==='zeta-saved-interrupt-1'&&typeof m.run==='string'){
    const id=sender.tab.id,r=runs.get(id);
    if(!r||r.token!==m.run||r.window!==sender.tab.windowId||sender.documentId===r.priorRoot||!sender.url||!sender.documentId||sender.frameId===undefined||sender.documentLifecycle&&sender.documentLifecycle!=='active'){respond({ok:true});return false;}
    const scope=sender.frameId===0?TOP:CHILD,doc=sender.documentId;
    if(origin(sender.url)!==scope||sender.frameId===0&&doc!==r.root){respond({ok:true});return false;}
    let titleTrace=false;
    void chrome.webNavigation.getFrame({tabId:id,frameId:sender.frameId}).then(frame=>{
      if(runs.get(id)!==r||!currentDoc(frame,doc,scope,scope===TOP?-1:0))return;
      if(r.returnTrace)r.returnTrace={...r.returnTrace,result:'unexpected-input-or-navigation'};
      rememberStop(id,r,r.titleSession?'[title-input-interrupted] 확인한 미리보기 메뉴 이외의 입력이나 이동을 감지했어요. 로컬 기록은 그대로예요.'+safeFrameNote(m.frame)+safeInputNote(m.input,scope===TOP?'top':'frame'):'직접 입력 또는 예기치 않은 화면 이동으로 탐색을 취소했어요.');
      const old=returnStops.get(r.token);if(r.titleSession&&old&&old.out.reason?.includes('post=pending')){old.titleAfter={doc,frame:sender.frameId!,until:Date.now()+1800};titleTrace=true;}
      revoke(id,r.token);
    }).catch(()=>{if(runs.get(id)===r)revoke(id,r.token);}).finally(()=>respond({ok:true,titleTrace}));return true;
  }
  if(sender.id===chrome.runtime.id&&m?.protocol==='zeta-restart-popup-1'){respond({ok:popupEvent(m,sender)});return false;}
  if(sender.id===chrome.runtime.id&&sender.tab&&m?.protocol==='zeta-branch-pair-1'){
    const ok=acceptPair(m,sender);
    if(!ok){const command=parseBranchSignal(m.command);if(command?.command)inputFailure(sender,command.token,command.seq,'background 수신 거부',parseBranchSignal(m.right));}
    respond({ok});return false;
  }
  if(sender.id===chrome.runtime.id&&sender.tab?.id!=null&&m?.protocol==='zeta-branch-input-1'){
    if(inputFailures.includes(m.reason))inputFailure(sender,m.token,m.seq,m.reason);
    respond({ok:true});return false;
  }
  if(sender.id===chrome.runtime.id&&sender.tab?.id!=null&&m?.protocol==='zeta-branch-ready-1'){
    const id=sender.tab.id,b=branches.get(id);
    if(b&&sender.tab.active&&b.windowId===sender.tab.windowId&&sender.frameId!==0&&sender.url&&origin(sender.url)===CHILD&&
      contexts.has(id)&&b.tracker.holdable(Date.now()))notifyLanding(b.windowId,id);
    respond({ok:true});return false;
  }
  if(sender.id===chrome.runtime.id && sender.tab && m?.protocol==='zeta-branch-signal-1'){
    const signal=Object.keys(m).length===2?parseBranchSignal(m.signal):null;
    if(!signal)return false;
    void acceptSignal(signal,sender).then(ok=>respond({ok}),()=>respond({ok:false}));return true;
  }
  if(sender.id!==chrome.runtime.id || sender.tab || !sender.url?.startsWith(chrome.runtime.getURL('')) ||
     m?.protocol!=='zeta-branch-panel-1' || !Number.isInteger(m.windowId)) return false;
  if(typeof m.kind==='string'&&m.kind.startsWith('saved-')&&sender.url!==chrome.runtime.getURL('sidepanel.html'))return false;
  void handle(m).then(value=>respond({ok:true,value}),()=>respond({ok:false}));return true;
});
// MV3의 무활동 종료와 사용자의 창 이탈은 다르다. 열린 제품 패널에 귀속된 미완료 작업만
// 로컬 포트로 생존 신호를 보낸다. DOM·네트워크·storage 쓰기·탐색 동작은 없다.
function notifyLanding(window:number,tab:number){for(const port of panelOwners.get(window)??[])try{port.postMessage({branchTab:tab});}catch{/* 닫힌 패널에는 전달하지 않는다. */}}
const panelOwners=new Map<number,Set<chrome.runtime.Port>>();
chrome.runtime.onConnect?.addListener(port=>{
  const s=port.sender;if(port.name!=='zeta-product-owner'||s?.id!==chrome.runtime.id||s.tab||s.url!==chrome.runtime.getURL('sidepanel.html'))return;
  let owner:number|undefined,timer:ReturnType<typeof setInterval>|undefined;
  port.onMessage.addListener((m:unknown)=>{
    if(owner!==undefined||typeof m!=='number'||!Number.isSafeInteger(m)||m<0)return;
    owner=m;const ports=panelOwners.get(m)??new Set();ports.add(port);panelOwners.set(m,ports);
    timer=setInterval(()=>{
      if([...runs.values()].some(r=>r.window===m)||[...branches.values()].some(b=>b.windowId===m&&!b.saved&&b.tracker.holdable(Date.now()))){
        try{port.postMessage(null);}catch{/* 패널 종료 정리는 disconnect에서 수행한다. */}
      }
    },20000);
  });
  port.onDisconnect.addListener(()=>{
    clearInterval(timer);if(owner===undefined)return;
    const ports=panelOwners.get(owner);ports?.delete(port);if(ports?.size)return;
    panelOwners.delete(owner);
    for(const [id,r] of runs)if(r.window===owner)revoke(id,r.token);
    for(const [id,b] of branches)if(b.windowId===owner){recoverBranch(id);pause(id,undefined,true);}
  });
});
chrome.tabs.onRemoved.addListener(id=>{finishedTraces.delete(id);clearSaved(id);forget(id);});
chrome.tabs.onActivated.addListener(({tabId,windowId})=>{
  for(const [id,r] of runs)if(r.window===windowId&&id!==tabId)suspendRun(id,r);
  for(const [id,ctx] of contexts)if(ctx.windowId===windowId && id!==tabId){if(traceTabs.has(id))traceFor(id).focus='paused';pause(id);}
});
chrome.windows.onFocusChanged.addListener(windowId=>{
  for(const [id,r] of runs)if(r.window!==windowId)suspendRun(id,r);
  for(const [id,ctx] of contexts)if(ctx.windowId!==windowId){if(traceTabs.has(id))traceFor(id).focus='paused';pause(id);}
});
chrome.webNavigation.onCommitted.addListener(({tabId,frameId,url,documentId,transitionType,transitionQualifiers})=>{
  if(frameId!==0){
    const b=branches.get(tabId),ready=b?.landing.ready;
    if(b?.popup&&documentId!==b.popup.source){
      const g=b.popup,allowed=!!documentId&&origin(url)===CHILD&&transitionType!=='reload'&&!transitionQualifiers?.includes('forward_back'),at=Date.now();
      // 보조 iframe의 커밋은 출발 문서 교체가 아니다. 새 슬롯의 커밋은 이후 실제 목적지로 결속될 때만 사용한다.
      if(documentId&&origin(url)===CHILD&&(g.candidates.has(frameId)||g.candidates.size<32))g.candidates.set(frameId,{doc:documentId,at,allowed,beforeConfirmation:g.state!=='confirm'});
      if(frameId===g.frame||frameId===g.observed?.frame){
        if(g.commitAt===undefined){g.commitAt=at;if(allowed)g.commitDoc=documentId;}else if(g.commitDoc!==documentId||!allowed)g.commitDoc=undefined;
        if(g.observed?.click!==undefined)confirmPopup(tabId,b,g,g.observed.click);
      }
    }
    const source=b?.source;
    if(b&&source&&frameId===source.scope.frameId&&documentId!==source.scope.documentId){
      // 입력 직후 전송한 봉인이 커밋 통지보다 늦게 도착할 수 있다. 이미 찍힌 클릭만
      // 기존 리스/발신자/행 증거로 검증한다. 방문 기록·새로고침은 이 경로도 금지한다.
      const competing=origin(url)!==CHILD||transitionType==='reload'||!!transitionQualifiers?.includes('forward_back');
      if(b.closedInput?.doc!==source.scope.documentId)b.closedInput={doc:source.scope.documentId,at:Date.now(),competing,...(!competing?{nextDoc:documentId}:{})};
      else if(competing)b.closedInput.competing=true;
    }
    if(b&&b.tracker.holdable(Date.now())){
      if(origin(url)===CHILD)notifyLanding(b.windowId,tabId);
      const relevant=frameId===(ready?.frame??b.tracker.originSample()?.scope.frameId);
      const why=relevant&&transitionQualifiers?.includes('forward_back')?'검증된 채팅에서 방문 기록 이동':
        ready&&frameId===ready.frame&&documentId!==ready.doc&&
        !(source?.scope.documentId===ready.doc&&b.grants.has(ready.doc)&&b.closedInput?.competing===false)?'확정 목적지 문서 교체':null;
      if(why){endTrace(traceFor(tabId),'대화 전환',why);if(transitionQualifiers?.includes('forward_back'))finishBranch(tabId);else recoverBranch(tabId);clearBranch(tabId);}
    }return;
  }
  const r=runs.get(tabId);
  if(r&&r.manualAt!==undefined&&Date.now()-r.manualAt<=6000&&!r.rebound&&!r.nextRoot&&r.phase==='arrive'&&origin(url)===TOP&&documentId&&documentId!==r.root&&transitionType==='link'&&!transitionQualifiers?.includes('forward_back')){
    r.nextRoot=documentId;
  }else if(r)revoke(tabId,r.token);
  // 외부 문서는 수집하지 않고 탭별 두 키만 지운다. 브라우저가 공개한 이동 주소는 저장하지 않는다.
  if(origin(url)!==TOP)forget(tabId,false);else {const p=branchIntents.get(tabId);
    if(p?.state==='pending'&&roomUuid(url)&&transitionType!=='reload'&&!transitionQualifiers?.includes('forward_back'))recoverBranch(tabId);
    else finishBranch(tabId);
    if(traceTabs.has(tabId))endTrace(traceFor(tabId),'대화 전환','상위 문서 이동');pause(tabId,undefined,true);}
});
chrome.webNavigation.onHistoryStateUpdated?.addListener(({tabId,frameId,url})=>{if(frameId===0&&branchIntents.get(tabId)?.sourceKey&&knownHome(url)){finishBranch(tabId);pause(tabId,undefined,true);}});
void chrome.storage.local.setAccessLevel({accessLevel:'TRUSTED_CONTEXTS'});
void chrome.sidePanel.setPanelBehavior({openPanelOnActionClick:true});
