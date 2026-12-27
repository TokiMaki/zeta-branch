// 사용자가 직접 수행한 전환을 설명할 뿐, 저장 완료 증명이나 실행 권한으로 사용하지 않는다.
import {visibleControl} from './chatMenuOpener';
const modal='dialog[open],[role="dialog"],[role="alertdialog"],[aria-modal="true"]';
const controls='button,[role="button"],[role="menuitem"]';
const groups={save:['저장','저장하기','대화 저장','저장 후 이어하기'],skip:['저장 안 함','저장하지 않기','저장하지 않고 이어하기','저장 안하고 이어하기'],cancel:['취소','닫기'],overwrite:['덮어쓰기','덮어쓰기 확인'],remove:['삭제','대화 삭제'],confirm:['확인']};
const key=(b:Element)=>{const n=(b.getAttribute('aria-label')||b.textContent||'').trim();for(const [k,ss] of Object.entries(groups))if(ss.includes(n))return k;return 'other';};
const cap=(n:number)=>Math.min(n,3);
export function protectionShape(doc:Document){
 const modals=[...doc.querySelectorAll(modal)].filter(visibleControl),hits=[...doc.querySelectorAll(controls)].filter(b=>!b.closest('[data-index]')&&key(b)==='save'&&visibleControl(b));
 let box:Element|null=modals.length===1?modals[0]:null;
 if(!box&&!modals.length&&hits.length===1){
   let p=hits[0].parentElement;for(let i=0;p&&p!==doc.body&&i<6;i++,p=p.parentElement){
    if(p.matches('main,[role="main"]')||p.querySelector('iframe,[data-index]')||p.querySelectorAll('*').length>180)break;
    if([...p.querySelectorAll(controls)].some(e=>['skip','cancel'].includes(key(e))&&visibleControl(e))){box=p;break;}
   }
 }
 const actions=box?[...box.querySelectorAll(controls)].filter(visibleControl):[],num=(k:string)=>cap(actions.filter(e=>key(e)===k).length);
 const save=num('save'),skip=num('skip'),cancel=num('cancel'),overwrite=num('overwrite');
 return {surface:modals.length>1?'multiple':box?.matches(modal)?'dialog':box?'container':'none',buttons:cap(actions.length),save,skip,cancel,overwrite,remove:num('remove'),confirm:num('confirm'),other:num('other'),
  fields:box?cap([...box.querySelectorAll('input:not([type="hidden"]),textarea,[contenteditable="true"]')].filter(visibleControl).length):0,
  native:actions.length>0&&actions.every(e=>e.localName==='button'),disabled:actions.some(e=>e.matches(':disabled,[aria-disabled="true"]')),
  form:!!box&&(!!box.closest('form')||!!box.querySelector('form')),candidate:!!box&&save===1&&(skip===1||cancel===1)&&!overwrite&&!num('remove')};
}
type Shape=ReturnType<typeof protectionShape>;
export class ProtectionTrace{
 private before:Shape|null=null;private after:Shape|null=null;private sawOther=false;private arrived=false;private closed=false;
 private run='';private at=0;private obs:MutationObserver|null=null;private throttle:ReturnType<typeof setTimeout>|undefined;private expiry:ReturnType<typeof setTimeout>|undefined;
 constructor(private doc:Document,private now=Date.now){}
 private manualSample=()=>this.sample();
 private stop(){this.doc.removeEventListener('click',this.manualSample,true);this.obs?.disconnect();this.obs=null;clearTimeout(this.throttle);clearTimeout(this.expiry);this.throttle=undefined;}
 arm(run:string){if(this.run===run)return;this.stop();this.run=run;this.before=null;this.after=null;this.arrived=this.closed=this.sawOther=false;this.at=0;}
 capture(e:Event,run:string,verified:boolean){
  if(!verified||e.type!=='click'||!e.isTrusted||this.doc.hidden||!run||run!==this.run||this.before||!(e.target instanceof Element))return;
  if(e instanceof MouseEvent&&(e.button!==0||e.metaKey||e.ctrlKey||e.shiftKey||e.altKey))return;
  const b=e.target.closest('button');if(!b||!visibleControl(b)||b.disabled||b.form||b.closest(modal+',form,[data-testid="saved-room-list-scroll"]')||b.textContent?.trim()!=='대화 이어하기')return;
  this.before=protectionShape(this.doc);this.at=this.now();
  const sample=()=>{this.throttle=undefined;this.sample();};this.obs=new MutationObserver(()=>{if(!this.throttle){this.sample();this.throttle=setTimeout(sample,35);}});
  this.obs.observe(this.doc.documentElement,{subtree:true,childList:true,characterData:true,attributes:true,attributeFilter:['class','style','hidden','open','aria-hidden','aria-modal','role','disabled']});
  this.doc.addEventListener('click',this.manualSample,{capture:true,passive:true});this.throttle=setTimeout(sample,0);this.expiry=setTimeout(()=>this.stop(),30000);return true;
 }
 sample(){if(!this.before||this.doc.hidden||this.now()-this.at>60000)return;const s=protectionShape(this.doc);
  if(s.candidate){this.after=s;this.sawOther=true;}else if(s.surface!=='none'){this.sawOther=true;if(!this.after?.candidate)this.after=s;}
  else if(this.after)this.closed=true;
 }
 landed(run:string){if(this.run===run&&this.before&&this.now()-this.at<=60000){this.sample();this.arrived=true;this.stop();}}
 read(){if(!this.before)return null;
  return {before:this.before,after:this.after,outcome:this.after?.candidate?'save-prompt-candidate':this.sawOther?'other-prompt':this.arrived?'arrival-without-observed-prompt':'transition-unconfirmed',promptClosedObserved:this.closed,destinationVerified:this.arrived,preservation:'unverified'};}
}
