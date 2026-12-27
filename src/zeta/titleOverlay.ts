import {dialogCode} from './titleDialog';
import {nestedTitlePortal} from './titleNestedPortal';
import {membershipSample} from './titleMembership';
// 검증된 직접 입력에서만 만든다. 클래스명·좌표·z-index만으로 포털 소속을 추측하지 않는다.
const layout=(e:Element)=>e.localName==='div'&&[null,'none','presentation'].includes(e.getAttribute('role'))&&
  !e.matches('[tabindex],[contenteditable],[inert],[hidden],[onclick],[aria-label],[aria-labelledby],[aria-modal],[aria-live]');
const noText=(e:Element)=>[...e.childNodes].every(n=>n.nodeType!==3||!n.textContent?.trim());
export function titlePortal(doc:Document,frame:HTMLIFrameElement,owner:Element,button:Element,samples:()=>Array<Element|null>=()=>[]){
  // 새 body 자식, 또는 입력 전부터 비어 있던 body 자식 아래의 새 레이어만 후보로 삼는다.
  const roots=[...doc.body.children],before=new Set(roots),empty=new Set(roots.filter(e=>layout(e)&&!e.childNodes.length));
  const existing=doc.body.querySelectorAll('*'),oldNodes=existing.length<=12000?new WeakSet([...existing]):null;
  const parent=owner.parentElement,slot=button.parentElement;
  const nested=nestedTitlePortal(doc,oldNodes,roots,owner,frame,button,()=>owner.isConnected&&owner.parentElement===parent&&button.parentElement===slot,samples);
  let pinned:{host:Element;wrapper:Element;shade:Element;surface:Element}|null=null;
  function assess(box:Element){
    const wrapper=box.parentElement,host=wrapper?.parentElement??null;
    // 형제가 여럿이면 어떤 것이 배경인지 고르지 않는다. 적중점 분류는 별도로 보고한다.
    const siblings=wrapper?.children,first=siblings?.[0],shade=siblings?.length===2?(first===box?siblings[1]:first)??null:null;
    const gates={
      baseline:!oldNodes?'limit':oldNodes.has(box)?'old':'ok',
      owner:!owner.isConnected?'disconnected':owner.parentElement!==parent||!owner.contains(frame)||!owner.contains(button)||button.parentElement!==slot?'moved':'ok',
      wrapper:!wrapper?'missing':oldNodes?.has(wrapper)?'old':!layout(wrapper)?'layout':!noText(wrapper)?'text':wrapper.children.length!==2?'children':'ok',
      host:!host?'missing':host===doc.body?(wrapper&&!before.has(wrapper)?'ok':'old'):!empty.has(host)?'origin':host.parentElement!==doc.body?'moved':host.children.length!==1?'occupied':!layout(host)?'layout':!noText(host)?'text':'ok',
      shade:!shade?'missing':oldNodes?.has(shade)?'old':!layout(shade)?'layout':shade.childNodes.length?'occupied':
        !['fixed','absolute'].includes(getComputedStyle(shade).position)?'position':getComputedStyle(shade).pointerEvents==='none'?'pointer':
        [...shade.attributes].some(a=>a.name.startsWith('on'))?'handlers':'ok',
      bound:!pinned?'ok':pinned.host!==host?'host-changed':pinned.wrapper!==wrapper?'wrapper-changed':pinned.shade!==shade?'shade-changed':
        pinned.surface!==box&&(pinned.surface.isConnected||!box.querySelector('input[type="text"],input:not([type])'))?'surface-changed':'ok'};
    return {wrapper,host,shade,gates};
  }
  function find(box:Element){
    const {wrapper,host,shade,gates}=assess(box);
    return wrapper&&host&&shade&&Object.values(gates).every(g=>g==='ok')?{host,wrapper,shade,surface:box}:null;
  }
  return {
    // 관찰은 claim/bound/pinned를 쓰지 않는다. 후보인 형제와 이미 증명된 배경은 별개다.
    read(box:Element,screen:string,hits:()=>Array<Element|null>){const {shade,gates}=assess(box),points=hits(),extra=nested.read(box,screen==='title-dialog',points);return membershipSample(doc,box,screen,
      {owner,button,frame,ownerParent:parent,slot,old:oldNodes,shade,verifiedShade:pinned?.shade??null,pinned:!!pinned||nested.pinned(),gates,hits:()=>points,nested:extra.reason,layers:extra.layers,transition:screen==='title-dialog'?nested.transition(box):null});},
    // 다섯 프레임 표본까지 확인한 뒤에만 실제 레이어를 기억한다.
    claim(box:Element,covered:(mask:(e:Element|null)=>boolean)=>boolean){
      if(nested.pinned())return nested.bound(box,false);const p=find(box);if(!p)return !pinned&&nested.claim(box);if(!covered(e=>!!e&&(box.contains(e)||e===p.shade)))return false;pinned=p;return true;
    },
    nested:(box:Element)=>nested.pinned()||nested.matches(box),
    candidate:(box:Element)=>!!find(box),
    focusAllowed:nested.focusAllowed,
    editing:(box:Element)=>nested.armed(box),
    mask(box:Element,e:Element|null){if(nested.pinned())return nested.mask(box,e);const p=pinned&&find(box);return !!p&&e===p.shade;},
    bound(box:Element,dialog=false){if(nested.pinned())return nested.bound(box,dialog);if(!pinned)return true;const now=find(box);if(!now)return false;pinned=now;return true;},
    pinned:()=>!!pinned||nested.pinned()
  };
}

export const topReject=['top-request','top-structure','top-competing','top-membership','top-stage','obstruction','frame-replaced','frame-ambiguous'] as const;
export const childReject=['child-request','child-hidden','child-marks','child-notice','child-surface','child-capture','child-screen','child-id-different','child-id-insufficient'] as const;
export function overlayCode(part:'top'|'child',value:unknown){
  const allowed:readonly string[]=part==='top'?topReject:childReject;
  return typeof value==='string'&&(allowed.includes(value)||part==='top'&&dialogCode(value))?value:part+'-response';
}
