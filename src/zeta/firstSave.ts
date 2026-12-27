// 실제 미리보기→최초 저장 흐름. 추정한 제목/버튼 순서가 아니라 같은 실행의 새 팝업만 처리한다.
import {exposedControl,visibleControl} from './chatMenuOpener';
import {observedTitleAddon} from './titleObservedAddon';
const confirmHeading='현재 대화를 저장하고 이어할까요?',titleHeading='어떤 제목으로 저장할까요?',guide='한 번 저장한 대화는 이어하면 자동으로 저장돼요';
const norm=(s:string|null)=>s?.replace(/\s+/g,' ').trim()??'';
const overlays='dialog[open],[role="dialog"],[role="alertdialog"],[role="alert"],[aria-modal="true"],[role="menu"]';
const controls='button,input,select,textarea,form,a[href],[contenteditable],[role="button"],[role="menuitem"],[role="textbox"],[tabindex]';
const heading=(doc:Document)=>[...doc.querySelectorAll('h5')].filter(e=>visibleControl(e));
export function siteTitle(local:string){if(/[\u0000-\u001f\u007f]/.test(local))return '';let out='';for(const c of local.trim()){if(out.length+c.length>30)break;out+=c;}return out.trimEnd();}
export function observedFinal(doc:Document){
  const bs=[...doc.querySelectorAll('button')].filter(b=>visibleControl(b)&&norm(b.textContent)==='대화 이어하기');
  const b=bs[0],room=b?.closest('[data-chat-room]'),wrap=b?.parentElement;
  if(bs.length!==1||!room?.closest('main')||!wrap||b.hasAttribute('type')||b.form||b.closest('form')||!exposedControl(b)||
    !(b.children.length===1&&b.firstElementChild?.localName==='div'||wrap.localName==='div'&&wrap.children.length===1)||
    heading(doc).some(h=>[confirmHeading,titleHeading].includes(norm(h.textContent))))return null;
  return b;
}
function plainButton(b:Element,w:string){return b instanceof HTMLButtonElement&&b.getAttribute('type')==='button'&&norm(b.textContent)===w&&
  !b.form&&!b.closest('form,[inert],[aria-busy="true"],[aria-disabled="true"],[data-index],a[href]')&&!b.disabled&&
  !b.matches('[form],[formaction],[role],[aria-labelledby],[aria-haspopup],[aria-controls]')&&[b.title,b.getAttribute('aria-label')].every(a=>!a||a===w)&&!b.querySelector(controls)&&exposedControl(b);}
type Dialog={box:Element;action:HTMLButtonElement;input?:HTMLInputElement};
function inspect(doc:Document):Dialog|'absent'|'blocked'{
  const heads=heading(doc).filter(h=>[confirmHeading,titleHeading].includes(norm(h.textContent)));
  const notices=[...doc.querySelectorAll(overlays)].filter(visibleControl);
  if(!heads.length)return notices.length?'blocked':'absent';
  if(heads.length!==1)return 'blocked';
  const h=heads[0],title=norm(h.textContent)===titleHeading;
  for(let box=h.parentElement;box&&box.localName==='div';box=box.parentElement){
    if(box.querySelector('iframe,main,form,[data-index],h5 ~ h5')||box.querySelectorAll('*').length>128)return 'blocked';
    const btns=[...box.querySelectorAll('button')],action=btns.find(e=>plainButton(e,title?'완료':'저장')),other=btns.find(e=>plainButton(e,title?'취소':'저장 안함'));if(!action||!other)continue;
    if(notices.some(n=>n!==box&&!n.contains(box))||box.closest('[data-index],form,[contenteditable="true"]'))return 'blocked';
    const words=title?[titleHeading,guide,'취소','완료']:[confirmHeading,'저장 안함','저장'];
    const leaves=[...box.querySelectorAll('*'),box].flatMap(e=>[...e.childNodes].filter(t=>t.nodeType===3).map(t=>norm(t.textContent)).filter(Boolean));
    if(leaves.length!==words.length||words.some(s=>!leaves.includes(s)))return 'blocked';
    const ct=[...box.querySelectorAll(controls)];if(!title)return ct.length===2?{box,action}:'blocked';
    const input=box.querySelector('input'),addon=btns.find(e=>e!==action&&e!==other);
    if(ct.length!==4||!input||!addon||input.disabled||input.readOnly||!exposedControl(input)||!observedTitleAddon(box,input,addon)||
      ![...box.querySelectorAll('p')].some(p=>norm(p.textContent)===guide&&visibleControl(p)))return 'blocked';
    return {box,action,input};
  }return 'blocked';
}
export class FirstSave{
  private phase:'ready'|'save'|'filled'|'submitted'|'blocked'='ready';
  private filled:Dialog|null=null;private prior:Element|null=null;private initial:Set<Element>;
  constructor(private doc:Document,private title:string){this.initial=new Set(doc.querySelectorAll('h5'));}
  willSubmit(){return this.phase==='filled';}
  probe(){const s=inspect(this.doc);return s==='absent'&&heading(this.doc).some(h=>!this.initial.has(h))?'blocked':typeof s==='string'?s:'present';}
  step(valid:()=>boolean){
    if(!valid()||this.phase==='blocked')return 'blocked';
    const item=inspect(this.doc);if(item==='absent')return 'absent';
    const block=()=>{this.phase='blocked';return 'blocked' as const;};
    if(item==='blocked'||heading(this.doc).some(h=>!this.initial.has(h)&&!item.box.contains(h))||[...item.box.querySelectorAll('h5')].some(h=>this.initial.has(h)))return block();
    if(!item.input){if(this.phase==='save'&&this.prior===item.box)return 'waiting';
      if(this.phase!=='ready'||!valid())return block();this.phase='save';this.prior=item.box;item.action.click();return 'saved';}
    if(this.phase==='submitted')return this.filled?.input===item.input?'waiting':block();
    if(this.phase==='save'){
      if(!this.title||this.title!==siteTitle(this.title)||!item.input.value.trim())return block();
      const setter=Object.getOwnPropertyDescriptor(HTMLInputElement.prototype,'value')?.set;if(!setter||!valid())return block();
      this.filled=item;this.phase='filled';setter.call(item.input,this.title);item.input.dispatchEvent(new Event('input',{bubbles:true}));return 'filled';}
    if(this.phase!=='filled'||this.filled?.box!==item.box||this.filled.input!==item.input||this.filled.action!==item.action||item.input.value!==this.title||!valid())return block();
    this.phase='submitted';item.action.click();return 'submitted';
  }
}
