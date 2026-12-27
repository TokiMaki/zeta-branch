// 제목 변경 전용. 페이지 전체의 프레임 수는 진단일 뿐 실행 권한이 아니다.
export const CHAT_ORIGIN='https://frame.pingpong.ai';
type Sample={until:number;tokens:Set<string>;bindings:Map<string,HTMLIFrameElement>;documents?:Map<string,string>};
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
export const openerCodes=['target','scope','missing','duplicate','name','conflict','control','occluded'] as const;
export type OpenerCode=typeof openerCodes[number];
export function safeFrameNote(value:unknown){
  if(!value||typeof value!=='object')return '';
  const v=value as Record<string,unknown>,counts=[v.frames,v.candidates,v.bindings,v.unresolved];
  if(!counts.every(n=>typeof n==='number'&&Number.isSafeInteger(n)&&n>=0&&n<=100000)||typeof v.originalConnected!=='boolean'||typeof v.occluded!=='boolean')return '';
  const code=openerCodes.find(k=>k===v.opener);
  return (code?' [title-opener-'+code+']':'')+' (iframe='+v.frames+', 대상 후보='+v.candidates+', 유효 바인딩='+v.bindings+', 미확인='+v.unresolved+', 원본 연결='+v.originalConnected+', 가림='+v.occluded+')';
}
