import {partialBodyCounts} from './answer';
import type {BranchView} from './diagnostics';

// 검토용 집계만 허용한다. 실시간 판정기의 입력으로 역전달하지 않는다.
export const REVIEW_TTL=10*60_000;
type Pair=[number,number];
export type Review={partialText?:true;mappedAnchor?:number;confirmed?:true;short?:true;id:string;at:number;shape:'middle'|'observed-tail'|'diverged';evidence:'direct'|'indirect-contextmenu';
  anchor:number;before:Pair;after:Pair;common:Pair;pairs:number;textMatches:number;idChanges:number;unknown:number;
  anchorIncluded:true;requiresConfirmation:true;reason:'direct-candidate'|'indirect-candidate'|'indirect-tail-candidate'};
const integer=(v:unknown):v is number=>typeof v==='number' && Number.isSafeInteger(v) && v>=0;
const pair=(v:unknown):v is Pair=>Array.isArray(v) && v.length===2 && integer(v[0]) && integer(v[1]) && v[0]<=v[1];
export function parseReview(value:unknown,now=Date.now()):Review|null {
  if(!value || typeof value!=='object')return null;
  const v:Record<string,unknown>={...value};
  const confirmed=v.confirmed===true,short=v.short===true,partial=v.partialText===true;
  const mapped=v.mappedAnchor!==undefined;
  if(mapped&&(!confirmed||short||!integer(v.mappedAnchor)||!integer(v.anchor)||v.mappedAnchor===v.anchor||!pair(v.after)||v.mappedAnchor!==v.after[1]))return null;
  const offset=mapped?Number(v.mappedAnchor)-Number(v.anchor):0;
  if(Object.keys(v).length!==(confirmed?16:15)+(short?1:0)+(mapped?1:0)+(partial?1:0)||short&&!confirmed || typeof v.id!=='string' || !/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(v.id) ||
    !integer(v.at) || v.at>now || now-v.at>=REVIEW_TTL || !integer(v.anchor) ||
    !(v.shape==='middle'||v.shape==='observed-tail'||v.shape==='diverged') || !(v.evidence==='direct'||v.evidence==='indirect-contextmenu') ||
    !(v.reason==='direct-candidate'||v.reason==='indirect-candidate'||v.reason==='indirect-tail-candidate') ||
    (v.reason==='direct-candidate')!==(v.evidence==='direct') || (v.reason==='indirect-tail-candidate'&&v.shape!=='observed-tail')||(v.reason==='indirect-candidate'&&v.shape==='observed-tail') ||
    !pair(v.before) || !pair(v.after) || !pair(v.common) || v.common[0]<Math.max(v.before[0],v.after[0]-offset) ||
    v.common[1]!==v.anchor || v.anchor>Math.min(v.before[1],v.after[1]-offset) || !integer(v.pairs) || v.pairs<(short?1:2) || v.pairs>(short?2:128) ||
    (confirmed?v.pairs>v.common[1]-v.common[0]+1:v.pairs!==v.common[1]-v.common[0]+1) || !integer(v.textMatches) || (partial?(!confirmed||short||v.shape==='diverged'||!integer(v.idChanges)||!integer(v.unknown)||!partialBodyCounts(v.pairs,v.textMatches,v.idChanges,v.unknown)):v.textMatches!==v.pairs) || !integer(v.idChanges) || (v.idChanges!==v.pairs && !(confirmed&&integer(v.unknown)&&v.idChanges>=3&&v.idChanges+v.unknown===v.pairs) && !(v.shape==='observed-tail'&&v.unknown===1&&v.idChanges>=3&&v.idChanges+1===v.pairs)) ||
    !integer(v.unknown) || v.unknown>128 || v.anchorIncluded!==true || v.requiresConfirmation!==true)return null;
  if((v.shape==='middle' && (v.before[1]<=v.anchor || !confirmed&&v.after[1]!==v.anchor)) ||
    (v.shape==='observed-tail' && (v.pairs<(short?1:3) || v.common[0]!==Math.max(v.before[0],v.after[0]-offset) || !confirmed&&(v.before[1]!==v.anchor || v.after[1]!==v.anchor))) ||
    (v.shape==='diverged' && v.evidence!=='direct'))return null;
  if(short&&(v.idChanges!==v.pairs||v.unknown!==0||v.shape==='diverged'||v.before[0]>1||v.before[0]!==v.after[0]||v.after[1]!==v.anchor))return null;
  if(confirmed&&!short&&(v.idChanges<3||v.pairs<3))return null;
  if(mapped&&(v.pairs!==v.common[1]-v.common[0]+1||v.idChanges!==v.pairs||v.unknown!==0))return null;
  return {...(partial?{partialText:true as const}:{}),...(mapped?{mappedAnchor:Number(v.mappedAnchor)}:{}),...(confirmed?{confirmed:true as const}:{}),...(short?{short:true as const}:{}),id:v.id,at:v.at,shape:v.shape,evidence:v.evidence,reason:v.reason,anchor:v.anchor,before:[...v.before],after:[...v.after],
    common:[...v.common],pairs:v.pairs,textMatches:v.textMatches,idChanges:v.idChanges,unknown:v.unknown,anchorIncluded:true,requiresConfirmation:true};
}
export function toReview(v:BranchView,now=Date.now()):Review|null {
  const a=v.attempt,c=a?.comparison;
  if(!a || !c?.candidate || !c.requiresConfirmation)return null;
  return parseReview({...(c.partialText?{partialText:true}:{}),...(c.mappedAnchor!==undefined?{mappedAnchor:c.mappedAnchor}:{}),...((a.userConfirmed&&c.confirmed)?{confirmed:true}:{}),...(c.short?{short:true}:{}),id:crypto.randomUUID(),at:now,shape:c.branchShape,evidence:a.anchorEvidence,reason:c.decision,anchor:a.effectiveAnchorIndex,
    before:c.rangeBefore,after:c.rangeAfter,common:c.commonRange,pairs:c.commonPairs,textMatches:c.commonTextMatches,
    idChanges:c.commonIdChanges,unknown:c.pairedUnknownIds,anchorIncluded:c.anchorIncluded,requiresConfirmation:true},now);
}
