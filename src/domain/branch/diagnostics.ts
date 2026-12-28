import {compareBody,partialBodyCounts,sameCopiedAnswer,sameLiveAnswer} from './answer';
import {compareSnapshots} from './compare';
import type {FrameCapture,Row,Screen} from '../message/model';

// 이번 스파이크의 메모리 상한. 기존 영구 스냅샷과 별개이며 방 키가 아니다.
export const inputFailures=['버튼 인식 실패 또는 다른 클릭','우클릭 연결 실패','출발 표본 무효화','메뉴 닫기 입력'] as const;
export type InputFailure=typeof inputFailures[number];
export const BRANCH_ROW_LIMIT=128, BRANCH_SOURCE_AGE=15000, BRANCH_ATTEMPT_AGE=30000, BRANCH_LEASE=8000, BRANCH_LOG_LIMIT=24;
export const branchKinds=['click','contextmenu'] as const;
export type BranchKind=typeof branchKinds[number];
export const branchScopes=['top','chat'] as const;
export const branchTags=['button','a','div','span','li','svg','other'] as const;
export const branchRoles=['button','menuitem','link','option','none','other'] as const;
export type BranchScope=typeof branchScopes[number];
export type BranchTag=typeof branchTags[number];
export type BranchRole=typeof branchRoles[number];
export interface InteractionShape {
  kind:BranchKind; tag:BranchTag; role:BranchRole; scope:BranchScope; command:boolean;
  row:{index:number; idHash:string|null; special:boolean; activeSlide:boolean}|null;
}
export type BranchSignal=InteractionShape & {token:string;seq:number;at:number};
const int=(v:unknown):v is number=>typeof v==='number' && Number.isSafeInteger(v) && v>=0;
const digest=(v:unknown):v is string=>typeof v==='string' && /^[0-9a-f]{64}$/.test(v);
function record(v:unknown):v is Record<string,unknown> {return !!v && typeof v==='object' && !Array.isArray(v);}
function exact(v:Record<string,unknown>,keys:string[]) {return Object.keys(v).length===keys.length && keys.every(k=>Object.hasOwn(v,k));}
function oneOf<T extends string>(allowed:readonly T[],v:unknown):v is T{return typeof v==='string' && allowed.some(a=>a===v);}
export function parseBranchSignal(v:unknown):BranchSignal|null {
  if(!record(v) || !exact(v,['kind','tag','role','scope','command','row','token','seq','at']) ||
    !oneOf(branchKinds,v.kind) || (v.kind==='contextmenu' && v.command!==false) || !oneOf(branchTags,v.tag) || !oneOf(branchRoles,v.role) || !oneOf(branchScopes,v.scope) ||
    typeof v.command!=='boolean' || typeof v.token!=='string' || !/^[a-z0-9-]{1,64}$/i.test(v.token) ||
    !int(v.seq) || v.seq===0 || !int(v.at) || (v.command && v.tag!=='button' && !['button','menuitem'].includes(v.role)))return null;
  let row:InteractionShape['row']=null;
  if(v.row!==null){
    const r=v.row;
    if(v.scope!=='chat' || !record(r) || !exact(r,['index','idHash','special','activeSlide']) || !int(r.index) ||
      (r.idHash!==null && !digest(r.idHash)) || typeof r.special!=='boolean' || typeof r.activeSlide!=='boolean' || (r.special && r.idHash!==null))return null;
    row={index:r.index,idHash:r.idHash,special:r.special,activeSlide:r.activeSlide};
  }
  return {kind:v.kind,tag:v.tag,role:v.role,scope:v.scope,command:v.command,row,seq:v.seq,at:v.at,token:v.token};
}

export type BranchDocument={root:string;documentId:string;frameId:number;session:string};
type Range=[number,number]|null;
export type BranchSample={scope:BranchDocument; capture:FrameCapture; range:Range; total:number; limited:boolean; verifiedAt:number};
function safeRow(r:Row):Row {
  return {index:r.index,idHash:r.normalized && digest(r.idHash)?r.idHash:null,textHash:r.textLength>0 && digest(r.textHash)?r.textHash:null,
    textLength:r.textLength,slideCount:r.slideCount,activeSlide:r.activeSlide,special:r.special,normalized:r.normalized && digest(r.idHash)};
}
export function branchSample(c:FrameCapture,scope:BranchDocument,verifiedAt:number):BranchSample|null {
  if(!c.visible || c.screen!=='chat' || !int(c.collectedAt) || !c.rows.length)return null;
  const all=c.rows.slice().sort((a,b)=>a.index-b.index);
  if(all.some(r=>!int(r.index)) || new Set(all.map(r=>r.index)).size!==all.length)return null;
  const rows=all.slice(-BRANCH_ROW_LIMIT).map(safeRow);
  return {scope:{...scope},range:[all[0].index,all.at(-1)!.index],total:all.length,limited:all.length>rows.length,verifiedAt,
    capture:{screen:'chat',visible:true,collectedAt:c.collectedAt,contextHash:digest(c.contextHash)?c.contextHash:null,rows,rooms:[],warnings:[]}};
}
export const branchPhases=['idle','row-observed','command-observed','waiting-after','comparable','insufficient','expired'] as const;
export type BranchPhase=typeof branchPhases[number];
export type SourceStatus='missing'|'stale'|'fresh';
export type LinkEvidence='none'|'direct-row'|'captured-id';
export interface BranchInteraction {
  order:number; at:number; kind:BranchKind; scope:BranchScope; screen:Screen; tag:BranchTag; role:BranchRole;
  command:boolean; inRow:boolean; rowIndex:number|null; idObserved:boolean; capturedIdHash:string|null; textObserved:boolean;
  special:boolean; activeSlide:boolean; link:LinkEvidence;
}
export const anchorKinds=['direct','indirect-contextmenu','none','conflict'] as const;
export type AnchorEvidence=typeof anchorKinds[number];
export const branchShapes=['middle','observed-tail','diverged','unknown'] as const;
export const decisions=['direct-candidate','indirect-candidate','indirect-tail-candidate','no-anchor','anchor-conflict','root-changed','navigation',
  'no-replacement','limited','ambiguous-anchor','anchor-missing','anchor-text','gap','prefix-text','few-texts','anchor-unobserved','partial-text-unverified','id-evidence','shape'] as const;
export type Decision=typeof decisions[number];
export const alignmentOutcomes=['no-anchor','duplicate','same-position','few','order','offset','not-tail','window','id','answer','contradiction','matched'] as const;
type Alignment={outcome:typeof alignmentOutcomes[number];hits:number;ordered:number;anchorHits:number;mapped:number|null;offset:number|null;consistent:boolean};
type TextStats={beforeUnknown:number;afterUnknown:number;comparable:number;unique:number;anchorVerified:boolean;partial:boolean;bodyConflicts:number;answerConflicts:number};
export interface GapStats {
  text?:TextStats;
  alignment?:Alignment; initial?:{range:Range;same:number;hits:number;ordered:number;changed:boolean};
  before:Range; after:Range; anchor:number|null; pairs:number; matches:number; conflicts:number; replaced:number; unknown:number;
  missing:number; missingIndices:number[]; special:number; rechecked:boolean;
}
export interface BranchComparison {
  mappedAnchor?:number;partialText?:true;confirmed?:boolean; short?:true; waitingEvidence?:boolean; gapStats?:GapStats;
  // v3 내보내기의 기존 전체 집계와 구분되는 기준점까지의 교집합 진단.
  commonRange:Range; commonPairs:number; commonTextMatches:number; commonIdChanges:number; decision:Decision;
  branchShape?:typeof branchShapes[number]; requiresConfirmation?:boolean;
  anchorIncluded:boolean|null; anchorTextMatch:boolean|null; textMatches:number; idMatches:number; idMismatches:number;
  pairedUnknownIds:number; sourceUnknownIds:number; afterUnknownIds:number; unobservedBefore:number; unobservedAfter:number;
  rangeBefore:Range; rangeAfter:Range; firstMismatchAfter:number|null;
  documentChanged:boolean; frameChanged:boolean; rootChanged:boolean; contextChanged:boolean; limited:boolean;
  repeatedAnchor:boolean; candidate:boolean; changed:boolean;
}
export interface BranchAttemptView {
  userConfirmed?:boolean; shortConfirmed?:true; recoveryStop?:'time-limit'|'retry-limit'|'window-changed';rightClickVerified?:boolean;alias:number; at:number; sourceStatus:SourceStatus; sourceScreen:Screen; commandScope:BranchScope;
  anchorIndex:number|null; link:LinkEvidence; sourceRange:Range; sourceCollectedAt:number|null; sourceIdCount:number;
  effectiveAnchorIndex?:number|null; anchorEvidence?:AnchorEvidence;
  indirectRowIndex?:number|null; comparison:BranchComparison|null; screenChanged:boolean; blockedByNavigation:boolean;
}
export interface BranchView {active:boolean;phase:BranchPhase;events:BranchInteraction[];recentRightClick?:{rowIndex:number;at:number}|null;attempt:BranchAttemptView|null;}
export const emptyBranch=(active=false):BranchView=>({active,phase:'idle',events:[],attempt:null});
function sourceRow(sample:BranchSample|null,sig:BranchSignal){
  return sample?.capture.rows.find(r=>sig.row && sig.row.index===r.index)??null;
}
function knownId(r:Row){return r.normalized && !!r.idHash;}
function knownText(r:Row){return r.textLength>0 && !!r.textHash;}
// 관찰 가능한 처음부터 이어진 한두 정상 행만 허용한다. 0행, 잘린/가상 중간 구간, 미확인 ID는 근거가 아니다.
export function shortWindow(s:BranchSample){
  const rows=s.capture.rows,normal=rows.filter(r=>!r.special);
  return !s.limited&&!!s.range&&s.range[0]<=1&&rows.every((r,i)=>r.index===s.range![0]+i)&&normal.length>=1&&normal.length<=2&&
    normal.every(r=>knownId(r)&&knownText(r))&&new Set(normal.map(r=>r.idHash)).size===normal.length&&
    new Set(normal.map(r=>r.textHash)).size===normal.length&&!!s.capture.contextHash;
}
// 원문은 보관하지 않는다. 동일한 본문 지문과 길이가 양쪽에서 유일한 행만 정렬한다.
function orderedPast(left:Row[],right:Row[],anchor:number){
  const sig=(r:Row)=>JSON.stringify([r.textHash,r.textLength]);
  const groups=(rows:Row[])=>{const out=new Map<string,Row[]>();for(const r of rows)if(knownText(r)){const k=sig(r);out.set(k,[...(out.get(k)??[]),r]);}return out;};
  const a=groups(left),b=groups(right),at=left.find(r=>r.index===anchor),anchors=at?(b.get(sig(at))??[]):[];
  const pairs=left.filter(r=>r.index<=anchor&&a.get(sig(r))?.length===1&&b.get(sig(r))?.length===1).map(r=>[r.index,b.get(sig(r))![0].index]);
  const tails:number[]=[];for(const [,j] of pairs){const k=tails.findIndex(v=>v>=j);if(k<0)tails.push(j);else tails[k]=j;}
  const mapped=anchors.length===1?anchors[0].index:null,offset=mapped===null?null:mapped-anchor;
  const consistent=offset!==null&&pairs.length>=3&&pairs.every(([i,j])=>j-i===offset);
  const stats:Alignment={outcome:'no-anchor',hits:pairs.length,ordered:tails.length,anchorHits:anchors.length,mapped,offset,consistent};
  // 이동된 좌표는 더 엄격하다. 양쪽 창은 연속되고 ID가 전부 달라야 하며, 관측된 본문은 유일해야 한다.
  const complete=(rows:Row[],g:Map<string,Row[]>)=>rows.every((r,i)=>knownId(r)&&!r.special&&(!i||r.index===rows[i-1].index+1)&&(!knownText(r)||g.get(sig(r))?.length===1));
  stats.outcome=anchors.length>1||at&&(a.get(sig(at))?.length??0)>1?'duplicate':offset===null?'no-anchor':offset===0?'same-position':pairs.length<3?'few':tails.length!==pairs.length?'order':
    !consistent?'offset':mapped!==right.at(-1)?.index?'not-tail':!complete(left,a)||!complete(right,b)?'window':
    new Set([...left,...right].map(r=>r.idHash)).size!==left.length+right.length?'id':'matched';
  if(stats.outcome!=='matched'||offset===null)return {stats};
  const start=Math.max(left[0].index,right[0].index-offset);
  if(right.some(r=>{const original=a.get(sig(r))?.[0];return original&&original.index!==r.index-offset;})){stats.outcome='contradiction';return {stats};}
  const aligned=left.filter(r=>r.index>=start&&r.index<=anchor).map(l=>[l,right[l.index+offset-right[0].index]] as const);
  if(aligned.length!==anchor-start+1||aligned.some(([l,r])=>!r||compareBody(l,r)===false)){stats.outcome='contradiction';return {stats};}
  if(aligned.some(([l,r])=>compareBody(l,r)===true&&!sameCopiedAnswer(l,r))||!at||!sameCopiedAnswer(at,anchors[0])){stats.outcome='answer';return {stats};}
  const count=aligned.length,matches=pairs.length;
  return {stats,start,mapped:mapped!,count,matches,text:{beforeUnknown:aligned.filter(([l])=>!knownText(l)).length,
    afterUnknown:aligned.filter(([,r])=>!knownText(r)).length,comparable:matches,unique:matches,anchorVerified:true,partial:matches<count,bodyConflicts:0,answerConflicts:0}};

}
export function compareBranch(source:BranchSample,after:BranchSample,anchor:number|null,evidence:AnchorEvidence=anchor===null?'none':'direct',blocked=false,pairedRightClick=false,confirmed=false,shortConfirmed=false,keyedAlignment=false):BranchComparison {
  const a=source.capture,b=after.capture,left=a.rows.filter(r=>!r.special),right=b.rows.filter(r=>!r.special);
  const old=left.find(r=>r.index===anchor),next=right.find(r=>r.index===anchor);
  const comparison=compareSnapshots({id:'A',name:'',capture:a,createdAt:a.collectedAt},{id:'B',name:'',capture:b,createdAt:b.collectedAt});
  const details=comparison.details.filter(d=>d.aIndex!==null && d.bIndex!==null);
  const idMismatches=details.filter(d=>d.idMatch===false).length;
  const pairedUnknownIds=details.filter(d=>d.idMatch===null).length;
  const firstMismatchAfter=anchor===null?null:details.find(d=>d.aIndex!>anchor && d.textMatch===false)?.aIndex??null;
  const anchorIncluded=anchor===null?null:!!old && !!next;
  const anchorTextMatch=old && next?compareBody(old,next):null;
  const repeats=(rows:Row[])=>old?.textHash?rows.filter(r=>r.textHash===old.textHash).length:0;
  const repeatedAnchor=repeats(left)>1 || repeats(right)>1;
  const rootChanged=source.scope.root!==after.scope.root,documentChanged=source.scope.documentId!==after.scope.documentId,
    frameChanged=source.scope.frameId!==after.scope.frameId,contextChanged=a.contextHash!==b.contextHash;
  const limited=source.limited || after.limited;
  // 원래 관찰 범위의 시작으로 교집합을 정한다. 첫 정상 행/첫 일치 행에서 시작하면
  // 안쪽의 특수 행·양쪽에서 빠진 행·불일치가 잘못해서 외곽 미관찰로 처리될 수 있다.
  let lo=source.range && after.range?Math.max(source.range[0],after.range[0]):null;
  const hi=anchor!==null && source.range && after.range?Math.min(anchor,source.range[1],after.range[1]):null;
  // 직결 회귀: 양쪽에서 실제로 확인된 선행 특수 행만 정상 메시지 범위 밖으로 둔다.
  // 내부 특수/누락, 한쪽만 특수, 간접 판정의 누락은 건너뛰지 않는다.
  if(evidence==='direct' && lo!==null && hi!==null){
    const specialA=new Set(a.rows.filter(r=>r.special).map(r=>r.index)),specialB=new Set(b.rows.filter(r=>r.special).map(r=>r.index));
    while(lo<hi && specialA.has(lo) && specialB.has(lo))lo++;
  }
  const commonRange:Range=comparison.alignment==='same-index' && lo!==null && hi!==null && lo<=hi?[lo,hi]:null;
  const common=details.filter(d=>commonRange && d.aIndex===d.bIndex && d.aIndex!>=commonRange[0] && d.aIndex!<=commonRange[1]);
  const commonPairs=common.length,commonTextMatches=common.filter(d=>d.textMatch===true).length,
    commonIdChanges=common.filter(d=>d.idMatch===false).length;
  const indices=new Set(common.map(d=>d.aIndex));
  const leftCommon=left.filter(r=>indices.has(r.index)),rightCommon=right.filter(r=>indices.has(r.index));
  const prefixComplete=commonRange!==null && commonRange[1]===anchor && commonPairs===commonRange[1]-commonRange[0]+1;
  const shortening=anchor!==null && left.some(r=>r.index>anchor) && after.range?.[1]===anchor;
  const indirect=evidence==='indirect-contextmenu';
  const distinctIds=(rows:Row[])=>new Set(rows.filter(knownId).map(r=>r.idHash)).size;
  // 직접 확인한 입력 쌍은 화면 밖 시작점 대신 기준 행까지 연속된 교집합을 쓴다.
  const sameTailWindow=(indirect||pairedRightClick) && anchor!==null && source.range!==null && after.range!==null &&
    source.range[1]===anchor && after.range[1]===anchor && prefixComplete &&
    (pairedRightClick&&documentChanged || source.range[0]===after.range[0]&&commonPairs===source.total&&commonPairs===after.total);
  // 활성 답변 자체의 ID가 없는 경우, 그 행을 ID 교체 근거에 포함하지 않는다.
  const unknownTail=!!(sameTailWindow&&pairedRightClick&&documentChanged&&old&&next&&(!knownId(old)||!knownId(next))&&
    (knownId(old)||old.activeSlide)&&(knownId(next)||next.activeSlide)&&pairedUnknownIds===1&&commonIdChanges>=3);
  const oldIds=new Set(left.filter(knownId).map(r=>r.idHash));
  const tailIds=distinctIds(left)===left.filter(knownId).length&&distinctIds(right)===right.filter(knownId).length&&
    right.filter(knownId).every(r=>!oldIds.has(r.idHash))&&commonIdChanges+(unknownTail?1:0)===commonPairs;
  const distinctTexts=new Set(common.filter(d=>d.textMatch===true).map(d=>leftCommon.find(r=>r.index===d.aIndex)!.textHash)).size;
  let decision:Decision=evidence==='conflict'?'anchor-conflict':anchor===null || evidence==='none'?'no-anchor':
    blocked?'navigation':rootChanged?'root-changed':limited?'limited':repeatedAnchor?'ambiguous-anchor':
    indirect && !documentChanged && !frameChanged?'no-replacement':!anchorIncluded?'anchor-missing':
    anchorTextMatch!==true?'anchor-text':!prefixComplete?'gap':commonTextMatches!==commonPairs?'prefix-text':
    distinctTexts<(sameTailWindow?3:2)?'few-texts':
    commonIdChanges<2 || commonIdChanges+(unknownTail?1:0)!==commonPairs || (indirect && (distinctIds(leftCommon)<2 || distinctIds(rightCommon)<2))?'id-evidence':
    shortening?(indirect?'indirect-candidate':'direct-candidate'):
    sameTailWindow?(tailIds?(indirect?'indirect-tail-candidate':'direct-candidate'):'id-evidence'):
    !indirect && firstMismatchAfter!==null?'direct-candidate':'shape';
  // 관찰하지 않은 인덱스는 불일치가 아니다. 실제로 비교한 동일 위치의 정상 행만 증거로 센다.
  const missingIndices:number[]=[];
  const span=commonRange?commonRange[1]-commonRange[0]+1:0;
  const special=new Set([...a.rows,...b.rows].filter(r=>r.special&&commonRange&&r.index>=commonRange[0]&&r.index<=commonRange[1]).map(r=>r.index));
  const missing=Math.max(0,span-commonPairs-special.size);
  if(commonRange&&missing){const observed=[...new Set([...indices,...special].filter((n):n is number=>n!==null))].sort((x,y)=>x-y);
    let start=commonRange[0];
    for(const n of [...observed,commonRange[1]+1]){for(let k=start;k<n&&missingIndices.length<12;k++)missingIndices.push(k);if(missingIndices.length===12)break;start=n+1;}
  }
  const pairs=leftCommon.map(l=>[l,rightCommon.find(r=>r.index===l.index)!] as const);
  const bodyConflicts=pairs.filter(([l,r])=>compareBody(l,r)===false).length;
  const answerConflicts=pairs.filter(([l,r])=>compareBody(l,r)===true&&!sameCopiedAnswer(l,r)||
    compareBody(l,r)===false&&(l.slideCount>0||r.slideCount>0)).length;
  const conflicts=pairs.filter(([l,r])=>compareBody(l,r)!==null&&!sameCopiedAnswer(l,r)).length;
  const unknown=common.filter(d=>d.idMatch===null).length;
  const alignment=anchor!==null&&confirmed&&!shortConfirmed?orderedPast(left,right,anchor):undefined;
  const textStats:TextStats={beforeUnknown:leftCommon.filter(r=>!knownText(r)).length,afterUnknown:rightCommon.filter(r=>!knownText(r)).length,
    comparable:common.filter(d=>d.textMatch!==null).length,unique:alignment?.stats.hits??0,anchorVerified:!!old&&!!next&&sameCopiedAnswer(old,next),partial:false,bodyConflicts,answerConflicts};
  const gapStats:GapStats={text:textStats,before:source.range,after:after.range,anchor,pairs:commonPairs,matches:commonTextMatches,conflicts,replaced:commonIdChanges,unknown,missing,missingIndices,special:special.size,rechecked:false};
  let waitingEvidence=false,partial=false;
  const explicit=confirmed&&pairedRightClick&&documentChanged&&!blocked&&!rootChanged&&!limited&&(indirect||evidence==='direct')&&!!old;
  if(explicit){
    const duplicates=distinctIds(left)!==left.filter(knownId).length||distinctIds(right)!==right.filter(knownId).length;
    const sharedId=right.some(r=>knownId(r)&&oldIds.has(r.idHash));
    const shape=right.at(-1)?.index===anchor;
    const incomplete=textStats.comparable<commonPairs;
    const aligned=alignment?.stats;
    if(repeatedAnchor)decision='ambiguous-anchor';
    else if(conflicts)decision=next&&anchorTextMatch===false?'anchor-text':'prefix-text';
    else if(sharedId||duplicates)decision='id-evidence';
    else if(!next||!textStats.anchorVerified||commonPairs<3||distinctTexts<3||commonIdChanges<3){
      decision=!next?'anchor-missing':!textStats.anchorVerified?'anchor-unobserved':commonIdChanges<3?'id-evidence':'few-texts';waitingEvidence=true;
    }else if(!shape)decision='shape';
    else if(incomplete&&(!keyedAlignment||aligned?.outcome!=='same-position'||!aligned.consistent||aligned.ordered!==aligned.hits||aligned.hits<3||
      !prefixComplete||!partialBodyCounts(commonPairs,commonTextMatches,commonIdChanges,unknown)||left.some(r=>!knownId(r))||right.some(r=>!knownId(r)))){
      decision='partial-text-unverified';waitingEvidence=true;
    }else{
      partial=incomplete;textStats.partial=partial;
      decision=indirect?(left.at(-1)?.index===anchor?'indirect-tail-candidate':'indirect-candidate'):'direct-candidate';
    }
  }
  // 이 경로는 등록 UUID로 검증한 출발의 실제 사용자 확정에만 호출된다.
  // 비교 후보는 아직 저장 권한이 아니며, 새 목적지 UUID/문서와 독립 표본을 나중에 결속해야 한다.
  const short=shortConfirmed&&explicit&&shortWindow(source)&&shortWindow(after);
  if(short){
    const prefix=left.filter(r=>r.index<=anchor!),expected=a.rows.filter(r=>r.index<=anchor!);
    const samePrefix=expected.length===b.rows.length&&expected.every((r,i)=>r.index===b.rows[i].index&&r.special===b.rows[i].special);
    if(repeatedAnchor||conflicts||right.some(r=>knownId(r)&&oldIds.has(r.idHash)))waitingEvidence=false;
    else if(!samePrefix||right.at(-1)?.index!==anchor){
      decision=!next?'anchor-missing':'shape';waitingEvidence=!next;
    }else if(!next||anchorTextMatch!==true||!knownId(old!)||prefix.length!==commonPairs||right.length!==commonPairs||commonPairs<1||
      commonIdChanges!==commonPairs||commonTextMatches!==commonPairs||unknown!==0||missing!==0){decision='id-evidence';waitingEvidence=false;}
    else{decision=indirect?(left.at(-1)?.index===anchor?'indirect-tail-candidate':'indirect-candidate'):'direct-candidate';waitingEvidence=false;}
  }
  if(explicit&&alignment&&anchor!==null){
    gapStats.alignment=alignment.stats;
    if(keyedAlignment&&alignment.start!==undefined&&alignment.mapped!==undefined&&source.capture.rows.length===left.length&&after.capture.rows.length===right.length){
      const count=alignment.count!,matches=alignment.matches!,tail=left.at(-1)?.index===anchor;
      gapStats.text=alignment.text;
      return {confirmed:true,...(matches<count?{partialText:true as const}:{}),mappedAnchor:alignment.mapped,waitingEvidence:false,gapStats,commonRange:[alignment.start,anchor],commonPairs:count,commonTextMatches:matches,commonIdChanges:count,
        decision:indirect?(tail?'indirect-tail-candidate':'indirect-candidate'):'direct-candidate',branchShape:tail?'observed-tail':'middle',requiresConfirmation:true,anchorIncluded:true,anchorTextMatch:true,textMatches:comparison.textMatches,idMatches:comparison.idMatches,idMismatches,pairedUnknownIds:0,sourceUnknownIds:0,afterUnknownIds:0,
        unobservedBefore:comparison.onlyA.length,unobservedAfter:comparison.onlyB.length,rangeBefore:source.range,rangeAfter:after.range,firstMismatchAfter,documentChanged,frameChanged,rootChanged,contextChanged,limited,repeatedAnchor:false,candidate:true,changed:true};
    }
  }
  const candidate=decision==='direct-candidate' || decision==='indirect-candidate' || decision==='indirect-tail-candidate';
  const branchShape=!candidate?'unknown':explicit?(left.at(-1)?.index===anchor?'observed-tail':'middle'):shortening?'middle':sameTailWindow?'observed-tail':'diverged';
  const changed=rootChanged || documentChanged || frameChanged || contextChanged || idMismatches>0 ||
    comparison.details.some(d=>d.textMatch===false) || comparison.onlyA.length>0 || comparison.onlyB.length>0 ||
    (comparison.alignment==='undetermined' && (source.range?.[0]!==after.range?.[0] || source.range?.[1]!==after.range?.[1]));
  // 정렬 불가일 때 상대편의 삭제·누락이라고 세지 않고 각 표본의 미대응 행만 표시한다.
  return {confirmed:explicit,...(partial&&candidate?{partialText:true as const}:{}),...(short&&candidate?{short:true as const}:{}),waitingEvidence,gapStats,commonRange,commonPairs,commonTextMatches,commonIdChanges,decision,branchShape,requiresConfirmation:candidate,anchorIncluded,anchorTextMatch,textMatches:comparison.textMatches,idMatches:comparison.idMatches,idMismatches,pairedUnknownIds,
    sourceUnknownIds:left.filter(r=>!knownId(r)).length,afterUnknownIds:right.filter(r=>!knownId(r)).length,
    unobservedBefore:comparison.alignment==='undetermined'?left.length:comparison.onlyA.length,
    unobservedAfter:comparison.alignment==='undetermined'?right.length:comparison.onlyB.length,
    rangeBefore:source.range,rangeAfter:after.range,firstMismatchAfter,documentChanged,frameChanged,rootChanged,contextChanged,limited,repeatedAnchor,candidate,changed};
}

type RecentRightClick={rowIndex:number;at:number;idHash:string|null;textHash:string|null;scope:BranchDocument;contextHash:string|null;seq:number;token:string};
function continuous(p:RecentRightClick,s:BranchSample|null){
  if(!s || s.scope.root!==p.scope.root || s.scope.documentId!==p.scope.documentId || s.scope.frameId!==p.scope.frameId ||
    s.scope.session!==p.scope.session || s.capture.contextHash!==p.contextHash)return false;
  return s.capture.rows.some(r=>r.index===p.rowIndex && !r.special && (knownId(r)||p.idHash===null&&r.activeSlide&&s.range?.[1]===r.index) && r.idHash===p.idHash && r.textHash===p.textHash);
}
type Attempt={incompleteTextSample?:BranchSample;alignedSample?:BranchSample;alignmentKey?:string;firstMismatch?:{sample:BranchSample;stats:GapStats};pendingAt?:number;rechecked?:boolean;view:BranchAttemptView;source:BranchSample|null;sealed:boolean;retry?:{first:BranchSample;checks:number;at:number}};
function sameIncompleteWindow(first:BranchSample,next:BranchSample){
  const x=first.scope,y=next.scope,a=first.capture,b=next.capture;
  return x.root===y.root&&x.documentId===y.documentId&&x.frameId===y.frameId&&!!a.contextHash&&a.contextHash===b.contextHash&&
    !next.limited&&a.rows.length===b.rows.length&&a.rows.every((r,i)=>{const n=b.rows[i];return r.index===n.index&&r.special===n.special&&
      r.activeSlide===n.activeSlide&&r.slideCount===n.slideCount&&r.textLength===n.textLength&&r.textHash===n.textHash&&(!r.idHash||r.idHash===n.idHash);});
}
export class BranchObservation {
  private phase:BranchPhase='idle';
  private events:BranchInteraction[]=[];
  private attempt:Attempt|null=null;
  private recent:RecentRightClick|null=null;
  private sequence=0;
  private attemptSequence=0;
  clear(){this.recent=null;this.phase='idle';this.events=[];this.attempt=null;this.sequence=0;this.attemptSequence=0;}
  private expire(now:number){
    if(this.recent && now<this.recent.at)this.recent=null;
    if(this.attempt && !this.attempt.view.rightClickVerified && now-this.attempt.view.at>=BRANCH_ATTEMPT_AGE){this.attempt=null;this.phase='expired';}
    this.events=this.events.filter(e=>now-e.at<BRANCH_ATTEMPT_AGE);
    if(!this.events.length && this.phase==='row-observed')this.phase='idle';
  }
  // 같은 채팅 문서의 바로 다음 입력만 고려한다. 늦게 도착하거나 빠진 입력도 연결 근거가 될 수 없다.
  // 행 안의 명령에는 이전 우클릭을 간접 앵커로 부여하지 않는다. 다른 행이면 충돌 검사용으로만 읽는다.
  indirectBasis(sig:BranchSignal,screen:Screen,source:BranchSample|null,now:number){
    this.expire(now);
    const p=this.recent;
    if(!p?.contextHash || sig.kind!=='click' || !sig.command || (sig.row && sig.row.index===p.rowIndex) || sig.scope!=='chat' || screen!=='chat' ||
      sig.seq!==p.seq+1 || sig.token!==p.token || sig.at<p.at || !continuous(p,source))return null;
    return {index:p.rowIndex,idHash:p.idHash,textHash:p.textHash};
  }
  record(sig:BranchSignal,screen:Screen,source:BranchSample|null,now:number,liveBasisVerified=false){
    this.expire(now);
    const row=sourceRow(source,sig);
    const sourceStatus:SourceStatus=!source?'missing':sig.at<source.capture.collectedAt || (sig.at-source.verifiedAt>BRANCH_SOURCE_AGE && !liveBasisVerified)?'stale':'fresh';
    const linked=!!row && !!sig.row && !row.special && !sig.row.special && !!row.idHash && row.idHash===sig.row.idHash;
    const link:LinkEvidence=linked?'captured-id':sig.row?'direct-row':'none';
    const recentBasis=sourceStatus==='fresh'?this.indirectBasis(sig,screen,source,now):null;
    const right=this.recent;
    const paired=!!right&&sig.kind==='click'&&sig.command&&sig.scope==='chat'&&sig.token===right.token&&sig.seq===right.seq+1&&sig.at>=right.at&&continuous(right,source)&&sourceStatus==='fresh'&&(sig.row?linked&&sig.row.index===right.rowIndex:liveBasisVerified&&!!recentBasis);
    this.recent=null;
    const last=this.events.at(-1);
    if(sig.kind==='click' && last?.kind==='click' && sig.at-last.at>=0 && sig.at-last.at<500 && last.scope===sig.scope && last.rowIndex===(sig.row?.index??null) &&
      last.tag===sig.tag && last.role===sig.role && last.command===sig.command)return;
    const event:BranchInteraction={order:++this.sequence,at:sig.at,kind:sig.kind,scope:sig.scope,screen,tag:sig.tag,role:sig.role,command:sig.command,
      inRow:!!sig.row,rowIndex:sig.row?.index??null,idObserved:linked,capturedIdHash:linked?row!.idHash:null,textObserved:!!row && knownText(row),special:sig.row?.special??false,
      activeSlide:sig.row?.activeSlide??false,link};
    this.events.push(event);this.events=this.events.slice(-BRANCH_LOG_LIMIT);
    if(sig.kind==='contextmenu'){
      if(screen==='chat' && sig.scope==='chat' && sourceStatus==='fresh' && source && row && (linked ||
        liveBasisVerified&&!row.special&&!row.idHash&&!sig.row?.idHash&&sig.row?.activeSlide&&row.activeSlide&&row.index===source.range?.[1]&&knownText(row))){
        this.recent={rowIndex:row.index,at:sig.at,idHash:row.idHash,textHash:row.textHash,scope:{...source.scope},
          contextHash:source.capture.contextHash,token:sig.token,seq:sig.seq};
      }
    }
    if(sig.kind!=='click' || !sig.command){
      if(!this.attempt && sig.row){this.phase='row-observed';}
      return;
    }
    const anchorIndex=linked && sourceStatus==='fresh' && sig.scope==='chat'?sig.row!.index:null;
    const indirectRowIndex=!sig.row && liveBasisVerified?recentBasis?.index??null:null;
    const conflict=anchorIndex!==null && recentBasis!=null && anchorIndex!==recentBasis.index;
    const anchorEvidence:AnchorEvidence=conflict?'conflict':anchorIndex!==null?'direct':indirectRowIndex!==null?'indirect-contextmenu':'none';
    const effectiveAnchorIndex=conflict?null:anchorIndex??indirectRowIndex;
    this.attempt={source, sealed:false,view:{rightClickVerified:paired,alias:++this.attemptSequence,at:sig.at,sourceStatus,sourceScreen:source?'chat':screen,
      commandScope:sig.scope,anchorIndex,link,indirectRowIndex,effectiveAnchorIndex,anchorEvidence,sourceRange:source?.range??null,sourceCollectedAt:source?.capture.collectedAt??null,
      sourceIdCount:source?.capture.rows.filter(knownId).length??0,comparison:null,screenChanged:false,blockedByNavigation:false}};
    this.phase='command-observed';
  }
  confirm(at:number,short=false){const a=this.attempt;if(a&&!a.sealed&&a.view.at===at&&a.view.rightClickVerified){a.view.userConfirmed=true;if(short&&a.source&&shortWindow(a.source))a.view.shortConfirmed=true;}}
  matchesRoom(key:string){return !this.attempt?.alignmentKey||this.attempt.alignmentKey===key;}
  alignmentRetry(){return this.attempt&&!this.attempt.sealed?this.attempt.firstMismatch:undefined;}
  accept(screen:Screen,after:BranchSample|null,now:number,room?:string,forced=false,firstWindow=false){
    this.expire(now);
    if(this.recent && (screen!=='chat' || !continuous(this.recent,after)))this.recent=null;
    const a=this.attempt;
    if(!a || a.sealed)return;
    const v=a.view;
    if(screen!=='chat'){
      v.screenChanged=true;
      // 이어하기 동선이 끼면 새 분기로 해석하지 않는다. 구매/취소 UI 구조는 미확인이다.
      if(screen==='saved-rooms' || screen==='preview')v.blockedByNavigation=true;
      this.phase='waiting-after';return;
    }
    if(a.retry&&after){const r=a.retry;
      if(!sameIncompleteWindow(r.first,after)){v.recoveryStop='window-changed';a.sealed=true;a.retry=undefined;this.phase='insufficient';return;}
      r.checks++;if(after.capture.collectedAt<=r.first.capture.collectedAt){this.phase='waiting-after';return;}
    }
    if(!after || after.capture.collectedAt<=v.at){this.phase='waiting-after';return;}
    if(!a.source || v.sourceStatus!=='fresh'){this.phase='insufficient';return;}
    const pending=a.firstMismatch;
    if(pending){
      const f=pending.sample,scope=f.scope,n=after.scope;
      if(room!==a.alignmentKey||scope.root!==n.root||scope.frameId!==n.frameId||scope.documentId!==n.documentId||scope.session!==n.session||f.capture.contextHash!==after.capture.contextHash){
        v.recoveryStop='window-changed';a.sealed=true;this.phase='insufficient';return;
      }
      if(!forced){this.phase='waiting-after';return;}
      if(after.capture.collectedAt<=f.capture.collectedAt){v.recoveryStop='window-changed';a.sealed=true;this.phase='insufficient';return;}
    }
    const c=compareBranch(a.source,after,v.effectiveAnchorIndex??null,v.anchorEvidence??'none',v.blockedByNavigation,v.rightClickVerified,v.userConfirmed,v.shortConfirmed===true,!!room);
    if(room&&c.candidate&&(c.mappedAnchor!==undefined||c.partialText)){a.alignmentKey=room;a.alignedSample=after;}
    const g=c.gapStats;
    if(pending&&g){
      const rows=pending.sample.capture.rows;
      g.initial={range:pending.stats.after,same:pending.stats.matches,hits:pending.stats.alignment?.hits??0,ordered:pending.stats.alignment?.ordered??0,changed:!sameIncompleteWindow(pending.sample,after)};
      a.rechecked=true;
      // 동일 ID의 내용이 뒤바뀌거나 범위가 쪼개진 별도 후보는 과도기 교체로 승격하지 않는다.
      const unsafe=after.capture.rows.some(n=>rows.some(o=>o.idHash===n.idHash&&(o.index!==n.index||o.textHash!==n.textHash||o.textLength!==n.textLength||o.activeSlide!==n.activeSlide||o.slideCount!==n.slideCount)));
      if(unsafe||!c.candidate){c.candidate=false;c.requiresConfirmation=false;c.waitingEvidence=false;c.decision=unsafe?'id-evidence':c.decision;v.comparison=c;g.rechecked=true;a.sealed=true;this.phase='insufficient';return;}
      a.firstMismatch=undefined;
    }else if(firstWindow&&room&&g&&c.confirmed&&!v.shortConfirmed&&!c.candidate&&c.decision==='anchor-text'&&g.alignment?.hits===0&&g.pairs>=3&&!g.matches&&g.pairs===g.replaced&&!g.unknown&&!g.special&&!g.missing&&
      g.anchor!==null&&g.after&&g.after[1]>g.anchor&&after.capture.contextHash&&after.capture.rows.every(r=>!r.special&&knownId(r)&&knownText(r))&&new Set(after.capture.rows.map(r=>r.textHash)).size===after.capture.rows.length&&
      new Set([...a.source.capture.rows,...after.capture.rows].map(r=>r.idHash)).size===a.source.capture.rows.length+after.capture.rows.length){
      a.firstMismatch={sample:after,stats:g};a.alignmentKey=room;c.waitingEvidence=true;
    }
    v.screenChanged ||= c.documentChanged || c.frameChanged || c.contextChanged;
    if(a.pendingAt!==undefined&&after.capture.collectedAt>a.pendingAt)a.rechecked=true;
    if(c.gapStats)c.gapStats.rechecked=!!a.rechecked;
    v.comparison=c;
    // 같은 목적지의 완전한 위치·ID 창을 독립 재수집한 뒤에도 본문 근거가 부족하면
    // 대기 타이머를 늘리지 않는다. 기존 복구/다시 시작 경로를 사용한다.
    if(c.confirmed&&!v.shortConfirmed&&c.waitingEvidence&&g&&
        (c.decision==='few-texts'||c.decision==='anchor-unobserved'||c.decision==='partial-text-unverified')&&
        c.anchorIncluded&&g.pairs>=3&&g.after?.[1]===g.anchor&&g.replaced===g.pairs&&!g.missing&&!g.special){
      const first=a.incompleteTextSample;
      if(forced&&first&&after.capture.collectedAt>first.capture.collectedAt&&first.scope.session===after.scope.session&&sameIncompleteWindow(first,after)){
        c.waitingEvidence=false;g.rechecked=true;a.sealed=true;this.phase='insufficient';return;
      }
      a.incompleteTextSample??=after;
    }
    if(c.waitingEvidence){a.pendingAt??=after.capture.collectedAt;this.phase='waiting-after';return;}
    if(c.candidate){this.phase='comparable';a.sealed=true;a.retry=undefined;}
    else if(!c.changed){this.phase='waiting-after';}
    else {
      this.phase='insufficient';
      // 간접 정책은 교체 직후 최초 관찰 표본만 판정한다. 이후 스크롤·대화 변화로 소급 승격하지 않는다.
      if((v.anchorEvidence==='indirect-contextmenu'||v.rightClickVerified) && (c.rootChanged || c.documentChanged || c.frameChanged)){
        // 예외는 검증된 동일 창에서 기존 정상 행은 불변이고 미확인 ID만 채워지는 경우다.
        const incomplete=v.rightClickVerified===true&&c.decision==='id-evidence'&&!c.rootChanged&&c.documentChanged&&!v.blockedByNavigation&&
          !c.limited&&!!after.capture.contextHash&&c.pairedUnknownIds>0&&c.sourceUnknownIds===0&&c.commonPairs>=3&&
          c.commonTextMatches===c.commonPairs&&c.commonIdChanges+c.pairedUnknownIds===c.commonPairs;
        if(incomplete&&!a.retry)a.retry={first:after,checks:0,at:now};else if(!incomplete){a.sealed=true;a.retry=undefined;}
      }
    }
  }
  // 명령 시점 표본은 현재 후보의 일시적인 등록 근거로만 제공한다.
  matchesCurrent(s:BranchSample|null,forced=false){
    const a=this.attempt,v=a?.view;if(!s||!a?.source||!v?.comparison?.candidate||v.blockedByNavigation)return false;
    const c=compareBranch(a.source,s,v.effectiveAnchorIndex??null,v.anchorEvidence??'none',v.blockedByNavigation,v.rightClickVerified,v.userConfirmed,v.shortConfirmed===true,!!a.alignmentKey);
    const g=v.comparison.gapStats,first=a.alignedSample;
    if(v.comparison.partialText||c.partialText){
      if(!first||!a.alignmentKey||first.scope.root!==s.scope.root||first.scope.session!==s.scope.session||
        first.scope.frameId!==s.scope.frameId||first.scope.documentId!==s.scope.documentId||!first.capture.contextHash||first.capture.contextHash!==s.capture.contextHash)return false;
      const anchor=v.effectiveAnchorIndex;if(anchor==null||!v.comparison.commonRange||!c.commonRange)return false;
      const offset=(c.mappedAnchor??anchor)-anchor,firstByIndex=new Map(first.capture.rows.map(r=>[r.index,r])),nowByIndex=new Map(s.capture.rows.map(r=>[r.index,r]));
      const unique=(rows:Row[])=>{const counts=new Map<string,number>();for(const r of rows)if(!r.special&&knownText(r))counts.set(r.textHash!,(counts.get(r.textHash!)??0)+1);return counts;};
      const counts=[a.source.capture.rows,first.capture.rows,s.capture.rows].map(unique);
      const stable=new Set<string>();let stableAnchor=false;
      for(const l of a.source.capture.rows){if(l.special||l.index<Math.max(v.comparison.commonRange[0],c.commonRange[0])||l.index>anchor)continue;
        const orig=firstByIndex.get(l.index+offset),next=nowByIndex.get(l.index+offset);
        if(!orig||!next||!knownId(orig)||orig.idHash!==next.idHash||!sameLiveAnswer(orig,next)||!sameCopiedAnswer(l,next))continue;
        if(counts.every(m=>m.get(l.textHash!)===1))stable.add(l.textHash!);if(l.index===anchor)stableAnchor=true;
      }
      if(!stableAnchor||stable.size<3)return false;
    }
    if(forced&&first&&s.capture.collectedAt>first.capture.collectedAt&&g&&!g.initial&&c.gapStats){
      const fresh=c.gapStats;g.initial={range:g.after,same:g.matches,hits:g.alignment?.hits??0,ordered:g.alignment?.ordered??0,changed:!sameIncompleteWindow(first,s)};
      g.after=fresh.after;g.matches=fresh.matches;g.pairs=fresh.pairs;g.replaced=fresh.replaced;g.conflicts=fresh.conflicts;g.alignment=fresh.alignment;g.text=fresh.text;g.rechecked=true;
    }
    return c.mappedAnchor===v.comparison.mappedAnchor&&c.candidate&&c.decision===v.comparison.decision&&c.branchShape===v.comparison.branchShape;
  }
  // 리스 만료 시 아직 짝이 없는 입력은 폐기한다. 검증된 명령의 불변 출발 표본과는 별개다.
  disarm(){this.recent=null;}
  terminal(){const a=this.attempt;return !!a?.sealed&&!a.view.comparison?.candidate;}
  retrying(){const a=this.attempt;return !!a&&!a.sealed&&(!!a.retry||a.view.comparison?.waitingEvidence===true);}
  originDoc(){return this.attempt?.source?.scope.documentId;}
  originSample(){return this.attempt?.source??null;}
  originCapture(){return this.attempt?.source?.capture;}
  holdable(now:number){this.expire(now);const a=this.attempt;return !!a?.source&&a.view.sourceStatus==='fresh'&&a.view.rightClickVerified===true&&a.view.commandScope==='chat'&&!a.view.blockedByNavigation&&(!a.sealed||a.view.comparison?.candidate===true);}
  confirmedOrigin(){return this.attempt?.sealed && this.attempt.view.comparison?.candidate?this.attempt.source?.capture:null;}
  view(now:number):BranchView {
    this.expire(now);return {active:true,phase:this.phase,recentRightClick:this.recent?{rowIndex:this.recent.rowIndex,at:this.recent.at}:null,events:this.events.map(e=>({...e})),attempt:this.attempt?{...this.attempt.view}:null};
  }
}

// 내보내기 전용 허용 목록. 내부 지문·문서·리스 토큰이나 자유문을 복사하지 않는다.
export function safeBranchExport(view:BranchView|undefined){
  const v=view??emptyBranch();
  const screen=(s:unknown):Screen=>oneOf(['not-connected','main','chat','saved-rooms','preview','loading','unknown'] as const,s)?s:'unknown';
  const n=(x:unknown)=>int(x)?x:0;
  const optional=(x:unknown)=>int(x)?x:null;
  const range=(x:Range)=>Array.isArray(x)&&x.length===2&&int(x[0])&&int(x[1])?[x[0],x[1]]:null;
  const scope=(s:BranchScope)=>oneOf(branchScopes,s)?s:null;
  const link=(l:LinkEvidence)=>oneOf(['none','direct-row','captured-id'] as const,l)?l:'none';
  const tri=(x:unknown)=>typeof x==='boolean'?x:null;
  const a=v.attempt,c=a?.comparison;
  const p=v.recentRightClick;
  return {active:v.active===true,recentRightClick:p && int(p.rowIndex) && int(p.at)?{rowIndex:p.rowIndex,at:p.at}:null,phase:oneOf(branchPhases,v.phase)?v.phase:'idle',events:v.events.slice(-BRANCH_LOG_LIMIT).map(e=>({
    order:n(e.order),at:n(e.at),kind:oneOf(branchKinds,e.kind)?e.kind:null,scope:scope(e.scope),screen:screen(e.screen),
    tag:oneOf(branchTags,e.tag)?e.tag:'other',role:oneOf(branchRoles,e.role)?e.role:'other',
    command:e.command===true,inRow:e.inRow===true,rowIndex:optional(e.rowIndex),idObserved:e.idObserved===true,
    textObserved:e.textObserved===true,special:e.special===true,activeSlide:e.activeSlide===true,link:link(e.link)})),
    attempt:a?{alias:'T'+n(a.alias),at:n(a.at),sourceStatus:oneOf(['missing','stale','fresh'] as const,a.sourceStatus)?a.sourceStatus:'missing',
      sourceScreen:screen(a.sourceScreen),commandScope:scope(a.commandScope),anchorIndex:optional(a.anchorIndex),link:link(a.link),indirectRowIndex:optional(a.indirectRowIndex),
      effectiveAnchorIndex:optional(a.effectiveAnchorIndex===undefined && a.link==='captured-id'?a.anchorIndex:a.effectiveAnchorIndex),
      anchorEvidence:oneOf(anchorKinds,a.anchorEvidence)?a.anchorEvidence:a.anchorEvidence===undefined && a.link==='captured-id' && int(a.anchorIndex)?'direct':'none',
      sourceRange:range(a.sourceRange),sourceCollectedAt:optional(a.sourceCollectedAt),sourceIdCount:n(a.sourceIdCount),
      screenChanged:a.screenChanged===true,blockedByNavigation:a.blockedByNavigation===true,comparison:c?{
        commonRange:range(c.commonRange),commonPairs:n(c.commonPairs),commonTextMatches:n(c.commonTextMatches),commonIdChanges:n(c.commonIdChanges),
        branchShape:oneOf(branchShapes,c.branchShape)?c.branchShape:'unknown',requiresConfirmation:tri(c.requiresConfirmation),
        decision:oneOf(decisions,c.decision)?c.decision:null,anchorIncluded:tri(c.anchorIncluded),anchorTextMatch:tri(c.anchorTextMatch),textMatches:n(c.textMatches),idMatches:n(c.idMatches),
        idMismatches:n(c.idMismatches),pairedUnknownIds:n(c.pairedUnknownIds),sourceUnknownIds:n(c.sourceUnknownIds),afterUnknownIds:n(c.afterUnknownIds),
        unobservedBefore:n(c.unobservedBefore),unobservedAfter:n(c.unobservedAfter),rangeBefore:range(c.rangeBefore),rangeAfter:range(c.rangeAfter),
        firstMismatchAfter:optional(c.firstMismatchAfter),documentChanged:c.documentChanged===true,frameChanged:c.frameChanged===true,
        rootChanged:c.rootChanged===true,contextChanged:c.contextChanged===true,limited:c.limited===true,repeatedAnchor:c.repeatedAnchor===true,
        candidate:c.candidate===true,changed:c.changed===true}:null}:null};
}
