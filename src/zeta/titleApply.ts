// 확인한 원본 행의 ⋮는 사용자가 연다. 실제 제목/입력값은 진단에 내보내지 않는다.
import {inspectTitleSurface} from './titleProbe';
import {visibleControl,exposedControl} from './chatMenuOpener';
const interact='button,[role="button"],[role="menuitem"],a[href],select,textarea,input,[contenteditable="true"],[tabindex="0"]';
const invalid=(e:Element)=>!!e.closest('[aria-busy="true"],:disabled,[aria-disabled="true"],form,[inert]')||e.hasAttribute('form')||e.hasAttribute('formaction');
function surface(doc:Document,dialog:boolean){
  let container:Element|undefined;
  const d=inspectTitleSurface(doc,box=>{container=box});
  if(!container||d.reason!=='structure-observed'||d.surface!=='container'||!d.unique||!d.native||d.form||d.disabled||d.surfaces!==1||
    d.screen!==(dialog?'title-dialog':'actions-menu')||container.closest('[data-index]')||container.querySelector('iframe,[data-index],form'))return null;
  const all=[...container.querySelectorAll(interact)].filter(visibleControl);
  const btn=(word:string)=>all.filter((e):e is HTMLButtonElement=>e instanceof HTMLButtonElement&&e.textContent?.trim()===word&&(!e.hasAttribute('aria-label')||e.getAttribute('aria-label')===word)&&!e.hasAttribute('aria-labelledby')&&!e.hasAttribute('role')&&!e.form&&!invalid(e));
  if(all.some(invalid)||all.length!==(dialog?3:2)||all.some(e=>e.querySelector(interact)))return null;
  if(!dialog){const edit=btn('제목 수정');return d.edit===1&&d.remove===1&&!d.fields&&edit.length===1&&btn('대화 삭제').length===1?{box:container,action:edit[0],field:null}:null;}
  const save=btn('완료'),inputs=all.filter((e):e is HTMLInputElement=>e instanceof HTMLInputElement&&e.type==='text'&&!e.readOnly&&!e.form&&!e.hasAttribute('list'));
  return d.promptSeen&&d.fields===1&&d.fieldType==='text-input'&&!d.edit&&!d.remove&&save.length===1&&btn('취소').length===1&&inputs.length===1?{box:container,action:save[0],field:inputs[0]}:null;
}
export function previewMenu(doc:Document,frame:HTMLIFrameElement|null){
  if(!frame||![...doc.querySelectorAll('iframe')].includes(frame)||[...doc.querySelectorAll('[data-testid="saved-room-list-scroll"],[role="menu"],dialog[open],[aria-modal="true"]')].some(visibleControl))return null;
  // 미리보기 자체의 좁은 컨테이너에서 사람이 누른 경우만 허용. 전역 헤더나 다른 저장 항목을 추측하지 않는다.
  for(let el=frame.parentElement,depth=0;el&&el!==doc.body&&depth<7;el=el.parentElement,depth++){
    if(el.matches('main,[role="main"]')||el.querySelectorAll('iframe').length!==1||el.querySelectorAll('*').length>256)return null;
    const buttons=[...el.querySelectorAll('button')].filter(visibleControl);
    const menu=buttons.filter(b=>b.getAttribute('aria-haspopup')==='menu'||['더보기','더 보기','대화 옵션','저장 대화 옵션','⋮'].includes((b.getAttribute('aria-label')||b.textContent||'').trim()));
    if(menu.length>1)return null;
    if(menu.length===1&&buttons.filter(b=>b.textContent?.trim()==='대화 이어하기').length===1&&!invalid(menu[0])&&!menu[0].closest('form,a,[data-index]'))return menu[0];
  }return null;
}
export class TitleApply {
  private state:'opener'|'menu'|'dialog'|'populated'|'submitted'|'stopped'='opener';
  private field:HTMLInputElement|null=null;private box:Element|null=null;private button:HTMLButtonElement|null=null;
  constructor(private doc:Document,private old:string,private next:string,private opener:()=>Element|null,private live:()=>boolean){}
  manual(e:Event){
    if(this.state!=='opener'||!this.live()||!e.isTrusted||!(e.target instanceof Element)||!['pointerdown','touchstart','click','keydown'].includes(e.type))return false;
    if(e instanceof KeyboardEvent&&!['Enter',' '].includes(e.key)||e instanceof MouseEvent&&(e.button!==0||e.altKey||e.ctrlKey||e.metaKey||e.shiftKey))return false;
    const b=this.opener();if(!(b instanceof HTMLButtonElement)||!b.contains(e.target)||!visibleControl(b)||!exposedControl(b)||invalid(b))return false;
    if(e.type==='click')this.state='menu';return true;
  }
  step(){
    const stop=()=>{this.state='stopped';return 'stopped' as const};
    if(this.state==='submitted'||this.state==='stopped')return this.state;
    if(!this.live()||!this.old||!this.next||this.old===this.next||this.next.length>120||this.old.length>120||/[\r\n]/.test(this.next))return stop();
    if(this.state==='opener')return 'manual-opener' as const;
    const item=surface(this.doc,this.state!=='menu');
    if(!item||!exposedControl(item.action)||!this.live())return stop();
    if(this.state==='menu'){this.state='dialog';item.action.click();return 'dialog' as const;}
    const input=item.field;if(!input||!exposedControl(input)||input.maxLength>=0&&this.next.length>input.maxLength)return stop();
    if(this.state==='dialog'){
      if(input.value!==this.old)return stop();const set=Object.getOwnPropertyDescriptor(HTMLInputElement.prototype,'value')?.set;
      if(!set||!this.live())return stop();this.state='populated';this.field=input;this.box=item.box;this.button=item.action;
      set.call(input,this.next);input.dispatchEvent(new Event('input',{bubbles:true}));return 'populated' as const;
    }
    if(this.field!==input||this.box!==item.box||this.button!==item.action||input.value!==this.next||!this.live())return stop();
    this.state='submitted';item.action.click();return 'submitted' as const;
  }
}
