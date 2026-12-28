import {useLayoutEffect,useRef} from 'react';
import type {Dashboard} from '../../application/observation';
import type {Node} from '../../product/model';

// 화면에만 쓰는 탭별 마지막 위치. capture, URL, 입력 리스, 저장/이동 권한은 보관하지 않는다.
export function useDisplayLocation(v:Dashboard|null,current:string|null,nodes:Node[],tabHint:number|null|undefined,leave:boolean,independent:boolean,pending:boolean){
  const memories=useRef(new Map<number,{id:string;key?:string}>()),lastTab=useRef<number|null>(null);
  const tab=tabHint!==undefined?tabHint:v?.tabId??lastTab.current;
  const old=tab==null?undefined:memories.current.get(tab);
  // 확인된 다른 방은 교체한다. 유효한 현재 표본이 없다는 이유만으로 기존 표시를 폐기하지 않는다.
  const other=!!v?.roomKey&&!!old&&v.roomKey!==old.key&&!pending&&!current&&v.tabId===tab;
  const clear=leave||independent||other;
  const source=v?.branchSource&&v.tabId===tab&&pending&&nodes.some(n=>n.id===v.branchSource)?v.branchSource:null;
  const retained=!current&&!clear?(source??(old&&nodes.some(n=>n.id===old.id)?old.id:null)):null;
  useLayoutEffect(()=>{
    lastTab.current=tab;
    if(tab==null)return;
    if(clear){memories.current.delete(tab);return;}
    if(current&&v?.tabId===tab)memories.current.set(tab,{id:current,key:v.roomKey});
    else if(old&&!nodes.some(n=>n.id===old.id))memories.current.delete(tab);
  },[tab,current,clear,v?.roomKey,nodes]);
  return {displayCurrent:current??retained,retained,tab};
}
