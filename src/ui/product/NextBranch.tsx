import {useState} from 'react';
import type {Reservation} from '../../product/model';

export function NextBranch({plan,change}:{plan:Reservation;change:(p:Reservation)=>void}){
  const [value,set]=useState(plan);
  const update=(v:Reservation)=>{set(v);change(v);};
  return <section className="surface next-branch"><label>다음 분기 이름 <small>(선택)</small><input maxLength={80} placeholder="비워두면 자동으로 지정해요" value={value.name} onChange={e=>update({...value,name:e.target.value})}/></label>
    <label><input type="checkbox" checked={value.link} onChange={e=>update({...value,link:e.target.checked})}/>새 분기 이름을 제타 저장 대화 제목에도 적용</label>
    <small>{value.link?'제타 제목은 30자 이내예요. 분기 등록 후 현재 대화를 떠나지 않고 제목 연동을 대기해요.':'메시지를 우클릭하고 ‘여기서부터 새로하기’를 선택하세요. 확인된 분기만 자동으로 트리에 추가해요.'}</small>
    {value.link&&value.name.trim().length>30&&<p>30자를 넘으면 로컬 이름만 저장해요.</p>}</section>;
}
