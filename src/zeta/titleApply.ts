import {inspectDialog,type FocusProof} from './titleDialog';
import type {titlePortal} from './titleOverlay';
// 확인한 원본 행의 ⋮는 사용자가 연다. 실제 제목/입력값은 진단에 내보내지 않는다.
import {inspectTitleSurface} from './titleProbe';
import {eventTrace,titleScreen,type TitleInputTrace,type ControlSample} from './titleInput';
import {visibleControl,exposedControl} from './chatMenuOpener';
import type {OpenerCode} from './titleFrames';
import {explicitName,interact,names,previewControls,specific} from './titlePreviewControls';
import {semanticPreviewBack} from './previewReturn';
const invalid=(e:Element)=>!!e.closest('[aria-busy="true"],:disabled,[aria-disabled="true"],form,[inert]')||e.hasAttribute('form')||e.hasAttribute('formaction');
function surface(doc:Document,dialog:boolean,proveFocus?:FocusProof){
  if(dialog){const item=inspectDialog(doc,proveFocus);return item.field&&item.action&&item.box?{field:item.field,action:item.action,box:item.box}:null;}
  let container:Element|undefined;
  const d=inspectTitleSurface(doc,box=>{container=box});
  if(!container||d.reason!=='structure-observed'||d.surface!=='container'||!d.unique||!d.native||d.form||d.disabled||d.surfaces!==1||
    d.screen!==(dialog?'title-dialog':'actions-menu')||container.closest('[data-index]')||container.querySelector('iframe,[data-index],form'))return null;
  if([...doc.querySelectorAll('[role="alert"],[role="alertdialog"]')].some(visibleControl))return null;
  const all=[...container.querySelectorAll(interact)].filter(visibleControl);
  const btn=(word:string)=>all.filter((e):e is HTMLButtonElement=>e instanceof HTMLButtonElement&&e.textContent?.trim()===word&&(!e.hasAttribute('aria-label')||e.getAttribute('aria-label')===word)&&!e.hasAttribute('aria-labelledby')&&!e.hasAttribute('role')&&!e.form&&!invalid(e));
  if(all.some(invalid)||all.length!==2||all.some(e=>e.querySelector(interact)))return null;
  const edit=btn('제목 수정');return d.edit===1&&d.remove===1&&!d.fields&&edit.length===1&&btn('대화 삭제').length===1?{box:container,action:edit[0],field:null}:null;
}
function scopedMenu(doc:Document,frame:HTMLIFrameElement|null,reason:(r:OpenerCode)=>void){
  const v=previewControls(doc,frame,null,why=>reason(why.endsWith('duplicate')||why==='opener-ambiguous'?'duplicate':why==='opener-missing'?'missing':why==='scope-frame'?'target':'scope'));
  if(v&&(invalid(v.button)||v.button.querySelector(interact))){reason('control');return null;}return v;
}
// 일반 이름은 별도 문맥 분기에서만 허용한다. 클래스나 Sentry 표식, SVG 좌표만으로는 클릭하지 않는다.
function measuredHeader(root:Element,frame:HTMLIFrameElement|null,b:HTMLButtonElement){
  // 레이아웃 DIV의 수나 자식 순서가 아니라 검증된 미리보기 범위 안의 가장 가까운 HTML header를 사용한다.
  const header=b.closest('header');
  if(!frame||!header||!root.contains(header)||header.contains(frame)||
    b.type!=='button'||b.getAttribute('type')!=='button'||
    b.getAttribute('aria-label')!=='더보기'||b.getAttribute('aria-expanded')!=='false'||
    b.matches('[aria-controls],[aria-labelledby],[role]')||b.closest('li,ul,ol,[role="listitem"],[role="list"],[data-index],[data-testid="saved-room-list-scroll"]'))return false;
  const svg=b.firstElementChild,path=svg?.firstElementChild;
  if(b.children.length!==1||svg?.namespaceURI!=='http://www.w3.org/2000/svg'||svg.localName!=='svg'||svg.getAttribute('viewBox')!=='0 0 24 24'||
    svg.children.length!==1||path?.localName!=='path'||path.children.length||!path.getAttribute('d')?.trim()||
    path.getAttribute('fill')!=='currentColor'||path.getAttribute('stroke')!=='currentColor')return false;
  const controls=[...root.querySelectorAll(interact)].filter(visibleControl),inBar=controls.filter(e=>header.contains(e));
  const back=controls.find(e=>e instanceof HTMLButtonElement&&semanticPreviewBack(e));
  const finish=controls.find(e=>e instanceof HTMLButtonElement&&e.textContent?.trim()==='대화 이어하기');
  const room=(e:Element)=>e.closest('[data-chat-room]'),r=room(frame);
  const region=(e:Element)=>e.closest('section,article,[role="region"]');
  // previewControls가 뒤로가기·메뉴·이어하기의 중복과 경쟁 아이콘을 이미 제외했다.
  return !!back&&!!finish&&!header.contains(finish)&&!invalid(finish)&&
    inBar.every(e=>e===b||e===back)&&[b,back,finish].every(e=>(!room(e)||room(e)===r)&&(!region(e)||region(e)!.contains(frame)))&&
    room(finish)===r;
}
export function previewMenu(doc:Document,frame:HTMLIFrameElement|null){return scopedMenu(doc,frame,()=>{})?.button??null;}
export function safeAutoMenu(doc:Document,frame:HTMLIFrameElement|null,reason:(r:OpenerCode)=>void=()=>{}){
  const fail=(code:OpenerCode)=>{reason(code);return null;},scope=scopedMenu(doc,frame,reason);if(!scope)return null;
  const b=scope.button;
  const label=explicitName(b),word=b.textContent?.trim()??'';
  if(!specific.includes(label)&&!(label==='더보기'&&measuredHeader(scope.root,frame,b)))return fail('name');
  if([b.title,b.getAttribute('aria-label')].some(v=>v?.trim()&&v.trim()!==label)||
    (!!word&&!['⋮','…','더보기','더 보기',label].includes(word)))return fail('conflict');
  if(b.hasAttribute('aria-pressed')||b.closest('a,form,[role="menu"],[aria-modal="true"],[data-index],[contenteditable="true"]')||
    b.matches('[role]:not([role="button"])')||b.parentElement?.closest(interact)||b.querySelector(interact)||b.getAttribute('aria-expanded')==='true'||
    b.hasAttribute('aria-haspopup')&&b.getAttribute('aria-haspopup')!=='menu')return fail('control');
  return b;
}
export function manualPreviewControl(doc:Document,frame:HTMLIFrameElement|null,target:Element,scope?:(root:Element)=>void,reject?:(why:TitleInputTrace['reason'])=>void,counts?:(s:ControlSample)=>void){
  const no=(why:TitleInputTrace['reason'])=>{reject?.(why);return null;};
  // 직접 선택한 버튼은 자동 클릭 후보가 아니다. 이 판정 뒤의 고유 메뉴와 입력 쌍 검증도 반드시 통과해야 한다.
  const b=target.closest('button');if(!(b instanceof HTMLButtonElement))return no('no-button');
  if(!frame||!doc.contains(frame)||!doc.contains(b))return no('scope');
  if(invalid(b)||b.form||b.querySelector(interact)||
    b.closest('form,[data-index],a,dialog,[role="dialog"],[role="menu"],[aria-modal="true"],[contenteditable="true"]')||b.parentElement?.closest(interact)||
    b.matches('[aria-pressed],[role]:not([role="button"]),[aria-haspopup]:not([aria-haspopup="menu"]),[aria-expanded="true"]'))return no('control');
  if(semanticPreviewBack(b))return no('back-target');
  const name=explicitName(b),word=b.textContent?.trim()??'';
  if(b.hasAttribute('aria-labelledby')&&!name||word&&!names.includes(word)||[name,b.title,b.getAttribute('aria-label')||''].some(n=>/삭제|결제|이동|이어하기|저장하기|공유|뒤로|delete|pay|remove|continue|back|share/i.test(n)))return no('control-name');
  if(name&&!names.includes(name)&&!(b.getAttribute('aria-haspopup')==='menu'&&b.querySelector('svg,img')||b.querySelectorAll('svg circle').length===3))return no('name-affordance');
  if([b.title,b.getAttribute('aria-label')].some(n=>n?.trim()&&name!==n.trim()))return no('control-name');
  const found=previewControls(doc,frame,b,why=>reject?.(why),counts);
  if(!found)return null;scope?.(found.root);return found.button;
}
export class TitleApply {
  private state:'opener'|'menu'|'dialog'|'populated'|'submitted'|'stopped'='opener';
  reason='';
  trace:TitleInputTrace|null=null;
  private manualBox:((box:Element)=>boolean)|null=null;
  private press:{button:HTMLButtonElement;parent:Element;slot:number;until:number;pointer:number|null;primaryDown:boolean;pointerType:string|null}|null=null;
  private spentOpen=false;
  private proveFocus:FocusProof=(box,wrapper)=>this.portal?.()?.focusAllowed(box,wrapper)===true;
  private cover(){const item=this.state==='menu'?surface(this.doc,false):['dialog','populated'].includes(this.state)?surface(this.doc,true,this.proveFocus):null;
    return item&&this.state==='menu'&&this.manualBox&&!this.manualBox(item.box)?null:item;}
  diagnostic(){if(this.trace?.reason==='accepted-click'&&this.state==='menu')this.trace.post=titleScreen(this.doc);return this.trace;}
  private previousDialog:ReturnType<typeof inspectDialog>['detail']|null=null;
  private waits=0;private timedOut=false;
  dialogDetail(){return this.previousDialog;}
  // 상태를 바꾸거나 사이트에 쓰지 않는다. 수정 1회 뒤 예상한 부분 창에만 총 2회 재표집한다.
  private dialogStatus(){
    const item=inspectDialog(this.doc,this.proveFocus);if(item.field&&item.action&&(!exposedControl(item.field)||!exposedControl(item.action)))item.detail.reason='mount-unexposed';
    return item.detail;
  }
  async settleDialog(still:()=>boolean){
    const started=Date.now();while(this.state==='dialog'&&still()&&!this.timedOut){
      const v=this.dialogStatus();this.previousDialog=v;
      if(v.reason!=='mount-incomplete'&&v.reason!=='mount-disabled'&&v.reason!=='mount-unexposed'||this.waits>=2)return;
      this.waits++;await new Promise<void>(ok=>setTimeout(ok,65));
      if(Date.now()-started>250){this.timedOut=true;this.previousDialog={...v,reason:'mount-timeout'};return;}
    }
  }
  private dialogFailure(){const d=this.dialogStatus();
    if(this.waits>=2&&(d.reason==='mount-incomplete'||d.reason==='mount-disabled'||d.reason==='mount-unexposed'))d.reason='mount-timeout';
    this.previousDialog=d;return 'dialog-'+d.reason;}
  overlayReason():string|null{
    if(this.timedOut)return 'dialog-mount-timeout';
    if(!['menu','dialog','populated'].includes(this.state))return 'top-stage';
    const item=surface(this.doc,this.state!=='menu',this.proveFocus);
    if(!item){if(this.state!=='menu')return this.dialogFailure();const d=inspectTitleSurface(this.doc);
      return d.surfaces>1||d.reason==='competing-surface'||[...this.doc.querySelectorAll('[role="alert"],[role="alertdialog"]')].some(visibleControl)?'top-competing':'top-structure';}
    if(this.state!=='menu'&&(!exposedControl(item.action)||!item.field||!exposedControl(item.field)))return this.dialogFailure();
    if(this.state==='menu'&&this.manualBox&&!this.manualBox(item.box))return this.portal?.()?.candidate(item.box)?'obstruction':'top-membership';
    return this.portal?.()?.bound(item.box,this.state!=='menu')===false?'top-membership':null;
  }
  overlay(){return this.overlayReason()===null;}
  coverMask(){const box=this.cover()?.box;if(!box)return null;
    const modal=box.closest('dialog[open],[role="dialog"],[aria-modal="true"]');return (el:Element|null)=>!!el&&(box.contains(el)||el===modal||this.portal?.()?.mask(box,el)===true);}
  private field:HTMLInputElement|null=null;private box:Element|null=null;private button:HTMLButtonElement|null=null;
  constructor(private doc:Document,private old:string,private next:string,private opener:()=>Element|null,private live:()=>boolean,private auto?:()=>Element|null,private fallback?:(target:Element,reject?:(why:TitleInputTrace['reason'])=>void,counts?:(s:ControlSample)=>void)=>Element|null,private issue:()=>string=()=>'guard-lost',private bind?:(target:Element)=>((box:Element)=>boolean)|null,private portal?:()=>ReturnType<typeof titlePortal>|null){}
  manual(e:Event){
    const valid=this.live(),screen=titleScreen(this.doc),prior=this.trace;
    const d=this.trace=eventTrace(e,'top',this.state,valid?'valid':this.issue(),valid,screen);
    const p=this.press;d.downApproved=p?.primaryDown?'yes':'no';
    const fail=(why:TitleInputTrace['reason'])=>{d.reason=why;d.post='pending';this.press=null;return false;};
    if(this.state!=='opener')return fail('phase');
    if(!valid)return fail('guard');if(!e.isTrusted)return fail('untrusted');
    if(!['pointerdown','touchstart','click','keydown'].includes(e.type))return fail('event');
    const k=e as Partial<MouseEvent & KeyboardEvent & PointerEvent>;
    if(k.altKey)return fail('modifier-alt');if(k.ctrlKey)return fail('modifier-ctrl');
    if(k.metaKey)return fail('modifier-meta');if(k.shiftKey)return fail('modifier-shift');
    if(k.button!==undefined&&k.button!==0)return fail('button-not-left');
    if(e.type==='keydown'&&k.repeat)return fail('key-repeat');
    if(e.type==='keydown'&&!['Enter',' '].includes(k.key??''))return fail('key-not-activate');
    const device=k.pointerType==='mouse'||k.pointerType==='pen'||k.pointerType==='touch';
    const validId=typeof k.pointerId==='number'&&Number.isSafeInteger(k.pointerId)&&k.pointerId>=0;
    // 예외는 실제 주 포인터의 정상 down에만 발급한다. 키보드·touchstart·구형 MouseEvent는 대신할 수 없다.
    const primaryDown=e.type==='pointerdown'&&k.isPrimary===true&&k.button===0&&device&&validId;
    if(e.type==='pointerdown'&&(k.isPrimary!==undefined||k.pointerType!==undefined||k.pointerId!==undefined)){
      if(k.isPrimary!==true)return fail('nonprimary-down');if(!device)return fail('pointer-type-invalid');
      if(!validId)return fail('pointer-id-invalid');
    }
    // click.isPrimary만 down과 달라도 될 뿐이다. 동일 포인터 ID/종류와 로컬 버튼 쌍 검증을 생략하지 않는다.
    if(e.type==='click'&&k.isPrimary===false){
      if(!p?.primaryDown||k.button!==0)return fail('primary-click-unpaired');
      if(!validId||p.pointer!==k.pointerId)return fail('pointer-id-mismatch');
      if(!device||p.pointerType!==k.pointerType)return fail('pointer-type-mismatch');
    }else if(k.isPrimary===false)return fail('nonprimary-down');
    if(screen!=='none')return fail('pre-surface');
    if(!(e.target instanceof Element)||e.target.ownerDocument!==this.doc)return fail('no-button');
    let rejected:TitleInputTrace['reason']='scope';
    const reviewed=this.opener(),b=reviewed?.contains(e.target)?reviewed:this.fallback?.(e.target,why=>{rejected=why;},s=>{d.counts=s;});
    if(!(b instanceof HTMLButtonElement)||!b.contains(e.target)||!b.parentElement||invalid(b))return fail(rejected);
    if(!visibleControl(b)||!exposedControl(b))return fail('occluded');
    const slot=[...b.parentElement.children].indexOf(b);
    if(p&&Date.now()>p.until)return fail('expired');
    if(e.type!=='click'){
      if(p&&!(e.type==='touchstart'&&b===p.button))return fail('pair');
      if(!p)this.press={button:b,parent:b.parentElement,slot,until:Date.now()+1500,pointer:typeof k.pointerId==='number'?k.pointerId:null,primaryDown,pointerType:device?k.pointerType!:null};
      d.reason='accepted-down';return true;
    }
    if(p){
      if(p.pointer!==null&&typeof k.pointerId==='number'&&p.pointer!==k.pointerId)return fail('pointer-id-mismatch');
      if(p.primaryDown&&k.pointerType!==undefined&&p.pointerType!==k.pointerType)return fail('pointer-type-mismatch');
      const replaced=p.button!==b;
      if(b.parentElement!==p.parent||p.slot!==slot||replaced&&(p.button.isConnected||explicitName(p.button)!==explicitName(b)||
        p.button.getAttribute('aria-haspopup')!==b.getAttribute('aria-haspopup')||p.button.textContent!==b.textContent))return fail('pair');
      d.pair=replaced?'replaced':'same';d.pre=prior?.pre??screen;
    }else if(b!==reviewed)return fail('pair');
    if(b!==reviewed&&this.bind){this.manualBox=this.bind(b);if(!this.manualBox)return fail('scope');}
    this.press=null;d.reason='accepted-click';this.state='menu';return true;
  }
  step(){
    const stop=(code:string)=>{this.reason=code;this.state='stopped';return 'stopped' as const};
    if(this.state==='submitted'||this.state==='stopped')return this.state;
    if(this.timedOut)return stop('dialog-mount-timeout');
    if(this.trace?.reason==='accepted-click'&&this.state==='menu')this.trace.post=titleScreen(this.doc);
    if(!this.live())return stop(this.issue());
    if(!this.old||!this.next||this.next.length>120||this.old.length>120||/[\r\n]/.test(this.next))return stop('titles-invalid');
    if(this.old===this.next)return stop('titles-equal');
    if(this.state==='opener'){
      if(this.press)return Date.now()<=this.press.until?'manual-opener' as const:stop('manual-pair-expired');
      const b=this.auto?.();if(!(b instanceof HTMLButtonElement)||this.spentOpen||b!==this.auto?.()||invalid(b)||!visibleControl(b)||!exposedControl(b))return 'manual-opener' as const;
      if(this.bind&&b.getAttribute('aria-label')==='더보기'){
        // 실측 일반 버튼도 직접 선택 경로와 동일하게 편집 메뉴·대화상자의 소속을 묶는다.
        this.manualBox=this.bind(b);if(!this.manualBox||!this.live()||this.auto?.()!==b||!exposedControl(b))return 'manual-opener' as const;
      }
      this.spentOpen=true;this.state='menu';b.click();return 'opening-menu' as const;
    }
    const item=surface(this.doc,this.state!=='menu',this.proveFocus);
    if(!item&&this.auto&&this.state==='menu'&&inspectTitleSurface(this.doc).reason==='no-visible-markers'&&!this.doc.querySelector('dialog[open],[role="alert"],[role="alertdialog"],[role="dialog"],[aria-modal="true"],[role="menu"]'))return 'opening-menu' as const;
    if(!this.live())return stop(this.issue());
    if(this.state==='menu'&&this.trace?.post==='actions'&&!item)this.trace.post='unsafe-actions';
    if(this.state!=='menu'&&(!item||!item.field||!exposedControl(item.action)||!exposedControl(item.field)))return stop(this.dialogFailure());
    if(!item||!exposedControl(item.action))return stop(this.state==='menu'?'actions-menu-unsafe':this.state==='dialog'?'edit-dialog-unsafe':'submit-control-unsafe');
    if(this.portal?.()?.bound(item.box,this.state!=='menu')===false)return stop('overlay-top-membership');
    if(this.state==='menu'){if(this.manualBox&&!this.manualBox(item.box))return stop('manual-menu-scope');this.portal?.()?.editing(item.box);this.state='dialog';item.action.click();return 'dialog' as const;}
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
