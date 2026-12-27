// 외부로 전달할 수 있는 값은 닫힌 분류뿐이다. 문자열 자르기나 원래 접근성 이름 저장은 하지 않는다.
import {inspectTitleSurface} from './titleProbe';
const choices={
  event:['pointerdown','click','touchstart','keydown','wheel','contextmenu','submit','input','other'],
  doc:['top','frame'],phase:['opener','menu','dialog','populated','submitted','stopped','no-writer'],
  button:['native','other'],icon:['svg','img','none'],parent:['header','nav','toolbar','section','div','other'],
  header:['yes','no'],nav:['yes','no'],name:['specific','generic','other','absent'],
  reason:['accepted-down','accepted-click','phase','guard','untrusted','event','modifier-alt','modifier-ctrl','modifier-meta','modifier-shift','button-not-left','nonprimary-down','primary-click-unpaired','pointer-type-invalid','pointer-type-mismatch','pointer-id-invalid','pointer-id-mismatch','key-repeat','key-not-activate','no-button','scope','occluded','pair','expired','control','control-name','name-affordance','scope-limit','scope-boundary','scope-frame','scope-surface','target-outside','continue-duplicate','continue-invalid','continue-missing','back-target','back-duplicate','opener-ambiguous','opener-duplicate','opener-missing','preview-proof','pre-surface','awaiting','no-writer'],
  guard:['valid','guard-lost','run-expired','page-hidden','picker-ownership-lost','frame-replaced','frame-ambiguous','frame-unbound','overlay-obstruction','overlay-proof-missing','unverified'],
  pre:['none','actions','dialog','unknown','multiple'],post:['pending','unobserved','none','actions','unsafe-actions','dialog','unknown','multiple'],
  pair:['none','same','replaced'],request:['valid','invalid'],
  mouseButton:['left','middle','right','other','absent'],primary:['yes','no','absent'],pointerType:['mouse','pen','touch','empty','other','absent'],
  alt:['yes','no','absent'],ctrl:['yes','no','absent'],meta:['yes','no','absent'],shift:['yes','no','absent'],downApproved:['yes','no']
} as const;
type Key=keyof typeof choices;
export type ControlSample={controls:number;target:'yes'|'no';continues:number;menus:number;backs:number;depth:number};
export type TitleInputTrace={ [K in Key]:typeof choices[K][number] } & {counts?:ControlSample};
export type SurfaceKind=TitleInputTrace['pre'];
export function titleScreen(d:Document):SurfaceKind{
  const v=inspectTitleSurface(d);
  if(v.surfaces>1)return 'multiple';
  if(v.reason==='structure-observed')return v.screen==='actions-menu'?'actions':v.screen==='title-dialog'?'dialog':'unknown';
  if(v.reason==='no-visible-markers'&&!d.querySelector('dialog[open],[role="dialog"],[role="alert"],[role="alertdialog"],[role="menu"],[aria-modal="true"]'))return 'none';
  return 'unknown';
}
const flag=(v:unknown)=>v===true?'yes' as const:v===false?'no' as const:'absent' as const;
export function eventTrace(e:Event,scope:'top'|'frame',phase:TitleInputTrace['phase'],guard:string,valid:boolean,pre:SurfaceKind):TitleInputTrace{
  const t=e.target instanceof Element?e.target:null,b=t?.closest('button'),parent=b?.parentElement;
  const raw=(b?.getAttribute('aria-label')||b?.title||b?.textContent||'').trim();
  const kind=choices.event.find(k=>k===e.type)??'other',k=e as Partial<PointerEvent>;
  const pt=k.pointerType;
  return {event:kind,doc:scope,phase,button:b?'native':'other',icon:t?.closest('svg')||b?.querySelector('svg')?'svg':t?.closest('img')||b?.querySelector('img')?'img':'none',
    parent:parent?.matches('header')?'header':parent?.matches('nav,[role="navigation"]')?'nav':parent?.matches('[role="toolbar"]')?'toolbar':parent?.matches('section')?'section':parent?.matches('div')?'div':'other',
    header:b?.closest('header,[role="banner"]')?'yes':'no',nav:b?.closest('nav,[role="navigation"]')?'yes':'no',
    name:!raw?'absent':['저장 대화 옵션','저장된 대화 옵션','대화 옵션','저장 대화 더보기'].includes(raw)?'specific':['더보기','더 보기','옵션','⋮','…'].includes(raw)?'generic':'other',
    mouseButton:k.button===undefined?'absent':k.button===0?'left':k.button===1?'middle':k.button===2?'right':'other',
    primary:flag(k.isPrimary),pointerType:pt===undefined?'absent':pt===''?'empty':pt==='mouse'||pt==='touch'||pt==='pen'?pt:'other',
    alt:flag(k.altKey),ctrl:flag(k.ctrlKey),meta:flag(k.metaKey),shift:flag(k.shiftKey),downApproved:'no',
    reason:'awaiting',guard:choices.guard.find(k=>k===guard)??'unverified',request:valid?'valid':'invalid',pair:'none',pre,post:'pending'};
}
// 송신 문서 분류도 background에서 확인한다. 전체 객체나 알려지지 않은 값은 출력하지 않는다.
export function safeInputNote(value:unknown,doc?:'top'|'frame'){
  if(!value||typeof value!=='object')return '';
  const v=value as Record<string,unknown>,keys=Object.keys(choices) as Key[];
  if(doc&&v.doc!==doc||!keys.every(k=>(choices[k] as readonly unknown[]).includes(v[k])))return '';
  let counts='';
  if(v.counts!==undefined){
    if(!v.counts||typeof v.counts!=='object')return '';
    const c=v.counts as Record<string,unknown>,ck=['controls','continues','menus','backs','depth'] as const;
    if(!ck.every(k=>typeof c[k]==='number'&&Number.isSafeInteger(c[k])&&Number(c[k])>=0&&Number(c[k])<=128)||
      c.target!=='yes'&&c.target!=='no')return '';
    counts=' controls='+c.controls+' target='+c.target+' continues='+c.continues+' menus='+c.menus+' backs='+c.backs+' depth='+c.depth;
  }
  return ' [title-input '+keys.map(k=>k+'='+v[k]).join(' ')+counts+']';
}

export function safePost(value:unknown){return choices.post.find(k=>k!=='pending'&&k===value);}
// 권한은 이미 폐기된 뒤다. 같은 문서의 해당 클릭 뒤 표면만 한 번 분류하고 기한이 지나면 관측 불가로 남긴다.
export function afterInput(doc:Document,e:Event):Promise<TitleInputTrace['post']>{
  return new Promise(resolve=>{
    const b=e.target instanceof Element?e.target.closest('button'):null;
    if(e.type==='click'){setTimeout(()=>resolve(doc.hidden?'unobserved':titleScreen(doc)),0);return;}
    if(!b||e.type!=='pointerdown'){resolve('unobserved');return;}
    const end=()=>{doc.removeEventListener('click',clicked,true);clearTimeout(timer);};
    const clicked=(event:Event)=>{if(!event.isTrusted)return;end();
      if(!(event.target instanceof Element)||!b.contains(event.target)){resolve('unobserved');return;}
      setTimeout(()=>resolve(doc.hidden?'unobserved':titleScreen(doc)),0);};
    const timer=setTimeout(()=>{end();resolve('unobserved');},550);doc.addEventListener('click',clicked,{capture:true,passive:true});
  });
}
