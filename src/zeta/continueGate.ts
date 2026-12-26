import {exposedControl} from './chatMenuOpener';
// 텍스트는 구조 진단에만 쓴다. 이름이 같다고 실행 권한이나 보존 완료를 추정하지 않는다.
export type ContinueShape={labels:0|1|2;nativeButton:boolean;insideList:boolean;insideDialog:boolean;
  disabled:boolean;form:boolean;unexpectedNotice:boolean;preservation:'unverified';control:'unverified'|'verified-structure';reason?:'control-unverified'|'preservation-unverified'};
function shown(e:Element){
  for(let n:Element|null=e;n;n=n.parentElement){const css=e.ownerDocument.defaultView?.getComputedStyle(n);
    if(n.matches('[hidden],[inert],[aria-hidden="true"]')||css?.display==='none'||css?.visibility==='hidden'||css?.opacity==='0')return false;}
  return true;
}
export function inspectContinue(doc:Document):ContinueShape{
  const buttons=[...doc.querySelectorAll('button,[role="button"]')].filter(b=>shown(b)&&(b.getAttribute('aria-label')||b.textContent||'').trim()==='대화 이어하기');
  const one=buttons.length===1?buttons[0]:null,lists=[...doc.querySelectorAll('[data-testid="saved-room-list-scroll"]')].filter(shown);
  const modal='dialog,[role="dialog"],[aria-modal="true"]',dialog=lists.length===1?lists[0].closest(modal):null;
  return {labels:buttons.length===1?1:buttons.length?2:0,nativeButton:one?.localName==='button',insideList:!!one?.closest('[data-testid="saved-room-list-scroll"]'),
    insideDialog:!!dialog&&!!one&&dialog.contains(one),disabled:!!one?.matches(':disabled,[aria-disabled="true"]'),form:!!one?.closest('form')||!!one?.hasAttribute('form'),
    unexpectedNotice:lists.length!==1||[...doc.querySelectorAll('dialog[open],[role="dialog"],[aria-modal="true"],[role="alertdialog"],[role="alert"],[role="menu"]')].some(e=>shown(e)&&e!==dialog),
    preservation:'unverified',control:'unverified'};
}
// 능력은 실제 서비스 실측으로 검증한 어댑터만 공급할 수 있다. 진단 결과나 라벨로 click 함수를 만들지 않는다.
export type NativeProof={preserved:()=>boolean;nativeSaveProtection?:()=>boolean;identified:()=>boolean;clearSurface:()=>boolean;invoke:()=>void};
export class ContinueOnce{
  private spent=false;
  try(proof:NativeProof|null,matched:()=>boolean,live:()=>boolean):'manual'|'started'{
    if(this.spent||!proof||!live()||!matched()||(!proof.preserved()&&proof.nativeSaveProtection?.()!==true)||!proof.identified()||!proof.clearSurface()||!live())return 'manual';
    // 동기 재검증 뒤 먼저 소진한다. DOM 호출 중 예외가 발생해도 자동 재시도하지 않는다.
    this.spent=true;proof.invoke();return 'started';
  }
}

/** 보호 신호는 실측된 공급자만 전달한다. 실제 배포에서는 미공급이며, 목적지 일치와 출발 진행 보존을 혼동하지 않는다. */
export function verifiedFinal(doc:Document,detached:boolean,live:()=>boolean,protection?:{preserved:()=>boolean;nativeSaveProtection:()=>boolean}){
  const inspect=()=>{const shape=inspectContinue(doc);
    if(detached&&shape.labels===1&&shape.nativeButton&&!shape.disabled&&!shape.form&&
      ![...doc.querySelectorAll('[data-testid="saved-room-list-scroll"],dialog[open],[role="dialog"],[role="alertdialog"],[role="alert"],[aria-modal="true"],[role="menu"]')].some(shown))shape.unexpectedNotice=false;
    return shape;};
  const resolve=()=>{const s=inspect();if(!live()||s.labels!==1||!s.nativeButton||s.insideList||s.insideDialog||s.disabled||s.form||s.unexpectedNotice)return null;
    const all=[...doc.querySelectorAll('button,[role="button"],[role="menuitem"],a[href]')].filter(e=>shown(e)&&
      [e.getAttribute('aria-label'),e.textContent,e.getAttribute('title')].some(n=>n?.trim()==='대화 이어하기'));
    if(all.length!==1)return null;const b=all[0];return b instanceof HTMLButtonElement&&!b.form&&
      b.textContent?.trim()==='대화 이어하기'&&[b.title,b.getAttribute('aria-label')].every(n=>!n||n.trim()==='대화 이어하기')&&
      !b.matches('[form],[formaction],[aria-haspopup],[aria-expanded],[aria-labelledby],[aria-pressed],[role]:not([role="button"])')&&
      !b.closest('form,dialog,[role="dialog"],a,[aria-modal="true"],[contenteditable="true"],[aria-busy="true"],[aria-disabled="true"]')&&
      !b.parentElement?.closest('button,[role="button"],[role="menuitem"]')&&!b.querySelector('button,a,input,textarea,select,[role="button"],[role="menuitem"]')&&exposedControl(b)?b:null;};
  const shape=inspect(),first=resolve();if(first)shape.control='verified-structure';
  shape.reason=first?'preservation-unverified':'control-unverified';
  const protectedNow=()=>protection?.preserved()===true||protection?.nativeSaveProtection()===true;
  const proof:NativeProof|null=first?{preserved:()=>protection?.preserved()===true,nativeSaveProtection:()=>protection?.nativeSaveProtection()===true,
    identified:()=>resolve()===first,clearSurface:()=>!inspect().unexpectedNotice,
    invoke:()=>{if(!live()||!protectedNow()||resolve()!==first)throw Error('final changed');first.click();}}:null;
  return {shape,proof};
}
