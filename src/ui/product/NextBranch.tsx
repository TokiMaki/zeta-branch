import {useState} from 'react';
import type {Reservation} from '../../product/model';

export function NextBranch({plan,change,autoSync=false}:{autoSync?:boolean;plan:Reservation;change:(p:Reservation)=>void}){
  const [value,set]=useState(plan);
  const update=(v:Reservation)=>{set(v);change(v);};
  return <details className="next-branch"><summary>다음 분기 이름 (선택)</summary><label>다음 분기 이름 <small>(선택)</small><input maxLength={80} placeholder="비워두면 자동으로 지정해요" value={value.name} onChange={e=>update({...value,name:e.target.value})}/></label>
    {!autoSync&&<label><input type="checkbox" checked={value.link} onChange={e=>update({...value,link:e.target.checked})}/>새 분기 이름을 제타 저장 대화 제목에도 적용</label>}
    <small>{autoSync?'이동할 때 자동 동기화 설정에 따라 제목을 확인해요.':value.link?'제타 제목은 30자 이내예요. 분기 등록 후 현재 대화를 떠나지 않고 제목 연동을 대기해요.':'이름을 비워 두면 분기 번호를 붙여요.'}</small>
    {!autoSync&&value.link&&value.name.trim().length>30&&<p>30자를 넘으면 로컬 이름만 저장해요.</p>}</details>;
}
