// 확인한 원본 행의 ⋮는 사용자가 연다. 실제 제목/입력값은 진단에 내보내지 않는다.
import {inspectTitleSurface} from './titleProbe';
import {eventTrace,titleScreen,type TitleInputTrace} from './titleInput';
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
export function manualPreviewControl(doc:Document,frame:HTMLIFrameElement|null,target:Element,scope?:(root:Element)=>void,reject?:(why:TitleInputTrace['reason'])=>void){
  const no=(why:TitleInputTrace['reason'])=>{reject?.(why);return null;};
  // 자동 실행에는 사용하지 않는다. 같은 미리보기의 두 동작 중 사용자가 직접 고른 보조 버튼만 후속 검증한다.
  const b=target.closest('button');if(!(b instanceof HTMLButtonElement))return no('no-button');
  if(!frame||!doc.contains(frame)||!doc.contains(b))return no('scope');
  if(invalid(b)||b.form||b.querySelector(interact)||
    b.closest('form,[data-index],a,dialog,[role="dialog"],[role="menu"],[aria-modal="true"],[contenteditable="true"]')||b.parentElement?.closest(interact)||
    b.matches('[aria-pressed],[role]:not([role="button"]),[aria-haspopup]:not([aria-haspopup="menu"]),[aria-expanded="true"]'))return no('control');
  const name=explicitName(b),word=b.textContent?.trim()??'';
  if(b.hasAttribute('aria-labelledby')&&!name||word&&!names.includes(word)||[name,b.title,b.getAttribute('aria-label')||''].some(n=>/삭제|결제|이동|이어하기|저장하기|공유|뒤로|delete|pay|remove|continue|back|share/i.test(n)))return no('control-name');
  if(name&&!names.includes(name)&&!(b.getAttribute('aria-haspopup')==='menu'&&b.querySelector('svg,img')||b.querySelectorAll('svg circle').length===3))return no('name-affordance');
  if([b.title,b.getAttribute('aria-label')].some(n=>n?.trim()&&name!==n.trim()))return no('control-name');
  for(let el=frame.parentElement,d=0;el&&el!==doc.body&&d<6;el=el.parentElement,d++){
    if(el.matches('main,[role="main"],header,nav')||[...el.querySelectorAll('iframe')].some(f=>f!==frame&&!unrelated(f))||el.querySelectorAll('*').length>128)break;
    if(!el.contains(b))continue;
    const landmark=b.closest('header,nav,[role="banner"],[role="navigation"],[role="toolbar"]');if(landmark&&!el.contains(landmark))return no('scope');
    const bs=[...el.querySelectorAll(interact)].filter(visibleControl);
    if(bs.length!==2||!bs.includes(b)||!bs.some(x=>x!==b&&x instanceof HTMLButtonElement&&x.textContent?.trim()==='대화 이어하기'))return no('control-count');
    scope?.(el);return b;
  }return no('scope');
}
export class TitleApply {
  private state:'opener'|'menu'|'dialog'|'populated'|'submitted'|'stopped'='opener';
  reason='';
  trace:TitleInputTrace|null=null;
  private manualBox:((box:Element)=>boolean)|null=null;
  private press:{button:HTMLButtonElement;parent:Element;slot:number;until:number;pointer:number|null}|null=null;
  private waitUntil=0;private spentOpen=false;
  private cover(){const item=this.state==='menu'?surface(this.doc,false):['dialog','populated'].includes(this.state)?surface(this.doc,true):null;
    return item&&this.state==='menu'&&this.manualBox&&!this.manualBox(item.box)?null:item;}
  diagnostic(){if(this.trace?.reason==='accepted-click'&&this.state==='menu')this.trace.post=titleScreen(this.doc);return this.trace;}
  overlay(){return !!this.cover();}
  coverMask(){const box=this.cover()?.box;if(!box)return null;
    const modal=box.closest('dialog[open],[role="dialog"],[aria-modal="true"]');return (el:Element|null)=>!!el&&(box.contains(el)||el===modal);}
  private field:HTMLInputElement|null=null;private box:Element|null=null;private button:HTMLButtonElement|null=null;
  constructor(private doc:Document,private old:string,private next:string,private opener:()=>Element|null,private live:()=>boolean,private auto?:()=>Element|null,private fallback?:(target:Element,reject?:(why:TitleInputTrace['reason'])=>void)=>Element|null,private issue:()=>string=()=>'guard-lost',private bind?:(target:Element)=>((box:Element)=>boolean)|null){}
  manual(e:Event){
    const valid=this.live(),screen=titleScreen(this.doc),prior=this.trace;
    const d=this.trace=eventTrace(e,'top',this.state,valid?'valid':this.issue(),valid,screen);
    const fail=(why:TitleInputTrace['reason'])=>{d.reason=why;d.post='pending';this.press=null;return false;};
    if(this.state!=='opener')return fail('phase');
    if(!valid)return fail('guard');if(!e.isTrusted)return fail('untrusted');
    if(!['pointerdown','touchstart','click','keydown'].includes(e.type))return fail('event');
    const k=e as Partial<MouseEvent & KeyboardEvent & PointerEvent>;
    if(k.altKey||k.ctrlKey||k.metaKey||k.shiftKey||k.button!==undefined&&k.button!==0||k.isPrimary===false||
      e.type==='keydown'&&(k.repeat||!['Enter',' '].includes(k.key??'')))return fail('modifiers');
    if(screen!=='none')return fail('pre-surface');
    if(!(e.target instanceof Element)||e.target.ownerDocument!==this.doc)return fail('no-button');
    let rejected:TitleInputTrace['reason']='scope';
    const reviewed=this.opener(),b=reviewed?.contains(e.target)?reviewed:this.fallback?.(e.target,why=>{rejected=why;});
    if(!(b instanceof HTMLButtonElement)||!b.contains(e.target)||!b.parentElement||invalid(b))return fail(rejected);
    if(!visibleControl(b)||!exposedControl(b))return fail('occluded');
    const p=this.press,slot=[...b.parentElement.children].indexOf(b);
    if(p&&Date.now()>p.until)return fail('expired');
    if(e.type!=='click'){
      if(p&&!(e.type==='touchstart'&&b===p.button))return fail('pair');
      if(!p)this.press={button:b,parent:b.parentElement,slot,until:Date.now()+1500,pointer:typeof k.pointerId==='number'?k.pointerId:null};
      d.reason='accepted-down';return true;
    }
    if(p){
      if(p.pointer!==null&&typeof k.pointerId==='number'&&p.pointer!==k.pointerId)return fail('pair');
      const replaced=p.button!==b;
      if(b.parentElement!==p.parent||p.slot!==slot||replaced&&(p.button.isConnected||explicitName(p.button)!==explicitName(b)||
        p.button.getAttribute('aria-haspopup')!==b.getAttribute('aria-haspopup')||p.button.textContent!==b.textContent))return fail('pair');
      d.pair=replaced?'replaced':'same';d.pre=prior?.pre??screen;
    }else if(b!==reviewed)return fail('pair');
    if(b!==reviewed&&this.bind){this.manualBox=this.bind(b);if(!this.manualBox)return fail('scope');}
    this.press=null;d.reason='accepted-click';this.state='menu';this.waitUntil=Date.now()+2200;return true;
  }
  step(){
    const stop=(code:string)=>{this.reason=code;this.state='stopped';return 'stopped' as const};
    if(this.state==='submitted'||this.state==='stopped')return this.state;
    if(this.trace?.reason==='accepted-click'&&this.state==='menu')this.trace.post=titleScreen(this.doc);
    if(!this.live())return stop(this.issue());
    if(!this.old||!this.next||this.next.length>120||this.old.length>120||/[\r\n]/.test(this.next))return stop('titles-invalid');
    if(this.old===this.next)return stop('titles-equal');
    if(this.state==='opener'){
      if(this.press)return Date.now()<=this.press.until?'manual-opener' as const:stop('manual-pair-expired');
      const b=this.auto?.();if(!(b instanceof HTMLButtonElement)||this.spentOpen||b!==this.auto?.()||invalid(b)||!visibleControl(b)||!exposedControl(b))return 'manual-opener' as const;
      this.spentOpen=true;this.state='menu';this.waitUntil=Date.now()+2200;b.click();return 'opening-menu' as const;
    }
    if(this.state==='menu'&&this.waitUntil&&Date.now()>this.waitUntil+2000)return stop('actions-menu-unsafe');
    const item=surface(this.doc,this.state!=='menu');
    if(!item&&this.auto&&this.state==='menu'&&Date.now()<this.waitUntil&&inspectTitleSurface(this.doc).reason==='no-visible-markers'&&!this.doc.querySelector('dialog[open],[role="alert"],[role="alertdialog"],[role="dialog"],[aria-modal="true"],[role="menu"]'))return 'opening-menu' as const;
    if(!this.live())return stop(this.issue());
    if(this.state==='menu'&&this.trace?.post==='actions'&&!item)this.trace.post='unsafe-actions';
    if(!item||!exposedControl(item.action))return stop(this.state==='menu'?'actions-menu-unsafe':this.state==='dialog'?'edit-dialog-unsafe':'submit-control-unsafe');
    if(this.state==='menu'){if(this.manualBox&&!this.manualBox(item.box))return stop('manual-menu-scope');this.state='dialog';item.action.click();return 'dialog' as const;}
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
