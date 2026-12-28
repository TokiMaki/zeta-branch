import type {ContinueShape} from '../zeta/continueGate';
import type {Dashboard} from '../application/observation';
import type {Book} from './model';
import {compareMarks,evidence,sameShortMarks,digest,type Mark} from './identity';
import {locate} from './scenes';
import type {PickerDiagnostics} from '../zeta/savedPicker';
import type {SourceProof,SourceTrace} from './sourceJourney';
// 자동 이동에서는 매 단계 갱신하는 콘텐츠 권한이다. 전체 탐색 시간이나 후보 수를 제한하지 않는다.
export const GUARD_LEASE=120000,ARRIVAL_TIME=60000,SAMPLE_GAP=750,WAIT_PREVIEW=7500;
const LOADING_IDLE_MS=30000;
export type Stage='title-working'|'title-submitted'|'title-review'|'title-confirmed'|'opening'|'manual-menu'|'manual-return'|'save-check'|'transition'|'finding'|'preview'|'found'|'waiting'|'moved'|'arrived'|'offscreen'|'changed'|'stopped';
type PreviewFacts={
  ownNodeIds:number;ownSceneIds:number;otherNodeIds:number;otherSceneIds:number;otherCommonIds:number;
  allIncluded:boolean;ordered:boolean|null;commonOrdered:boolean|null;inversions:number|null;
  uniformOffset:boolean;offsetBeyondOne:boolean;foreignCollision:boolean;initialReason:string;evidenceReason:string;
  unknownIds:number;unknownBefore:number;unknownInside:number;unknownAfter:number;
  targetRange:[number,number]|null;previewRange:[number,number]|null;duplicateIds:boolean;positionConflict:boolean;registeredReplacement:boolean;
};
export type CandidateTrace=Partial<PreviewFacts>&{independentRecheck?:'unchanged'|'changed'|'unavailable';ordinal:number;targetCount:number;previewCount:number;commonIds:number;target:'same'|'different'|'uncertain';locate:'target'|'other'|'none';ambiguous:boolean;insufficient:boolean;otherInsufficient:boolean;partialCollision:boolean;shortApplied:boolean;decision:'sampling'|'target'|'different'|'unverified-skip'|'insufficient'|'collision'};
export type FinalTrace={initialFrameDecision?:string;frameDecision?:string;iframeCount?:number;visibleIframes?:number;destinationBindings?:number;otherDocumentBindings?:number;duplicateDestination?:boolean;pendingOther?:boolean;unresolved?:number;roomCompetitors?:number;auxiliaryFrames?:number;finalFramesBound?:boolean;sourceNode:boolean;sourceTitle:boolean;destinationVerified:boolean;nativeButtonVerified:boolean;frameBound:boolean;frameConnected:boolean;competingFrame:boolean;roomContainsFrame:boolean;titleFramesBound:boolean;preservationReady:boolean;finalDecision:'manual'|'started';automatic:boolean;reason:string};
export type TitleTrace={reason:string;started:boolean;submitted:boolean;submissionUncertain:boolean;targetBound:boolean;otherVisible:boolean;otherSameRoom:boolean;competing:boolean;skip:boolean;recheck:'pending'|'verified'|'blocked';stop:string};
export type ArrivalTrace={keyStored:boolean;keyUnique:boolean;keyMatched:boolean|null;chat:boolean;previewCount:number;currentCount:number;commonIds:number;previewRange:[number,number]|null;currentRange:[number,number]|null;independent:'unavailable'|'unchanged'|'changed';journeyMatch:'target'|'other'|'ambiguous'|'none';foreignOwner:boolean;decision:'waiting'|'rejected'|'arrived';reason:string};
type JourneyTrace={arrivalTrace?:ArrivalTrace;sourceTrace?:SourceTrace;listTrace?:PickerDiagnostics;titleTrace?:TitleTrace;candidateTrace?:CandidateTrace;finalTrace?:FinalTrace};
export type Status=JourneyTrace&{verifyOnly?:boolean;nextPollMs?:number;elapsedMs?:number;searchMode?:'priority'|'sequential';sequentialPosition?:number;oldTitle?:string;newTitle?:string;stage:Stage;returnTrace?:import('../zeta/previewReturn').ReturnTrace;diagnostic?:import('../zeta/nativeNavigation').SafeSurface;reason?:string;count:number;shape?:ContinueShape};
type Baseline={docs:string[];visible:string|null;marks:Mark[]};
type Sample={doc:string;marks:Mark[];at:number};
export type Run=JourneyTrace&{arrivalKey?:string;arrivalWaitSince?:number;sourceProof?:SourceProof;loadingIdle?:{key:string;at:number};subsetProof?:boolean;originFrame?:number;sourceMisses?:number;syncNote?:string;sync?:{old:string;next:string;phase:'edit'|'submitted'|'verify-list'|'finish';refresh?:Sample;readinessChecks?:number};originNode?:string;originName?:string;originRoomKey?:string;firstSubmitted?:boolean;autoAttempt?:boolean;firstVerifyOnly?:boolean;firstFilled?:boolean;paused?:boolean;generation?:number;uncertain?:string;witness?:{screen:Dashboard['screen'];doc?:string;marks:Mark[]};saveTitle?:string;titleStep?:string;titleSubmittedAt?:number;verifyTitleOnly?:boolean;titleReturning?:boolean;titleBackArmed?:boolean;ordinalBase?:number;titleSession?:{old:string;next:string;active:boolean;menuChecks?:number};manualAt?:number;nextRoot?:string;rebound?:boolean;priorRoot?:string;matchedMs?:number;sourcePosition?:number;titleHints?:string[];reviewTitle?:string;began?:number;searchMode?:'priority'|'sequential';token:string;root:string;checkpoint:string|null;target:string;window:number;since:number;until:number;
  count:number;phase:'pick'|'preview'|'arrive';base:Baseline|null;sample:Sample|null;pickedAt:number;found:Sample|null;preflight?:boolean;armed?:boolean;originDoc?:string;pendingReturn?:boolean;backClickedAt?:number;backStarted?:boolean;returnTrace?:import('../zeta/previewReturn').ReturnTrace;manualOpen?:boolean;menuClickedAt?:number;manualBack?:boolean;finalStarted?:boolean;pausedForDialog?:boolean;unknownDialog?:boolean;shape?:ContinueShape};
export const rootOf=(v:Dashboard)=>v.frames.find(f=>f.frameId===0&&f.visible)?.documentId;
export const docOf=(v:Dashboard)=>v.frames.find(f=>f.frameId!==0&&f.frameId===v.selectedFrameId&&f.visible)?.documentId;
const listOpen=(v:Dashboard)=>v.frames.some(f=>f.frameId===0&&f.visible&&f.screen==='saved-rooms');
export function baseline(v:Dashboard):Baseline{return {docs:v.frames.filter(f=>f.frameId!==0).map(f=>f.documentId),
  visible:v.screen==='preview'?docOf(v)??null:null,marks:evidence(v.screen==='preview'?v.capture:null)};}
export function sameSample(a:Mark[],b:Mark[]){return a.length===b.length&&a.every((m,i)=>m.i===b[i].i&&m.h===b[i].h);}
// 정렬 여부와 역전 쌍의 수는 공통 ID로만 계산한다. 원래 순서가 불명확하면 호출하지 않는다.
function inversionsOf(xs:number[]):number{
  if(xs.length<2||xs.every((v,i)=>i===0||xs[i-1]<=v))return 0;
  const mid=xs.length>>>1,left=xs.slice(0,mid),right=xs.slice(mid);
  let n=inversionsOf(left)+inversionsOf(right),i=0,j=0;
  for(let k=0;k<xs.length;k++){
    if(j===right.length||i<left.length&&left[i]<=right[j])xs[k]=left[i++];
    else{xs[k]=right[j++];n+=left.length-i;}
  }
  return n;
}
const visibleRange=(ix:number[]):[number,number]|null=>ix.length?[ix.reduce((a,b)=>Math.min(a,b)),ix.reduce((a,b)=>Math.max(a,b))]:null;
// 현재 방이나 분기 식별에는 사용하지 않는다. 책갈피와 노드에 중복 저장된 같은 근거는 한 번만 센다.
function previewFacts(book:Book,target:string,c:Dashboard['capture'],marks:Mark[],global:ReturnType<typeof locate>){
  // 시간차 표본의 24행 밖도 소유권·모순 검사에 포함한다. 중복이 있으면 진단만 남기고 승인하지 않는다.
  const rows=c?.rows.filter(r=>!r.special)??[];
  const full=rows.flatMap(r=>r.normalized&&digest(r.idHash)&&Number.isSafeInteger(r.index)&&r.index>=0?[{i:r.index,h:r.idHash}]:[]).sort((a,b)=>a.i-b.i);
  const ids=new Set(full.map(m=>m.h)),duplicateIds=ids.size!==full.length;
  const own=new Map<string,number>(),foreign=new Set<string>(),expected=new Map<number,Set<string>>();
  const node=book.plots.flatMap(p=>p.nodes).find(n=>n.id===target),reference=node?.marks??[];
  const ownNode=new Set<string>(),ownScene=new Set<string>(),otherNode=new Set<string>(),otherScene=new Set<string>();
  let positionConflict=new Set(full.map(m=>m.i)).size!==full.length;
  const gather=(m:Mark,id:string,scene:boolean)=>{
    if(id===target){const hs=expected.get(m.i)??new Set<string>();hs.add(m.h);expected.set(m.i,hs);}
    if(!ids.has(m.h))return;
    if(id===target){
      (scene?ownScene:ownNode).add(m.h);
      if(own.has(m.h)&&own.get(m.h)!==m.i)positionConflict=true;
      own.set(m.h,m.i);
    }else{(scene?otherScene:otherNode).add(m.h);foreign.add(id);}
  };
  for(const p of book.plots){
    for(const n of p.nodes)for(const m of n.marks)gather(m,n.id,false);
    for(const q of p.scenes){for(const m of q.witness)gather(m,q.node,true);gather({i:q.index,h:q.idHash},q.node,true);}
  }
  const anchors=full.flatMap((m,j)=>{const stored=own.get(m.h);return stored===undefined?[]:[{j,stored,shift:m.i-stored}];});
  positionConflict ||= anchors.some(a=>expected.get(a.stored)?.size!==1);
  const inversions=!duplicateIds&&!positionConflict&&anchors.length>=2?inversionsOf(anchors.map(a=>a.stored)):null;
  const ordered=inversions===null?null:inversions===0;
  const offsets=anchors.map(a=>a.shift),uniformOffset=offsets.length>0&&offsets.every(x=>x===offsets[0]),offsetBeyondOne=offsets.some(x=>Math.abs(x)>1);
  const allIncluded=ids.size>0&&own.size===ids.size,otherIds=new Set([...otherNode,...otherScene]);
  const foreignCollision=foreign.size>0&&(own.size>0||foreign.size>1||!global.id||!foreign.has(global.id));
  const complete=c?.screen==='preview'&&c.visible&&rows.length===full.length&&!duplicateIds&&!positionConflict;
  const targetRange=visibleRange([...expected.keys()]),previewRange=visibleRange(rows.map(r=>r.index).filter(i=>Number.isSafeInteger(i)&&i>=0));
  let unknownBefore=0,unknownInside=0,unknownAfter=0,replaced=false,unanchored=false,next=0;
  const unknownIds=new Set([...ids].filter(h=>!own.has(h)&&!otherIds.has(h))).size;
  for(let j=0;j<full.length;j++){
    if(anchors[next]?.j===j){next++;continue;}
    if(otherIds.has(full[j].h)||!anchors.length||!targetRange)continue;
    // 투영 방향은 현재 위치 - (현재 공통 위치 - 등록 공통 위치). 양쪽 경계의 국소 오프셋을 쓴다.
    // 예컨대 중간에 특수 행이 생겨 전체 오프셋이 달라져도 마지막 공통 행 뒤의 별개 연장은 판정 가능하다.
    const left=anchors[next-1],right=anchors[next],m=full[j];
    const projected=m.i-(left??right).shift;
    if(!left){unknownBefore++;if(projected>=targetRange[0]){if(expected.has(projected))replaced=true;else unanchored=true;}}
    else if(!right){unknownAfter++;if(projected<=targetRange[1]){if(expected.has(projected))replaced=true;else unanchored=true;}}
    else{
      unknownInside++;
      if(left.shift!==right.shift||projected<=left.stored||projected>=right.stored)unanchored=true;
      else if(expected.has(projected))replaced=true;
    }
  }
  const structural=!!complete&&marks.length>=3&&own.size>=3&&ordered===true&&!foreignCollision;
  // 예전의 넓은 표본은 위치까지 식별되는 기존 검증에만 허용한다.
  // 새 부분 일치 경로는 시간차·강제 재수집·제목·저장 전의 완전 동일 표본을 요구한다.
  const strictExtension=global.id===target&&uniformOffset&&!offsetBeyondOne&&reference.length>=3&&unknownIds>0&&!unknownInside&&!replaced&&!unanchored;
  const covered=full.length===marks.length;
  const accepted=structural&&(allIncluded?(covered||global.id===target):unknownIds>0&&!replaced&&!unanchored&&(covered||strictExtension));
  const evidenceReason=foreignCollision?'foreign-owner':duplicateIds?'duplicate-id':positionConflict?'position-conflict':
    !complete?'incomplete-sample':!own.size?'no-common-id':inversions!==null&&inversions>0?'order-inversion':own.size<3?'few-exclusive-ids':
    replaced?'registered-position-conflict':unanchored?'unanchored-gap':!accepted?'incomplete-reread-window':
    allIncluded?'ordered-subset':unknownInside?'observed-gap':'ordered-extension';
  // 기존 진단 키는 호환용이다. 실제 순서와 최종 판단 근거는 commonOrdered/evidenceReason에 따로 기록한다.
  const initialReason=foreignCollision?'foreign-overlap':!own.size?'no-common-id':marks.length<3?'short-sample':
    !complete?'incomplete-sample':strictExtension?'strict-match':!allIncluded?'mixed-ids':!ordered?'order-conflict':global.id===target?'strict-match':
    !uniformOffset?'nonuniform-offset':offsetBeyondOne?'offset-limit':'strict-uncertain';
  const facts:PreviewFacts={ownNodeIds:ownNode.size,ownSceneIds:ownScene.size,otherNodeIds:otherNode.size,otherSceneIds:otherScene.size,
    otherCommonIds:otherIds.size,allIncluded,ordered,commonOrdered:ordered,inversions,uniformOffset,offsetBeyondOne,foreignCollision,initialReason,evidenceReason,
    unknownIds,unknownBefore,unknownInside,unknownAfter,targetRange,previewRange,duplicateIds,positionConflict,registeredReplacement:replaced};
  return {facts,accepted,common:own.size,fullCount:full.length,requireExact:accepted&&(allIncluded?global.id!==target||reference.length!==full.length:covered)};
}
// 일반 식별은 완화하지 않는다. 이 이동 요청에 한해 등록된 짧은 노드의 전체 ID/위치를 비교한다.
export function journeyMatch(book:Book,target:string,c:Dashboard['capture'],short:boolean,preview=false){
  const marks=evidence(c),normal=locate(book.plots,marks,preview);
  const subset=preview?previewFacts(book,target,c,marks,normal):undefined;
  const result=(id:string|null,ambiguous:boolean,insufficient:boolean)=>({id,ambiguous,insufficient,subset});
  if(subset&&(subset.facts.foreignCollision||subset.facts.duplicateIds||subset.facts.positionConflict))return result(null,true,false);
  if(subset?.accepted)return result(target,false,false);
  // 목적지 자체와의 부분 일치는 weak/ambiguous에 포함될 수 있지만 다른 소유자와의 충돌이 아니다.
  if(subset&&subset.common>0&&marks.length>=3){
    return result(null,false,true);
  }
  if(!short||!c||marks.length>2||!marks.length)return result(normal.id,normal.ambiguous,normal.insufficient);
  const nodes=book.plots.flatMap(p=>p.nodes),n=nodes.find(q=>q.id===target);
  if(!n||!digest(n.roomKey)||nodes.filter(q=>q.roomKey===n.roomKey).length!==1||
    !sameShortMarks(n.marks,marks)||c.rows.filter(q=>!q.special).length!==marks.length||
    (n.high??0)>marks.at(-1)!.i)return subset&&subset.common?result(null,false,true):result(normal.id,normal.ambiguous,normal.insufficient);
  const conflict=nodes.some(q=>q.id!==target&&q.marks.some(m=>marks.some(v=>v.h===m.h)))||
    book.plots.some(p=>p.scenes.some(sc=>sc.node!==target&&marks.some(m=>m.h===sc.idHash||sc.witness.some(w=>w.h===m.h))));
  return conflict?result(null,true,false):result(target,false,false);
}
// 성공을 확정하는 함수가 아니다. 같은 요청의 검증된 미리보기와 실제 자동 실행 응답만 도착 전용 검사로 넘긴다.
export function confirmedContinuation(r:Run){
  return r.phase==='arrive'&&r.preflight===true&&r.checkpoint===null&&!r.reviewTitle&&!!r.found&&
    r.finalStarted===true&&r.autoAttempt===true&&r.candidateTrace?.decision==='target'&&r.candidateTrace.independentRecheck==='unchanged'&&
    r.finalTrace?.finalDecision==='started'&&r.finalTrace.automatic&&r.finalTrace.destinationVerified&&r.finalTrace.nativeButtonVerified;
}
export function arrivalWaiting(r:Run,now:number){
  // 콘텐츠 권한 갱신과 무관하게, 일시적 렌더링 공백 전체에 기존 도착 확인 기한을 한 번만 적용한다.
  r.arrivalWaitSince??=now;
  return now-r.arrivalWaitSince<ARRIVAL_TIME;
}
export function arrivalFacts(r:Run,v:Dashboard,book:Book,match:ReturnType<typeof journeyMatch>):ArrivalTrace{
  const nodes=book.plots.flatMap(p=>p.nodes),key=nodes.find(n=>n.id===r.target)?.roomKey;
  const seen=evidence(v.capture,v.capture?.rows.length),preview=r.found?.marks??[],ids=new Set(preview.map(m=>m.h));
  return {keyStored:digest(key),keyUnique:digest(key)&&nodes.filter(n=>n.roomKey===key).length===1,keyMatched:null,
    chat:v.screen==='chat'&&v.capture?.visible===true&&v.capture.screen==='chat',previewCount:r.candidateTrace?.previewCount??preview.length,
    currentCount:seen.length,commonIds:seen.filter(m=>ids.has(m.h)).length,
    previewRange:r.candidateTrace?.previewRange??visibleRange(preview.map(m=>m.i)),currentRange:visibleRange(seen.map(m=>m.i)),
    independent:'unavailable',journeyMatch:match.id===r.target?'target':match.id?'other':match.ambiguous?'ambiguous':'none',
    foreignOwner:false,decision:'waiting',reason:'render-pending'};
}
// 후보를 전체 저장소에서 명명할 필요는 없다. 목적지/그 책갈피에 대한 대조와 실제 소유 충돌만 분리한다.
function candidateTrace(r:Run,book:Book,marks:Mark[],short:boolean,match:ReturnType<typeof journeyMatch>):CandidateTrace{
  const nodes=book.plots.flatMap(p=>p.nodes),node=nodes.find(n=>n.id===r.target)!;
  const scenes=book.plots.flatMap(p=>p.scenes),witnesses=[node.marks,...scenes.filter(q=>q.node===r.target).map(q=>q.witness)];
  const ids=new Set(marks.map(m=>m.h)),common=new Set(witnesses.flat().filter(m=>ids.has(m.h)).map(m=>m.h));
  const global=locate(book.plots,marks,true),results=witnesses.map(w=>compareMarks(w,marks,true)),shortApplied=short&&node.marks.length>0&&node.marks.length<=2&&marks.length<=2&&digest(node.roomKey);
  const target=match.id===r.target?'same':results.includes('different')&&!common.size?'different':'uncertain';
  const facts=match.subset?.facts;
  return {ordinal:r.count,targetCount:node.marks.length,previewCount:match.subset?.fullCount??marks.length,commonIds:match.subset?.common??common.size,target,...facts,
    locate:global.id===r.target?'target':global.id?'other':'none',ambiguous:global.ambiguous,insufficient:global.insufficient,
    otherInsufficient:nodes.some(n=>n.id!==r.target&&compareMarks(n.marks,marks,true)==='uncertain'),
    partialCollision:facts?.foreignCollision??false,shortApplied,decision:'sampling'};
}
// 요청 결과에는 개수·거리·상태 코드만 전달한다. DOM의 문구나 임의 IPC 필드를 펼치지 않는다.
const listReasons=new Set(('idle list-loading rows-appended list-rebuilt list-ready same-list rebuilt-list return-expired unsafe-list ambiguous-rows changed-rows reordered-rows unverified-scrollport scroll-no-progress moving-to-loaded-bottom positioning-candidate request-or-list-changed click-gap window-unavailable loaded-end rechecking-loaded-bottom stable-loaded-bottom candidate-unavailable invalid-body-geometry body-not-visible body-hit-blocked preview-selected request-changed waiting-for-layout').split(' '));
const scrollStates=new Set(['none','stalled','bottom','candidate','complete','positioned','visible']);
export function safePickerTrace(value:unknown):PickerDiagnostics|undefined{
  if(!value||typeof value!=='object')return;
  const v=value as Record<string,unknown>;
  const numeric=['loaded','visible','visited','cursor','titleMatches','scrolls','scrollTop','scrollHeight','clientHeight','remaining','previousRows','currentRows'] as const;
  const counts=['loaded','visible','visited','cursor','titleMatches','scrolls','previousRows','currentRows'] as const;
  if(counts.some(k=>!Number.isSafeInteger(v[k]))||numeric.some(k=>typeof v[k]!=='number'||!Number.isFinite(v[k])||(v[k] as number)<0)||
    typeof v.busy!=='boolean'||typeof v.appended!=='boolean'||typeof v.rebuilt!=='boolean'||!(v.retained===null||typeof v.retained==='boolean'))return;
  const n=Object.fromEntries(numeric.map(k=>[k,v[k]])) as Pick<PickerDiagnostics,typeof numeric[number]>;
  return {...n,busy:v.busy,appended:v.appended,rebuilt:v.rebuilt,retained:v.retained,
    candidateScroll:typeof v.candidateScroll==='string'&&scrollStates.has(v.candidateScroll)?v.candidateScroll:'unknown',
    reason:typeof v.reason==='string'&&listReasons.has(v.reason)?v.reason:'unclassified'};
}
// 창이 활성일 때 관측된 같은 로딩 상태만 잰다. 추가 행·높이·위치 변화는 새 진행이다.
export function loadingStalled(r:Pick<Run,'listTrace'|'loadingIdle'>,now:number){
  const t=r.listTrace;if(!t?.busy){r.loadingIdle=undefined;return false;}
  const key=[t.loaded,t.currentRows,t.scrollTop,t.scrollHeight,t.clientHeight].join(':');
  if(r.loadingIdle?.key!==key){r.loadingIdle={key,at:now};return false;}
  return now-r.loadingIdle.at>=LOADING_IDLE_MS;
}
type IO={valid:()=>Promise<boolean>;pick:(ordinal:number)=>Promise<string|null>;release:()=>Promise<void|boolean>;
  jump:(doc:string)=>Promise<'moved'|'arrived'|'offscreen'|'changed'|'waiting'|'unverified'>;live:()=>boolean;now:()=>number};
export async function advance(r:Run,v:Dashboard,book:Book,io:IO):Promise<Status>{
  const state=(stage:Stage,reason?:string):Status=>({stage,count:r.count,reason,arrivalTrace:r.arrivalTrace,candidateTrace:r.candidateTrace,finalTrace:r.finalTrace,...(stage==='found'&&r.shape?{shape:r.shape}:{})});
  const stop=(why:string)=>state('stopped',why),now=io.now(),marks=evidence(v.capture),doc=docOf(v);
  if(now>=r.until||!io.live())return stop('요청 시간이 지났거나 취소됐어요.');
  if(rootOf(v)!==r.root)return stop('탭 또는 상위 문서가 바뀌었어요.');
  const owner=book.plots.find(p=>p.nodes.some(n=>n.id===r.target)&&(r.checkpoint===null||p.scenes.some(s=>s.id===r.checkpoint&&s.node===r.target)));
  if(!owner||!owner.nodes.some(n=>n.id===r.target))return stop('기록이 바뀌었어요.');
  const short=!!r.originNode&&r.preflight===true&&r.checkpoint===null&&!r.reviewTitle;
  const match=journeyMatch(book,r.target,v.capture,short,v.screen==='preview');
  if(r.phase==='arrive'){
    if(v.screen==='preview'&&doc&&r.found&&doc===r.found.doc&&match.id===r.target)return r.pausedForDialog?stop('확인창이 닫혔지만 전환되지 않았어요. 이어하기를 다시 누르지 않아요.'):state(r.finalStarted?'transition':'found');
    const keyed=r.checkpoint===null&&!r.reviewTitle&&r.autoAttempt===true&&!!(r.arrivalKey||owner.nodes.find(n=>n.id===r.target)?.roomKey);
    const trace=keyed?(r.arrivalTrace=arrivalFacts(r,v,book,match)):undefined;
    const wait=()=>{
      if(!trace||arrivalWaiting(r,now))return state('waiting');
      trace.decision='rejected';trace.reason='render-unconfirmed';return stop('도착 대화의 표시를 확인하지 못했어요.');
    };
    if(v.screen==='loading'||v.screen==='unknown'||v.screen==='main')return wait();
    if(v.screen==='chat'&&r.manualAt!==undefined&&(!doc||!marks.length||!keyed&&marks.length<3&&match.id!==r.target))return wait();
    if(v.screen!=='chat'||listOpen(v)||!doc||(match.id!==r.target&&!(keyed&&confirmedContinuation(r)))){
      if(trace){trace.decision='rejected';trace.reason=trace.chat?'preview-or-message-unverified':'not-active-chat';}
      return stop('도착 대화가 일치하지 않거나 근거가 부족해요.');
    }
    const result=await io.jump(doc);return result==='waiting'?wait():result==='unverified'?stop('이동 직전 문서나 행을 확인할 수 없어요.'):state(result);
  }
  if((!listOpen(v)&&r.phase!=='preview')||!await io.valid()||!io.live())return stop('목록 구조가 바뀌었거나 직접 조작이 감지됐어요.');
  if(r.phase==='pick'){
    // 시작할 때 이미 대상 미리보기가 열려 있다면 다시 클릭하지 않고 현재 증거를 두 번 검증한다.
    if(!r.count&&v.screen==='preview'&&doc&&match.id===r.target){
      const trace=r.candidateTrace=candidateTrace(r,book,marks,short,match);
      if(!r.sample||r.sample.doc!==doc||!sameSample(r.sample.marks,marks)){r.sample={doc,marks,at:now};return state('preview');}
      if(now-r.sample.at<SAMPLE_GAP)return state('preview');
      trace.decision='target';
      r.subsetProof=match.subset?.requireExact===true;r.found=r.sample;r.phase='arrive';r.until=now+ARRIVAL_TIME;
      if(await io.release()===false||!io.live())return stop('미리보기나 화면 구조가 바뀌었어요.');
      return state('found');
    }
    if(!r.preflight&&r.count>=6)return stop('수동 탐색 횟수 제한에 도달했어요.');
    if(v.screen!=='saved-rooms'&&v.screen!=='preview')return stop('목록 또는 미리보기 화면을 확인할 수 없어요.');
    if(r.count&&now-r.pickedAt<2000)return state('finding');
    r.base=baseline(v);const out=await io.pick(r.count);
    if(out==='loading'&&io.live()){
      return loadingStalled(r,io.now())?stop('목록 로딩에 변화가 없어 멈췄어요. 추가 대화가 있는지는 확인하지 못했어요.'):state('finding','다음 대화를 불러오고 있어요.');
    }
    r.loadingIdle=undefined;
    if(out==='waiting-gap'&&io.live())return state('finding','다음 동작 간격을 기다리고 있어요. 잠시 후 후보 위치를 다시 확인해요.');
    if(out==='scrolling'&&io.live())return state('finding','저장 목록 안에서 다음 대화로 스크롤하고 있어요.');
    if(out==='settling'&&io.live())return state('finding','현재 목록에서 추가 대화가 나타나는지 확인하고 있어요.');
    if(out!=='picked'||!io.live())return stop(out==='end'?'현재 불러온 목록의 마지막까지 확인했지만 목적지를 찾지 못했어요. 추가 대화 유무는 확인되지 않았어요.':out==='stalled'?'목록을 스크롤했지만 위치가 바뀌지 않아 멈췄어요. 아직 확인하지 못한 대화가 있을 수 있어요.':'안전하게 누를 수 있는 본문 버튼을 확인하지 못했어요.');
    r.count++;r.phase='preview';r.sample=null;r.pickedAt=io.now();return state('preview');
  }
  if(!r.preflight&&now-r.pickedAt>=WAIT_PREVIEW)return stop('새 미리보기의 갱신을 확인하지 못했어요.');
  if(v.screen==='saved-rooms'||v.screen==='loading'||v.screen==='unknown'){r.sample=null;return state('preview');}
  if(v.screen!=='preview'||!doc||!r.base)return stop('예상하지 않은 화면이에요.');
  // 같은 문서 재사용 시 보이던 정상 ID 집합과 확실히 다른 경우만 새 선택의 증거다.
  // 숨겨져 있던 기존 문서, 부분 겹침, 같은 ID의 지연 응답은 자동으로 승격하지 않는다.
  if(r.base.docs.includes(doc)&&!(r.base.visible===doc&&compareMarks(r.base.marks,marks)==='different')){
    r.sample=null;return state('preview');}
  const trace=r.candidateTrace=candidateTrace(r,book,marks,short,match);
  if(trace.duplicateIds||trace.positionConflict){trace.decision='collision';return stop('같은 메시지 ID나 위치가 서로 충돌해 자동 이동하지 않았어요.');}
  if(marks.length<3&&match.id!==r.target){r.sample=null;if(now-r.pickedAt>=WAIT_PREVIEW){trace.decision=trace.partialCollision?'collision':'insufficient';return stop('현재 미리보기에서 고유한 메시지 근거가 충분하지 않아 자동 이동하지 않았어요.');}return state('preview');}
  if(!r.sample||r.sample.doc!==doc||!sameSample(r.sample.marks,marks)){r.sample={doc,marks,at:now};return state('preview');}
  if(now-r.sample.at<SAMPLE_GAP)return state('preview');
  const identity=match;
  if(trace.partialCollision){trace.decision='collision';return stop('후보의 메시지 ID가 다른 등록 근거와 겹쳐 자동 이동하지 않았어요.');}
  if(trace.commonIds>0&&identity.id!==r.target){trace.decision='insufficient';
    return stop(trace.evidenceReason==='order-inversion'?'목적지와 공통인 메시지의 상대 순서가 바뀌어 자동 이동하지 않았어요.':
      trace.evidenceReason==='registered-position-conflict'?'등록 당시 확인한 위치에서 다른 메시지가 보여 자동 이동하지 않았어요.':
      '목적지와 일부 메시지가 같지만 나머지 근거로는 같은 대화인지 확인하지 못했어요.');}
  if(identity.id!==r.target&&trace.target!=='different'&&!identity.id){
    if(now-r.pickedAt<WAIT_PREVIEW)return state('preview');
    if(!r.preflight||marks.length<3){trace.decision='insufficient';return stop('목적지와 대조할 메시지 근거가 부족해요.');}
    // 검증된 목록 복귀 경로만 허용한다. 확인되지 않은 후보를 목적지로 승격하지 않는다.
    trace.decision='unverified-skip';
  }else trace.decision=identity.id===r.target?'target':'different';
  if(identity.id===r.target){r.subsetProof=match.subset?.requireExact===true;r.found=r.sample;r.phase='arrive';r.until=now+ARRIVAL_TIME;if(await io.release()===false||!io.live())return stop('미리보기나 화면 구조가 바뀌었어요.');return state('found');}
  r.phase='pick';r.pendingReturn=true;return state('finding');
}
