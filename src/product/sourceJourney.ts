import type {Dashboard} from '../application/observation';
import {digest,evidence,type Mark} from './identity';
import type {Book,Node} from './model';
import {activeRoom,shortSourceNode} from './room';
import {locate} from './scenes';
import {docOf,journeyMatch,rootOf,sameSample} from './savedJourney';

type Comparison='source'|'other'|'ambiguous'|'none';
export type SourceTrace={
  nodeFound:boolean;keyStored:boolean;keyMatched:boolean;keyUnique:boolean;activeRoom:Comparison;locate:Comparison;journeyMatch:Comparison;
  savedCount:number;currentCount:number;commonIds:number;foreignIds:number;positionConflict:boolean;historicalIdMoved:boolean;historicalSlotChanged:boolean;
  savedRange:[number,number]|null;currentRange:[number,number]|null;tabBound:boolean;rootBound:boolean;childBound:boolean;
  independent:'unavailable'|'unchanged'|'changed';learn:'not-needed'|'saved'|'busy'|'changed'|'failed'|'not-applicable';
  decision:'approved'|'rejected';reason:string;
};
// 아래 정보는 이번 이동에서만 보관한다. 진단에는 식별자·제목·본문·지문을 내보내지 않는다.
export type SourceProof={marks:Mark[];context:string|null;answers:string;retried?:boolean};
const relation=(found:{id:string|null;ambiguous:boolean},id:string|undefined):Comparison=>found.id?found.id===id?'source':'other':found.ambiguous?'ambiguous':'none';
const range=(m:Mark[]):[number,number]|null=>m.length?[m[0].i,m[m.length-1].i]:null;
// 노드 및 책갈피와 비교한 과거 위치 차이는 진단 정보다. 다른 소유자의 실제 ID 겹침만 방 결속과 충돌한다.
export function compareSourceHistory(book:Book,id:string|undefined,marks:Mark[]){
  const ids=new Set(marks.map(m=>m.h)),at=new Map(marks.map(m=>[m.i,m.h])),byId=new Map(marks.map(m=>[m.h,m.i]));
  const own=new Set<string>(),foreign=new Set<string>();let historicalIdMoved=false,historicalSlotChanged=false;
  const inspect=(m:Mark,owner:string)=>{
    if(owner===id){
      if(ids.has(m.h))own.add(m.h);
      if(at.has(m.i)&&at.get(m.i)!==m.h)historicalSlotChanged=true;
      if(byId.has(m.h)&&byId.get(m.h)!==m.i)historicalIdMoved=true;
    }else if(ids.has(m.h))foreign.add(m.h);
  };
  for(const p of book.plots){
    p.nodes.forEach(n=>n.marks.forEach(m=>inspect(m,n.id)));
    p.scenes.forEach(q=>{inspect({i:q.index,h:q.idHash},q.node);q.witness.forEach(m=>inspect(m,q.node));});
  }
  return {own,foreign,historicalIdMoved,historicalSlotChanged};
}
export function sourceRecord(book:Book,id:string|undefined,name:string|undefined,key:string|undefined,target:string,marks?:Mark[]){
  const p=book.plots.find(x=>x.nodes.some(n=>n.id===target)),n=p?.nodes.find(n=>n.id===id);
  if(!n||n.autoOff||n.title!==name||!digest(key)||n.roomKey!==key||book.plots.flatMap(x=>x.nodes).filter(o=>o.roomKey===key).length!==1)return false;
  return !marks||compareSourceHistory(book,id,marks).foreign.size===0;
}
export function sourceRows(v:Dashboard){
  const c=v.capture;if(v.screen!=='chat'||!c?.visible||c.screen!=='chat'||v.manualCollectedAt==null||v.manualCollectedAt!==c.collectedAt)return [];
  const m=evidence(c,c.rows.length);
  return m.length===c.rows.filter(r=>!r.special).length?m:[];
}
// 요청 동안 이미 관찰한 답변이 같은 ID 아래에서 재생성·전환되면 독립 시료가 아니다. 영구 기록에는 쓰지 않는다.
const sourceAnswers=(v:Dashboard)=>JSON.stringify(v.capture?.rows.filter(row=>!row.special).map(row=>
  [row.index,row.textHash,row.textLength,row.slideCount,row.activeSlide]).sort((a,b)=>Number(a[0])-Number(b[0]))??[]);
export const sourceProofFor=(v:Dashboard,marks:Mark[]):SourceProof=>({marks,context:v.capture!.contextHash,answers:sourceAnswers(v)});
export const sameSourceRows=(proof:SourceProof,v:Dashboard)=>!!v.capture&&proof.context===v.capture.contextHash&&sameSample(proof.marks,sourceRows(v))&&proof.answers===sourceAnswers(v);
// 고유한 활성 방의 출발 후보를 검사한다. 실제 승인은 현재 표본끼리 같은지 독립 재수집한 뒤에만 가능하다.
export function evaluateSource(book:Book,node:Node|undefined,v:Dashboard,tab:number,root:string,originDoc?:string,short=true){
  const marks=sourceRows(v),{own,foreign,historicalIdMoved,historicalSlotChanged}=compareSourceHistory(book,node?.id,marks);
  const owners=book.plots.flatMap(p=>p.nodes).filter(n=>digest(v.roomKey)&&n.roomKey===v.roomKey);
  const active=activeRoom(book.plots,marks,v.roomKey),loc=locate(book.plots,marks);
  const old=node?journeyMatch(book,node.id,v.capture,short):{id:null,ambiguous:false};
  const trace:SourceTrace={nodeFound:!!node,keyStored:!!node?.roomKey,keyMatched:!!node?.roomKey&&node.roomKey===v.roomKey,keyUnique:owners.length===1,
    activeRoom:relation(active,node?.id),locate:relation(loc,node?.id),journeyMatch:relation(old,node?.id),savedCount:node?.marks.length??0,currentCount:marks.length,
    commonIds:own.size,foreignIds:foreign.size,positionConflict:historicalIdMoved||historicalSlotChanged,historicalIdMoved,historicalSlotChanged,
    savedRange:range(node?.marks??[]),currentRange:range(marks),tabBound:v.tabId===tab,
    rootBound:rootOf(v)===root&&!!root,childBound:!!docOf(v)&&(!originDoc||docOf(v)===originDoc)&&v.frames.filter(f=>f.frameId!==0&&f.visible).length===1,
    independent:'unavailable',learn:'not-applicable',decision:'rejected',reason:'unverified'};
  const finishedBranch=!!v.productBinding&&!!node&&book.plots.some(p=>p.edges.some(e=>e.candidate===v.productBinding!.id&&e.child===node.id));
  const failure=!trace.tabBound||!trace.rootBound||!trace.childBound?'document-binding':v.branchPending||v.loadingGap||v.menuPending||v.displayOrigin||v.productBinding&&!finishedBranch?'transition':
    !node?'source-missing':node.autoOff||v.observationIntent===false?'observation-stopped':owners.length>1?'duplicate-room':v.roomBlocked||!trace.keyMatched||!trace.keyUnique?'room-binding':
    foreign.size?'foreign-owner':active.id!==node.id?'active-room-mismatch':!marks.length?'incomplete-sample':
    marks.length<3&&(!short||shortSourceNode(book.plots,marks,v.roomKey)!==node.id)?'short-unverified':null;
  trace.reason=failure??'awaiting-independent';
  return {failure,marks,trace};
}
