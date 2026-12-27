import type {BranchSample} from './diagnostics';
import type {Row} from '../message/model';

type Draft={doc:string;rows:Row[]};
export type Landing={confirmedWindow?:{context:string|null;rows:Row[]};ready?:{doc:string;frame:number};draft?:Draft};
export const landingFailures=['확정 목적지 문서 교체','출발 문서의 메시지 식별 변경','부분 표본의 메시지 불일치','검증된 채팅에서 방문 기록 이동','상위 문서 이동','활성 프레임 바인딩 불명확','검증된 명령 또는 출발 근거 없음'] as const;
export type LandingFailure=typeof landingFailures[number];
const sameRow=(a:Row,b:Row)=>a.index===b.index&&a.special===b.special&&a.textLength===b.textLength&&a.textHash===b.textHash&&(!a.idHash||a.idHash===b.idHash);

// 커밋은 채팅 도착 증거가 아니다. 중간 표본에서 실제로 보인 행은 버리지 않고 최종 표본과 대조한다.
export function landingSample(landing:Landing,source:BranchSample,next:BranchSample,anchor:number|null,confirmed=false):'wait'|'compare'|LandingFailure{
  const doc=next.scope.documentId,rows=next.capture.rows.filter(r=>!r.special);
  if(landing.ready&&(landing.ready.doc!==doc||landing.ready.frame!==next.scope.frameId))return '확정 목적지 문서 교체';
  if(confirmed&&doc!==source.scope.documentId&&rows.length){
    // 출발 채팅 재표시·빈 껍데기는 확정하지 않는다. 목적지에서 실제 본 정상 행만 기억한다.
    const seen=landing.confirmedWindow;
    if(!seen&&rows.every(r=>source.capture.rows.some(o=>o.idHash&&sameRow(r,o))))return 'wait';
    if(!seen&&!rows.some(r=>r.idHash&&r.textHash))return 'wait';
    if(seen){
      const overlap=seen.rows.flatMap(o=>{const n=rows.find(r=>r.index===o.index);return n?[[o,n]]:[];});
      if(next.capture.contextHash!==seen.context||overlap.some(([o,n])=>o.idHash&&n.idHash&&o.idHash!==n.idHash||o.textHash&&n.textHash&&(o.textHash!==n.textHash||o.textLength!==n.textLength)))return '부분 표본의 메시지 불일치';
      // 전혀 겹치지 않는 창을 이어 붙이지 않는다.
      if(!overlap.some(([o,n])=>o.idHash&&o.idHash===n.idHash&&o.textHash&&o.textHash===n.textHash))return 'wait';
    }
    const known=new Map((seen?.rows??[]).map(r=>[r.index,r]));
    for(const r of rows){const o=known.get(r.index);known.set(r.index,{...r,idHash:r.idHash??o?.idHash??null,textHash:r.textHash??o?.textHash??null,textLength:r.textHash?r.textLength:o?.textLength??0});}
    if(known.size>128)return '부분 표본의 메시지 불일치';
    landing.confirmedWindow={rows:[...known.values()],context:next.capture.contextHash};landing.ready={doc,frame:next.scope.frameId};return 'compare';
  }
  if(landing.ready)return landing.ready.doc===doc&&landing.ready.frame===next.scope.frameId?'compare':'확정 목적지 문서 교체';
  const draft=landing.draft;
  if(draft&&rows.length&&((draft.doc!==doc&&draft.rows.some(r=>!r.idHash||!r.textHash))||
    !draft.rows.every(r=>rows.some(n=>sameRow(r,n)))))return '부분 표본의 메시지 불일치';
  const old=source.capture.rows;
  if(doc===source.scope.documentId){
    const overlap=rows.filter(r=>r.idHash&&old.some(o=>o.index===r.index&&o.idHash));
    if(overlap.length>=3&&overlap.every(r=>!old.some(o=>o.idHash===r.idHash)))return '출발 문서의 메시지 식별 변경';
    return 'compare';
  }
  // 로딩 중 원래 대화가 그대로 그려진 경우도 아직 목적지는 아니다.
  if(!draft&&rows.length&&rows.every(r=>r.idHash&&r.textHash&&old.some(o=>sameRow(r,o))))return 'wait';
  const prefix=anchor!==null&&rows.length>0&&rows.every(r=>r.index<anchor&&r.textHash&&old.some(o=>!o.special&&o.index===r.index&&o.textHash===r.textHash&&o.textLength===r.textLength));
  if(!next.limited&&(rows.filter(r=>r.idHash&&r.textHash).length<3||prefix)){
    if(rows.length)landing.draft={doc,rows};
    return 'wait';
  }
  landing.ready={doc,frame:next.scope.frameId};landing.draft=undefined;return 'compare';
}
