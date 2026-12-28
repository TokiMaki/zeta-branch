// 상위 문서가 한 번의 probe 회차에서 확인한 결속만 다룬다. 프레임 수·배열 순서·주소만으로
// 새 목적지나 입력 권한을 부여하지 않는다. 실제 쓰기 전 방/표본/문서 재검증은 호출자의 책임이다.
type Frame = {frameId:number;documentId:string};
type Probe = {f:Frame;token:string};
type Bound = {hits:string[];attached?:string[];unbound:boolean;visibleChildren?:number};
type Reason = 'unverified'|'unbound-visible'|'competing-destinations'|'source-and-destination'|
  'source-visible'|'source-covered'|'destination-visible'|'awaiting-visible';

export function classifyBranchFrames<T extends Probe>(records:readonly T[],binding:Bound|null|undefined,source:Frame){
  const sourceRecord=records.find(r=>r.f.documentId===source.documentId&&r.f.frameId===source.frameId);
  const known=new Set(records.map(r=>r.token));
  const validList=(list:unknown):list is string[]=>Array.isArray(list)&&list.every(token=>typeof token==='string'&&known.has(token))&&new Set(list).size===list.length;
  const hits=validList(binding?.hits)?new Set(binding.hits):null;
  const attached=validList(binding?.attached)?new Set(binding.attached):null;
  const visible=hits?records.filter(r=>hits.has(r.token)):[];
  const destinations=visible.filter(r=>r!==sourceRecord);
  const count=binding?.visibleChildren;
  const visibleCount=typeof count==='number'&&Number.isSafeInteger(count)&&count>=0?count:undefined;
  // 닫히는 문서, probe 미응답, 서로 다른 회차의 토큰을 '숨겨진 보조 프레임'으로 추정하지 않는다.
  const complete=!!binding&&known.size===records.length&&new Set(records.map(r=>r.f.frameId)).size===records.length&&
    new Set(records.map(r=>r.f.documentId)).size===records.length&&!!hits&&!!attached&&attached.size===records.length&&
    [...hits].every(token=>attached.has(token))&&visibleCount!==undefined&&visibleCount===hits.size&&binding.unbound===false;
  const sourceAttached=!!sourceRecord&&attached?.has(sourceRecord.token)===true;
  const hiddenAux=records.filter(r=>r!==sourceRecord&&attached?.has(r.token)&&hits&&!hits.has(r.token)).length;
  const competing=destinations.length>1;
  const visibleRecord=complete&&visible.length===1?visible[0]:undefined;
  const activeDestination=visibleRecord&&visibleRecord!==sourceRecord?visibleRecord:undefined;
  const sourceInputEligible=complete&&sourceAttached&&(visible.length===0||visibleRecord===sourceRecord);
  const reason:Reason=competing?'competing-destinations':binding?.unbound?'unbound-visible':!complete?'unverified':
    visible.length>1?'source-and-destination':activeDestination?'destination-visible':visibleRecord?'source-visible':
    sourceAttached?'source-covered':'awaiting-visible';
  return {sourceRecord,visibleRecord,activeDestination,sourceAttached,sourceInputEligible,competing,
    holdOnly:!competing&&!activeDestination,complete,hiddenAux,visibleCount:visibleCount??visible.length,
    destinationCount:destinations.length,total:records.length,reason};
}
