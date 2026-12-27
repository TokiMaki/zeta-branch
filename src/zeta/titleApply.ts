// 확인한 원본 행의 ⋮는 사용자가 연다. 실제 제목/입력값은 진단에 내보내지 않는다.
import {inspectTitleSurface} from './titleProbe';
import {visibleControl,exposedControl} from './chatMenuOpener';
import {unrelated,type OpenerCode} from './titleFrames';
const interact='button,[role="button"],[role="menuitem"],a[href],select,textarea,input,[contenteditable="true"],[tabindex="0"]';
const invalid=(e:Element)=>!!e.closest('[aria-busy="true"],:disabled,[aria-disabled="true"],form,[inert]')||e.hasAttribute('form')||e.hasAttribute('formaction');
function surface(doc:Document,dialog:boolean){
  let container:Element|undefined;
  const d=inspectTitleSurface(doc,box=>{container=box});
  if(!container||d.reason!=='structure-observed'||d.surface!=='container'||!d.unique||!d.native||d.form||d.disabled||d.surfaces!==1||
    d.screen!==(dialog?'title-dialog':'actions-menu')||container.closest('[data-index]')||container.querySelector('iframe,[data-index],form'))return null;
  if([...doc.querySelectorAll('[role="alert"],[role="alertdialog"]')].some(visibleControl))return null;
  const all=[...container.querySelectorAll(interact)].filter(visibleControl);
  const btn=(word:string)=>all.filter((e):e is HTMLButtonElement=>e instanceof HTMLButtonElement&&e.textContent?.trim()===word&&(!e.hasAttribute('aria-label')||e.getAttribute('aria-label')===word)&&!e.hasAttribute('aria-labelledby')&&!e.hasAttribute('role')&&!e.form&&!invalid(e));
  if(all.some(invalid)||all.length!==(dialog?3:2)||all.some(e=>e.querySelector(interact)))return null;
  if(!dialog){const edit=btn('제목 수정');return d.edit===1&&d.remove===1&&!d.fields&&edit.length===1&&btn('대화 삭제').length===1?{box:container,action:edit[0],field:null}:null;}
  const save=btn('완료'),inputs=all.filter((e):e is HTMLInputElement=>e instanceof HTMLInputElement&&e.type==='text'&&!e.readOnly&&!e.form&&!e.hasAttribute('list'));
  return d.promptSeen&&d.fields===1&&d.fieldType==='text-input'&&!d.edit&&!d.remove&&save.length===1&&btn('취소').length===1&&inputs.length===1?{box:container,action:save[0],field:inputs[0]}:null;
}
const specific=['저장 대화 옵션','저장된 대화 옵션','대화 옵션','저장 대화 더보기'];
const names=[...specific,'더보기','더 보기','옵션','⋮','…'];
// aria-labelledby는 같은 버튼 안의 고유 단일 이름 요소만 해석한다. 이름이나 HTML은 진단으로 반환하지 않는다.
function explicitName(b:HTMLButtonElement){
  const ref=b.getAttribute('aria-labelledby');if(ref===null)return (b.getAttribute('aria-label')||b.title||b.textContent||'').trim();
  if(!ref||/\s/.test(ref))return '';
  const hits=[...b.ownerDocument.querySelectorAll('[id]')].filter(v=>v.id===ref);
  return hits.length===1&&b.contains(hits[0])&&hits[0]!==b&&!hits[0].matches(interact)?hits[0].textContent?.trim()??'':'';
}
function scopedMenu(doc:Document,frame:HTMLIFrameElement|null,reason:(r:OpenerCode)=>void){
  const fail=(code:OpenerCode)=>{reason(code);return null;};
  if(!frame||!doc.contains(frame))return fail('target');
  if([...doc.querySelectorAll('[data-testid="saved-room-list-scroll"],[role="menu"],dialog[open],[role="alert"],[role="alertdialog"],[role="dialog"],[aria-modal="true"]')].some(visibleControl))return fail('scope');
  for(let el=frame.parentElement,depth=0;el&&el!==doc.body&&depth<7;el=el.parentElement,depth++){
    if(el.matches('header,nav,main,[role="main"]')||[...el.querySelectorAll('iframe')].some(f=>f!==frame&&!unrelated(f))||el.querySelectorAll('*').length>256)return fail('scope');
    const buttons=[...el.querySelectorAll('button')].filter(visibleControl);
    const menu=buttons.filter(b=>b.getAttribute('aria-haspopup')==='menu'||names.includes(explicitName(b))||names.includes((b.textContent??'').trim()));
    if(menu.length>1)return fail('duplicate');
    const controls=buttons.filter(b=>b.textContent?.trim()==='대화 이어하기');if(controls.length>1)return fail('duplicate');
    if(menu.length===1&&controls.length===1){const b=menu[0];
      if(b===controls[0]||invalid(b)||b.closest('header,nav,form,a,[data-index]')||b.querySelector(interact))return fail('control');
      return b;}
  }return fail('missing');
}
export function previewMenu(doc:Document,frame:HTMLIFrameElement|null){return scopedMenu(doc,frame,()=>{});}
export function safeAutoMenu(doc:Document,frame:HTMLIFrameElement|null,reason:(r:OpenerCode)=>void=()=>{}){
  const fail=(code:OpenerCode)=>{reason(code);return null;},b=scopedMenu(doc,frame,reason);if(!b)return null;
  const label=explicitName(b),word=b.textContent?.trim()??'';
  if(!specific.includes(label))return fail('name');
  if([b.title,b.getAttribute('aria-label')].some(v=>v?.trim()&&v.trim()!==label)||
    (!!word&&!['⋮','…','더보기','더 보기',label].includes(word)))return fail('conflict');
  if(b.hasAttribute('aria-pressed')||b.closest('a,form,[role="menu"],[aria-modal="true"],[data-index],[contenteditable="true"]')||
    b.matches('[role]:not([role="button"])')||b.parentElement?.closest(interact)||b.querySelector(interact)||b.getAttribute('aria-expanded')==='true'||
    b.hasAttribute('aria-haspopup')&&b.getAttribute('aria-haspopup')!=='menu')return fail('control');
  return b;
}
export function manualPreviewControl(doc:Document,frame:HTMLIFrameElement|null,target:Element){
  // 고유한 두 버튼 미리보기에서 사람이 직접 고른 보조 버튼만 수용한다. 다음 표면도 검증한다.
  const b=target.closest('button');if(!(b instanceof HTMLButtonElement)||!frame||invalid(b)||b.form||b.querySelector(interact)||
    b.closest('header,nav,form,[data-index],a,dialog,[role="dialog"]')||b.hasAttribute('aria-labelledby')||b.hasAttribute('aria-pressed')||
    [b.textContent,b.title,b.getAttribute('aria-label')].some(s=>s&&!['⋮','…','더보기','더 보기','옵션','대화 옵션','저장 대화 옵션'].includes(s.trim())))return null;
  for(let el=frame.parentElement,d=0;el&&el!==doc.body&&d<6;el=el.parentElement,d++){
    if(el.matches('main,[role="main"]')||[...el.querySelectorAll('iframe')].some(f=>f!==frame&&!unrelated(f))||el.querySelectorAll('*').length>128)break;
    if(!el.contains(b))continue;
    const bs=[...el.querySelectorAll(interact)].filter(visibleControl);
    return bs.length===2&&bs.includes(b)&&bs.some(x=>x!==b&&x instanceof HTMLButtonElement&&x.textContent?.trim()==='대화 이어하기')?b:null;
  }return null;
}
export class TitleApply {
  private state:'opener'|'menu'|'dialog'|'populated'|'submitted'|'stopped'='opener';
  reason='';
  private waitUntil=0;private spentOpen=false;
  private cover(){return this.state==='menu'?surface(this.doc,false):['dialog','populated'].includes(this.state)?surface(this.doc,true):null;}
  overlay(){return !!this.cover();}
  coverMask(){const box=this.cover()?.box;if(!box)return null;
    const modal=box.closest('dialog[open],[role="dialog"],[aria-modal="true"]');return (el:Element|null)=>!!el&&(box.contains(el)||el===modal);}
  private field:HTMLInputElement|null=null;private box:Element|null=null;private button:HTMLButtonElement|null=null;
  constructor(private doc:Document,private old:string,private next:string,private opener:()=>Element|null,private live:()=>boolean,private auto?:()=>Element|null,private fallback?:(target:Element)=>Element|null,private issue:()=>string=()=>'guard-lost'){}
  manual(e:Event){
    if(this.state!=='opener'||!this.live()||!e.isTrusted||!(e.target instanceof Element)||!['pointerdown','touchstart','click','keydown'].includes(e.type))return false;
    if(e instanceof KeyboardEvent&&!['Enter',' '].includes(e.key)||e instanceof MouseEvent&&(e.button!==0||e.altKey||e.ctrlKey||e.metaKey||e.shiftKey))return false;
    const b=this.opener()??this.fallback?.(e.target);if(!(b instanceof HTMLButtonElement)||!b.contains(e.target)||!visibleControl(b)||!exposedControl(b)||invalid(b))return false;
    if(e.type==='click'){this.state='menu';this.waitUntil=Date.now()+2200;}return true;
  }
  step(){
    const stop=(code:string)=>{this.reason=code;this.state='stopped';return 'stopped' as const};
    if(this.state==='submitted'||this.state==='stopped')return this.state;
    if(!this.live())return stop(this.issue());
    if(!this.old||!this.next||this.next.length>120||this.old.length>120||/[\r\n]/.test(this.next))return stop('titles-invalid');
    if(this.old===this.next)return stop('titles-equal');
    if(this.state==='opener'){
      const b=this.auto?.();if(!(b instanceof HTMLButtonElement)||this.spentOpen||b!==this.auto?.()||invalid(b)||!visibleControl(b)||!exposedControl(b))return 'manual-opener' as const;
      this.spentOpen=true;this.state='menu';this.waitUntil=Date.now()+2200;b.click();return 'opening-menu' as const;
    }
    if(this.state==='menu'&&this.waitUntil&&Date.now()>this.waitUntil+2000)return stop('actions-menu-unsafe');
    const item=surface(this.doc,this.state!=='menu');
    if(!item&&this.auto&&this.state==='menu'&&Date.now()<this.waitUntil&&inspectTitleSurface(this.doc).reason==='no-visible-markers'&&!this.doc.querySelector('dialog[open],[role="alert"],[role="alertdialog"],[role="dialog"],[aria-modal="true"],[role="menu"]'))return 'opening-menu' as const;
    if(!this.live())return stop(this.issue());
    if(!item||!exposedControl(item.action))return stop(this.state==='menu'?'actions-menu-unsafe':this.state==='dialog'?'edit-dialog-unsafe':'submit-control-unsafe');
    if(this.state==='menu'){this.state='dialog';item.action.click();return 'dialog' as const;}
    const input=item.field;if(!input||!exposedControl(input)||input.maxLength>=0&&this.next.length>input.maxLength)return stop('field-unsafe');
    if(this.state==='dialog'){
      if(input.value!==this.old)return stop('old-title-mismatch');const set=Object.getOwnPropertyDescriptor(HTMLInputElement.prototype,'value')?.set;
      if(!this.live())return stop(this.issue());if(!set)return stop('input-unavailable');this.state='populated';this.field=input;this.box=item.box;this.button=item.action;
      set.call(input,this.next);input.dispatchEvent(new Event('input',{bubbles:true}));return 'populated' as const;
    }
    if(!this.live())return stop(this.issue());
    if(this.field!==input||this.box!==item.box||this.button!==item.action||input.value!==this.next)return stop('submit-revalidation');
    this.state='submitted';item.action.click();return 'submitted' as const;
  }
}
