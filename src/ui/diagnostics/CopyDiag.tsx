import {useState} from 'react';
// 이 컴포넌트에는 화면에 표시하는 비식별 진단만 전달한다. 복사는 직접 누를 때만 한다.
export function CopyDiag({text,label}:{text:string;label:string}){
 const [note,set]=useState('');
 return <span><button type="button" aria-label={label+' 복사'} disabled={!text} onClick={async()=>{try{await navigator.clipboard.writeText(text);set('복사됨');}catch{set('복사하지 못했어요.');}}}>복사</button><small role="status">{note}</small></span>;
}
