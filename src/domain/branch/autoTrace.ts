import {decisions,inputFailures,type BranchView} from './diagnostics';
import {landingFailures} from './landing';
import type {Screen} from '../message/model';

export const stageNames=['우클릭','새로하기 명령','출발 이야기','대화 전환','목적지','분기 판정','자동 저장','다음 관찰 준비'] as const;
export type Stage=typeof stageNames[number];
export type BranchTrace={serial:number;commandObserved?:boolean;steps:Partial<Record<Stage,string>>;firstFailure?:string;lastFailure?:string;terminal?:string;lastNormal?:Stage;focus?:'paused'|'resumed'};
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
    mark(t,'목적지',c.afterUnknownIds?'미확인 일반 ID 있음':c.limited?'관찰 범위 잘림':'목적지 표본 수집');
    const d=decisions.includes(c.decision)?c.decision:'unknown';
    mark(t,'분기 판정',d,!c.candidate);
  }
  if(c?.candidate&&screen==='chat')mark(t,'다음 관찰 준비',armed?'목적지 입력 리스 확인':'채팅 입력 리스 미확인',!armed);
}
// 단계 값은 코드 안의 상수와 비교 판정 열거형만 전달한다. 원문·탭/문서/후보 ID·해시·시각은 복사하지 않는다.
const reasons=new Set<string>([...decisions,...landingFailures,'출발 표본·분기 위치 확보','짝 검증 안 됨','일반 행 확인','행 식별 또는 신선도 부족','채팅 명령 감지','채팅 밖 명령','등록 이야기 한 개 확인','등록 이야기 식별 불충분','유효한 출발 표본 없음','목록 또는 미리보기 경유','상위 문서 교체','채팅 문서 교체 확인','전환 표본 대기','미확인 일반 ID 있음','관찰 범위 잘림','목적지 표본 수집','재수집 문서·행 표본 변경','ID 재수집 기한 만료','ID 재수집 한도','unknown','목적지 입력 리스 확인','전환 대기 만료','일시 수집 누락 · 재확인','검증 불가 또는 대기 한도','검증되지 않은 추가 전환','대응 명령 미관측',...inputFailures,'background 수신 거부','원래 문서 또는 대상 변경','사용자 관찰 중지','등록된 자식·입력 리스 확인','채팅 입력 리스 미확인','저장 확인','목적지 식별 불충분','시도 만료 또는 관찰 종료']);
const safe=(r:string|undefined)=>r===undefined?'미관측':reasons.has(r)||/^(대기 중 변경 저장|리비전 확인|목적지 재수집|목적지 재검증|로컬 저장) 실패 · [1-3]\/3$/.test(r)?r:'미확인';
const safeFailure=(f:string|undefined)=>{if(!f)return '없음';const part=stageNames.find(s=>f.startsWith(s+': '));return part?part+': '+safe(f.slice(part.length+2)):'미확인';};
export function formatTrace(t:BranchTrace){return stageNames.map(s=>s+': '+safe(t.steps[s])).concat('이번 첫 실패: '+safeFailure(t.firstFailure),'최근 실패: '+safeFailure(t.lastFailure),'종료 원인: '+safeFailure(t.terminal),'포커스: '+(t.focus==='paused'?'일시정지':t.focus==='resumed'?'재개':'변경 없음'),'마지막 정상 단계: '+(t.lastNormal&&stageNames.includes(t.lastNormal)?t.lastNormal:'없음')).join('\n');}
