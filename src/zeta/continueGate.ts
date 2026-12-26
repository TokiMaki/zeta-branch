// 텍스트는 구조 진단에만 쓴다. 이름이 같다고 실행 권한이나 보존 완료를 추정하지 않는다.
export type ContinueShape={labels:0|1|2;nativeButton:boolean;insideList:boolean;insideDialog:boolean;
  disabled:boolean;form:boolean;unexpectedNotice:boolean;preservation:'unverified';control:'unverified'};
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
