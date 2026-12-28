import {parseReview} from '../domain/branch/review';
import {observationReasons,observationStates,RECOVERY_CHECKS,needsRecheck} from './observation';
import {safeBranchExport} from '../domain/branch/diagnostics';
import {safeDiagnostic, DIAGNOSTIC_ROW_LIMIT} from '../domain/message/idDiagnostics';
import type {FrameCapture, Snapshot} from '../domain/message/model';
import {eventNames, type Dashboard} from './observation';
import {sanitized,snapshots} from '../storage/snapshots';
export type { Dashboard } from './observation';

export const titleProbe=(expectedTabId:number)=>request<{top:import('../zeta/titleProbe').TitleProbe|null;frame:import('../zeta/titleProbe').TitleProbe|null;frameReason:string;membership?:ReturnType<typeof import('../zeta/titleMembership').safeMembershipPair>;protection:ReturnType<import('../zeta/protectionTrace').ProtectionTrace['read']>}|null>({kind:'saved-title-probe',expectedTabId});
type PanelRequest={kind:'saved-title-probe';expectedTabId:number}|{kind:'saved-start'|'saved-step'|'saved-cancel'|'saved-approve-title'|'saved-result';expectedTabId:number;expectedDoc:string;checkpoint?:string;node?:string;sequential?:boolean;reviewTitle?:boolean;titleIntent?:'checked-save'|'pending-review';saveTitle?:string;verifyOnly?:boolean;run:string;preserved?:boolean;automatic?:boolean}|{kind:'scene-jump';checkpoint:string;expectedTabId:number;expectedDoc:string}|{kind:'query';force?:boolean;expectedTabId?:number}|{kind:'reset'|'branch-reset'|'review-clear';expectedTabId:number}|{kind:'toggle';enabled:boolean;expectedTabId:number};
let landingNotice:((tab:number)=>void)|undefined;
let productOpen=false,ownerPort:chrome.runtime.Port|null=null;
function ensureOwner(windowId:number|undefined){
  if(!productOpen||windowId===undefined||ownerPort||!chrome.runtime?.connect)return;
  try{const port=chrome.runtime.connect({name:'zeta-product-owner'});ownerPort=port;
    port.onMessage.addListener((m:unknown)=>{if(m&&typeof m==='object'&&'branchTab' in m&&typeof m.branchTab==='number'&&Number.isSafeInteger(m.branchTab))landingNotice?.(m.branchTab);});port.onDisconnect.addListener(()=>{if(ownerPort===port)ownerPort=null;});port.postMessage(windowId);
  }catch{ownerPort=null;}
}
export function ownProductPanel(onLanding?:(tab:number)=>void){productOpen=true;landingNotice=onLanding;return ()=>{productOpen=false;landingNotice=undefined;ownerPort?.disconnect();ownerPort=null;};}
async function request<T>(msg:PanelRequest):Promise<T> {
  const windowId=(await chrome.windows.getCurrent()).id;
  ensureOwner(windowId);
  const reply=await chrome.runtime.sendMessage({protocol:'zeta-branch-panel-1',windowId,...msg});
  if(!reply?.ok) throw Error('현재 진단 연결을 확인할 수 없습니다. 탭을 새로고침하고 다시 시도하세요.');
  return reply.value;
}
// 패널의 창에만 묶인 가벼운 확인. 콘텐츠/서비스 워커를 깨우거나 수집 리스를 갱신하지 않는다.
export async function panelGate(expected:number|null):Promise<'ready'|'away'|'tab-changed'|'unverified'> {
  try{
    const win=await chrome.windows.getCurrent();
    if(typeof win.id!=='number' || typeof win.focused!=='boolean')return 'unverified';
    if(!win.focused)return 'away';
    const tabs=await chrome.tabs.query({active:true,windowId:win.id});
    if(tabs.length!==1 || tabs[0].windowId!==win.id || tabs[0].id==null)return 'unverified';
    return expected!=null && tabs[0].id!==expected?'tab-changed':'ready';
  }catch{return 'unverified';}
}
export const queryDashboard=(force=false,expectedTabId?:number)=>request<Dashboard>({kind:'query',force,expectedTabId});
export type SavedRequest={expectedTabId:number;expectedDoc:string;expectedOrigin?:string;expectedOriginDoc?:string;checkpoint?:string;node?:string;sequential?:boolean;reviewTitle?:boolean;saveTitle?:string;verifyOnly?:boolean;run:string};
export const savedTravel=(kind:'saved-start'|'saved-step'|'saved-cancel'|'saved-approve-title'|'saved-result',r:SavedRequest,titles?:{approvedOld:string;approvedNew:string})=>
  request<import('../product/savedJourney').Status|null>({kind,...r,...titles,...(kind==='saved-start'?{automatic:true,...(r.reviewTitle?{titleIntent:r.saveTitle===undefined?'pending-review' as const:'checked-save' as const}:{})}:{})});
export const jumpScene=(checkpoint:string,expectedTabId:number,expectedDoc:string)=>request<import('../zeta/capture').Jump>({kind:'scene-jump',checkpoint,expectedTabId,expectedDoc});
export const setObservation=(enabled:boolean,expectedTabId:number)=>request<void>({kind:'toggle',enabled,expectedTabId});
export const resetBranch=(expectedTabId:number)=>request<void>({kind:'branch-reset',expectedTabId});
export const clearReview=(expectedTabId:number)=>request<void>({kind:'review-clear',expectedTabId});
export const resetDiagnostics=(expectedTabId:number)=>request<void>({kind:'reset',expectedTabId});
const store=()=>snapshots(chrome.storage.local);
export const saveSnapshot=(name:string,capture:FrameCapture)=>store().save(name,capture);
export const listSnapshots=()=>store().list();
export const deleteSnapshot=(id:string)=>store().remove(id);
export const clearSnapshots=()=>store().clear();
export function makeSafeExport(view:Dashboard,items:Snapshot[]) {
  // 화이트리스트 재구성: 자동 수집 제목, 사용자가 지은 이름, 문서 ID, 경고 자유문 등은 복사하지 않는다.
  const diagnostics=(view.capture?.rows??[]).filter(r=>!r.normalized && !r.special && r.idDiagnostic).slice(-DIAGNOSTIC_ROW_LIMIT).flatMap(r=>{
    const shape=safeDiagnostic(r.idDiagnostic);
    return shape && Number.isSafeInteger(r.index) && r.index>=0 ? [{index:r.index,activeSlide:r.activeSlide===true,...shape}] : [];
  });
  const waiting=view.waitingForWindow===true && view.observationIntent===true && view.observationStatus==='paused' && view.observationReason==='window-not-focused';
  return {version:3,observationIntent:typeof view.observationIntent==='boolean'?view.observationIntent:null,
    observationStatus:view.observationStatus && observationStates.includes(view.observationStatus)?view.observationStatus:null,
    observationReason:view.observationReason && observationReasons.includes(view.observationReason)?view.observationReason:null,
    recoveryChecks:typeof view.recoveryChecks==='number' && Number.isInteger(view.recoveryChecks) && view.recoveryChecks>=0 && view.recoveryChecks<=RECOVERY_CHECKS?view.recoveryChecks:null,
    waitingForWindow:waiting,
    recoveryExhausted:!waiting && needsRecheck(view) && view.recoveryChecks===RECOVERY_CHECKS,
    recentCandidate:parseReview(view.recentCandidate),branch:safeBranchExport(view.branch),diagnostics,manualCollectedAt:view.capture && view.manualCollectedAt===view.capture.collectedAt && Number.isSafeInteger(view.manualCollectedAt)?view.manualCollectedAt:null,screen:view.screen,frames:view.frames.map((f,i)=>({label:'F'+(i+1),scope:f.frameId===0?'top':'child',screen:f.screen,visible:f.visible})),
    capture:view.capture?sanitized(view.capture):null,observing:view.observing,
    stats:{current:view.stats.current,unique:view.stats.unique,min:view.stats.min,max:view.stats.max,gaps:view.stats.gaps.map(([a,b])=>[a,b])},
    events:view.events.filter(e=>eventNames.includes(e.type)).map(({at,type,count})=>({at,type,count})),
    snapshots:items.map((s,i)=>({label:'S'+(i+1),createdAt:s.createdAt,capture:sanitized(s.capture)}))};
}
