import {safeBranchExport} from '../domain/branch/diagnostics';
import {safeDiagnostic, DIAGNOSTIC_ROW_LIMIT} from '../domain/message/idDiagnostics';
import type {FrameCapture, Snapshot} from '../domain/message/model';
import {eventNames, type Dashboard} from './observation';
import {sanitized,snapshots} from '../storage/snapshots';
export type { Dashboard } from './observation';

type PanelRequest={kind:'query';force?:boolean;expectedTabId?:number}|{kind:'reset'|'branch-reset';expectedTabId:number}|{kind:'toggle';enabled:boolean;expectedTabId:number};
async function request<T>(msg:PanelRequest):Promise<T> {
  const windowId=(await chrome.windows.getCurrent()).id;
  const reply=await chrome.runtime.sendMessage({protocol:'zeta-branch-panel-1',windowId,...msg});
  if(!reply?.ok) throw Error('현재 진단 연결을 확인할 수 없습니다. 탭을 새로고침하고 다시 시도하세요.');
  return reply.value;
}
export const queryDashboard=(force=false,expectedTabId?:number)=>request<Dashboard>({kind:'query',force,expectedTabId});
export const setObservation=(enabled:boolean,expectedTabId:number)=>request<void>({kind:'toggle',enabled,expectedTabId});
export const resetBranch=(expectedTabId:number)=>request<void>({kind:'branch-reset',expectedTabId});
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
  return {version:3,branch:safeBranchExport(view.branch),diagnostics,manualCollectedAt:view.capture && view.manualCollectedAt===view.capture.collectedAt && Number.isSafeInteger(view.manualCollectedAt)?view.manualCollectedAt:null,screen:view.screen,frames:view.frames.map((f,i)=>({label:'F'+(i+1),scope:f.frameId===0?'top':'child',screen:f.screen,visible:f.visible})),
    capture:view.capture?sanitized(view.capture):null,observing:view.observing,
    stats:{current:view.stats.current,unique:view.stats.unique,min:view.stats.min,max:view.stats.max,gaps:view.stats.gaps.map(([a,b])=>[a,b])},
    events:view.events.filter(e=>eventNames.includes(e.type)).map(({at,type,count})=>({at,type,count})),
    snapshots:items.map((s,i)=>({label:'S'+(i+1),createdAt:s.createdAt,capture:sanitized(s.capture)}))};
}
