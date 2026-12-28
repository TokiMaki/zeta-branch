// 읽기 전용: 실제 사용자 클릭만 기록한다. 버튼 클릭이나 이벤트 생성은 하지 않는다.
export type PopupStep='shown'|'confirm'|'cancel'|'closed'|'conflict'|'competing'|'reused';
type RecordStep={step:PopupStep;at:number};
const title='여기서부터 새로 할까요?',description="기존 대화는 '이어하기'에서 언제든 다시 할 수 있어요";
const norm=(e:Element)=>e.textContent?.replace(/\s+/g,' ').trim();
function visible(e:Element){
  for(let n:Element|null=e;n;n=n.parentElement){const s=n.ownerDocument.defaultView?.getComputedStyle(n);
    if(n.matches('[hidden],[inert],[aria-hidden="true"]')||s?.display==='none'||s?.visibility==='hidden'||s?.visibility==='collapse')return false;}
  return e.isConnected;
}
function inspect(doc:Document){
  const headings=Array.from(doc.querySelectorAll('h5')).filter(e=>norm(e)===title&&visible(e));
  if(!headings.length)return null;
  const h=headings[0]!,box=h.parentElement,outer=box?.parentElement;
  if(headings.length!==1||box?.localName!=='div'||outer?.localName!=='div'||box.closest('form,[data-index]')||box.children.length!==3)return false;
  const [h5,p,actions]=Array.from(box.children);
  if(h5!==h||p?.localName!=='p'||!visible(p)||norm(p)!==description||actions?.localName!=='div'||actions.children.length!==2||
    box.querySelectorAll('button,input,a,select,textarea,[role="button"],[contenteditable="true"]').length!==2)return false;
  const [cancel,confirm]=Array.from(actions.children);
  if(!cancel||!confirm||![cancel,confirm].every(b=>b.matches('button[type="button"]:not(:disabled):not([form]):not([aria-disabled="true"])')&&visible(b))||
    norm(cancel)!=='취소'||norm(confirm)!=='새로하기')return false;
  return {h,box,outer,cancel,confirm};
}
// 형태가 불명확한 같은 확인창도 활성 대화 위치를 부여하지 않는다.
export const hasRestartSurface=(doc:Document)=>inspect(doc)!==null;
// 리스가 열릴 때 이미 있던 창은 새 시도에 재사용하지 않는다. 사용자의 즉시 입력이
// background의 의도 통지보다 앞서더라도 같은 문서의 짧은 이력만 재생한다.
export class RestartPopupReader {
 private token='';private nextArm:{token:string;until:number}|null=null;private run='';private timer=0;private observer?:MutationObserver;private blocked=false;
 // 확정 뒤 원래 Popup의 닫기 DOM은 더 이상 입력 권한을 부여하지 않는다.
 private confirmed:Element|null=null;
 private node:ReturnType<typeof inspect>=null;private history:RecordStep[]=[];private since=0;
 constructor(private doc:Document,private emit:(run:string,s:RecordStep)=>void){}
 private record(step:PopupStep){const ev={step,at:Date.now()};
   this.history.push(ev);if(this.history.length>6)this.history.shift();
   if(this.run&&ev.at>=this.since)this.emit(this.run,ev);}
 private scan=()=>{
    if(this.confirmed){
      const heads=Array.from(this.doc.querySelectorAll('h5')).filter(h=>norm(h)===title&&visible(h));
      if((heads.length>1||heads.some(h=>!this.confirmed!.contains(h)))&&this.history.at(-1)?.step!=='competing')this.record('competing');
      return;
    }
    const found=inspect(this.doc);
   if(this.blocked){if(found===null)this.blocked=false;this.node=found;return;}
   if(found===false){if(this.node!==false)this.record('conflict');}
   else if(this.node&&(!found||found.box!==this.node.box)){if(this.history.at(-1)?.step==='shown')this.record(found?'competing':'closed');}
   else if(found&&!this.node)this.record('shown');
   this.node=found;
 };
 private click=(e:MouseEvent)=>{if(!e.isTrusted||e.type!=='click'||this.doc.hidden||e.button!==0)return;
   this.scan();if(!this.node||this.blocked||this.history.at(-1)?.step!=='shown')return;
   const path=e.composedPath();if(path.includes(this.node.confirm)){this.confirmed=this.node.outer;this.record('confirm');}else if(path.includes(this.node.cancel))this.record('cancel');};
 arm(token:string,ms:number){
   if(this.run){this.nextArm={token,until:Date.now()+ms};return;}
   if(token!==this.token){this.clear();this.token=token;this.node=inspect(this.doc);this.blocked=this.node!==null;
     this.doc.addEventListener('click',this.click,{capture:true,passive:true});
     this.observer=new MutationObserver(ms=>{if(this.node!==null||ms.some(m=>m.type==='attributes'?(m.target as Element).matches?.('h5,div:has(h5)'):
       [...m.addedNodes,...m.removedNodes].some(n=>n.nodeType===1&&((n as Element).matches('h5')||!!(n as Element).querySelector('h5')))||!!m.target.parentElement?.closest('h5')||(m.target as Element).matches?.('h5')))this.scan();});
     this.observer.observe(this.doc,{subtree:true,childList:true,characterData:true,attributes:true,attributeFilter:['style','class','hidden','aria-hidden','disabled']});}
   clearTimeout(this.timer);this.timer=window.setTimeout(()=>this.clear(),ms+100);
 }
 bind(token:string,run:string,since:number){
   if(this.run===run)return token===this.token&&since===this.since;
   if(token!==this.token||!this.observer)return false;
   clearTimeout(this.timer);this.run='';this.scan();this.run=run;this.since=since;
   if(this.node!==null&&(this.blocked||!this.history.some(e=>e.step==='shown'&&e.at>=since)))this.emit(run,{step:'reused',at:Date.now()});
   else for(const ev of this.history)if(ev.at>=since)this.emit(run,ev);
   return true;
 }
 end(run:string){if(this.run!==run)return;const next=this.nextArm;this.clear();if(next&&next.until>Date.now())this.arm(next.token,next.until-Date.now());}
 release(token:string){if(this.nextArm?.token===token)this.nextArm=null;if(!this.run&&this.token===token)this.clear();}
 clear(){this.confirmed=null;this.nextArm=null;clearTimeout(this.timer);this.observer?.disconnect();this.observer=undefined;this.doc.removeEventListener('click',this.click,true);this.history=[];this.node=null;this.blocked=false;this.run='';this.token='';}
}
