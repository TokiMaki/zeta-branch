import {partialBodyCounts,sameLiveAnswer} from '../domain/branch/answer';
import type {Dashboard} from '../application/observation';
import {compareMarks,digest,evidence,sameShortMarks} from './identity';
import type {Book,Op} from './model';
import {rereadPast} from './branchPast';
import {activeRoom,branchDestination,shortSourceNode} from './room';

const doc=(v:Dashboard,top=false)=>v.frames.find(f=>f.frameId===(top?0:v.selectedFrameId)&&f.visible)?.documentId;
export function autoEvidence(v:Dashboard|null,now=Date.now()){
  const x=v?.productBinding,a=v?.branch?.attempt,c=a?.comparison;
  const short=x?.short===true;
  const partial=c?.partialText===true&&x?.confirmed===true&&!short&&digest(x.sourceRoomKey)&&digest(x.destRoomKey)&&
    partialBodyCounts(c.commonPairs,c.commonTextMatches,c.commonIdChanges,c.pairedUnknownIds);
  if(!v||!x||!v.autoSlot||!v.observing||!v.observationIntent||v.screen!=='chat'||!v.capture?.visible||v.tabId==null||!doc(v,true)||!doc(v)||
    !a?.rightClickVerified||a.at!==x.sourceAt||a.sourceStatus!=='fresh'||a.commandScope!=='chat'||a.blockedByNavigation||a.effectiveAnchorIndex!==x.anchor||a.anchorEvidence!==x.basis||!c?.candidate||short&&(!x.confirmed||!a.shortConfirmed||!c.short||!digest(x.sourceRoomKey)||!digest(x.destRoomKey)||!sameShortMarks(x.source,x.source)||!sameShortMarks(x.dest,x.dest))||x.confirmed===true&&(!a.userConfirmed||!c.confirmed)||x.destRoomKey!==undefined&&(!digest(x.destRoomKey)||x.destRoomKey!==v.branchRoomKey||x.destRoomKey===x.sourceRoomKey)||x.confirmed===true&&v.roomBlocked&&!x.destRoomKey||
    (c.mappedAnchor!==undefined||c.gapStats?.initial!==undefined)&&(!x.confirmed||short||!digest(x.sourceRoomKey)||!digest(x.destRoomKey))||c.mappedAnchor!==undefined&&c.rangeAfter?.[1]!==c.mappedAnchor||c.limited||c.repeatedAnchor||c.rootChanged||!c.documentChanged||!c.anchorIncluded||!c.anchorTextMatch||c.branchShape!==x.shape||!['middle','observed-tail'].includes(x.shape)||
    c.commonPairs<(short?1:3)||short&&(c.commonPairs>2||c.commonIdChanges!==c.commonPairs||c.gapStats?.unknown!==0||c.gapStats.missing!==0)||(c.commonIdChanges!==c.commonPairs&&!(a.userConfirmed&&c.confirmed&&c.commonIdChanges>=3&&c.gapStats?.unknown===c.commonPairs-c.commonIdChanges)&&!(c.branchShape==='observed-tail'&&c.pairedUnknownIds===1&&c.commonIdChanges>=3&&c.commonIdChanges+1===c.commonPairs))||(!partial&&c.commonTextMatches!==c.commonPairs)||now<x.sourceAt||
    x.source.some(s=>x.dest.some(d=>s.h===d.h))||!(short?sameShortMarks(x.dest,evidence(v.capture)):compareMarks(x.dest,evidence(v.capture))==='same'))return null;
  return x;
}
// 같은 브라우저 탭·문서에서 독립적으로 강제 수집한 두 번째 표본까지 검증한다.
// ID 일부가 바뀌는 답변 재생성도 자동 등록 근거로는 쓰지 않는다.
export function automaticOperation(book:Book,before:Dashboard,after:Dashboard,now=Date.now()):Extract<Op,{kind:'branch'}>|null{
  const x=autoEvidence(before,now),y=autoEvidence(after,now);
  if(!x||!y||x.id!==y.id||x.sourceRoomKey!==y.sourceRoomKey||x.destRoomKey!==y.destRoomKey||x.confirmed!==y.confirmed||x.short!==y.short||x.anchor!==y.anchor||before.autoSlot!==after.autoSlot||before.tabId!==after.tabId||doc(before)!==doc(after)||doc(before,true)!==doc(after,true)||
    after.manualCollectedAt==null||after.manualCollectedAt!==after.capture?.collectedAt||after.capture.collectedAt<=before.capture!.collectedAt||
    !digest(before.capture!.contextHash)||before.capture!.contextHash!==after.capture.contextHash||before.capture!.collectedAt<=x.sourceAt||after.capture.collectedAt>now)return null;
  const endpoint=before.branch?.attempt?.comparison?.mappedAnchor;
  if(endpoint!==after.branch?.attempt?.comparison?.mappedAnchor)return null;
  const prefix=(v:Dashboard)=>v.capture!.rows.filter(r=>!r.special&&r.index<=(endpoint??x.anchor)).sort((a,b)=>a.index-b.index);
  const short=x.short===true,min=short?1:3;
  const a=prefix(before),b=prefix(after);
  if(a.length<min||a.length!==b.length||a.some((r,i)=>r.index!==b[i].index||r.idHash!==b[i].idHash))return null;
  const cmp=before.branch!.attempt!.comparison!,next=after.branch!.attempt!.comparison!;
  if(!a.every((r,i)=>digest(r.textHash)&&sameLiveAnswer(r,b[i]))){
    // 본문 관측 불가 자체는 증거가 아니다. 같은 방/프레임의 독립 표본에서
    // ID·활성 답변 상태가 바뀌지 않고 기준 행과 같은 교집합의 서로 다른 본문 3개 이상이 실측돼야 한다.
    const anchor=endpoint??x.anchor,start=cmp.commonRange?.[0],end=cmp.commonRange?.[1],stable=new Set<string>();
    if(short||!x.confirmed||!digest(x.sourceRoomKey)||!digest(x.destRoomKey)||x.sourceRoomKey===x.destRoomKey||
      x.destRoomKey!==before.branchRoomKey||y.destRoomKey!==after.branchRoomKey||
      before.selectedFrameId!==after.selectedFrameId||start==null||end!==x.anchor||start!==next.commonRange?.[0]||end!==next.commonRange?.[1])return null;
    const lo=start+anchor-x.anchor;
    for(const [i,r] of a.entries()){
      const n=b[i];
      if(!digest(r.idHash)||!r.normalized||!n.normalized||r.slideCount!==n.slideCount||r.activeSlide!==n.activeSlide)return null;
      if(digest(r.textHash)&&r.textLength>0&&digest(n.textHash)&&n.textLength>0){
        if(!sameLiveAnswer(r,n))return null;
        if(r.index>=lo)stable.add(r.textHash);
      }else if(r.index===anchor)return null;
    }
    if(!a.some(r=>r.index===anchor)||stable.size<3)return null;
  }
  const first=evidence(before.capture),last=evidence(after.capture);
  if(first.length<min||short&&first.length>2||first.length!==last.length||first.some((m,i)=>m.i!==last[i].i||m.h!==last[i].h))return null;
  const left=activeRoom(book.plots,x.source,x.sourceRoomKey),right=branchDestination(book.plots,last,{confirmed:x.confirmed,roomKey:x.destRoomKey,requireRoom:short||x.confirmed===true&&!!after.roomBlocked,short}),plot=book.plots.find(p=>p.nodes.some(n=>n.id===left.id)),parent=plot?.nodes.find(n=>n.id===left.id);
  if(!plot||!parent||short&&shortSourceNode(book.plots,x.source,x.sourceRoomKey)!==parent.id||parent.autoOff||parent.created>x.sourceAt||parent.undone?.includes(x.id)||!right.allowed||
    book.plots.some(p=>p.edges.some(e=>e.candidate===x.id||e.origin?.candidate===x.id)))return null;
  // 표시용 증거 불충분은 분기 등록 자체를 막지 않는다.
  const {past,...binding}=x;
  const verified=x.confirmed&&x.sourceRoomKey&&x.destRoomKey&&rereadPast(past,before.capture!,x.anchor)&&rereadPast(past,after.capture,x.anchor);
  return {kind:'branch',autoSlot:before.autoSlot,plot:plot.id,parent:parent.id,marks:last,binding:verified?{...binding,past:verified}:binding,title:'',choice:''};
}
