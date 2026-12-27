import {dialogRoles} from './titleDialog';
// 실측상 새 div 네 개가 정확한 메뉴와 기존 body 자식 host 사이를 잇는다.
// 기존 host/body는 앵커일 뿐 가림 마스크가 아니다.
const passive=(e:Element)=>e.localName==='div'&&!e.hasAttribute('role')&&
  !e.matches('[tabindex],[contenteditable],[inert],[hidden],[aria-label],[aria-labelledby],[aria-modal],[aria-live]')&&
  ![...e.attributes].some(a=>a.name.startsWith('on'))&&[...e.childNodes].every(n=>n.nodeType!==3||!n.textContent?.trim());
const controls='button,input,textarea,select,a[href],[role="button"],[role="menuitem"],[tabindex],[contenteditable],form,iframe';
type Branch={host:Element;layers:Element[];box:Element;dialog:boolean;short?:boolean;newHost?:boolean;editObjects?:WeakSet<Element>};
const same=(a:Element[],b:Element[])=>a.length===b.length&&a.every((x,i)=>x===b[i]);
export function nestedTitlePortal(doc:Document,old:WeakSet<Element>|null,roots:Element[],owner:Element,frame:Element,button:Element,
    ownerOK:()=>boolean,hits:()=>Array<Element|null>){
  const children=new Map(roots.filter(e=>e.childElementCount<=64).map(e=>[e,[...e.children]]));
  let menuAtEdit:Branch|null=null;let pin:Branch|null=null,expectDialog=false,editBaseline:WeakSet<Element>|null=null;
  function inspect(box:Element,dialog:boolean,samples:Array<Element|null>){
    const layers:Element[]=[];let n=box.parentElement;
    while(n&&n!==doc.body&&old&&!old.has(n)&&layers.length<7){layers.push(n);n=n.parentElement;}
    const reject=(reason:string)=>({reason,layers,value:null as Branch|null});
    if(!old)return reject('baseline-limit');
    if(!ownerOK()||!owner.contains(frame)||!owner.contains(button))return reject('owner-moved');
    if(!doc.body.contains(box)||old.has(box))return reject('surface-old');
    // 실제 제목창의 배경/host는 메뉴의 네 층과 다르다. 정적인 모양이 아니라 수정 직전 표본과 5개 실제 적중점으로 한 번만 인계한다.
    const shade=box.parentElement,shortHost=shade?.parentElement;
    if(dialog&&pin&&shade&&shortHost?.parentElement===doc.body&&box.localName==='div'){
      const shortLayers=[shade],bad=(reason:string)=>({reason,layers:shortLayers,value:null as Branch|null});
      if(!passive(shade)||!passive(shortHost)||shade.children.length!==1||shade.firstElementChild!==box||
        shortHost.contains(owner)||owner.contains(shortHost))return bad('dialog-shape');
      if(!pin.short&&(!expectDialog||!editBaseline||pin.dialog||pin.box.isConnected||pin.layers.some(e=>e.isConnected)))return bad('dialog-transition');
      if(pin.short&&(pin.host!==shortHost||pin.box!==box||pin.layers[0]!==shade))return bad('dialog-swapped');
      const freshHost=pin.short?!!pin.newHost:!roots.includes(shortHost);
      const editObjects=pin.short?pin.editObjects:editBaseline;
      if(!editObjects||editObjects.has(box)||editObjects.has(shade)||freshHost&&editObjects.has(shortHost)||[...box.querySelectorAll('*')].some(e=>editObjects.has(e)))return bad('dialog-reused');
      if(!same([...doc.body.children].filter(e=>!freshHost||e!==shortHost),roots))return bad('competing-root');
      if(freshHost?shortHost.childElementCount!==1:!children.has(shortHost)||!same([...shortHost.children].filter(e=>e!==shade),children.get(shortHost)!))return bad('dialog-host');
      if(!pin.short&&shortHost!==pin.host&&!same([...pin.host.children],children.get(pin.host)??[]))return bad('dialog-transition');
      if(box.querySelectorAll('*').length>128||!dialogRoles(box).action)return bad('surface-controls');
      const now=doc.body.querySelectorAll('*');if(now.length>12000)return bad('baseline-limit');
      if([...now].some(e=>!old.has(e)&&!(freshHost&&e===shortHost)&&!shade.contains(e))||
         [...shade.querySelectorAll('*')].some(e=>old.has(e)))return bad('competing-layer');
      if(samples.length!==5||!samples.some(e=>e===shade)||!samples.every(e=>!!e&&(e===shade||box.contains(e))))return bad('dialog-hits');
      return {reason:'ok',layers:shortLayers,value:{host:shortHost,layers:shortLayers,box,dialog:true,short:true,newHost:freshHost,editObjects}};
    }
    if(pin?.short)return reject('dialog-swapped');
    if(layers.length!==4)return reject('layer-depth');
    if(layers.some(x=>!passive(x)))return reject('layer-kind');
    if(layers.some((x,i)=>x.children.length!==1||x.firstElementChild!==(i?layers[i-1]:box)))return reject('layer-children');
    const host=n,outer=layers[3];if(!host||host.parentElement!==doc.body||!old.has(host)||!children.has(host)||!passive(host)||
      host.contains(owner)||owner.contains(host))return reject('host-origin');
    if(!same([...doc.body.children],roots)||!same([...host.children].filter(e=>e!==outer),children.get(host)!))return reject('competing-root');
    if(box.querySelectorAll('*').length>128)return reject('surface-limit');
    const elems=[...box.querySelectorAll(controls)];
    if((dialog?!dialogRoles(box).action:elems.length!==2||elems.some(e=>!(e instanceof HTMLButtonElement)))||
      [...box.querySelectorAll('*')].some(e=>old.has(e)))return reject('surface-controls');
    const live=doc.body.querySelectorAll('*');if(live.length>12000)return reject('baseline-limit');
    if([...live].some(e=>!old.has(e)&&!outer.contains(e)))return reject('competing-layer');
    if(pin){
      if(host!==pin.host)return reject('host-changed');
      const equal=box===pin.box&&same(layers,pin.layers);
      if(!equal){
        if(!expectDialog||!dialog||pin.dialog||!editBaseline)return reject('phase-change');
        if(box===pin.box||pin.box.isConnected||editBaseline.has(box))return reject('surface-reused');
        if(layers.some((e,i)=>e!==pin!.layers[i]&&(editBaseline!.has(e)||pin!.layers[i].isConnected)))return reject('layer-reused');
      }else if(dialog!==pin.dialog&&!expectDialog)return reject('phase-change');
    }else if(dialog)return reject('phase-change');
    // 다섯 점 모두 같은 네 객체의 검증된 상위 계층(메뉴 바로 위보다 바깥)에 있어야 한다.
    if(samples.length!==5)return reject('hit-count');
    for(const e of samples){
      if(!e)return reject('hit-empty');if(e===host)return reject('hit-host');if(e===doc.body||e===doc.documentElement)return reject('hit-global');
      if(e===layers[0])return reject('hit-inner');if(box.contains(e))return reject('hit-surface');if(e===frame)return reject('hit-frame');
      if(!layers.slice(1).includes(e))return reject(old.has(e)?'hit-old':'hit-other');
    }
    return {reason:'ok',layers,value:{host,layers,box,dialog}};
  }
  return {
    // 이 형태라면 예전 '메뉴 자체가 프레임을 덮는다'는 빠른 경로로 거부를 우회하지 않는다.
    matches(box:Element){let n:Element|null=box;for(let i=0;i<5;i++){n=n?.parentElement??null;if(n?.localName!=='div')return false;}
      return n?.parentElement===doc.body&&!owner.contains(box)&&!n.contains(owner);},
    read:(box:Element,dialog:boolean,samples:Array<Element|null>)=>inspect(box,dialog,samples),
    claim(box:Element){const v=inspect(box,false,hits()).value;if(!v)return false;pin=v;return true;},
    armed(box:Element){if(!pin||pin.dialog||pin.box!==box)return;const all=doc.body.querySelectorAll('*');
      if(all.length<=12000){menuAtEdit=pin;editBaseline=new WeakSet([...all]);expectDialog=true;}},
    bound(box:Element,dialog:boolean){if(!pin)return true;const v=inspect(box,dialog,hits()).value;if(!v)return false;pin=v;
      if(dialog){expectDialog=false;editBaseline=null;}return true;},
    mask:(box:Element,e:Element|null)=>!!e&&pin?.box===box&&(pin.short?e===pin.layers[0]:pin.layers.slice(1).includes(e)),
    transition(box:Element){const shade=box.parentElement,host=shade?.parentElement,baseline=pin?.editObjects??editBaseline;
      if(!menuAtEdit||!baseline||!shade||!host||host.parentElement!==doc.body)return null;
      const age=(e:Element)=>baseline.has(e)?'before-edit':'new-after-edit';
      return {host:host===menuAtEdit.host?'same-menu-host':age(host)==='before-edit'?'other-existing':'new-after-edit',surface:age(box),backdrop:age(shade),menuGone:!menuAtEdit.box.isConnected,layersGone:menuAtEdit.layers.every(v=>!v.isConnected)};},
    pinned:()=>!!pin
  };
}
