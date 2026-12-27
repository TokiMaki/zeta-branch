import type {Dashboard} from '../application/observation';
import {compareMarks,digest,evidence} from './identity';
import type {Book,Op} from './model';
import {locate} from './scenes';

const doc=(v:Dashboard,top=false)=>v.frames.find(f=>f.frameId===(top?0:v.selectedFrameId)&&f.visible)?.documentId;
export function autoEvidence(v:Dashboard|null,now=Date.now()){
  const x=v?.productBinding,a=v?.branch?.attempt,c=a?.comparison;
  if(!v||!x||!v.autoSlot||!v.observing||!v.observationIntent||v.screen!=='chat'||!v.capture?.visible||v.tabId==null||!doc(v,true)||!doc(v)||
    !a?.rightClickVerified||a.at!==x.sourceAt||a.sourceStatus!=='fresh'||a.commandScope!=='chat'||a.blockedByNavigation||a.effectiveAnchorIndex!==x.anchor||a.anchorEvidence!==x.basis||!c?.candidate||
    c.limited||c.repeatedAnchor||c.rootChanged||!c.documentChanged||!c.anchorIncluded||!c.anchorTextMatch||c.branchShape!==x.shape||!['middle','observed-tail'].includes(x.shape)||
    c.commonPairs<3||(c.commonIdChanges!==c.commonPairs&&!(a.userConfirmed&&c.confirmed&&c.commonIdChanges>=3&&c.gapStats?.unknown===c.commonPairs-c.commonIdChanges)&&!(c.branchShape==='observed-tail'&&c.pairedUnknownIds===1&&c.commonIdChanges>=3&&c.commonIdChanges+1===c.commonPairs))||c.commonTextMatches!==c.commonPairs||now<x.sourceAt||
    x.source.some(s=>x.dest.some(d=>s.h===d.h))||compareMarks(x.dest,evidence(v.capture))!=='same')return null;
  return x;
}
// 같은 브라우저 탭·문서에서 독립적으로 강제 수집한 두 번째 표본까지 검증한다.
// ID 일부가 바뀌는 답변 재생성도 자동 등록 근거로는 쓰지 않는다.
export function automaticOperation(book:Book,before:Dashboard,after:Dashboard,now=Date.now()):Extract<Op,{kind:'branch'}>|null{
  const x=autoEvidence(before,now),y=autoEvidence(after,now);
  if(!x||!y||x.id!==y.id||x.anchor!==y.anchor||before.autoSlot!==after.autoSlot||before.tabId!==after.tabId||doc(before)!==doc(after)||doc(before,true)!==doc(after,true)||
    after.manualCollectedAt==null||after.manualCollectedAt!==after.capture?.collectedAt||after.capture.collectedAt<=before.capture!.collectedAt||
    !digest(before.capture!.contextHash)||before.capture!.contextHash!==after.capture.contextHash||before.capture!.collectedAt<=x.sourceAt||after.capture.collectedAt>now)return null;
  const prefix=(v:Dashboard)=>v.capture!.rows.filter(r=>!r.special&&r.index<=x.anchor).sort((a,b)=>a.index-b.index);
  const a=prefix(before),b=prefix(after);if(a.length<3||a.length!==b.length||a.some((r,i)=>r.index!==b[i].index||r.activeSlide!==b[i].activeSlide||r.idHash!==b[i].idHash||!digest(r.textHash)||r.textHash!==b[i].textHash||r.textLength!==b[i].textLength))return null;
  const first=evidence(before.capture),last=evidence(after.capture);
  if(first.length<3||first.length!==last.length||first.some((m,i)=>m.i!==last[i].i||m.h!==last[i].h))return null;
  const left=locate(book.plots,x.source),right=locate(book.plots,last),plot=book.plots.find(p=>p.nodes.some(n=>n.id===left.id)),parent=plot?.nodes.find(n=>n.id===left.id);
  if(!plot||!parent||parent.autoOff||parent.created>x.sourceAt||parent.undone?.includes(x.id)||right.id||right.ambiguous||right.insufficient||
    book.plots.some(p=>p.edges.some(e=>e.candidate===x.id||e.origin?.candidate===x.id)))return null;
  return {kind:'branch',autoSlot:before.autoSlot,plot:plot.id,parent:parent.id,marks:last,binding:x,title:'',choice:''};
}
