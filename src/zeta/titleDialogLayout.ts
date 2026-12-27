// 진단에는 DOM 문자열을 넣지 않고, 이름/값을 해석한 결과와 제한된 거리만 남긴다.
import {observedTitleAddon} from './titleObservedAddon';
export const dialogControls='button,input,textarea,select,a[href],area[href],summary,iframe,form,[tabindex],[contenteditable],[role="button"],[role="link"],[role="menuitem"],[role="textbox"],[role="checkbox"],[role="switch"],[role="combobox"],[role="radio"],[role="slider"],[onclick]';
const tab=(e:Element)=>{const v=e.getAttribute('tabindex');return v===null?'absent':v==='-1'?'minus-one':v==='0'?'zero':/^\d+$/.test(v)&&Number(v)>0?'positive':'other';};
const tag=(e:Element)=>['button','input','textarea','select','form','a','iframe','div','span','aside','section','label','body','html'].includes(e.localName)?e.localName:'other';
const flags=(e:Element)=>{
  const a:string[]=[];
  if(e.hasAttribute('tabindex'))a.push('tabindex');
  if(e.hasAttribute('tabindex')&&[...e.attributes].some(v=>!v.name.startsWith('on')&&!['id','class','style','tabindex','contenteditable','role','form','formaction','aria-haspopup','aria-pressed','aria-expanded','aria-controls','aria-label','aria-labelledby','aria-live','aria-modal','aria-busy','aria-disabled','inert','hidden','data-index','bis_skin_checked'].includes(v.name)))a.push('other-attribute');
  if([...e.attributes].some(v=>v.name.startsWith('on'))||(e instanceof HTMLElement&&e.onclick!==null))a.push('handler');
  if(e.hasAttribute('contenteditable'))a.push('editable');
  if(e.hasAttribute('role'))a.push('role');
  for(const k of ['form','formaction','aria-haspopup','aria-pressed','aria-expanded','aria-controls','aria-label','aria-labelledby','aria-live','aria-modal','aria-busy','aria-disabled','inert','hidden','data-index'])if(e.hasAttribute(k))a.push(k);
  if(e.matches('a,area,button,input,select,textarea,summary,form,iframe'))a.push('native');
  if(e instanceof HTMLButtonElement&&e.type==='reset')a.push('reset');
  return a;
};
const handler=(e:Element)=>[...e.attributes].some(a=>a.name.startsWith('on'));
export function neutralFocus(e:Element){
  // 음수 탭 순서만으로 안전한 것이 아니다. 동작/의미 속성이 없는 일반 컨테이너로 한정한다.
  return e.matches('div,aside,section')&&tab(e)==='minus-one'&&(e as HTMLElement).onclick===null&&
    [...e.attributes].every(a=>!a.namespaceURI&&['tabindex','class','id','style','bis_skin_checked'].includes(a.name));
}
export function eventConflicts(e:Element){
  const a=['form','formaction','aria-haspopup','aria-pressed','aria-expanded','aria-controls','contenteditable'].filter(k=>e.hasAttribute(k));
  if(handler(e))a.push('handler');if(e.matches('a,form,iframe'))a.push('native');
  if(e.closest('a,form,[contenteditable],[data-index]'))a.push('ancestor-context');
  if(e instanceof HTMLButtonElement&&e.type==='reset')a.push('reset');
  return a;
}
const suspect=(e:Element)=>e.matches(dialogControls+',a,area,[form],[formaction],[aria-haspopup],[aria-expanded],[aria-pressed],[aria-controls]')||handler(e)||(e instanceof HTMLElement&&e.onclick!==null);
type Boundary={depth:number;tag:string;tab:string;flags:string[];gate:string};
type Extra={observedAddon:boolean;tag:string;native:boolean;parent:string;fieldParent:string;commonParent:string;icon:string;role:string;type:string;tab:string;label:string;labelState:string;relation:string;up:number|null;down:number|null;semantic:boolean;scope:boolean};
export type Layout={box:Boundary;ancestors:Boundary[];conflicts:{tag:string;flags:string[]}[];extras:Extra[];overflow:boolean};
function boundary(e:Element,depth:number,focus:boolean):Boundary{return {depth,tag:tag(e),tab:tab(e),flags:flags(e),gate:!suspect(e)?'plain':focus&&neutralFocus(e)?'focus-only':'reject'};}
export function frameLayout(box:Element){
  const own=boundary(box,0,true),ancestors:Boundary[]=[];let blocked=false,n:Element|null=box.parentElement,child=box,chain=true;
  for(let depth=1;n&&depth<=32;depth++,child=n,n=n.parentElement){
    chain=chain&&n.childElementCount===1&&n.firstElementChild===child&&[...n.childNodes].every(x=>x.nodeType!==3||!x.textContent?.trim());
    if(!suspect(n))continue;
    const site=boundary(n,depth,depth<=4&&chain);ancestors.push(site);if(site.gate==='reject')blocked=true;
  }
  if(n)blocked=true;
  return {own,ancestors,blocked,exceeded:!!n};
}
export function helperLocation(box:Element,input:Element|undefined,h:Element){
  const p=h.parentElement,scope=!!p&&!!input&&p===input.parentElement&&p!==box&&p.matches('div,span')&&!p.matches('[role]:not([role="group"])')&&box.contains(p);
  let innerSafe=scope;
  for(let n=p;n&&n!==box;n=n.parentElement)if(suspect(n)){innerSafe=false;break;}
  return innerSafe;
}
function distances(input:Element|undefined,h:Element){
  if(!input)return [null,null];const m=new Map<Element,number>();
  for(let n:Element|null=input,i=0;n&&i<=12;n=n.parentElement,i++)m.set(n,i);
  for(let n:Element|null=h,i=0;n&&i<=12;n=n.parentElement,i++)if(m.has(n))return [m.get(n)!,i];
  return [null,null];
}
export function helperSample(box:Element,input:Element|undefined,h:Element,semantic:boolean,validRef:boolean):Extra{
  const [up,down]=distances(input,h);let common:Element|null=input??null;for(let i=0;up!==null&&i<up&&common;i++)common=common.parentElement;
  const label=h.hasAttribute('aria-labelledby')?'reference':h.hasAttribute('aria-label')?'aria':h.hasAttribute('title')?'title':h.textContent?.trim()&&!['×','✕','✖'].includes(h.textContent.trim())?'text':'glyph-or-absent';
  const r=h.getAttribute('role'),t=h.getAttribute('type');
  return {observedAddon:observedTitleAddon(box,input,h),tag:tag(h),native:h instanceof HTMLButtonElement,parent:h.parentElement?tag(h.parentElement):'none',fieldParent:input?.parentElement?tag(input.parentElement):'none',commonParent:up===null||!common?'none':tag(common),icon:h.querySelector('svg')?'svg':'none',role:r===null?'absent':r==='button'?'button':'other',type:t===null?'absent':['button','submit','reset'].includes(t)?t:'other',tab:tab(h),label,
    labelState:semantic?'clear':h.hasAttribute('aria-labelledby')&&!validRef?'invalid-reference':label==='glyph-or-absent'?'unknown':([h.getAttribute('aria-label'),h.getAttribute('title'),(!['×','✕','✖'].includes(h.textContent?.trim()??'')?h.textContent:null)].filter(v=>v?.trim()).map(v=>v!.trim()).filter((v,i,a)=>a.indexOf(v)===i).length>1?'conflicting':'unrecognized'),
    relation:!input?'unknown':input.parentElement===h.parentElement?'same-parent':input.contains(h)?'in-field':h.contains(input)?'contains-field':'separate',up,down,semantic,scope:helperLocation(box,input,h)};
}
// 진단 IPC는 입력 객체를 그대로 직렬화하지 않는다. 고정 키·열거·범위만 복사한다.
const terms=(v:unknown,allowed:string)=>typeof v==='string'&&allowed.split(' ').includes(v)?v:'unknown';
const obj=(v:unknown):Record<string,unknown>=>v&&typeof v==='object'&&!Array.isArray(v)?v as Record<string,unknown>:{};
const num=(v:unknown,n:number)=>typeof v==='number'&&Number.isInteger(v)&&v>=0&&v<=n?v:null;
const yes=(v:unknown)=>typeof v==='boolean'?v:null;
const arr=(v:unknown,max:number)=>Array.isArray(v)?v.slice(0,max):[];
const tags='button input textarea select form a iframe div span aside section label body html none other',tabs='absent minus-one zero positive other';
const attrs='tabindex handler editable role form formaction aria-haspopup aria-pressed aria-expanded aria-controls aria-label aria-labelledby aria-live aria-modal aria-busy aria-disabled inert hidden data-index native reset contenteditable ancestor-context other-attribute';
export function safeLayout(raw:unknown){
  const o=obj(raw);if(!o.box||!Array.isArray(o.ancestors)||!Array.isArray(o.conflicts)||!Array.isArray(o.extras))return null;
  const af=(v:unknown)=>arr(v,24).map(a=>terms(a,attrs));
  const boundary=(v:unknown)=>{const b=obj(v);return {depth:num(b.depth,32),tag:terms(b.tag,tags),tab:terms(b.tab,tabs),flags:af(b.flags),gate:terms(b.gate,'plain focus-only reject')};};
  return {box:boundary(o.box),ancestors:arr(o.ancestors,6).map(boundary),conflicts:arr(o.conflicts,6).map(v=>{const b=obj(v);return {tag:terms(b.tag,tags),flags:af(b.flags)};}),extras:arr(o.extras,6).map(v=>{
    const h=obj(v);return {observedAddon:yes(h.observedAddon),tag:terms(h.tag,tags),native:yes(h.native),parent:terms(h.parent,tags),fieldParent:terms(h.fieldParent,tags),commonParent:terms(h.commonParent,tags),icon:terms(h.icon,'svg none'),role:terms(h.role,'absent button other'),type:terms(h.type,'absent button submit reset other'),tab:terms(h.tab,tabs),label:terms(h.label,'reference aria title text glyph-or-absent'),labelState:terms(h.labelState,'clear invalid-reference unknown conflicting unrecognized'),relation:terms(h.relation,'same-parent in-field contains-field separate unknown'),up:num(h.up,12),down:num(h.down,12),semantic:yes(h.semantic),scope:yes(h.scope)};}),overflow:yes(o.overflow)};
}
export function layoutEvidence(box:Element,input:Element|undefined,all:Element[],extras:Element[],semantic:(e:Element)=>boolean,validRef:(e:Element)=>boolean){
  const layout=frameLayout(box);
  const conflicts=all.map(e=>({tag:tag(e),flags:eventConflicts(e)})).filter(c=>c.flags.length);
  const observed:Layout={box:layout.own,ancestors:layout.ancestors.slice(0,6),conflicts:conflicts.slice(0,6),extras:extras.slice(0,6).map(h=>helperSample(box,input,h,semantic(h),validRef(h))),
    overflow:layout.exceeded||layout.ancestors.length>6||conflicts.length>6||extras.length>6};
  return {observed,hasConflict:conflicts.length>0,boxBlocked:layout.own.gate==='reject',ancestorBlocked:layout.blocked,focusOnly:layout.own.gate==='focus-only'||layout.ancestors.some(a=>a.gate==='focus-only')};
}
