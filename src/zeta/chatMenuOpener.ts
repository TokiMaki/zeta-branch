import type {NativeNav} from './nativeNavigation';

const keys=['대화 메뉴','대화 메뉴 열기','채팅 메뉴','채팅 메뉴 열기','Chat menu','Open chat menu','메뉴','메뉴 열기','Menu','Open menu'];
const landmarks='header,nav,[role="navigation"],[role="toolbar"]';
const notices='dialog[open],[role="dialog"],[role="alertdialog"],[role="alert"],[aria-modal="true"],[role="menu"],[data-testid="saved-room-list-scroll"]';
export function visibleControl(e:Element){for(let n:Element|null=e;n;n=n.parentElement){const s=getComputedStyle(n);
  if(n.matches('[inert],[hidden],[aria-hidden="true"]')||s.display==='none'||s.visibility==='hidden'||s.visibility==='collapse'||s.opacity==='0')return false;}return true;}
export function exposedControl(b:HTMLElement){const d=b.ownerDocument,w=d.defaultView;if(!b.isConnected||d.hidden||!w||typeof d.elementFromPoint!=='function')return false;
  const r=b.getBoundingClientRect(),l=Math.max(0,r.left),t=Math.max(0,r.top),right=Math.min(r.right,w.innerWidth),bottom=Math.min(r.bottom,w.innerHeight);
  if(right-l<2||bottom-t<2)return false;const hit=d.elementFromPoint((l+right)/2,(t+bottom)/2);return !!hit&&b.contains(hit);}
function unique(doc:Document){
  if(doc.hidden||[...doc.querySelectorAll(notices)].some(visibleControl))return null;
  const label=(e:Element)=>keys.indexOf((e.getAttribute('aria-label')||'').trim());
  const matches=[...doc.querySelectorAll('button,[role="button"],[role="menuitem"],a[href]')].filter(e=>visibleControl(e)&&
    (label(e)>=0||keys.includes(e.textContent?.trim()||'')));
  if(matches.length!==1)return null;const b=matches[0],code=label(b);
  if(!(b instanceof HTMLButtonElement)||code<0||!b.closest(landmarks)||b.parentElement?.localName!=='div'||b.disabled||b.form||
    b.matches('[form],[formaction],[aria-expanded],[aria-haspopup],[aria-controls],[aria-labelledby],[aria-pressed],[role]:not([role="button"])')||
    b.closest('[aria-disabled="true"],[aria-busy="true"],a,form,[contenteditable="true"]')||b.parentElement.closest('button,[role="button"],[role="menuitem"]')||
    b.querySelector('a,button,input,textarea,select,[role="button"],[role="menuitem"]')||
    b.parentElement.querySelectorAll(':scope > button,:scope > [role="button"]').length!==1||!b.querySelector('svg,img')||
    [b.textContent,b.title].some(s=>s?.trim()&&s.trim()!==keys[code])||!exposedControl(b))return null;
  return {b,code};
}
// 관찰된 구조에 정확한 의미가 더해져야 한다. 일반 '메뉴'는 이 문서에서 직접 클릭→검증된 우측 메뉴 결과까지 확인해야 한다.
export class ChatMenuOpener{
  private window:{run:string;until:number;chat:()=>boolean}|null=null;
  private pending:{run:string;code:number;at:number}|null=null;private learned=-1;
  constructor(private doc:Document,private now=Date.now){}
  reset(run?:string){if(!run||this.window?.run===run)this.window=null;if(!run||this.pending?.run===run)this.pending=null;}
  manual(run:string,until:number,chat:()=>boolean){this.reset();this.window={run,until,chat};}
  capture(e:Event){if(!e.isTrusted||e.type!=='click')return;if(!this.window){this.pending=null;return;}
    const w=this.window;this.reset();
    if(this.now()>=w.until||!w.chat()||!(e.target instanceof Element)||e instanceof MouseEvent&&(e.button!==0||e.ctrlKey||e.altKey||e.shiftKey||e.metaKey))return;
    const v=unique(this.doc);if(v&&v.b.contains(e.target))this.pending={run:w.run,code:v.code,at:this.now()};}
  intervened(){this.pending=null;}
  confirm(run:string,right:boolean){const p=this.pending;this.reset(run);if(p&&p.run===run&&right&&this.now()-p.at<4500)this.learned=p.code;}
  driver(live:()=>boolean):NativeNav|null{
    if(!live())return null;const first=unique(this.doc);if(!first||first.code>=6&&first.code!==this.learned)return null;
    const safe=()=>{if(!live())return false;const v=unique(this.doc);return !!v&&v.b===first.b&&v.code===first.code&&live();};
    return {where:()=>safe()?'chat':'other',safe:step=>step==='menu'&&safe(),savePrompt:()=>false,invoke:step=>{
      if(step!=='menu'||!safe())throw Error('menu changed');first.b.click();}};
  }
}
