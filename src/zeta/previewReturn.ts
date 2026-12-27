// 같은 요청에서 사용자가 실제 목록으로 복귀한 행동만 증거로 쓴다. 위치나 아이콘만으로 누르지 않는다.
export type BackShape={native:boolean;semantic:boolean;icon:boolean;labelled:boolean;toolbar:boolean;scope:'top'|'frame'};
export type ReturnTrace={attempt:number;mode:'manual'|'auto';result:string;click?:BackShape};
const controls='button,[role="button"],[role="menuitem"]',list='[data-testid="saved-room-list-scroll"]';
const backNames=new Set(['뒤로','뒤로가기','뒤로 가기','목록으로 돌아가기','저장 목록으로 돌아가기','이전 화면으로 돌아가기','뒤로 이동','Back','Go back']);
function visible(e:Element){for(let n:Element|null=e;n;n=n.parentElement){const css=getComputedStyle(n);if(n.matches('[inert],[hidden],[aria-hidden="true"]')||
  css.display==='none'||css.visibility==='hidden'||css.opacity==='0')return false;}return true;}
function shape(b:HTMLButtonElement,scope:'top'|'frame'):BackShape|null{
  if(!b.isConnected||b.disabled||b.form||!visible(b)||b.matches('[aria-disabled="true"],[form],[formaction],[aria-expanded],[aria-haspopup],[aria-labelledby],[role]:not([role="button"])')||
    b.closest('a,form,[contenteditable="true"],[aria-busy="true"],[role="alert"],[role="alertdialog"],[role="menu"],'+list)||
    b.parentElement?.closest(controls)||b.querySelector(controls+',a,input,select,textarea'))return null;
  const label=b.getAttribute('aria-label')?.trim()||'',body=b.textContent?.trim()||'',title=b.title.trim();
  const names=[label,body,title].filter(Boolean),semantic=names.length>0&&names.every(n=>backNames.has(n));
  const icon=!!b.querySelector('svg,img');
  // 직접 누른 아이콘의 표식은 불명이어도 기록할 수 있다. 복귀 검증 전에는 진행하지 않고, 자동 실행에는 절대 쓰지 않는다.
  if(!semantic&&(!icon||body||names.some(n=>/삭제|저장|덮어|새로|이어|충전|결제|구매|신고|나가기|전송|delete|save|pay|purchase|send|leave/i.test(n))))return null;
  return {native:true,semantic,icon,labelled:!!label,toolbar:!!b.closest('header,nav,[role="toolbar"],[role="navigation"]'),scope};
}
// 제목 미리보기에서는 '직접 누른 미확인 아이콘'이 아니라 의미가 확인된 뒤로가기만 별도 역할로 센다.
export const semanticPreviewBack=(b:HTMLButtonElement)=>shape(b,'top')?.semantic===true;
function exposed(b:HTMLElement){
  const r=b.getBoundingClientRect(),w=b.ownerDocument.defaultView;if(!w)return false;
  const l=Math.max(r.left,0),t=Math.max(r.top,0),right=Math.min(r.right,w.innerWidth),bottom=Math.min(r.bottom,w.innerHeight);
  if(right-l<2||bottom-t<2||!b.ownerDocument.elementFromPoint)return false;
  const hit=b.ownerDocument.elementFromPoint((l+right)/2,(t+bottom)/2);return !!hit&&b.contains(hit);
}
export class PreviewReturn{
  private n=0;private run='';private event:HTMLButtonElement|null=null;private clicked=false;
  private at=0;private history=new Set<string>();
  private learned:HTMLButtonElement|null=null;private clickedShape:BackShape|undefined;
  constructor(private doc:Document,private scope:'top'|'frame'){}
  clear(){this.n=0;this.run='';this.event=null;this.clicked=false;this.learned=null;this.clickedShape=undefined;this.history.clear();this.at=0;}
  arm(run:string,n:number){if(this.run!==run){this.clear();this.run=run;}if(n!==this.n){this.n=n;this.history.clear();this.at=0;this.event=null;this.clicked=false;this.clickedShape=undefined;}}
  observe(e:Event,run:string){
    if(!this.n||this.run!==run||this.clicked||!['pointerdown','touchstart','keydown','click'].includes(e.type)||!(e.target instanceof Element))return false;
    if(e instanceof KeyboardEvent&&(!['Enter',' '].includes(e.key)||e.repeat)||'button' in e&&e.button!==0||
      'ctrlKey' in e&&(e.ctrlKey||(e as MouseEvent).shiftKey||(e as MouseEvent).altKey||(e as MouseEvent).metaKey))return false;
    const b=e.target.closest('button');if(!(b instanceof HTMLButtonElement)||this.event&&this.event!==b)return false;
    const proof=shape(b,this.scope);if(!proof||!exposed(b))return false;
    this.event=b;if(e.type==='click'){this.clicked=true;this.at=Date.now();this.clickedShape=proof;}return true;
  }
  historyReturn(run:string,n:number,type:string){if(!run||run!==this.run||n!==this.n||!this.clicked||Date.now()-this.at>2500||!['popstate','hashchange'].includes(type)||this.history.has(type))return false;this.history.add(type);return true;}
  capture(){return this.clickedShape;}
  finished(run:string,n:number,ok:boolean){if(run!==this.run||n!==this.n)return;
    if(ok&&this.clicked&&this.clickedShape?.semantic&&this.event)this.learned=this.event;
    this.n=0;this.event=null;this.clicked=false;this.clickedShape=undefined;
  }
  auto(run:string,n:number,live:()=>boolean,wasList?:(e:Element)=>boolean):boolean{
    const resolve=()=>{const candidates=[...this.doc.querySelectorAll('button')].filter(x=>shape(x,this.scope)?.semantic);
    const only=candidates.length===1?candidates[0]:null,ref=only?.getAttribute('aria-controls');
    const list=ref&&!/\s/.test(ref)?this.doc.getElementById(ref):null;
    // 접근성 연결이 실제 방금 검사한 목록 객체 하나를 직접 가리킬 때만 최초 복귀도 허용한다.
    const linked=!!list&&!!ref&&!!wasList?.(list)&&[...this.doc.querySelectorAll('[id]')].filter(e=>e.id===ref).length===1;
    const seen=only?shape(only,this.scope):null;
    // 사용자 실측: 같은 상위 미리보기의 유일한 의미 버튼, 접근성 이름·아이콘·상단 랜드마크가 모두 일치했다.
    const measured=this.scope==='top'&&!!seen?.semantic&&seen.labelled&&seen.toolbar&&seen.icon&&only&&
      backNames.has(only.getAttribute('aria-label')?.trim()??'')&&!only.hasAttribute('aria-controls')&&
      !only.closest('dialog,[role="dialog"],[aria-modal="true"],[contenteditable],[aria-disabled="true"]')&&
      ![...this.doc.querySelectorAll('dialog[open],[role="dialog"],[role="alertdialog"],[role="alert"],[aria-modal="true"],[role="menu"]')].some(visible)&&
      ![...this.doc.querySelectorAll('[role="button"],[role="menuitem"],a[href]')].some(e=>e!==only&&visible(e)&&
        [e.getAttribute('aria-label'),e.textContent,e.getAttribute('title')].some(v=>backNames.has(v?.trim()??'')));
    return only&&(measured||linked||only===this.learned)?only:null;};
    const b=resolve();if(!b||this.clicked||this.run!==run||this.n!==n||!live()||resolve()!==b||!exposed(b)||!live())return false;
    this.clicked=true;this.at=Date.now();b.click();return true;
  }
}
