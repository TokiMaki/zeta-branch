// 읽기 전용: DOM, 주소, 입력값과 실제 표시 이름은 결과에 포함하지 않는다.
import {visibleControl} from './chatMenuOpener';
const dialog='dialog[open],[role="dialog"],[role="alertdialog"],[aria-modal="true"],[role="menu"]';
const action='button,[role="button"],[role="menuitem"],a[href],[tabindex="0"]';
const field='input:not([type]),input[type="text"],textarea,[contenteditable="true"]';
const ignored='[data-index],script,style,template,[contenteditable="true"],textarea,input';
const words=['제목 수정','대화 삭제','취소','완료','저장','저장하기','대화 저장','저장 안 함','저장하지 않기','저장하지 않고 이어하기','덮어쓰기','닫기'];
const prompt='저장된 대화의 제목을 입력해주세요';
const cap=(n:number)=>Math.min(n,3);
function shown(e:Element){return !e.closest('dialog:not([open])')&&visibleControl(e);}
function fixed(e:Element){const s=(e.getAttribute('aria-label')||e.textContent||'').trim();return words.includes(s)?s:'';}
function marks(root:Element){
  const els=[...root.querySelectorAll(action)].filter(e=>!e.closest('[data-index]')&&shown(e));
  // 안쪽 span과 바깥 버튼을 같은 동작으로 두 번 세지 않는다.
  const leaves=[...root.querySelectorAll('span,div,li')].filter(e=>!e.childElementCount&&!e.closest(action+','+ignored)&&words.includes(e.textContent?.trim()??'')&&shown(e));
  return [...els,...leaves];
}
function samples(el:Element){return [...el.childNodes].some(n=>n.nodeType===3&&n.textContent?.trim().replace(/\s+/g,' ')===prompt);}
function within(root:Element){
  const all=[root,...root.querySelectorAll('*')];if(all.length>320)return null;
  const parts=marks(root), fields=[...root.querySelectorAll(field)].filter(e=>!e.closest('[data-index]')&&shown(e));
  const hits=(s:string)=>parts.filter(e=>fixed(e)===s);
  const cancel=hits('취소'),complete=hits('완료'),edit=hits('제목 수정'),remove=hits('대화 삭제');
  const recognized=all.some(e=>!e.matches(ignored)&&!e.closest('[data-index]')&&samples(e)&&shown(e));
  if(!recognized&&!(edit.length&&remove.length))return null;
  const buttons=[...cancel,...complete,...edit,...remove], disabled=(e:Element)=>!!e.closest('[aria-disabled="true"],:disabled');
  return {fields:cap(fields.length),fieldType:fields.length===1?(fields[0].localName==='input'?'text-input':fields[0].localName==='textarea'?'textarea':'editable'):'none-or-multiple',
    promptSeen:recognized,edit:cap(edit.length),remove:cap(remove.length),cancel:cap(cancel.length),complete:cap(complete.length),
    menu:!recognized&&!!edit.length&&!!remove.length,unique:recognized?cancel.length===1&&complete.length===1:edit.length===1&&remove.length===1,
    disabled:buttons.some(disabled)||fields.some(disabled),form:!!root.closest('form')||!!root.querySelector('form')||[...buttons,...fields].some(e=>!!e.closest('form')||e.hasAttribute('form')),
    native:buttons.length>0&&buttons.every(e=>e.localName==='button'),surface:root.matches(dialog)?'semantic':'container'};
}
export function inspectTitleSurface(doc:Document,verifiedBox?:(box:Element)=>void,observedBox?:(box:Element)=>void){
  const blank={surfaces:0,menu:false,promptSeen:false,fields:0,fieldType:'none-or-multiple',edit:0,remove:0,cancel:0,complete:0,unique:false,disabled:false,form:false,native:false,surface:'none'};
  if(doc.hidden)return {...blank,screen:'unknown',reason:'hidden-document'};
  const root=doc.body;if(!root)return {...blank,screen:'unknown',reason:'no-body'};
  const semantic=[...root.querySelectorAll(dialog)].filter(shown);
  const anchors=[...root.querySelectorAll(field+(observedBox?',input,textarea,select,[contenteditable]':'')+',button,[role="menuitem"],[role="button"],[tabindex="0"],span,div,li')];
  if(anchors.length>12000)return {...blank,screen:'unknown',reason:'inspection-limit'};
  const candidates=new Map<Element,NonNullable<ReturnType<typeof within>>>();
  const partial=new Set<Element>();
  function add(anchor:Element){
    let e:Element|null=anchor.parentElement;
    let foundPartial=false;
    for(let depth=0;e&&e!==root&&depth<9;depth++,e=e.parentElement){
      if(e===doc.documentElement||e.matches('main,[role="main"],[data-index]')||e.querySelector('[data-index],iframe')&&!e.matches(dialog))break;
      const d=within(e);if(d&&(d.menu||d.promptSeen&&d.fields&&d.cancel&&d.complete)){candidates.set(e,d);return;}
      if(observedBox&&!foundPartial&&d?.promptSeen&&(d.cancel||d.complete)&&(d.fields||e.querySelector('input,textarea,select,[contenteditable]'))){partial.add(e);foundPartial=true;}
      if(e.matches(dialog))break;
    }
  }
  // 화면 전체를 모달로 만들지 않는다. 가시 입력/수정 말단을 시작점으로만 올라간다.
  const seeds=anchors.filter(e=>(e.matches(field)||!!observedBox&&e.matches('input,textarea,select,[contenteditable]')||!e.childElementCount&&e.textContent?.trim()==='제목 수정')&&!e.closest('[data-index]')&&shown(e));
  if(seeds.length>32||semantic.length>8)return {...blank,screen:'unknown',reason:'candidate-limit'};
  seeds.forEach(add);
  for(const s of semantic){if(![...candidates.keys()].some(e=>s.contains(e))){const d=within(s);if(d)candidates.set(s,d);}}
  const kept=[...candidates].filter(([box])=>![...candidates.keys()].some(x=>x!==box&&box.contains(x)));
  if(!kept.length&&partial.size===1&&!semantic.length)observedBox?.([...partial][0]);
  if(kept.length!==1)return {...blank,surfaces:cap(kept.length),screen:'unknown',reason:kept.length?'ambiguous-containers':seeds.length?'no-local-match':'no-visible-markers'};
  const [box,d]=kept[0];const overlap=semantic.some(s=>s!==box&&!s.contains(box));
  const reason=overlap?'competing-surface':!d.unique||d.promptSeen&&d.fields!==1?'ambiguous-or-missing-controls':d.disabled?'disabled-control':d.promptSeen&&d.remove?'mixed-actions':'structure-observed';
  observedBox?.(box);if(reason==='structure-observed')verifiedBox?.(box);
  return {...d,surfaces:1,screen:d.promptSeen?'title-dialog':'actions-menu',reason};
}
export type TitleProbe=ReturnType<typeof inspectTitleSurface>;
