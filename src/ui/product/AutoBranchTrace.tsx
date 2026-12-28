import {useEffect,useState} from 'react';
import type {Dashboard} from '../../application/observation';
import {freshTrace,formatTrace,mark,type BranchTrace} from '../../domain/branch/autoTrace';
import {CopyDiag} from '../diagnostics/CopyDiag';

export type SaveTrace={tab:number;serial:number;saved:boolean;reason:string};
export function AutoBranchTrace({view,local,savedChild,displayTab,location}:{view:Dashboard|null;local:SaveTrace|null;savedChild:boolean;displayTab?:number|null;location?:'registered'|'pending'|'recovery'|'new'|'outside'|'waiting'}){
  const [history,update]=useState<{tab:number;t:BranchTrace}|null>(null);
  const tab=displayTab??view?.tabId,remote=view?.tabId===tab?view?.branchTrace:undefined,watching=view?.tabId===tab&&view?.observing;
  // 커밋된 렌더에서만 갱신한다. 후속 수집이 앞선 로컬 저장 오류를 지울 수 없다.
  useEffect(()=>{
    if(tab==null)return;
    update(previous=>{
      const old=previous?.tab===tab?previous.t:freshTrace(0);
      const next=remote??old,t={...next,steps:{...next.steps}};
      const same=t.serial===old.serial;
      t.firstFailure=same?old.firstFailure??t.firstFailure:t.firstFailure;
      t.lastFailure=t.lastFailure??old.lastFailure;
      if(local?.tab===tab&&local.serial===t.serial){
        mark(t,'자동 저장',local.reason,!local.saved);
        if(local.saved&&savedChild&&watching&&t.steps['다음 관찰 준비']==='목적지 입력 리스 확인')mark(t,'다음 관찰 준비','등록된 자식·입력 리스 확인');
      }
      return {tab,t};
    });
  },[tab,remote,watching,savedChild,local]);
  const text=formatTrace(history?.tab===tab&&history?history.t:freshTrace(0))+(location?'\n화면 판정: '+({registered:'현재 대화 확인',pending:'분기 작업 유지',recovery:'분기 확인 필요',new:'독립 대화 등록 가능',outside:'대화방 밖',waiting:'현재 대화 확인 대기'}[location]):'');
  return <details><summary>최근 자동 분기 진단</summary><p>마지막으로 감지한 입력 기준이에요. 새 우클릭을 감지하지 못했다면 앞선 시도가 표시될 수 있어요.</p>
    <pre>{text}</pre><CopyDiag text={text} label="최근 자동 분기 진단"/></details>;
}
