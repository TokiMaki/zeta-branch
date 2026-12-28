import {roomFingerprint} from '../../product/room';
import {RestartPopupReader,hasRestartSurface} from '../../zeta/restartPopup';
import {FirstSave,observedFinal,siteTitle} from '../../zeta/firstSave';
import {compareMarks,evidence,digest,sameShortMarks} from '../../product/identity';
import {membershipSample,type Membership} from '../../zeta/titleMembership';
import {titlePortal} from '../../zeta/titleOverlay';
import {TitleApply,safeAutoMenu,manualPreviewControl} from '../../zeta/titleApply';
import {afterInput,eventTrace,titleScreen,type TitleInputTrace} from '../../zeta/titleInput';
import {finalFrames,titleFrames,scopedTitleFrames,type FrameNumbers,type OpenerCode} from '../../zeta/titleFrames';
import {exposedControl,visibleControl} from '../../zeta/chatMenuOpener';
import {ChatMenuOpener} from '../../zeta/chatMenuOpener';
import {PreviewReturn} from '../../zeta/previewReturn';
import {ContinueOnce,verifiedFinal} from '../../zeta/continueGate';
import {NavGate,SurfaceProbe,verifiedNavigation} from '../../zeta/nativeNavigation';
import {ProtectionTrace} from '../../zeta/protectionTrace';
import {inspectTitleSurface} from '../../zeta/titleProbe';
import {inspectDialog} from '../../zeta/titleDialog';
import {safeLayout} from '../../zeta/titleDialogLayout';
import {SavedPicker} from '../../zeta/savedPicker';
import {CaptureReader} from '../../zeta/captureReader';
import {captureFrame,scrollVerified,isRelevantMutation,activatedSlide,inputRowWitness} from '../../zeta/capture';
import {Observation,appendEvent} from '../../application/observation';
import type {FrameCapture} from '../../domain/message/model';
import {BRANCH_LEASE} from '../../domain/branch/diagnostics';
import {BranchSignalReader} from '../../zeta/branchSignals';

const TOP='https://zeta-ai.io', CHILD='https://frame.pingpong.ai';
const topHere=window===window.top && location.origin===TOP;
const directChild=window!==window.top && window.parent===window.top && location.origin===CHILD;
const protocol='zeta-branch-runtime-1';
const state=new Observation();
const popupReader=new RestartPopupReader(document,(run,event)=>{void chrome.runtime.sendMessage({protocol:'zeta-restart-popup-1',run,...event}).catch(()=>{});});
window.addEventListener('pagehide',()=>popupReader.clear());
const branchSignals=new BranchSignalReader(document,topHere?'top':'chat',signal=>{
  void chrome.runtime.sendMessage({protocol:'zeta-branch-signal-1',signal}).catch(()=>{});
},{read:el=>{
  if(!directChild||!observer||document.hidden||!el.isConnected||location.hash!==captureRoute)return null;
  // 아직 콜백으로 배달되지 않은 DOM 변경도 무효화한다. 변경 전 행으로 클릭을 증명하지 않는다.
  const pending=observer.takeRecords();if(pending.length)onMutations(pending);
  const c=reader.current(),raw=el.getAttribute('data-index');if(!c||!c.visible||c.screen!=='chat'||!digest(c.contextHash)||!raw||!/^\d+$/.test(raw))return null;
  const r=c.rows.find(x=>x.index===Number(raw));
  if(!r||r.special||!digest(r.textHash)||(!r.normalized&&!(r.activeSlide&&r.index===c.rows.at(-1)?.index)))return null;
  const witness=inputRowWitness(el),epoch=session,route=location.hash;if(!witness)return null;
   return {still:command=>!!observer&&!document.hidden&&session===epoch&&location.hash===route&&witness(command),session,contextHash:c.contextHash,textHash:r.textHash,row:{index:r.index,idHash:r.idHash,special:false,activeSlide:r.activeSlide}};
},pair:p=>{
  // 메뉴 선택과 같은 JS 스택에서 관찰 시작. 프레임이 즉시 사라져도 사용자의
  // 확인 입력을 별도 왕복 뒤에 읽지 않는다. 부모가 거부한 쌍은 즉시 폐기한다.
  const run=p.command.token+':'+p.command.seq;
  void chrome.runtime.sendMessage({protocol:'zeta-branch-pair-1',...p}).then(r=>{if(!r?.ok)popupReader.end(run);},()=>popupReader.end(run));
  popupReader.bind(p.command.token,run,p.command.at);
},failure:(token,seq,reason)=>{void chrome.runtime.sendMessage({protocol:'zeta-branch-input-1',token,seq,reason}).catch(()=>{});}});
let observer:MutationObserver|null=null, debounce=0, lease=0;
let captureOwner:string|null=null;
let session=crypto.randomUUID(), slides=new Set<Node>();
let captureRoute:string|null=null;
const reader=new CaptureReader<FrameCapture>(async()=>{const route=location.hash,c=await captureFrame(document,location);captureRoute=location.hash===route?route:null;return c;},
  ()=>!!observer && document.visibilityState==='visible', c=>{
    state.accept(c);
    if(slides.size) appendEvent(state.events,'활성 슬라이드 변경',slides.size);
    slides.clear();
  });
function stop(reset=false) {
  captureOwner=null;
  branchSignals.disarm();
  observer?.disconnect(); observer=null;
  clearTimeout(lease);clearTimeout(debounce);debounce=0;reader.reset();session=crypto.randomUUID();slides.clear();
  if(reset) state.clear();
}
function invalidate() {reader.invalidate();}
function schedule() {
  invalidate();
  if(!observer || debounce) return;
  debounce=window.setTimeout(()=>{debounce=0;void reader.read().catch(()=>{});},180);
}
function onMutations(ms:MutationRecord[]){
  let relevant=false;
  for(const m of ms) if(isRelevantMutation(m)){
    relevant=true;if(activatedSlide(m))slides.add(m.target);
  }
  if(relevant)schedule();
}
function start() {
  clearTimeout(lease);
  if(!observer) {
    state.clear();session=crypto.randomUUID();reader.reset();
    observer=new MutationObserver(onMutations);
    observer.observe(document,{subtree:true,childList:true,characterData:true,attributes:true,attributeOldValue:true,
      attributeFilter:['class','data-index','data-key','data-message-id','aria-busy','hidden','aria-hidden','style','data-testid','inert','aria-expanded','aria-disabled','disabled','src']});
  }
  lease=window.setTimeout(()=>stop(true),8000);
}
function routeChanged() {invalidate();stop(true);}
window.addEventListener('hashchange',routeChanged);
window.addEventListener('popstate',routeChanged);
window.addEventListener('pagehide',routeChanged);
document.addEventListener('visibilitychange',()=>{if(document.hidden) stop(true);else invalidate();});
function hit(iframe:HTMLIFrameElement) {
  if(document.hidden || !iframe.isConnected || iframe.closest('[inert],[hidden],[aria-hidden="true"]')) return false;
  for(let el:Element|null=iframe;el;el=el.parentElement) {
    const s=getComputedStyle(el);
    if(s.display==='none' || s.visibility!=='visible' || Number(s.opacity)===0) return false;
  }
  const b=iframe.getBoundingClientRect();
  const l=Math.max(0,b.left),r=Math.min(innerWidth,b.right),t=Math.max(0,b.top),d=Math.min(innerHeight,b.bottom);
  if(r-l<2 || d-t<2) return false;
  // 일부만 노출된 프레임은 최상단의 실제 적중점을 요구한다.
  return [[0.5,0.5],[0.25,0.25],[0.75,0.25],[0.25,0.75],[0.75,0.75]].some(([x,y])=>
    document.elementFromPoint(l+(r-l)*x,t+(d-t)*y)===iframe);
}
function frameHits(frame:HTMLIFrameElement):Array<Element|null>{
  if(document.hidden||!frame.isConnected||typeof document.elementFromPoint!=='function')return [];
  for(let el:Element|null=frame;el;el=el.parentElement){const s=getComputedStyle(el);if(s.display==='none'||s.visibility!=='visible'||Number(s.opacity)===0)return [];}
  const b=frame.getBoundingClientRect(),l=Math.max(0,b.left),r=Math.min(innerWidth,b.right),t=Math.max(0,b.top),d=Math.min(innerHeight,b.bottom);
  if(r-l<2||d-t<2)return [];
  return [[.5,.5],[.25,.25],[.75,.25],[.25,.75],[.75,.75]].map(([x,y])=>document.elementFromPoint(l+(r-l)*x,t+(d-t)*y));
}
function coveredBy(frame:HTMLIFrameElement,expected:(e:Element|null)=>boolean,allowFrameOnly=false){
  const hits=frameHits(frame);return hits.length===5&&(allowFrameOnly||hits.some(expected))&&hits.every(e=>e===frame||expected(e));
}
type FrameArm=NonNullable<Parameters<typeof finalFrames>[1]>;
let arm:FrameArm|null=null,diagArm:FrameArm|null=null;
if(topHere) window.addEventListener('message',e=>{
  const token=e.data?.zetaFrameProbe;if(e.origin===CHILD&&diagArm&&diagArm.until>Date.now()&&diagArm.tokens.has(token)){
    const f=[...document.querySelectorAll('iframe')].find(x=>x.contentWindow===e.source);if(f)diagArm.bindings.set(token,f);return;
  }
  if(e.origin!==CHILD || !arm || arm.until<Date.now() || typeof e.data?.zetaFrameProbe!=='string' || !arm.tokens.has(e.data.zetaFrameProbe)) return;
  const frame=Array.from(document.querySelectorAll('iframe')).find(f=>f.contentWindow===e.source);
  if(frame&&!arm.bindings.has(token)){arm.bindings.set(token,frame);arm.snapshots?.set(token,{win:frame.contentWindow,src:frame.getAttribute('src'),srcdoc:frame.getAttribute('srcdoc')});}
  else if(frame&&arm.bindings.get(token)===frame)arm.repeats?.add(token);
});
// 같은 DOM 요소가 다른 문서로 재로딩되면 기존 최종 버튼용 표본은 더 이상 유효하지 않다.
if(topHere)document.addEventListener('load',e=>{if(!(e.target instanceof HTMLIFrameElement))return;
  if(arm)for(const [t,f] of arm.bindings)if(f===e.target)arm.snapshots?.delete(t);
  if(firstSave?.frame===e.target)firstSave=null;
},true);
// 입력 종류나 내용은 보관하지 않는다. 비활성일 때는 마지막 직접 입력 시각만 메모리에 남는다.
const picker=new SavedPicker(document);let finalGate=new ContinueOnce();
// 실서비스 컨트롤은 실측 전까지 공급하지 않는다. 진단은 실행 능력을 만들지 않는다.
const native=()=>topHere?verifiedNavigation(document):null,probe=new SurfaceProbe(document);
let nav=new NavGate(),navRun='',finalRun='';
const opener=new ChatMenuOpener(document);
document.addEventListener('click',e=>{probe.capture(e);opener.capture(e);},{capture:true,passive:true});
for(const k of ['pointerdown','touchstart','keydown','wheel','input','submit','contextmenu'])
  document.addEventListener(k,e=>{if(e.isTrusted)opener.intervened();},{capture:true,passive:true});
function titleSkipClear(){const nav=probe.read(native());
        return inspectTitleSurface(document).surfaces===0&&nav.notice==='clear'&&!nav.rightMenu&&!nav.menus&&!nav.dialogs&&
          ![...document.querySelectorAll('dialog[open],[role="dialog"],[role="alertdialog"],[role="alert"],[aria-modal="true"],[role="menu"],[aria-expanded="true"],input:not([type="hidden"]),textarea,[contenteditable="true"]')].some(visibleControl);}
function boundOnly(){const fs=arm&&arm.until>Date.now()?[...arm.bindings.values()].filter(hit):[];
  return fs.length===1&&[...document.querySelectorAll('iframe')].filter(hit).length===1?fs[0]:null;}
let pickerGeneration=0;
let titleGuard=false;let guard='',until=0,lastInput=0;let writer:{run:string;tool:TitleApply;reflection:(next:string,frame:HTMLIFrameElement)=>boolean;overlayCheck:()=>string|true;proof:(value:boolean)=>void;diagnosis:()=>FrameNumbers&{opener?:OpenerCode;input?:TitleInputTrace}}|null=null;
// 한 상위 문서에만 보존. 실행 토큰·제목·DOM은 실패 결과에 담지 않는다.
let membershipReader:((box:Element,screen:string)=>Membership|null)|null=null,readerTimer=0;
let lastTimer=0,lastMembership:{at:number;value:Membership}|null=null;
function clearMembership(){window.clearTimeout(readerTimer);window.clearTimeout(lastTimer);membershipReader=null;lastMembership=null;}
for(const event of ['pagehide','hashchange','popstate'])window.addEventListener(event,clearMembership);
function readMenuMembership(probeToken?:unknown){if(document.hidden||!topHere)return null;let box:Element|undefined;
  const {screen,reason}=inspectTitleSurface(document,b=>{box=b;});
  if(!box||reason!=='structure-observed'||(screen!=='actions-menu'&&screen!=='title-dialog'))return null;
  const f=typeof probeToken==='string'&&diagArm?.tokens.has(probeToken)&&diagArm&&diagArm.until>Date.now()&&diagArm.tokens.size===1&&diagArm.bindings.size===1?[...diagArm.bindings.values()][0]:null;
  return membershipReader?.(box,screen)??membershipSample(document,box,screen,undefined,f?.isConnected?{frame:f,hits:()=>frameHits(f)}:undefined);
}
function keepMembership(failedAt:'top-membership'|'obstruction'|'manual-menu-scope'|'dialog-structure'){
  const value=readMenuMembership();if(!value)return;lastMembership={at:Date.now(),value:{...value,failedAt}};window.clearTimeout(lastTimer);
  lastTimer=window.setTimeout(()=>{lastMembership=null;},600000);
}
const trace=new ProtectionTrace(document);
let firstSave:{room:Element;run:string;frame:HTMLIFrameElement;src:string|null;win:Window;doc:string;tool:FirstSave}|null=null;
let finalVerified='',finalStillVerified:(()=>boolean)|null=null;
let manualHop:{run:string;at:number;kinds:Set<string>}|null=null;
function reportHop(kind:string){if(!manualHop||manualHop.run!==guard||Date.now()-manualHop.at>6000||manualHop.kinds.has(kind))return false;
  manualHop.kinds.add(kind);trace.sample();void chrome.runtime.sendMessage({protocol:'zeta-manual-hop-1',run:guard,kind,trace:trace.read()}).catch(()=>{});return true;}
document.addEventListener('click',e=>{if(topHere&&arrival&&guard&&guard===finalVerified&&Date.now()<until&&trace.capture(e,guard,finalStillVerified?.()===true)){
  manualHop={run:guard,at:Date.now(),kinds:new Set()};reportHop('click');
}},{capture:true,passive:true});
let arrival=false;const returning=new PreviewReturn(document,topHere?'top':'frame');let backAttempt=0;let backFrame:HTMLIFrameElement|null=null;
function clearGuard(keepPicker=false){pickerGeneration++;firstSave=null;if(!keepPicker){picker.cancel();returning.clear();}backAttempt=0;backFrame=null;manualHop=null;writer=null;titleGuard=false;guard='';until=0;arrival=false;}
function interrupted(e?:Event){lastInput=Date.now();if(guard&&lastInput<until){const run=guard;
  // writer와 프레임 증거를 지우기 전에만 분류한다. 종료 후 재실행·권한으로 사용할 수 없다.
  const w=writer?.run===guard?writer:null;
  const input=w?.tool.trace??(titleGuard&&e?eventTrace(e,topHere?'top':'frame','no-writer','valid',true,titleScreen(document)):null);
  if(input&&!w)input.reason='no-writer';
  const frame=w?.diagnosis();
  clearGuard();const after=input&&e?afterInput(document,e):null;
  const sent=chrome.runtime.sendMessage({protocol:'zeta-saved-interrupt-1',run,...(input?{input,frame}:{})});
  if(after)void Promise.all([sent,after]).then(([ack,post])=>{if(ack?.titleTrace===true&&!guard)
    return chrome.runtime.sendMessage({protocol:'zeta-title-input-after-1',run,post});}).catch(()=>{});
  else void sent.catch(()=>{});}}
for(const name of ['pointerdown','keydown','wheel','touchstart','click','contextmenu','submit','input'])
  document.addEventListener(name,e=>{if(!e.isTrusted)return;
    if(writer&&writer.run===guard){if(!writer.tool.manual(e))interrupted(e);return;}
    if(arrival&&!firstSave&&probe.expectedManual(e))return;
    if(guard&&Date.now()<until&&backAttempt&&returning.observe(e,guard)){
      const click=returning.capture();if(click&&e.type==='click')void chrome.runtime.sendMessage({protocol:'zeta-return-click-1',run:guard,attempt:backAttempt,click}).catch(()=>{});
      return;
    }
    interrupted(e);},{capture:true,passive:true});
window.addEventListener('pagehide',()=>{if(topHere){if(!reportHop('pagehide'))interrupted();clearGuard();}});
for(const kind of ['hashchange','popstate'])window.addEventListener(kind,()=>{if(topHere&&!reportHop(kind)&&!returning.historyReturn(guard,backAttempt,kind)){interrupted();clearGuard();}});
document.addEventListener('visibilitychange',()=>{if(document.hidden){pickerGeneration++;if(topHere)reportHop('hidden');until=0;}});
chrome.runtime.onMessage.addListener((m,sender,respond)=>{
  if(sender.id!==chrome.runtime.id || m?.protocol!==protocol || (!topHere && !directChild)) return false;
  async function run() {
    const epoch=pickerGeneration;
    const pickerLive=()=>epoch===pickerGeneration&&topHere&&guard===m.run&&Date.now()<until&&!document.hidden;
    const resultWithTrace=(decision:string)=>m.details===true?{decision,trace:picker.diagnostics(m.run),priority:picker.summary(m.run)?.sourcePriority}:decision;
    switch(m.kind) {
      case 'saved-pause':if(guard===m.run){pickerGeneration++;until=0;}return true;
      case 'saved-guard':{
        if(document.hidden||typeof m.run!=='string'||!Number.isSafeInteger(m.since)||!Number.isSafeInteger(m.until)||m.until<=Date.now()||
          m.until>Date.now()+125000||lastInput>=m.since)return false;
        if(guard!==m.run)pickerGeneration++;guard=m.run;until=m.until;titleGuard=m.titleInput===true;return true;
      }
      case 'saved-clear':opener.reset(m.run);if(guard===m.run)clearGuard();probe.clear(m.run);if(navRun===m.run)navRun='';return true;
      case 'saved-release':if(guard===m.run)clearGuard(m.keepPicker===true);return true;
      case 'saved-arrival':if(guard!==m.run||!Number.isSafeInteger(m.until)||m.until<=Date.now()||m.until>Date.now()+65000)return false;picker.cancel();until=m.until;arrival=true;return true;
      case 'saved-owned':return topHere&&guard===m.run&&Date.now()<until&&picker.owned(m.run);
      case 'saved-title-frame-clear':return directChild&&guard===m.run&&!document.hidden&&Date.now()<until&&probe.read(null).notice==='clear'&&!inspectTitleSurface(document).surfaces;
      case 'saved-title-proof':{
        const bad=(code:string)=>m.detail===true?code:false;
        if(!directChild||guard!==m.run||Date.now()>=until)return bad('child-request');
        if(document.hidden)return bad('child-hidden');
        if(!Array.isArray(m.marks)||m.marks.length<(m.shortTrip===true?1:3)||m.marks.length>128||
          !m.marks.every((v:Record<string,unknown>|null)=>v&&Number.isSafeInteger(v.i)&&typeof v.i==='number'&&v.i>=0&&digest(v.h))||
          new Set(m.marks.map((v:{i:number})=>v.i)).size!==m.marks.length||new Set(m.marks.map((v:{h:string})=>v.h)).size!==m.marks.length)return bad('child-marks');
        const clean=()=>probe.read(null).notice!=='clear'?'child-notice':inspectTitleSurface(document).surfaces?'child-surface':'';
        const first=clean();if(first)return bad(first);
        let cap:FrameCapture;try{cap=await reader.read(true);}catch{return bad('child-capture');}
        if(guard!==m.run||Date.now()>=until)return bad('child-request');if(document.hidden||!cap.visible)return bad('child-hidden');
        const again=clean();if(again)return bad(again);if(cap.screen!=='preview')return bad('child-screen');
        if(m.shortTrip===true&&m.marks.length<3)return cap.rows.filter(row=>!row.special).length===m.marks.length&&sameShortMarks(m.marks,evidence(cap))||bad('child-id-insufficient');
        const current=evidence(cap);
        if(m.exactSubset===true)return current.length>=3&&current.length===m.marks.length&&cap.rows.filter(row=>!row.special).length===current.length&&
          current.every((q,i)=>q.i===m.marks[i].i&&q.h===m.marks[i].h)||bad('child-id-insufficient');
        const match=compareMarks(m.marks,current,true);return match==='same'||bad(match==='different'?'child-id-different':'child-id-insufficient');
      }
      case 'saved-title-overlay':{
        if(!topHere||!writer||writer.run!==m.run||guard!==m.run||Date.now()>=until||document.hidden)return 'top-request';
        const w=writer;const current=()=>writer===w&&guard===m.run&&Date.now()<until&&!document.hidden&&picker.owned(m.run);
        await w.tool.settleDialog(current);if(!current())return 'top-request';
        const result=w.overlayCheck();if(result==='top-membership'||result==='obstruction')keepMembership(result);else if(typeof result==='string'&&result.startsWith('dialog-'))keepMembership('dialog-structure');return result;
      }
      case 'saved-title-membership':{
        if(!topHere||document.hidden)return null;
        if(lastMembership&&Date.now()-lastMembership.at>600000)lastMembership=null;
        return {current:readMenuMembership(m.probeToken),lastFailure:lastMembership?.value??null};
      }
      case 'saved-post-title-ready':{
        if(!topHere||guard!==m.run||Date.now()>=until||document.hidden||!picker.owned(m.run)||typeof m.doc!=='string')return false;
        const button=observedFinal(document),attached=finalFrames(document,arm,m.doc,button?.closest('[data-chat-room]')??null,hit),frame=attached.bound?attached.frame:null,pane=frame?.closest('[data-chat-room]');
        // 읽기 전용 점검. 버튼이 잠시 사라져도 원클릭 권한이나 최초 저장 보호를 미리 소비하지 않는다.
        if(!frame||!pane||!button)return 'pending';
        return button.closest('[data-chat-room]')===pane;
      }
      case 'saved-title-reflected':{
        if(!topHere||guard!==m.run||Date.now()>=until||document.hidden||typeof m.next!=='string'||!picker.owned(m.run))return false;
        if(picker.reflected(m.run,m.next))return true;
        const attached=scopedTitleFrames(document,arm,m.doc,hit,observedFinal(document)?.closest('[data-chat-room]')??null);return !!attached.frame&&attached.bound&&!!writer&&writer.run===m.run&&writer.reflection(m.next,attached.frame);
      }
      case 'saved-title-release':if(!topHere||guard!==m.run||document.hidden)return false;if(writer?.run===m.run)writer=null;return true;
      case 'saved-title-closed':{
        if(!topHere||guard!==m.run||document.hidden||Date.now()>=until)return false;
        const title=inspectTitleSurface(document);if(title.screen==='title-dialog'&&title.reason==='structure-observed')return 'dialog';
        const nav=probe.read(native());return title.surfaces===0&&nav.notice==='clear'&&!nav.rightMenu;
      }
      case 'saved-title-context':{
        if(!topHere||guard!==m.run||document.hidden||Date.now()>=until||typeof m.doc!=='string'||!picker.owned(m.run))return null;
        const room=observedFinal(document)?.closest('[data-chat-room]')??null,f=finalFrames(document,arm,m.doc,room,hit);
        const clear=titleSkipClear();
        return {ready:f.bound&&clear,targetBound:f.bound,otherVisible:f.detail.otherBindingVisible,otherSameRoom:f.detail.otherBindingInRoom,competing:f.competing,clear};
      }
      case 'saved-title-diagnostic':{
        if(!topHere||guard!==m.run||typeof m.doc!=='string')return null;
        return writer&&writer.run===m.run?writer.diagnosis():titleFrames(document,arm,m.doc,hit).numbers;
      }
      case 'saved-title-authorize':{
        if(!topHere||writer||document.hidden||Date.now()>=until||guard!==m.run||typeof m.doc!=='string'||!m.doc||typeof m.old!=='string'||typeof m.next!=='string'||!picker.owned(m.run)||inspectTitleSurface(document).surfaces!==0||picker.summary(m.run,true)?.title!==m.old)return false;
        const scope=observedFinal(document)?.closest('[data-chat-room]')??null;
        const first=scopedTitleFrames(document,arm,m.doc,hit,scope),frame=first.frame;if(!first.bound||!frame?.contentWindow)return false;
        const pin={frame,win:frame.contentWindow,src:frame.getAttribute('src'),srcdoc:frame.getAttribute('srcdoc')};
        const view=()=>scopedTitleFrames(document,arm,m.doc,hit,scope,pin),bound=()=>view().bound;let coveredProof=false,opener:OpenerCode|undefined;
        let portal:ReturnType<typeof titlePortal>|null=null;
        const issue=()=>{
          if(guard!==m.run)return 'guard-lost';if(Date.now()>=until)return 'run-expired';if(document.hidden)return 'page-hidden';
          if(!picker.owned(m.run))return 'picker-ownership-lost';
          const cur=view();if(!cur.connected)return 'frame-replaced';if(cur.competing)return 'frame-ambiguous';
          if(cur.bound&&!coveredProof)return '';
          const why=writer?.tool.overlayReason();if(why)return 'overlay-'+why;
          const mask=writer?.tool.coverMask();if(!mask)return 'frame-unbound';
          if(!coveredBy(frame,mask,cur.visible))return 'overlay-obstruction';
          return coveredProof?'':'overlay-proof-missing';
        };const live=()=>issue()==='';
        const proven=()=>bound()&&!!verifiedFinal(document,true,bound).proof?.identified();
        const auto=()=>{opener=undefined;if(!proven()){opener='target';return null;}
          const b=safeAutoMenu(document,frame,code=>{opener=code;});if(b&&!exposedControl(b)){opener='occluded';return null;}return b;};
        // 입력창 값은 반영 증거가 아니다. 편집 전에 실제 목록 제목을 보였던
        // 동일 헤더의 동일한 읽기 전용 슬롯이 새 이름으로 바뀐 경우만 추가로 인정한다.
        const room=frame.closest('[data-chat-room]'),bar=safeAutoMenu(document,frame)?.closest('header');
        const leaves=(name:string)=>bar&&room?.contains(bar)?[...bar.querySelectorAll('span,h1,h2,h3,h4,h5,h6')].filter(el=>
          !el.children.length&&el.textContent?.trim()===name&&visibleControl(el)&&!el.closest('button,a,input,textarea,form,[role="button"],[contenteditable],dialog,[role="dialog"],[data-index]')):[];
        const before=leaves(m.old),slot=before.length===1?before[0]:null;
        const reflection=(next:string,current:HTMLIFrameElement)=>{const after=leaves(next);return next===m.next&&!!slot&&current.closest('[data-chat-room]')===room&&after.length===1&&after[0]===slot;};
        writer={run:m.run,reflection,overlayCheck:()=>{const cur=view();if(!cur.connected)return 'frame-replaced';if(cur.competing)return 'frame-ambiguous';
          const tool=writer?.tool;if(!tool||!picker.owned(m.run))return 'top-request';const why=tool.overlayReason();if(why)return why;
          const mask=tool.coverMask();return !!mask&&coveredBy(frame,mask,cur.visible)||'obstruction';},proof:value=>{coveredProof=value;},diagnosis:()=>({...view().numbers,dialog:writer?.tool.dialogDetail(),...(opener?{opener}:{}),...(writer?.tool.diagnostic()?{input:writer.tool.trace!}:{})}),
          tool:new TitleApply(document,m.old,m.next,()=>picker.reviewedMenu(m.run,m.old),live,
          m.auto===true?auto:undefined,(target,reject,counts)=>{
            if(!bound()){reject?.('preview-proof');return null;}
            const b=manualPreviewControl(document,frame,target,undefined,reject,counts);
            if(b&&!proven()){reject?.('preview-proof');return null;}return b;
          },issue,target=>{
            let shell:Element|null=null;const b=proven()?manualPreviewControl(document,frame,target,el=>{shell=el;}):null;
            if(!b||!shell)return null;const owner:Element=shell,parent=owner.parentElement;portal=titlePortal(document,frame,owner,b,()=>frameHits(frame));
            const observed=portal;window.clearTimeout(readerTimer);
            membershipReader=(box,screen)=>observed.read(box,screen,()=>frameHits(frame));
            readerTimer=window.setTimeout(()=>{membershipReader=null;},120000);
            return box=>owner.isConnected&&owner.contains(frame)&&owner.parentElement===parent&&(portal?.nested(box)?portal.claim(box,mask=>coveredBy(frame,mask)):owner.contains(box)||
              parent!==document.body&&(owner.nextElementSibling===box||owner.previousElementSibling===box)||
              coveredBy(frame,el=>!!el&&box.contains(el))||portal?.claim(box,mask=>coveredBy(frame,mask))===true||
              // 이미 결속한 레이어의 불명 가림점은 소속 실패가 아닌 가림 실패로 보낸다.
              portal?.pinned()===true&&portal.bound(box));
          },()=>portal)};return true;
      }
      case 'saved-title-apply':{
        const w=writer;if(!topHere||!w||w.run!==m.run||guard!==m.run)return 'guard-lost';if(Date.now()>=until)return 'run-expired';
        const current=()=>writer===w&&guard===m.run&&Date.now()<until&&!document.hidden&&picker.owned(m.run);
        await w.tool.settleDialog(current);if(!current())return 'guard-lost';
        w.proof(m.coveredProof===true);try{const res=w.tool.step();if(res==='stopped'&&['overlay-top-membership','manual-menu-scope','overlay-obstruction'].includes(w.tool.reason))keepMembership(w.tool.reason==='manual-menu-scope'?'manual-menu-scope':w.tool.reason==='overlay-obstruction'?'obstruction':'top-membership');return res==='stopped'&&w.tool.reason?w.tool.reason:res;}finally{w.proof(false);}
      }
      case 'saved-title-probe':{
        if(document.hidden)return null;const v=inspectTitleSurface(document);
        if(!topHere||v.screen!=='title-dialog')return v;
        return {...v,layout:safeLayout(inspectDialog(document).detail.layout)};}
      case 'saved-protection-read':return topHere&&!document.hidden?trace.read():null;
      case 'saved-protection-landed':if(topHere)trace.landed(m.run);return true;
      case 'room-chat-clear':{
        if(!directChild||document.hidden||hasRestartSurface(document)||inspectTitleSurface(document).surfaces)return false;
        const s=probe.read(null);return s.notice==='clear'&&!s.dialogs&&!s.menus&&!s.list;
      }
      case 'room-active-key':{
        // 미리보기·저장 목록·제목/확인 창 뒤의 채팅은 현재 대화가 아니다.
        const frame=boundOnly(),url=location.href;
        const clear=()=>{if(!topHere||document.hidden||!frame||boundOnly()!==frame||!frame.closest('[data-chat-room]'))return false;
          const surface=probe.read(native());
          return surface.notice==='clear'&&!surface.dialogs&&!surface.menus&&!surface.list&&!surface.rightMenu&&
            !inspectTitleSurface(document).surfaces&&!hasRestartSurface(document)&&!observedFinal(document);};
        if(!clear())return null;
        const key=await roomFingerprint(url);
        return key&&location.href===url&&clear()?key:null;
      }
      case 'saved-surface':{
        if(document.hidden||typeof m.run!=='string'||!Number.isSafeInteger(m.until)||m.until<=Date.now()||m.until>Date.now()+125000)return null;
        if(navRun!==m.run){navRun=m.run;nav=new NavGate();}
        probe.watch(m.run,m.until);return probe.read(native());
      }
      case 'saved-back-arm':{
        if(writer?.run===m.run)writer=null;
        if(guard!==m.run||Date.now()>=until||!Number.isSafeInteger(m.attempt)||m.attempt<1)return false;
        const bound=topHere&&arm&&arm.until>Date.now()?[...arm.bindings.values()].filter(hit):[];
        backFrame=bound.length===1?bound[0]:null;backAttempt=m.attempt;returning.arm(m.run,m.attempt);return true;
      }
      case 'saved-back-auto':return topHere&&guard===m.run&&backAttempt===m.attempt&&returning.auto(m.run,m.attempt,()=>Date.now()<until&&!document.hidden&&!!backFrame&&!!arm&&arm.until>Date.now()&&hit(backFrame)&&
        [...document.querySelectorAll('iframe')].filter(hit).length===1&&probe.read(native()).notice==='clear',el=>picker.wasList(m.run,el));
      case 'saved-rebind':return resultWithTrace(pickerLive()&&backAttempt===m.attempt?await picker.returned(m.run,pickerLive):'return-expired');
      case 'saved-back-done':if(guard!==m.run||backAttempt!==m.attempt)return false;returning.finished(m.run,m.attempt,m.ok===true);backAttempt=0;backFrame=null;return true;
      case 'saved-open':{
        const live=()=>topHere&&!document.hidden&&navRun===m.run&&guard===m.run&&Date.now()<until;
        if(!live()||!(m.back===null||Number.isSafeInteger(m.back)&&m.back>=1))return 'manual';
        const verified=native();if(verified?.where()==='menu'&&m.originChecked===true)opener.confirm(m.run,true);
        const source=m.sourceChat===true&&m.back===null?boundOnly():null;
        const chat=()=>!!source&&boundOnly()===source&&!document.hidden;
        const step=nav.attempt(verified??opener.driver(()=>live()&&chat()),m.back,live);
        if(step==='manual'&&chat())opener.manual(m.run,until,chat);return step;
      }
      case 'saved-landing':{
        if(!topHere||document.hidden||guard!==m.run||Date.now()>=until||!arm||Date.now()>=arm.until)return false;
        const candidates=[...arm.bindings.values()].filter(hit);
        const shown=(e:Element)=>{for(let n:Element|null=e;n;n=n.parentElement){const css=getComputedStyle(n);
          if(n.matches('[hidden],[aria-hidden="true"],[inert]')||css.display==='none'||css.visibility==='hidden')return false;}return true;};
        return candidates.length===1&&![...document.querySelectorAll('[data-testid="saved-room-list-scroll"],dialog[open],[role="dialog"],[role="alertdialog"],[role="alert"],[aria-modal="true"],[role="menu"]')].some(shown);
      }
      case 'saved-first-probe':return firstSave&&firstSave.run===m.run&&topHere&&guard===m.run&&!document.hidden?firstSave.tool.probe():'blocked';
      case 'saved-first-step':{
        const f=firstSave;const binding=()=>f&&finalFrames(document,arm,f.doc,f.room,hit,f.frame);const valid=()=>!!f&&topHere&&guard===m.run&&f.run===m.run&&!document.hidden&&Date.now()<until&&m.doc===f.doc&&
          f.frame.isConnected&&f.frame.contentWindow===f.win&&f.frame.getAttribute('src')===f.src&&!f.frame.hasAttribute('srcdoc')&&
          f.frame.closest('[data-chat-room]')===f.room&&(()=>{const b=binding();return !!b&&!b.competing&&(!m.requireBinding||b.detail.destinationBindings>0);})();
        if(!f||!valid())return 'blocked';
        if(f.tool.willSubmit())manualHop={run:guard,at:Date.now(),kinds:new Set()};
        return f.tool.step(valid);
      }
      case 'saved-final-binding':{
        if(!topHere||guard!==m.run||document.hidden||Date.now()>=until)return false;
        const f=finalFrames(document,arm,m.doc,observedFinal(document)?.closest('[data-chat-room]')??null,hit);
        return f.retry?f.detail.frameDecision:'ready';
      }
      case 'saved-final':{
        if(!topHere||guard!==m.run||Date.now()>=until||!(picker.valid(m.run)||m.detached===true&&picker.owned(m.run)))return null;
        const detached=m.detached===true&&picker.owned(m.run)&&!probe.read(native()).list&&probe.read(native()).notice==='clear';
        // 페이지 전체 iframe 수가 아니라 이번 목적지 문서의 probe 결속을 비교한다.
        const nativeButton=observedFinal(document),room=nativeButton?.closest('[data-chat-room]')??null;
        const strictTitleBound=titleFrames(document,arm,m.doc,hit).bound;
        const bound=()=>finalFrames(document,arm,m.doc,room,hit),binding=bound(),frame=binding.frame,win=frame?.contentWindow,src=frame?.getAttribute('src');
        const requestLive=()=>guard===m.run&&Date.now()<until&&!document.hidden&&m.matched===true&&(!m.requireClearTitle||titleSkipClear());
        const live=()=>{const f=bound();return requestLive()&&!!frame&&f.bound&&f.frame===frame&&frame.contentWindow===win&&frame.getAttribute('src')===src&&!frame.hasAttribute('srcdoc');};
        const sourceTitle=typeof m.sourceTitle==='string'&&!!m.sourceTitle&&m.sourceTitle===siteTitle(m.sourceTitle);
        const roomContainsFrame=!!frame&&nativeButton?.closest('[data-chat-room]')?.contains(frame)===true;
        const auto=!!nativeButton&&sourceTitle&&typeof m.doc==='string'&&!!frame?.contentWindow&&roomContainsFrame&&binding.bound;
        const protection=auto?{preserved:()=>false,nativeSaveProtection:()=>live()&&observedFinal(document)===nativeButton&&nativeButton.closest('[data-chat-room]')?.contains(frame)===true}:undefined;
        const candidate=verifiedFinal(document,detached,requestLive,protection),shape=candidate.shape;
        const identified=candidate.proof?.identified()===true;
        if(auto&&frame?.contentWindow&&identified&&live()){
          firstSave={room:room!,run:m.run,frame,src:frame.getAttribute('src'),win:frame.contentWindow,doc:m.doc,tool:new FirstSave(document,m.sourceTitle)};
          manualHop={run:guard,at:Date.now(),kinds:new Set()};arrival=true;
        }
        // 실측된 제타 경로는 등록 출발·동일 방 미리보기·정확한 플랫폼 버튼이 일치할 때만 연다.
        const adapter=m.detached===true?null:native()?.finalProof?.()??null;
        const decision=finalGate.try(adapter??candidate.proof,()=>m.matched===true&&!shape.unexpectedNotice&&!native()?.savePrompt(),()=>guard===m.run&&Date.now()<until&&!document.hidden);
        if(decision==='manual'&&shape.control==='verified-structure'&&live()){trace.arm(m.run);finalVerified=m.run;finalStillVerified=()=>!!candidate.proof?.identified();}
        const preservationReady=auto&&identified&&!!firstSave,automatic=decision==='started'&&preservationReady;
        const reason=automatic?'started':!m.sourceNode?'source-node':!sourceTitle?'source-title':!m.matched?'destination':!nativeButton?'native-button':
          !binding.connected?'frame-disconnected':binding.competing?'competing-frame':!binding.bound?'frame-not-bound':!roomContainsFrame?'room-frame':
          !identified?'button-proof':!preservationReady?'preservation':'one-shot-guard';
        if(decision!=='started'){firstSave=null;manualHop=null;}
        return {decision,shape,automatic,trace:{...binding.detail,sourceNode:m.sourceNode===true,sourceTitle,destinationVerified:m.matched===true,nativeButtonVerified:!!nativeButton,
          frameBound:!!frame,frameConnected:binding.connected,competingFrame:binding.competing,roomContainsFrame,titleFramesBound:strictTitleBound,finalFramesBound:binding.bound,preservationReady,finalDecision:decision,automatic,reason}};
      }
      case 'saved-begin':if(finalRun!==m.run){finalRun=m.run;finalGate=new ContinueOnce();}return topHere&&guard===m.run&&Date.now()<until&&picker.begin(m.run,m.expanded===true,Array.isArray(m.hints)&&m.hints.length<=4&&m.hints.every((s:unknown)=>typeof s==='string'&&s.length<=120)?m.hints:typeof m.hint==='string'?m.hint:undefined,m.review===true,m.recheck===true);
      case 'saved-replan-verified':{
        if(!topHere||guard!==m.run||Date.now()>=until||!Array.isArray(m.hints)||m.hints.length>4||!m.hints.every((s:unknown)=>typeof s==='string'&&s.length<=120))return false;
        return picker.afterTitle(m.run,m.hints,()=>guard===m.run&&!document.hidden&&Date.now()<until);
      }
      case 'saved-plan':
        if(!pickerLive())return null;
        // 포커스 복귀 후 이전 비동기 후보 선택이 뒤늦게 실행되지 못하도록 먼저 무효화한다.
        if(m.reconcile===true)pickerGeneration++;
        return picker.summary(m.run,m.review===true);
      case 'saved-valid':return pickerLive()&&await picker.ready(m.run,pickerLive);
      case 'saved-list-trace':return pickerLive()?picker.diagnostics(m.run):null;
      case 'saved-next':return resultWithTrace(pickerLive()?await picker.nextReady(m.run,m.ordinal,pickerLive):'unsafe');
      case 'hello': return {top:topHere};
      case 'diag-arm':if(!topHere||!Array.isArray(m.tokens)||m.tokens.length>32)return null;diagArm={until:Date.now()+4500,tokens:new Set(m.tokens),bindings:new Map()};return true;
      case 'arm':
        if(!topHere || !Array.isArray(m.tokens)) return null;
        {const tokens:string[]=m.tokens.filter((s:unknown):s is string=>typeof s==='string');
        const docs:unknown[]=Array.isArray(m.documents)?m.documents:[];
        arm={until:Date.now()+4500,tokens:new Set(tokens),bindings:new Map(),snapshots:new Map(),repeats:new Set(),documents:new Map(tokens.flatMap((t,i)=>typeof docs[i]==='string'?[[t,docs[i] as string]]:[]))};}
        return true;
      case 'probe':
        if(!directChild || typeof m.token!=='string') return null;
        window.parent.postMessage({zetaFrameProbe:m.token},TOP);return true;
      case 'diag-bound':
      case 'bound': {
        const local=m.kind==='diag-bound'?diagArm:arm;if(!topHere||!local||local.until<Date.now())return null;
        for(let i=0;i<8 && local.bindings.size<local.tokens.size;i++) await new Promise(r=>setTimeout(r,15));
        const mapped=new Set(local.bindings.values());
        const visibleChildren=Array.from(document.querySelectorAll('iframe')).filter(f=>{
          if(!hit(f))return false;
          try{return new URL(f.getAttribute('src')??'',location.origin).origin===CHILD;}catch{return false;}
        });
        return {hits:[...local.bindings].filter(([,f])=>hit(f)).map(([token])=>token),unbound:visibleChildren.some(f=>!mapped.has(f)),visibleChildren:visibleChildren.length,attached:[...local.bindings].filter(([,f])=>f.isConnected&&f.ownerDocument===document).map(([token])=>token)};
      }
      case 'meta': {
        // 콘텐트 분석은 이 프레임의 문서에만 한정한다. 메타 응답에는 행/방 정보가 없다.
        const c=await reader.read(m.force===true);return {screen:c.screen,visible:c.visible};
      }
      case 'capture': {
        if(m.observe===true && m.restart===true)stop(true);
        if(m.observe===true && document.hidden)return null;
        if(m.observe===true){start();captureOwner=typeof m.owner==='string'?m.owner:null;}else if(observer) stop(true);
        const sessionAtStart=session;
        const capture=await reader.read(m.force===true);
        if(session!==sessionAtStart) throw Error();
        return {session,capture,forced:m.force===true,stats:state.stats(capture.rows.length),events:state.events};
      }
      case 'branch-popup-watch':return popupReader.bind(m.token,m.run,m.since);
      case 'branch-popup-end':popupReader.end(m.run);return true;
      case 'branch-menu-hold': {
        if(!directChild||!observer||document.hidden||typeof m.token!=='string')return null;
        const pending=branchSignals.menuHold(m.token);
        if(pending){start();branchSignals.arm(m.token,BRANCH_LEASE);popupReader.arm(m.token,BRANCH_LEASE);}
        return pending;
      }
      case 'branch-arm':
        if(typeof m.token!=='string' || !/^[a-z0-9-]{1,64}$/i.test(m.token) || document.hidden ||
          m.scope!==(topHere?'top':'chat') || (directChild && !observer))return null;
        branchSignals.arm(m.token,BRANCH_LEASE);popupReader.arm(m.token,BRANCH_LEASE);return true;
      case 'scene-jump': {
        const epoch=session;
        return scrollVerified(document,location,m.marks,m.proof,()=>directChild&&!document.hidden&&session===epoch&&(!m.run||(guard===m.run&&Date.now()<until)));
      }
      case 'branch-verify-row': {
        // 클릭 직후 화면이 이미 전환됐거나 행이 사라졌다면 간접 근거를 버린다. 수집 자료 자체는 회신하지 않는다.
        const basis=m.basis;
        const current=()=>directChild && !!observer && !document.hidden && branchSignals.active(m.token) && session===m.session;
        if(!current() || typeof m.contextHash!=='string' || !basis || !Number.isSafeInteger(basis.index) ||
          typeof basis.idHash!=='string')return false;
        const c=await reader.read(true);
        return current() && c.visible && c.screen==='chat' && c.contextHash===m.contextHash &&
          c.rows.some(r=>r.index===basis.index && !r.special && r.normalized && r.idHash===basis.idHash && r.textHash===basis.textHash);
      }
      case 'branch-disarm': popupReader.release(m.token);branchSignals.disarmToken(m.token);return true;
      case 'clear-log': state.events.length=0;return true;
      case 'stop':
        // 이전 탭 세대의 비동기 중지가 같은 문서의 새 관찰까지 끊지 않는다.
        if(m.owner!==undefined && m.owner!==captureOwner)return false;
        stop(true);return true;
      default:return null;
    }
  }
  void run().then(x=>respond({ok:true,value:x}),()=>respond({ok:false}));return true;
});

// 새 프레임의 실행 준비는 재조회 신호일 뿐 목적지 근거가 아니다.
if(directChild&&!document.hidden)void chrome.runtime.sendMessage?.({protocol:'zeta-branch-ready-1'}).catch(()=>{});
