// 제목 변경 전용. 페이지 전체의 프레임 수는 진단일 뿐 실행 권한이 아니다.
export const CHAT_ORIGIN='https://frame.pingpong.ai';
type Sample={until:number;tokens:Set<string>;bindings:Map<string,HTMLIFrameElement>;documents?:Map<string,string>;repeats?:Set<string>;snapshots?:Map<string,{win:Window|null;src:string|null;srcdoc:string|null}>};
export type FrameNumbers={frames:number;candidates:number;bindings:number;originalConnected:boolean;occluded:boolean;unresolved:number};
// 원본 외에는 명시된 다른 웹 출처만 제외한다. 빈 src, srcdoc, 불명 출처는 단정하지 않는다.
export function unrelated(frame:HTMLIFrameElement){
  const raw=frame.getAttribute('src')?.trim();if(!raw||frame.hasAttribute('srcdoc'))return false;
  try{const u=new URL(raw,frame.baseURI);return ['https:','http:'].includes(u.protocol)&&u.origin!==CHAT_ORIGIN;}catch{return false;}
}
export function titleFrames(doc:Document,arm:Sample|null,documentId:string,hit:(f:HTMLIFrameElement)=>boolean,pin?:{frame:HTMLIFrameElement;win:Window;src:string|null;srcdoc:string|null}){
  const all=[...doc.querySelectorAll('iframe')],sample=arm&&arm.until>Date.now()?arm:null;
  const records=[...(sample?.bindings??[])].filter(([,f])=>all.includes(f));
  const mapped=new Set(records.map(([,f])=>f)),matches=records.filter(([t])=>sample?.documents?.get(t)===documentId);
  const f=pin?.frame??(matches.length===1?matches[0][1]:null);
  const connected=!!f&&all.includes(f)&&!!f.contentWindow&&(!pin||f.contentWindow===pin.win&&f.getAttribute('src')===pin.src&&f.getAttribute('srcdoc')===pin.srcdoc);
  const unresolved=all.filter(x=>x!==f&&!mapped.has(x)&&!unrelated(x)).length;
  // 이미 분리된 요소의 예전 응답은 현재 경쟁자가 아니다. 다른 문서의 미응답 표본은 안전을 확인할 수 없다.
  const pendingOther=!!sample&&[...sample.tokens].some(t=>!sample.bindings.has(t)&&sample.documents?.get(t)!==documentId);
  const competing=records.some(([t,x])=>x!==f||sample?.documents?.get(t)!==documentId)||matches.length>1||pendingOther||unresolved>0;
  const visible=connected&&!!f&&hit(f);
  const numbers:FrameNumbers={frames:all.length,candidates:new Set([...mapped,...(pin&&connected?[pin.frame]:[])]).size,
    bindings:records.length,originalConnected:connected,occluded:connected&&!visible,unresolved};
  return {frame:f,connected,competing,visible,bound:connected&&!competing&&matches.length===1&&matches[0][1]===f&&visible,numbers};
}
// 최종 이어하기는 가려진 제목 포털이 아니라 검증된 버튼과 활성 미리보기의 동일 방 결속을 사용한다.
export function finalFrames(doc:Document,arm:Sample|null,id:string,room:Element|null,hit:(f:HTMLIFrameElement)=>boolean,pin?:HTMLIFrameElement){
  const all=[...doc.querySelectorAll('iframe')],visible=new Set(all.filter(hit)),sample=arm&&arm.until>Date.now()?arm:null;
  const records=[...(sample?.bindings??[])].filter(([,f])=>all.includes(f)),docOf=(t:string)=>sample?.documents?.get(t);
  const dest=records.filter(([t])=>docOf(t)===id),distinct=new Set(dest.map(([,f])=>f));
  const frame=pin??(distinct.size===1?dest[0][1]:null),connected=!!frame&&all.includes(frame)&&!!frame.contentWindow;
  const pending=!!sample&&[...sample.tokens].some(t=>!sample.bindings.has(t)&&docOf(t)!==id);
  const inactive=(f:HTMLIFrameElement)=>{for(let n:Element|null=f;n;n=n.parentElement){
    if(doc.defaultView?.getComputedStyle(n).display==='none')return true;
  }return doc.defaultView?.getComputedStyle(f).visibility==='hidden';};
  const mapped=new Set(records.map(([,f])=>f)),other=records.filter(([t])=>docOf(t)!==id);
  const unresolved=all.filter(f=>f!==frame&&!mapped.has(f)&&!unrelated(f)).length;
  const otherBound=new Set(other.map(([,f])=>f)),otherBindingVisible=[...otherBound].some(f=>visible.has(f)),otherBindingInRoom=[...otherBound].some(f=>!!room?.contains(f));
  let roomCompetitors=0,auxiliary=0,outsideCompetitors=0;
  for(const f of all){if(f===frame)continue;
    const inside=!!room?.contains(f);
    if(!inside&&(!visible.has(f)&&inactive(f)||!mapped.has(f)&&unrelated(f))){auxiliary++;continue;}
    if(inside)roomCompetitors++;else outsideCompetitors++;
  }
  const wrongDoc=!!frame&&other.some(([,f])=>f===frame),wrongPin=!!pin&&dest.some(([,f])=>f!==pin);
  const changed=dest.some(([t,f])=>{if(!sample?.snapshots)return false;const witness=sample.snapshots.get(t);return !witness||witness.win!==f.contentWindow||witness.src!==f.getAttribute('src')||witness.srcdoc!==null||f.hasAttribute('srcdoc');});
  const cause=changed?'destination-replaced':distinct.size>1||wrongPin?'multiple-destinations':wrongDoc?'destination-document-conflict':
    roomCompetitors&&frame?'room-competitor':outsideCompetitors&&frame?'outside-unknown':pending?'pending-other':
    !connected?'destination-not-bound':!room||frame?.closest('[data-chat-room]')!==room?'different-room':
    !visible.has(frame!)?'destination-not-visible':'ready';
  const competing=changed||distinct.size>1||wrongPin||wrongDoc||pending||!!(frame&&(roomCompetitors||outsideCompetitors));
  return {frame,connected,competing,bound:cause==='ready',retry:pending||(!frame&&!dest.length),
    detail:{otherBindingVisible,otherBindingInRoom,iframeCount:all.length,visibleIframes:visible.size,destinationBindings:dest.length,otherDocumentBindings:other.length,
      duplicateDestination:dest.length>distinct.size||dest.some(([t])=>sample?.repeats?.has(t)),pendingOther:pending,unresolved,roomCompetitors,auxiliaryFrames:auxiliary,frameDecision:cause}};
}
// 편집 시작 시 고정한 방/요소는 포털이 덮여도 바뀌면 안 된다. 가림 자체는 기존 포털·자식 표본에서 별도 검증한다.
export function scopedTitleFrames(doc:Document,arm:Sample|null,id:string,hit:(f:HTMLIFrameElement)=>boolean,room:Element|null,pin?:Parameters<typeof titleFrames>[4]){
  const strict=titleFrames(doc,arm,id,hit,pin);
  if(!room)return strict;
  const shared=finalFrames(doc,arm,id,room,hit,pin?.frame);
  const f=shared.frame,connected=shared.connected&&!!f&&(!pin||f.contentWindow===pin.win&&f.getAttribute('src')===pin.src&&f.getAttribute('srcdoc')===pin.srcdoc);
  const competing=shared.competing||!f||f.closest('[data-chat-room]')!==room||!shared.detail.destinationBindings||shared.detail.unresolved>0;
  const visible=connected&&!!f&&hit(f);
  return {...strict,frame:f,connected,competing,visible,bound:connected&&visible&&!competing&&shared.bound};
}
export const openerCodes=['target','scope','missing','duplicate','name','conflict','control','occluded'] as const;
export type OpenerCode=typeof openerCodes[number];
export function safeFrameNote(value:unknown){
  if(!value||typeof value!=='object')return '';
  const v=value as Record<string,unknown>,counts=[v.frames,v.candidates,v.bindings,v.unresolved];
  if(!counts.every(n=>typeof n==='number'&&Number.isSafeInteger(n)&&n>=0&&n<=100000)||typeof v.originalConnected!=='boolean'||typeof v.occluded!=='boolean')return '';
  const code=openerCodes.find(k=>k===v.opener);
  return (code?' [title-opener-'+code+']':'')+' (iframe='+v.frames+', 대상 후보='+v.candidates+', 유효 바인딩='+v.bindings+', 미확인='+v.unresolved+', 원본 연결='+v.originalConnected+', 가림='+v.occluded+')';
}
