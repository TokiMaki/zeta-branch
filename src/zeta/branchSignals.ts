import {fingerprint,normalizeId} from '../domain/message/model';
import {branchRoles,branchTags,type BranchScope,type BranchSignal,type BranchTag,type BranchRole,type InteractionShape,type InputFailure} from '../domain/branch/diagnostics';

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
function surface(path:EventTarget[],scope:BranchScope,kind:InteractionShape['kind']){
  const elements=path.filter((e):e is Element=>!!e && (e as Node).nodeType===1).slice(0,32);
  const hit=elements[0];
  if(!hit || !hit.isConnected || !visible(hit))return null;
  const selected=kind==='contextmenu'?hit:elements.find(control)??hit;
  const command=kind==='click' && commandLabel(selected);
  // 외부 포털·상위 문서의 명령에는 행을 추정해서 연결하지 않는다.
  const row=scope!=='chat'?null:kind==='contextmenu'?elements.find(contextRow)??hit.closest(LIVE):selected.closest(LIVE);
  const slide=hit.closest('.swiper-wrapper > *');
  return {hit,selected,row:kind==='contextmenu'&&slide&&!slide.classList.contains('swiper-slide-active')?null:row,command};
}
export async function describeInteraction(path:EventTarget[],scope:BranchScope,kind:InteractionShape['kind']='click'):Promise<InteractionShape|null>{
  const info=surface(path,scope,kind);if(!info)return null;const {selected,row,command}=info;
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

export type InputProof={row:NonNullable<InteractionShape['row']>;contextHash:string;textHash:string;session:string;still?:(command?:Element)=>boolean};
export type InputPair={right:BranchSignal;command:BranchSignal;contextHash:string;textHash:string;session:string};
// 새로하기가 실행되기 전의 동기 경로다. 페이지에 넘기거나 저장하지 않으며, 행 하나만 리스 동안 참조한다.
type FastInput={read:(el:Element)=>InputProof|null;pair:(p:InputPair)=>void;failure?:(token:string,seq:number,reason:InputFailure)=>void};
export class BranchSignalReader {
  private token:string|null=null;
  private lastToken:string|null=null;
  private until=0;
  private seq=0;
  private generation=0;
  private timer=0;
  private pending:{el:Element;right:BranchSignal;proof:InputProof}|null=null;
  private fallbackRight:{token:string;seq:number}|null=null;
  private described:Promise<void>=Promise.resolve();
  constructor(private doc:Document,private scope:BranchScope,private send:(s:BranchSignal)=>void,private fast?:FastInput){}
  arm(token:string,ms:number){
    if(this.token!==token){this.disarm();this.token=token;if(this.lastToken!==token){this.lastToken=token;this.seq=0;}}
    this.until=Date.now()+ms;
    for(const kind of ['click','contextmenu'] as const)this.doc.addEventListener(kind,this.input,{capture:true,passive:true});
    this.doc.addEventListener('keydown',this.cancel,{capture:true,passive:true});
    if(this.timer)clearTimeout(this.timer);
    this.timer=window.setTimeout(()=>this.disarm(),ms);
  }
  active(token:unknown){return !!this.token && token===this.token && Date.now()<this.until;}
  disarmToken(token:unknown){if(token===this.token)this.disarm();}
  disarm(){this.pending=null;this.fallbackRight=null;this.described=Promise.resolve();this.generation++;this.until=0;this.token=null;if(this.timer)clearTimeout(this.timer);this.timer=0;
    for(const kind of ['click','contextmenu'] as const)this.doc.removeEventListener(kind,this.input,true);
    this.doc.removeEventListener('keydown',this.cancel,true);}
  private cancel=(e:KeyboardEvent)=>{if(e.isTrusted&&e.key==='Escape'&&(this.pending||this.fallbackRight)&&this.token){this.pending=null;this.fallbackRight=null;this.fast?.failure?.(this.token,++this.seq,'메뉴 닫기 입력');}};
  private unchanged(p:NonNullable<BranchSignalReader['pending']>,command:Element){
    if(!p.el.isConnected||!visible(p.el))return false;
    if(p.proof.still)return p.proof.still(command);
    const current=this.fast?.read(p.el),old=p.proof;
    return !!current&&current.contextHash===old.contextHash&&current.session===old.session&&current.textHash===old.textHash&&
      current.row.index===old.row.index&&current.row.idHash===old.row.idHash&&current.row.activeSlide===old.row.activeSlide;
  }
  // 이미 얻은 입력만 보존한다. 메뉴가 없거나 대상 행이 달라지면 연장하지 않는다.
  menuHold(token:unknown){
    if(!this.active(token)||this.doc.hidden||!this.pending)return null;
    const p=this.pending,controls=Array.from(this.doc.querySelectorAll('button,[role="button"],[role="menuitem"]')).filter(commandLabel);
    if(controls.length!==1||!this.unchanged(p,controls[0]!))return null;
    return {at:p.right.at,seq:p.right.seq,index:p.proof.row.index};
  }
  private input=(e:MouseEvent)=>{
    if(!e.isTrusted || this.doc.hidden || !this.token || Date.now()>=this.until)return;
    if(e.type!=='click' && e.type!=='contextmenu')return;
    const token=this.token,until=this.until,seq=++this.seq,at=Date.now(),generation=this.generation;
    const path=e.composedPath(),prior=this.pending,fallback=this.fallbackRight;this.pending=null;this.fallbackRight=null;
    if(this.fast&&this.scope==='chat'){
      const info=surface(path,this.scope,e.type);
      if(info){
        const {row,selected,command}=info;
        const signal=(value:InteractionShape['row']):BranchSignal=>({kind:e.type==='click'?'click':'contextmenu',scope:'chat',token,seq,at,command,tag:tag(selected),role:role(selected),row:value});
        if(e.type==='contextmenu'&&row&&visible(row)){
          const proof=this.fast.read(row);
          if(proof){const right=signal(proof.row);this.pending={el:row,right,proof};this.send(right);return;}
          this.fallbackRight={token,seq}; // 수집 미준비 때만 기존 독립 재조회 경로를 유지한다.
        }
        if(command&&!(fallback?.token===token&&fallback.seq+1===seq&&!prior)){
          if(!prior||prior.right.seq+1!==seq||prior.right.token!==token||(row&&row!==prior.el)){
            this.fast.failure?.(token,seq,'우클릭 연결 실패');return;
          }
          if(!this.unchanged(prior,selected)){this.fast.failure?.(token,seq,'출발 표본 무효화');return;}
          const p=prior.proof;
          this.fast.pair({right:prior.right,command:signal(row&&p.row.idHash?p.row:null),contextHash:p.contextHash,textHash:p.textHash,session:p.session});return;
        }
        if(prior&&e.type==='click')this.fast.failure?.(token,seq,'버튼 인식 실패 또는 다른 클릭');
      }else if(prior&&e.type==='click')this.fast.failure?.(token,seq,'버튼 인식 실패 또는 다른 클릭');
    }
    // 우클릭의 ID 지문 계산이 메뉴 클릭보다 늦게 끝나도 같은 리스의 실제 입력 순서는 유지한다.
    // 이미 폐기된 세대·문서의 신호를 되살리지 않으며, 입력 자체를 생성하지 않는다.
    const result=describeInteraction(path,this.scope,e.type);
    const deliver=(shape:InteractionShape|null)=>{
      // 클릭 당시의 리스·문서에 속한 신호다. 전환 직전에 보낸 메시지의 최종 권한은 백그라운드가 재검증한다.
      if(shape && !this.doc.hidden && this.token===token && generation===this.generation && Date.now()<until)this.send({...shape,token,seq,at});
    };
    if(this.fast&&this.scope==='chat'){const safe=result.catch(()=>null);this.described=this.described.then(()=>safe.then(deliver)).catch(()=>{});}
    else void result.then(deliver).catch(()=>{});
  };
}
