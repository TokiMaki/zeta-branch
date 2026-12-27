import {useEffect,useRef} from 'react';
import type {Dashboard} from '../../application/observation';
import type {Node} from '../../product/model';

export function useDisplayLocation(v:Dashboard|null,current:string|null,nodes:Node[],chat:boolean|undefined,match:{ambiguous:boolean;insufficient:boolean}){
  // 마지막으로 확정된 위치는 표시 전용이다. 저장/이동/분기 권한에는 current(신선한 표본)만 사용한다.
  const remembered=useRef<{id:string;tab:number;root:string;doc:string}|null>(null);
  const root=v?.frames.find(f=>f.frameId===0)?.documentId,child=v?.frames.find(f=>f.frameId===v.selectedFrameId)?.documentId;
  const old=remembered.current;
  const sameAttempt=!!old&&v?.displayOrigin?.root===old.root&&v.displayOrigin.doc===old.doc;
  const sameFrames=old&&v&&old.root===root&&v.frames.some(f=>f.documentId===old.doc)&&
    (v.menuPending||v.screen==='unknown'||v.screen==='loading'||v.screen==='main'||chat&&(match.ambiguous||match.insufficient)&&child===old.doc);
  const retained=!current&&old&&old.tab===v?.tabId&&(sameAttempt||sameFrames)&&nodes.some(n=>n.id===old.id)?old.id:null;
  const locationPending=!!retained||(!current&&!!v?.displayOrigin)||!!v?.menuPending||!!v?.loadingGap||!v||v.screen==='unknown'||v.screen==='loading';
  const displayCurrent=current??retained;
  useEffect(()=>{
    if(current&&v?.tabId!=null&&root&&child)remembered.current={id:current,tab:v.tabId,root,doc:child};
    else if(v&&!retained&&v.tabId!==null)remembered.current=null;
  },[current,v?.tabId,root,child,retained]);
  return {displayCurrent,retained,locationPending};
}
