import {alignmentOutcomes,decisions,inputFailures,type BranchView,type GapStats} from './diagnostics';
import {landingFailures} from './landing';
import type {BranchTargetReason} from '../../product/room';
import type {Screen} from '../message/model';

export const stageNames=['우클릭','새로하기 명령','새로하기 확인창','사용자 확인','출발 이야기','대화 전환','목적지','분기 판정','자동 저장','다음 관찰 준비'] as const;
export type Stage=typeof stageNames[number];
const frameReasons={'unverified':'프레임 결속 재확인','unbound-visible':'가시 프레임 결속 미확인','competing-destinations':'실제 가시 목적지 경쟁','source-and-destination':'출발·후보 공존, 단일 활성 목적지 대기','source-visible':'출발 채팅 표시','source-covered':'출발 채팅 가림','destination-visible':'고유 가시 목적지 확인','awaiting-visible':'목적지 표시 대기'} as const;
type FrameState={total:number;visible:number;sourceConnected:boolean;sourceDocument:boolean;destinations:number;hidden:number;competing:number;reason:keyof typeof frameReasons};
type Confirmation='received'|'before-change'|'delivered-after'|'late-input';
export type BranchTrace={serial:number;frameState?:FrameState;confirmation?:Confirmation;inputSource?:'current'|'prior-verified'|'unavailable';shortCandidate?:true;navigation?:{when:'before'|'after';document:'top'|'source'|'destination'|'unverified';result:'confirmed'|'reclassified'|'unverified'};destination?:{room:'verified'|'unknown';legacyInsufficient:boolean;result:BranchTargetReason};roomOrder?:'url-first'|'frame-first'|'together';roomRelation?:'same'|'changed';gapStats?:GapStats;commandObserved?:boolean;steps:Partial<Record<Stage,string>>;firstFailure?:string;lastFailure?:string;terminal?:string;lastNormal?:Stage;focus?:'paused'|'resumed'};
export const freshTrace=(serial:number):BranchTrace=>({serial,steps:{}});
export function mark(t:BranchTrace,s:Stage,reason:string,failed=false){
  t.steps[s]=reason;
  if(failed){const issue=s+': '+reason;t.firstFailure??=issue;t.lastFailure=issue;}else t.lastNormal=s;
}
export function endTrace(t:BranchTrace,stage:Stage,why:string){mark(t,stage,why,true);t.terminal=stage+': '+why;}
export function observedStages(t:BranchTrace,v:BranchView|undefined,screen:Screen,registered:'unique'|'unverified'|null,armed:boolean){
  const a=v?.attempt,c=a?.comparison;if(!a)return;
  t.commandObserved=true;
  if(!a.rightClickVerified)mark(t,'우클릭','짝 검증 안 됨',true);
  mark(t,'새로하기 명령',a.commandScope==='chat'?'채팅 명령 감지':'채팅 밖 명령',a.commandScope!=='chat');
  if(registered)mark(t,'출발 이야기',registered==='unique'?'등록 이야기 한 개 확인':'등록 이야기 식별 불충분',registered!=='unique');
  else if(a.sourceStatus!=='fresh')mark(t,'출발 이야기','유효한 출발 표본 없음',true);
  if(a.blockedByNavigation){mark(t,'대화 전환','목록 또는 미리보기 경유',true);return;}
  if(a.recoveryStop){mark(t,'목적지',a.recoveryStop==='window-changed'?'재수집 문서·행 표본 변경':a.recoveryStop==='time-limit'?'ID 재수집 기한 만료':'ID 재수집 한도',true);return;}
  if(c?.rootChanged){mark(t,'대화 전환','상위 문서 교체',true);return;}
  if(c?.documentChanged){mark(t,'대화 전환','채팅 문서 교체 확인');}
  else if(!t.steps['대화 전환'])mark(t,'대화 전환','전환 표본 대기');
  if(c?.documentChanged&&screen==='chat'){
    if(c.short)t.shortCandidate=true;
    mark(t,'목적지',c.afterUnknownIds?'미확인 일반 ID 있음':c.limited?'관찰 범위 잘림':'목적지 표본 수집');
    const d=decisions.includes(c.decision)?c.decision:'unknown';
    if(c.gapStats)t.gapStats={...c.gapStats};
    mark(t,'분기 판정',d,!c.candidate&&!c.waitingEvidence);
  }
  if(c?.candidate&&screen==='chat')mark(t,'다음 관찰 준비',armed?'목적지 입력 리스 확인':'채팅 입력 리스 미확인',!armed);
}
// 단계 값은 코드 안의 상수와 비교 판정 열거형만 전달한다. 원문·탭/문서/후보 ID·해시·시각은 복사하지 않는다.
const reasons=new Set<string>(['확인창 감지','사용자 새로하기 확정','사용자 취소','확인 없이 닫힘','확인창 구조 또는 문서 불일치','다른 문서의 확인창','경쟁 확인창 감지','이전 확인창 재사용','확인창 구조 검증 실패','다른 확인창 표시 신호','문서 전환 뒤 확인창 표시','확정 전 대상 변경','확정 대기 중 복수 채팅 프레임','확정 대기 중 다른 프레임','확정 대기 중 허용되지 않은 이동','확정 대기 중 목적지 재교체','문서 전환 이전 확정 신호 미수신',...decisions,...landingFailures,'출발 표본·분기 위치 확보','짝 검증 안 됨','일반 행 확인','행 식별 또는 신선도 부족','채팅 명령 감지','채팅 밖 명령','등록 이야기 한 개 확인','등록 이야기 식별 불충분','유효한 출발 표본 없음','목록 또는 미리보기 경유','상위 문서 교체','채팅 문서 교체 확인','전환 표본 대기','미확인 일반 ID 있음','관찰 범위 잘림','목적지 표본 수집','재수집 문서·행 표본 변경','ID 재수집 기한 만료','ID 재수집 한도','unknown','목적지 입력 리스 확인','전환 대기 만료','일시 수집 누락 · 재확인','검증 불가 또는 대기 한도','검증되지 않은 추가 전환','대응 명령 미관측',...inputFailures,'background 수신 거부','입력 시점에 검증된 출발 관찰창 없음','우클릭 기준 행이 출발 관찰창 밖','원래 문서 또는 대상 변경','사용자 관찰 중지','등록된 자식·입력 리스 확인','채팅 입력 리스 미확인','저장 확인','목적지 식별 불충분','확정 목적지 방 변경','등록 UUID 중복','기존 등록 대화','기존 메시지 식별 충돌','활성 목적지 검증 대기','관련 없는 기존 기록 비교 부족 · 분기 검증 계속','시도 만료 또는 관찰 종료']);
for(const v of ['실제 가시 목적지 경쟁','기존 다른 채팅 활성','활성 프레임 바인딩 불명확'])reasons.add(v);
const safe=(r:string|undefined)=>r===undefined?'미관측':reasons.has(r)||/^(대기 중 변경 저장|리비전 확인|목적지 재수집|목적지 재검증|로컬 저장) 실패 · [1-3]\/3$/.test(r)?r:'미확인';
const safeFailure=(f:string|undefined)=>{if(!f)return '없음';const part=stageNames.find(s=>f.startsWith(s+': '));return part?part+': '+safe(f.slice(part.length+2)):'미확인';};
function formatGap(g:GapStats|undefined){
  if(!g)return [];const num=(v:unknown)=>typeof v==='number'&&Number.isSafeInteger(v)&&v>=0?String(v):'-';
  const range=(v:unknown)=>Array.isArray(v)&&v.length===2?v.map(num).join('~'):'-';
  const a=g.alignment,f=g.initial,t=g.text;
  return ['출발/목적지 범위: '+range(g.before)+' / '+range(g.after)+' · 기준 #'+num(g.anchor),
    '공통 '+num(g.pairs)+' · 내용 일치 '+num(g.matches)+' / 불일치 '+num(g.conflicts)+' · ID 교체 '+num(g.replaced)+' / 미확인 '+num(g.unknown),
    '누락 '+num(g.missing)+' (최대 12개: '+(Array.isArray(g.missingIndices)?g.missingIndices.slice(0,12).map(num).join(','):'')+') · 특수 '+num(g.special)+' · 불완전 표본 재검증 '+(g.rechecked===true?'예':'아니요'),
    ...(t?['일반 대응 행 본문 미확인 출발/목적지 '+num(t.beforeUnknown)+'/'+num(t.afterUnknown)+' · 비교 가능 '+num(t.comparable)+' · 고유 대응 '+num(t.unique)+' · 기준점 본문·활성 답변 '+(t.anchorVerified===true?'확인':'미확인'),
      '본문 충돌 '+num(t.bodyConflicts)+' · 선택 답변 충돌 '+num(t.answerConflicts)+' · 충분한 부분 일치 '+(t.partial===true?'승인':'아니요')]:[]),
    ...(a?['동일 위치 '+num(g.matches)+' · 위치 무관 고유 일치 '+num(a.hits)+' · 순서 일치 '+num(a.ordered),
      '목적지 기준 후보 '+num(a.anchorHits)+' · 대응 #'+num(a.mapped)+' · 이동량 '+(Number.isSafeInteger(a.offset)?String(a.offset):'-')+' · 일관 '+(a.consistent?'예':'아니요')+' · 정렬 조건 '+(alignmentOutcomes.includes(a.outcome)?a.outcome:'-')]:[]),
    ...(f?['독립 재수집 범위 '+range(f.range)+' → '+range(g.after)+' · 동일/고유/순서 '+[f.same,f.hits,f.ordered].map(num).join('/')+' → '+[g.matches,a?.hits,a?.ordered].map(num).join('/')+' · 표본 변화 '+(f.changed?'예':'아니요')]:[])];}
const navDocs={top:'상위 문서',source:'출발 문서',destination:'후보 목적지 문서',unverified:'미확인 문서'} as const;
const targetReasons={new:'신규', 'unrelated-insufficient':'비교 부족(무관)', 'legacy-insufficient':'기존 비교 부족', 'existing-room':'등록 UUID 중복', 'existing-messages':'기존 대화 일치',collision:'실제 ID 충돌','destination-unverified':'목적지 검증 대기'} as const;
function formatFrames(t:BranchTrace){
  const f=t.frameState,n=(v:unknown)=>typeof v==='number'&&Number.isSafeInteger(v)&&v>=0?String(v):'미확인',yes=(v:boolean)=>v?'예':'아니요';
  const result=f?['채팅 iframe 전체 '+n(f.total)+' · 가시 후보 '+n(f.visible)+' · 신규 목적지 후보 '+n(f.destinations)+' · 숨은 보조 '+n(f.hidden)+' · 경쟁 '+n(f.competing),
    '원본 프레임 연결 '+yes(f.sourceConnected)+' · 원본 문서 유지 '+yes(f.sourceDocument)+' · 프레임 판단: '+(Object.prototype.hasOwnProperty.call(frameReasons,f.reason)?frameReasons[f.reason]:'미확인')]:[];
  if(f||t.confirmation)result.push('사용자 확인 신호: '+(t.confirmation==='received'?'수신 · 문서 전환 대기':t.confirmation==='before-change'?'전환 전 입력·수신':t.confirmation==='delivered-after'?'전환 전 입력 · 전환 관측 후 수신':t.confirmation==='late-input'?'전환 이후 입력 거절':'미수신'));
  return result;
}
export function formatTrace(t:BranchTrace){return stageNames.map(s=>s+': '+safe(t.steps[s])).concat(formatFrames(t),formatGap(t.gapStats),...(t.inputSource?['입력 출발 표본: '+(t.inputSource==='current'?'현재 검증':t.inputSource==='prior-verified'?'입력 직전 검증':'미확인')]:[]),...(t.shortCandidate?['짧은 분기 후보: 사용자 확정·실제 교체 행 확인']:[]),...(t.destination?['목적지 방 지문: '+(t.destination.room==='verified'?'확인':'미확인')+' · 기존 미연결 비교 부족: '+(t.destination.legacyInsufficient?'예':'아니요')+' · 등록 판정: '+(targetReasons[t.destination.result]??'미확인')]:[]),...(t.navigation?['목록/미리보기: 후보 '+(t.navigation.when==='after'?'후':'전')+' · '+(navDocs[t.navigation.document]??'미확인 문서')+' · '+(t.navigation.result==='confirmed'?'확인된 경유':t.navigation.result==='reclassified'?'독립 재분류':'표본 미확인')]:[]),'방 변경: '+(t.roomRelation==='same'?'동일':t.roomRelation==='changed'?'변경':'미확인'),'주소/채팅 문서 관측: '+(t.roomOrder==='url-first'?'주소 먼저':t.roomOrder==='frame-first'?'채팅 문서 먼저':t.roomOrder==='together'?'같은 수집에서 확인':'미확인'),'이번 첫 실패: '+safeFailure(t.firstFailure),'최근 실패: '+safeFailure(t.lastFailure),'종료 원인: '+safeFailure(t.terminal),'포커스: '+(t.focus==='paused'?'일시정지':t.focus==='resumed'?'재개':'변경 없음'),'마지막 정상 단계: '+(t.lastNormal&&stageNames.includes(t.lastNormal)?t.lastNormal:'없음')).join('\n');}
