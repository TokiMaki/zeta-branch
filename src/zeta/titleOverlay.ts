// 검증된 직접 입력에서만 만든다. 클래스명·좌표·z-index만으로 포털 소속을 추측하지 않는다.
const layout=(e:Element)=>e.localName==='div'&&[null,'none','presentation'].includes(e.getAttribute('role'))&&
  !e.matches('[tabindex],[contenteditable],[inert],[hidden],[onclick],[aria-label],[aria-labelledby],[aria-modal],[aria-live]');
const noText=(e:Element)=>[...e.childNodes].every(n=>n.nodeType!==3||!n.textContent?.trim());
export function titlePortal(doc:Document,frame:HTMLIFrameElement,owner:Element,button:Element){
  // 새 body 자식, 또는 입력 전부터 비어 있던 body 자식 아래의 새 레이어만 후보로 삼는다.
  const roots=[...doc.body.children],before=new Set(roots),empty=new Set(roots.filter(e=>layout(e)&&!e.childNodes.length));
  const existing=doc.body.querySelectorAll('*'),oldNodes=existing.length<=12000?new WeakSet([...existing]):null;
  const parent=owner.parentElement,slot=button.parentElement;
  let pinned:{host:Element;wrapper:Element;shade:Element;surface:Element}|null=null;
  function find(box:Element){
    if(!owner.isConnected||owner.parentElement!==parent||!owner.contains(frame)||!owner.contains(button)||button.parentElement!==slot)return null;
    const wrapper=box.parentElement;if(!oldNodes||oldNodes.has(box)||!wrapper||oldNodes.has(wrapper)||!layout(wrapper)||!noText(wrapper)||wrapper.children.length!==2)return null;
    const host=wrapper.parentElement;if(!host||!(host===doc.body&&!before.has(wrapper)||empty.has(host)&&host.parentElement===doc.body&&host.children.length===1&&layout(host)&&noText(host)))return null;
    const shade=[...wrapper.children].find(e=>e!==box);
    if(!shade||oldNodes.has(shade)||!layout(shade)||shade.childNodes.length||!['fixed','absolute'].includes(getComputedStyle(shade).position)||
      getComputedStyle(shade).pointerEvents==='none'||[...shade.attributes].some(a=>a.name.startsWith('on')))return null;
    if(pinned&&(pinned.host!==host||pinned.wrapper!==wrapper||pinned.shade!==shade||pinned.surface!==box&&(pinned.surface.isConnected||!box.querySelector('input[type="text"],input:not([type])'))))return null;
    return {host,wrapper,shade,surface:box};
  }
  return {
    // 다섯 프레임 표본까지 확인한 뒤에만 실제 레이어를 기억한다.
    claim(box:Element,covered:(mask:(e:Element|null)=>boolean)=>boolean){
      const p=find(box);if(!p||!covered(e=>!!e&&(box.contains(e)||e===p.shade)))return false;pinned=p;return true;
    },
    candidate:(box:Element)=>!!find(box),
    mask(box:Element,e:Element|null){const p=pinned&&find(box);return !!p&&e===p.shade;},
    bound(box:Element){if(!pinned)return true;const now=find(box);if(!now)return false;pinned=now;return true;},
    pinned:()=>!!pinned
  };
}

export const topReject=['top-request','top-structure','top-competing','top-membership','top-stage','obstruction','frame-replaced','frame-ambiguous'] as const;
export const childReject=['child-request','child-hidden','child-marks','child-notice','child-surface','child-capture','child-screen','child-id-different','child-id-insufficient'] as const;
export function overlayCode(part:'top'|'child',value:unknown){
  const allowed:readonly string[]=part==='top'?topReject:childReject;
  return typeof value==='string'&&allowed.includes(value)?value:part+'-response';
}
