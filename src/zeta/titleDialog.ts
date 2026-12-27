// 승인된 제목 수정 직후의 창만 검사한다. 보조 컨트롤은 이름과 입력창과의 관계를 모두 검증하며 절대 누르지 않는다.
import {visibleControl} from './chatMenuOpener';
import {inspectTitleSurface} from './titleProbe';
import {dialogControls as controls,eventConflicts,helperLocation,layoutEvidence,safeLayout,type Layout} from './titleDialogLayout';
import {observedTitleAddon} from './titleObservedAddon';
const titleLabels=['제목','대화 제목','저장된 대화 제목','저장된 대화의 제목','저장된 대화의 제목을 입력해주세요'];
const rawType=(e:Element)=>(e.getAttribute('type')??'text').toLowerCase();
function fieldLabel(input:Element,box:Element){
  const names=[input.getAttribute('aria-label'),input.getAttribute('title')].filter((s):s is string=>s!==null);
  const id=input.getAttribute('aria-labelledby');if(id!==null){
    if(!id||/\s/.test(id))return false;const hits=[...input.ownerDocument.querySelectorAll('[id]')].filter(n=>n.id===id);
    if(hits.length!==1||!box.contains(hits[0])||hits[0].matches(controls)||hits[0].querySelector(controls))return false;names.push(hits[0].textContent??'');}
  return names.every(n=>titleLabels.includes(n.trim()))&&new Set(names.map(n=>n.trim())).size<=1;
}
const prompt='저장된 대화의 제목을 입력해주세요';
const clearNames=['입력값 지우기','입력 내용 지우기','제목 지우기','제목 입력값 지우기','Clear title','Clear input'];
const reasons=['ready','container','control-conflict','container-self','container-ancestor','focus-unverified','container-missing','container-boundary','container-limit','container-content','container-proof','competing','prompt','input-count','input-type','input-readonly','inactive','cancel-count','complete-count','nested','role','label','extra','helper-scope','helper-count','hidden-control','tabindex','mount-incomplete','mount-disabled','mount-unexposed','mount-timeout'] as const;
type Reason=typeof reasons[number];
const cap=(n:number)=>Math.min(128,n);
export function dialogCode(v:unknown){return typeof v==='string'&&reasons.some(r=>v==='dialog-'+r);}
type Detail={layout?:Layout;reason:Reason;visible:number;fields:number;cancel:number;complete:number;extras:number;extraButtons:number;helpers:number;nested:boolean;type:'text'|'other'|'missing'|'multiple';enabled:'yes'|'no'|'unknown'};
const blank=():Detail=>({reason:'container',visible:0,fields:0,cancel:0,complete:0,extras:0,extraButtons:0,helpers:0,nested:false,type:'missing',enabled:'unknown'});
export function dialogNote(raw:unknown){
  if(!raw||typeof raw!=='object')return '';const d=raw as Record<string,unknown>;
  if(!reasons.some(r=>r===d.reason)||typeof d.nested!=='boolean'||typeof d.type!=='string'||!['text','other','missing','multiple'].includes(d.type)||typeof d.enabled!=='string'||!['yes','no','unknown'].includes(d.enabled))return '';
  const keys=['visible','fields','cancel','complete','extras','extraButtons','helpers'] as const;
  if(!keys.every(k=>typeof d[k]==='number'&&Number.isInteger(d[k])&&Number(d[k])>=0&&Number(d[k])<=128))return '';
  const layout=safeLayout(d.layout);
  return ' [title-dialog reason='+d.reason+' '+keys.map(k=>k+'='+d[k]).join(' ')+' nested='+d.nested+' type='+d.type+' enabled='+d.enabled+']'+(layout?' [title-container '+JSON.stringify(layout)+']':'');
}
const state=(e:Element)=>!!e.closest(':disabled,[aria-disabled="true"],[inert]'),busy=(e:Element)=>!!e.closest('[aria-busy="true"]');
function reference(b:Element){
  const id=b.getAttribute('aria-labelledby');if(id===null)return null;if(!id||/\s/.test(id))return '';
  const labels=[...b.ownerDocument.querySelectorAll('[id]')].filter(e=>e.id===id);
  return labels.length===1&&b!==labels[0]&&b.contains(labels[0])&&!labels[0].closest('input,textarea')&&!labels[0].matches(controls)?labels[0].textContent?.trim()??'':'';
}
function semantic(b:Element,allowed:readonly string[],glyph:boolean){
  const words=[b.getAttribute('aria-label'),b.getAttribute('title'),reference(b)].filter((s):s is string=>s!==null).map(s=>s.trim());
  const word=b.textContent?.trim()??'';if(word&&!(glyph&&['×','✕','✖'].includes(word)))words.push(word);
  return words.length>0&&words.every(s=>allowed.includes(s))&&new Set(words).size===1;
}
const named=(b:Element,w:string)=>b.textContent?.trim()===w||[b.getAttribute('aria-label'),b.getAttribute('title'),reference(b)].includes(w);
const tabOK=(e:Element)=>!e.hasAttribute('tabindex')||['0','-1'].includes(e.getAttribute('tabindex')!);
function promptSeen(box:Element){return [box,...box.querySelectorAll('*')].some(e=>[...e.childNodes].some(n=>n.nodeType===3&&n.textContent?.trim().replace(/\s+/g,' ')===prompt)&&visibleControl(e));}
export type FocusProof=(box:Element,wrapper:Element)=>boolean;
export function dialogRoles(box:Element|null,proveFocus?:FocusProof){
  const d=blank();const result={detail:d,field:null as HTMLInputElement|null,action:null as HTMLButtonElement|null,box};const no=(reason:Reason)=>{d.reason=reason;return result;};
  if(!box||!box.isConnected)return no('container-missing');
  if(box.matches('body,html,main,[role="main"]'))return no('container-boundary');
  const boundary=box.matches('html,body,main,[role="main"],form,dialog,[role="dialog"],[aria-modal="true"]')||box.closest('[data-index],form,[inert]');
  if(box.querySelectorAll('*').length>128)return no('container-limit');
  const content=box.querySelector('iframe,form,[data-index]');
  const every=[...box.querySelectorAll(controls)],all=every.filter(visibleControl),fields=all.filter(e=>e.matches('input,textarea,select,[contenteditable],[role="textbox"]'));
  const cancel=all.filter(e=>!fields.includes(e)&&named(e,'취소')),done=all.filter(e=>!fields.includes(e)&&named(e,'완료'));
  const extras=all.filter(e=>!fields.includes(e)&&!cancel.includes(e)&&!done.includes(e));
  d.visible=cap(all.length);d.fields=cap(fields.length);d.cancel=cap(cancel.length);d.complete=cap(done.length);d.extras=cap(extras.length);d.extraButtons=cap(extras.filter(e=>e.matches('button,[role="button"]')).length);
  d.nested=every.some(e=>!!e.querySelector(controls));d.type=!fields.length?'missing':fields.length>1?'multiple':fields[0] instanceof HTMLInputElement&&fields[0].type==='text'&&rawType(fields[0])==='text'?'text':'other';
  d.enabled=all.some(e=>state(e)||busy(e))?'no':all.length?'yes':'unknown';
  // 로컬 표본이 있으면 쓰기 가드의 첫 실패와 무관하게 서로 독립적인 구조를 기록한다.
  const sample=layoutEvidence(box,fields.length===1?fields[0]:undefined,all,extras,h=>semantic(h,clearNames,true),h=>!!reference(h));d.layout=sample.observed;
  const helperRole=(h:Element)=>(h instanceof HTMLButtonElement||h.matches('span[role="button"],div[role="button"]'))&&(!h.hasAttribute('role')||h.getAttribute('role')==='button');
  d.helpers=cap(extras.filter(h=>helperRole(h)&&(!h.hasAttribute('type')||h.getAttribute('type')==='button')&&tabOK(h)&&(h instanceof HTMLButtonElement||h.hasAttribute('tabindex'))&&semantic(h,clearNames,true)&&
    helperLocation(box,fields.length===1?fields[0]:undefined,h)&&!eventConflicts(h).length&&!state(h)&&!h.querySelector(controls)).length);
  if(boundary)return no('container-boundary');if(content)return no('container-content');
  if(!promptSeen(box))return no('prompt');if(every.length!==all.length)return no('hidden-control');if(d.nested)return no('nested');
  if([...box.querySelectorAll('[role]')].some(e=>!all.includes(e)&&!['none','presentation','img','group','heading'].includes(e.getAttribute('role')??'')))return no('role');
  if(sample.hasConflict)return no('control-conflict');if(sample.boxBlocked)return no('container-self');if(sample.ancestorBlocked)return no('container-ancestor');
  if(sample.focusOnly){
    const {box:own,ancestors}=sample.observed,focus=box.parentElement?.parentElement;
    if(own.gate!=='plain'||ancestors.length!==1||ancestors[0].depth!==2||ancestors[0].gate!=='focus-only'||!focus||!proveFocus?.(box,focus))return no('focus-unverified');
  }
  if(all.some(e=>!tabOK(e)))return no('tabindex');
  if(fields.length>1)return no('input-count');if(cancel.length>1)return no('cancel-count');if(done.length>1)return no('complete-count');
  const input=fields[0],primary=[...cancel,...done];
  if(input&&(!(input instanceof HTMLInputElement)||input.type!=='text'||rawType(input)!=='text'||input.form||input.hasAttribute('list')))return no('input-type');
  if(input&&(input.hasAttribute('readonly')||input.getAttribute('aria-readonly')==='true'))return no('input-readonly');
  if(input?.hasAttribute('role')&&input.getAttribute('role')!=='textbox'||primary.some(b=>!(b instanceof HTMLButtonElement)||b.hasAttribute('role')&&b.getAttribute('role')!=='button'))return no('role');
  if(input&&!fieldLabel(input,box))return no('label');
  if(cancel.some(b=>b.textContent?.trim()!=='취소'||!semantic(b,['취소'],false))||done.some(b=>b.textContent?.trim()!=='완료'||!semantic(b,['완료'],false)))return no('label');
  for(const h of extras){
    // 이름 없는 요소는 보조 '동작'이 아니다. 확인 창의 독립 취소/완료 외에는 새 동작 대상을 만들지 않는다.
    if(extras.length===1&&fields.length===1&&cancel.length===1&&done.length===1&&cancel[0]!==done[0]&&
      !primary.some(b=>b.closest('label'))&&observedTitleAddon(box,input,h))continue;
    if(!(h instanceof HTMLButtonElement)&&!h.matches('span[role="button"],div[role="button"]')||h.hasAttribute('role')&&h.getAttribute('role')!=='button')return no('role');
    if(!(h instanceof HTMLButtonElement)&&!h.hasAttribute('tabindex'))return no('tabindex');
    if(h.hasAttribute('type')&&h.getAttribute('type')!=='button')return no('role');
    if(!semantic(h,clearNames,true))return no((h.hasAttribute('aria-labelledby')||h.hasAttribute('title')||h.hasAttribute('aria-label'))?'label':'extra');
    if(!helperLocation(box,input,h))return no('helper-scope');
  }
  if(extras.length>1)return no('helper-count');
  if(extras.some(h=>[...h.parentElement!.querySelectorAll(controls)].some(e=>e!==input&&e!==h)))return no('helper-scope');
  if(extras.some(state)||input&&state(input)||cancel.some(state))return no('inactive');
  // 불완전하지만 다른 동작이 없는 창은 읽기만 반복한다. 입력하려면 매번 모든 조건을 다시 충족해야 한다.
  if(!input||!done[0]||!cancel[0])return no('mount-incomplete');
  if(all.some(busy)||done.some(state))return no('mount-disabled');
  result.field=input as HTMLInputElement;result.action=done[0] as HTMLButtonElement;return no('ready');
}
export function inspectDialog(doc:Document,proveFocus?:FocusProof){
  let box:Element|null=null;const d=inspectTitleSurface(doc,undefined,b=>{box=b;});
  const result=dialogRoles(box,proveFocus);const refuse=(reason:Reason)=>{result.detail.reason=reason;result.field=null;result.action=null;return result;};
  if(d.surfaces>1||d.reason==='competing-surface'||[...doc.querySelectorAll('[role="alert"],[role="alertdialog"]')].some(visibleControl))return refuse('competing');
  if(result.detail.reason==='ready'&&(d.reason!=='structure-observed'||d.screen!=='title-dialog'||!d.promptSeen||!d.unique||!d.native||d.form||d.surface!=='container'||d.edit||d.remove))return refuse('container-proof');
  return result;
}
