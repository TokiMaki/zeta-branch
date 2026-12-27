import {visibleControl} from './chatMenuOpener';
import {semanticPreviewBack} from './previewReturn';
import {unrelated} from './titleFrames';
import type {ControlSample,TitleInputTrace} from './titleInput';

export const interact='button,[role="button"],[role="menuitem"],a[href],select,textarea,input,[contenteditable="true"],[tabindex="0"]';
export const specific=['저장 대화 옵션','저장된 대화 옵션','대화 옵션','저장 대화 더보기'];
export const names=[...specific,'더보기','더 보기','옵션','⋮','…'];
// aria-labelledby는 같은 버튼 안의 고유 단일 이름 요소만 해석한다. 이름이나 HTML은 진단으로 반환하지 않는다.
export function explicitName(b:HTMLButtonElement){
  const ref=b.getAttribute('aria-labelledby');if(ref===null)return (b.getAttribute('aria-label')||b.title||b.textContent||'').trim();
  if(!ref||/\s/.test(ref))return '';
  const hits=[...b.ownerDocument.querySelectorAll('[id]')].filter(v=>v.id===ref);
  return hits.length===1&&b.contains(hits[0])&&hits[0]!==b&&!hits[0].matches(interact)?hits[0].textContent?.trim()??'':'';
}

type Why=TitleInputTrace['reason'];
const notice='[data-testid="saved-room-list-scroll"],[role="menu"],dialog[open],[role="alert"],[role="alertdialog"],[role="dialog"],[aria-modal="true"]';
const boundary='body,html,main,[role="main"],header,nav,[role="application"],[role="banner"],[role="navigation"],[data-index],form';
const finalName='대화 이어하기';
const fields=(e:Element)=>[e.getAttribute('aria-label'),e.getAttribute('title'),e.textContent].map(v=>v?.trim()??'');
const candidate=(e:Element)=>e.getAttribute('aria-haspopup')==='menu'||fields(e).some(n=>names.includes(n))||
  e instanceof HTMLButtonElement&&names.includes(explicitName(e))||e.querySelectorAll('svg circle').length===3;
const emptyIcon=(e:Element)=>!!e.querySelector('svg,img')&&fields(e).every(v=>!v)&&!e.hasAttribute('aria-labelledby');

// 원본 프레임에서만 짧게 올라간다. 미리보기의 경계를 이미 찾으면 다른 화면의 헤더를 찾으러 넘어가지 않는다.
export function previewControls(doc:Document,frame:HTMLIFrameElement|null,target:HTMLButtonElement|null,
  reject:(why:Why)=>void,sample?:(s:ControlSample)=>void){
  const no=(why:Why)=>{reject(why);return null;};
  if(!frame||!doc.contains(frame)||target&&!doc.contains(target))return no('scope-frame');
  if([...doc.querySelectorAll(notice)].some(visibleControl))return no('scope-surface');
  let last:ControlSample|null=null;
  for(let el=frame.parentElement,depth=0;el&&!el.matches(boundary);el=el.parentElement,depth++){
    if(depth>=6||el.querySelectorAll('*').length>128)return no('scope-limit');
    if([...el.querySelectorAll('iframe')].some(f=>f!==frame&&!unrelated(f)))return no('scope-frame');
    const all=[...el.querySelectorAll(interact)].filter(visibleControl);
    const finals=all.filter(e=>fields(e).includes(finalName)),backs=all.filter(e=>e instanceof HTMLButtonElement&&semanticPreviewBack(e));
    const menus=all.filter(e=>!finals.includes(e)&&!backs.includes(e)&&candidate(e));
    const unknown=all.filter(e=>!finals.includes(e)&&!backs.includes(e)&&!menus.includes(e)&&emptyIcon(e));
    const inside=!!target&&all.includes(target);
    last={controls:all.length,target:inside?'yes':'no',continues:finals.length,menus:menus.length,backs:backs.length,depth};sample?.(last);
    if(finals.length>1)return no('continue-duplicate');
    if(menus.length>1)return no('opener-duplicate');
    if(backs.length>1)return no('back-duplicate');
    if(target&&backs.includes(target))return no('back-target');
    if(!finals.length)continue;
    if(target&&!inside||!target&&!menus.length){
      if(el.matches('section,article')||menus.length)return no(target?'target-outside':'opener-missing');
      continue;
    }
    const final=finals[0];if(!(final instanceof HTMLButtonElement)||final.textContent?.trim()!==finalName||
      fields(final).some(n=>n&&n!==finalName)||final.form||final.disabled)return no('continue-invalid');
    const b=target??menus[0];if(!(b instanceof HTMLButtonElement)||b===final||backs.includes(b)||
      menus.length&&menus[0]!==b||unknown.some(e=>e!==b))return no('opener-ambiguous');
    // 이름 없는 기존 수동 입력도 경쟁 메뉴·기능이 없을 때에만 메뉴 출현 검증으로 보낸다.
    if(!menus.length&&(!target||all.some(e=>e!==target&&e!==final&&!backs.includes(e))))return no('opener-ambiguous');
    // 별개의 형제 화면을 합쳐서 프레임·제목 메뉴·이어하기가 있는 것처럼 만들지 않는다.
    const region=(e:Element)=>e.closest('section,article,main,[role="main"]');
    const separate=(a:Element|null,b:Element|null)=>a!==b&&(!a||!b||!a.contains(b)&&!b.contains(a));
    if(separate(region(frame),region(b))||separate(region(frame),region(final))||separate(region(b),region(final)))return no('scope-boundary');
    const bar=b.closest('header,nav,[role="banner"],[role="navigation"],[role="toolbar"]');
    if(bar&&el.parentElement===doc.body&&!el.matches('section,article'))return no('scope-boundary');
    if(bar&&!el.contains(bar)||b.closest('form,a,[data-index],dialog,[role="dialog"],[contenteditable="true"]'))return no('scope-boundary');
    return {root:el,button:b};
  }
  return no(!last?'scope-boundary':target&&last.target==='no'?'target-outside':last.continues===0?'continue-missing':'scope-boundary');
}
