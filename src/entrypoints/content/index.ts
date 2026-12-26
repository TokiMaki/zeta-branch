import {CaptureReader} from '../../zeta/captureReader';
import {captureFrame,isRelevantMutation,activatedSlide} from '../../zeta/capture';
import {Observation,appendEvent} from '../../application/observation';
import type {FrameCapture} from '../../domain/message/model';
import {BRANCH_LEASE} from '../../domain/branch/diagnostics';
import {BranchSignalReader} from '../../zeta/branchSignals';

const TOP='https://zeta-ai.io', CHILD='https://frame.pingpong.ai';
const topHere=window===window.top && location.origin===TOP;
const directChild=window!==window.top && window.parent===window.top && location.origin===CHILD;
const protocol='zeta-branch-runtime-1';
const state=new Observation();
const branchSignals=new BranchSignalReader(document,topHere?'top':'chat',signal=>{
  void chrome.runtime.sendMessage({protocol:'zeta-branch-signal-1',signal}).catch(()=>{});
});
let observer:MutationObserver|null=null, debounce=0, lease=0;
let captureOwner:string|null=null;
let session=crypto.randomUUID(), slides=new Set<Node>();
const reader=new CaptureReader<FrameCapture>(()=>captureFrame(document,location),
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
function start() {
  clearTimeout(lease);
  if(!observer) {
    state.clear();session=crypto.randomUUID();reader.reset();
    observer=new MutationObserver(ms=>{
      let relevant=false;
      for(const m of ms) if(isRelevantMutation(m)) {
        relevant=true;if(activatedSlide(m)) slides.add(m.target);
      }
      if(relevant) schedule();
    });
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
let arm:{until:number;tokens:Set<string>;bindings:Map<string,HTMLIFrameElement>}|null=null;
if(topHere) window.addEventListener('message',e=>{
  if(e.origin!==CHILD || !arm || arm.until<Date.now() || typeof e.data?.zetaFrameProbe!=='string' || !arm.tokens.has(e.data.zetaFrameProbe)) return;
  const frame=Array.from(document.querySelectorAll('iframe')).find(f=>f.contentWindow===e.source);
  if(frame && !arm.bindings.has(e.data.zetaFrameProbe)) arm.bindings.set(e.data.zetaFrameProbe,frame);
});
chrome.runtime.onMessage.addListener((m,sender,respond)=>{
  if(sender.id!==chrome.runtime.id || m?.protocol!==protocol || (!topHere && !directChild)) return false;
  async function run() {
    switch(m.kind) {
      case 'hello': return {top:topHere};
      case 'arm':
        if(!topHere || !Array.isArray(m.tokens)) return null;
        arm={until:Date.now()+4500,tokens:new Set(m.tokens.filter((s:unknown)=>typeof s==='string')),bindings:new Map()};
        return true;
      case 'probe':
        if(!directChild || typeof m.token!=='string') return null;
        window.parent.postMessage({zetaFrameProbe:m.token},TOP);return true;
      case 'bound': {
        if(!topHere || !arm) return null;
        const local=arm;
        for(let i=0;i<8 && local.bindings.size<local.tokens.size;i++) await new Promise(r=>setTimeout(r,15));
        const mapped=new Set(local.bindings.values());
        const unbound=Array.from(document.querySelectorAll('iframe')).some(f=>{
          if(mapped.has(f) || !hit(f)) return false;
          try{return new URL(f.getAttribute('src')??'',location.origin).origin===CHILD;}catch{return false;}
        });
        return {hits:[...local.bindings].filter(([,f])=>hit(f)).map(([token])=>token),unbound};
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
      case 'branch-arm':
        if(typeof m.token!=='string' || !/^[a-z0-9-]{1,64}$/i.test(m.token) || document.hidden ||
          m.scope!==(topHere?'top':'chat') || (directChild && !observer))return null;
        branchSignals.arm(m.token,BRANCH_LEASE);return true;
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
      case 'branch-disarm': branchSignals.disarmToken(m.token);return true;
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
