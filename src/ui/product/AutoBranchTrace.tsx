import {useEffect,useState} from 'react';
import type {Dashboard} from '../../application/observation';
import {freshTrace,formatTrace,mark,type BranchTrace} from '../../domain/branch/autoTrace';
import {CopyDiag} from '../diagnostics/CopyDiag';

export type SaveTrace={tab:number;serial:number;saved:boolean;reason:string};
export function AutoBranchTrace({view,local,savedChild}:{view:Dashboard|null;local:SaveTrace|null;savedChild:boolean}){
  const [history,update]=useState<{tab:number;t:BranchTrace}|null>(null);
  const tab=view?.tabId,remote=view?.branchTrace,watching=view?.observing;
  // 커밋된 렌더에서만 갱신한다. 후속 수집이 앞선 로컬 저장 오류를 지울 수 없다.
  useEffect(()=>{
    if(tab==null)return;
    update(previous=>{
      const old=previous?.tab===tab?previous.t:freshTrace(0);
      const next=remote??old,t={...next,steps:{...next.steps}};
      const same=t.serial===old.serial;
      t.firstFailure=same?old.firstFailure??t.firstFailure:t.firstFailure;
      t.lastFailure=t.firstFailure??old.lastFailure??t.lastFailure;
      if(local?.tab===tab&&local.serial===t.serial){
        mark(t,'자동 저장',local.reason,!local.saved);
        if(local.saved&&savedChild&&watching&&t.steps['다음 관찰 준비']==='목적지 입력 리스 확인')mark(t,'다음 관찰 준비','등록된 자식·입력 리스 확인');
      }
      return {tab,t};
    });
  },[tab,remote,watching,savedChild,local]);
  const text=formatTrace(history?.tab===tab&&history?history.t:freshTrace(0));
  return <details><summary>최근 자동 분기 진단</summary><p>마지막으로 감지한 입력 기준이에요. 새 우클릭을 감지하지 못했다면 앞선 시도가 표시될 수 있어요.</p>
    <pre>{text}</pre><CopyDiag text={text} label="최근 자동 분기 진단"/></details>;
}
