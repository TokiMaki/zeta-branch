import {fingerprint,normalizeId} from '../domain/message/model';
import {branchRoles,branchTags,type BranchScope,type BranchSignal,type BranchTag,type BranchRole,type InteractionShape} from '../domain/branch/diagnostics';

// 실서비스 메뉴의 마크업은 아직 확인되지 않았다. 표준 HTML 역할과 이미 실측한 행만 검사한다.
const LIVE='[data-index][data-key]', phrase='여기서부터 새로하기';
function visible(el:Element) {
  for(let node:Element|null=el;node;node=node.parentElement){
    const s=node.ownerDocument.defaultView?.getComputedStyle(node);
    if(node.matches('[hidden],[inert],[aria-hidden="true"]') || s?.display==='none' || s?.visibility==='hidden' || s?.visibility==='collapse')return false;
  }
  return true;
}
function tag(el:Element):BranchTag {return branchTags.find(t=>t===el.localName)??'other';}
function role(el:Element):BranchRole {
  const r=el.getAttribute('role');return r===null?'none':branchRoles.find(x=>x===r && x!=='none')??'other';
}
const control=(el:Element)=>el.localName==='button' || ['button','menuitem'].includes(role(el));
function exactLabel(s:string|null){return !!s && s.length<=80 && s.trim()===phrase;}
// 선택된 제어 요소의 짧은 표시 문구와만 비교. 문서 전체 textContent, DOM 경로 등은 읽거나 반환하지 않는다.
function commandLabel(el:Element){
  if(!control(el) || el.matches(':disabled,[aria-disabled="true"]') || !visible(el))return false;
  if(exactLabel(el.getAttribute('aria-label')))return true;
  const walk=el.ownerDocument.createTreeWalker(el,4);
  let value='',n=0;
  for(let node=walk.nextNode();node;node=walk.nextNode()){
    if(++n>24 || !node.parentElement || !visible(node.parentElement))return false;
    const part=node.nodeValue??'';
    if(value.length+part.length>80)return false;
    value+=part;
  }
  return exactLabel(value);
}
// 기존 captureFrame이 인정한 누락 키 예외: 같은 목록에 실제 채팅 형제와 활성 답변 구조가 모두 있어야 한다.
function contextRow(el:Element){
  if(el.matches(LIVE))return true;
  return el.matches('[data-index]:not([data-key]):not([data-message-id])') && !!el.querySelector('.swiper-wrapper > .swiper-slide-active') &&
    !!el.parentElement && Array.from(el.parentElement.children).some(s=>s.matches(LIVE) && visible(s));
}
export async function describeInteraction(path:EventTarget[],scope:BranchScope,kind:InteractionShape['kind']='click'):Promise<InteractionShape|null>{
  const elements=path.filter((e):e is Element=>!!e && (e as Node).nodeType===1).slice(0,32);
  const hit=elements[0];
  if(!hit || !hit.isConnected || !visible(hit))return null;
  const selected=kind==='contextmenu'?hit:elements.find(control)??hit;
  const command=kind==='click' && commandLabel(selected);
  // 외부 포털·상위 문서의 명령에는 행을 추정해서 연결하지 않는다.
  const row=scope!=='chat'?null:kind==='contextmenu'?elements.find(contextRow)??hit.closest(LIVE):selected.closest(LIVE);
  let evidence:InteractionShape['row']=null;
  if(row && visible(row)){
    const rawIndex=row.getAttribute('data-index')??'';
    const index=/^\d+$/.test(rawIndex)?Number(rawIndex):NaN;
    if(Number.isSafeInteger(index) && index>=0){
      const norm=normalizeId(row.getAttribute('data-key'),'chat');
      const wrappers=Array.from(row.querySelectorAll('.swiper-wrapper')).filter(visible);
      const active=Array.from(row.querySelectorAll('.swiper-slide-active')).filter(visible);
      const activeSlide=wrappers.length===1 && active.length===1 && active[0].parentElement===wrappers[0];
      evidence={index,special:norm.special,activeSlide,idHash:norm.id?await fingerprint(norm.id):null};
    }
  }
  return {kind,tag:tag(selected),role:role(selected),scope,command,row:evidence};
}

// 내용이나 원본 요소를 보관하지 않는다. 클릭의 캡처 단계에서 곧바로 내부 런타임으로 보낸다.
export class BranchSignalReader {
  private token:string|null=null;
  private lastToken:string|null=null;
  private until=0;
  private seq=0;
  private generation=0;
  private timer=0;
  constructor(private doc:Document,private scope:BranchScope,private send:(s:BranchSignal)=>void){}
  arm(token:string,ms:number){
    if(this.token!==token){this.disarm();this.token=token;if(this.lastToken!==token){this.lastToken=token;this.seq=0;}}
    this.until=Date.now()+ms;
    for(const kind of ['click','contextmenu'] as const)this.doc.addEventListener(kind,this.input,{capture:true,passive:true});
    if(this.timer)clearTimeout(this.timer);
    this.timer=window.setTimeout(()=>this.disarm(),ms);
  }
  active(token:unknown){return !!this.token && token===this.token && Date.now()<this.until;}
  disarmToken(token:unknown){if(token===this.token)this.disarm();}
  disarm(){this.generation++;this.until=0;this.token=null;if(this.timer)clearTimeout(this.timer);this.timer=0;
    for(const kind of ['click','contextmenu'] as const)this.doc.removeEventListener(kind,this.input,true);}
  private input=(e:MouseEvent)=>{
    if(!e.isTrusted || this.doc.hidden || !this.token || Date.now()>=this.until)return;
    if(e.type!=='click' && e.type!=='contextmenu')return;
    const token=this.token,until=this.until,seq=++this.seq,at=Date.now(),generation=this.generation;
    void describeInteraction(e.composedPath(),this.scope,e.type).then(shape=>{
      // 클릭 당시의 리스·문서에 속한 신호다. 전환 직전에 보낸 메시지의 최종 권한은 백그라운드가 재검증한다.
      if(shape && !this.doc.hidden && this.token===token && generation===this.generation && Date.now()<until)this.send({...shape,token,seq,at});
    }).catch(()=>{});
  };
}
