import {neutralFocus} from './titleDialogLayout';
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
  // 기존 focus는 '이전 객체'라는 이유만으로 신뢰하지 않는다. 초기/편집 직전 둘 다 비어 있던
  // 동일 슬롯의 중립 DIV만 후보가 된다. 외부 확장 표시 bis_skin_checked는 증거로 쓰지 않는다.
  const quiet=(e:Element)=>e.localName==='div'&&neutralFocus(e)&&
    [...e.childNodes].every(n=>n.nodeType===3&&!n.textContent?.trim());
  const shape=(e:Element)=>JSON.stringify(['tabindex','class','id','style'].map(k=>e.getAttribute(k)));
  const initial=new WeakMap<Element,string>(),atEdit=new WeakSet<Element>();
  if(old)for(const peers of children.values())for(const e of peers)if(old.has(e)&&quiet(e))initial.set(e,shape(e));
  // BODY > host > [focus] > shade > dialog. focus는 오직 현재 편집에서 증명한 객체이며 마스크가 아니다.
  function shortPath(box:Element){
    const shade=box.parentElement,middle=shade?.parentElement;if(!shade||!middle)return null;
    if(middle.parentElement===doc.body)return {shade,host:middle,focus:null,outer:shade};
    if(middle.parentElement?.parentElement===doc.body&&middle.localName==='div'&&middle.hasAttribute('tabindex'))
      return {shade,host:middle.parentElement,focus:middle,outer:middle};
    return null;
  }
  type Path=NonNullable<ReturnType<typeof shortPath>>;
  const attrs=(e:Element,names:string[])=>e instanceof HTMLElement&&e.onclick===null&&[...e.attributes].every(a=>!a.namespaceURI&&names.includes(a.name));
  function shortProof(box:Element,path:Path,samples:Array<Element|null>){
    const {shade,host,focus,outer}=path,layers=focus?[shade,focus]:[shade];
    const bad=(reason:string)=>({reason,layers,value:null as Branch|null});
    if(!old||!pin||!ownerOK()||!owner.contains(frame)||!owner.contains(button)||!doc.body.contains(box)||old.has(box))return bad('owner-moved');
    if(box.localName!=='div'||!passive(shade)||!passive(host)||shade.childElementCount!==1||shade.firstElementChild!==box||host.contains(owner)||owner.contains(host))return bad('dialog-shape');
    if(focus&&(!neutralFocus(focus)||focus.childElementCount!==1||focus.firstElementChild!==shade||
      [...focus.childNodes].some(n=>n.nodeType===3&&n.textContent?.trim())||
      !attrs(host,['class','style','id','bis_skin_checked'])||
      !attrs(shade,['class','style','data-sentry-element','data-sentry-component','data-sentry-source-file','bis_skin_checked'])||
      !attrs(box,['class','style','data-sentry-element','data-sentry-source-file','bis_skin_checked'])))return bad('dialog-shape');
    if(!pin.short&&(!expectDialog||!editBaseline||pin.dialog||pin.box.isConnected||pin.layers.some(e=>e.isConnected)))return bad('dialog-transition');
    if(pin.short&&(pin.host!==host||pin.box!==box||!same(pin.layers,layers)))return bad('dialog-swapped');
    const freshHost=pin.short?!!pin.newHost:!roots.includes(host),editObjects=pin.short?pin.editObjects:editBaseline;
    const reused=!!focus&&!!editObjects&&(old.has(focus)||editObjects.has(focus));
    if(!editObjects||old.has(shade)||editObjects.has(shade)||editObjects.has(box)||freshHost&&editObjects.has(host)||
      reused&&(host!==menuAtEdit?.host||!atEdit.has(focus!)||initial.get(focus!)!==shape(focus!))||
      [...box.querySelectorAll('*')].some(e=>old.has(e)||editObjects.has(e)))return bad('dialog-reused');
    if(!same([...doc.body.children].filter(e=>!freshHost||e!==host),roots))return bad('competing-root');
    // 기존 focus는 host의 원래 자식이므로 비교에서 빼지 않는다. 새 outer만 제외한다.
    const peers=[...host.children];
    if(freshHost?host.childElementCount!==1:!children.has(host)||!same(reused?peers:peers.filter(e=>e!==outer),children.get(host)!))return bad('dialog-host');
    if(!pin.short&&host!==pin.host&&!same([...pin.host.children],children.get(pin.host)??[]))return bad('dialog-transition');
    if(box.querySelectorAll('*').length>128)return bad('surface-limit');
    const now=doc.body.querySelectorAll('*');if(now.length>12000)return bad('baseline-limit');
    if([...now].some(e=>!old.has(e)&&!(freshHost&&e===host)&&!outer.contains(e))||[...outer.querySelectorAll('*')].some(e=>old.has(e)))return bad('competing-layer');
    if(samples.length!==5||!samples.some(e=>e===shade)||!samples.every(e=>!!e&&(e===shade||box.contains(e))))return bad('dialog-hits');
    return {reason:'ok',layers,value:{host,layers,box,dialog:true,short:true,newHost:freshHost,editObjects}};
  }
  function inspect(box:Element,dialog:boolean,samples:Array<Element|null>){
    const layers:Element[]=[];let n=box.parentElement;
    while(n&&n!==doc.body&&old&&!old.has(n)&&layers.length<7){layers.push(n);n=n.parentElement;}
    const reject=(reason:string)=>({reason,layers,value:null as Branch|null});
    if(!old)return reject('baseline-limit');
    if(!ownerOK()||!owner.contains(frame)||!owner.contains(button))return reject('owner-moved');
    if(!doc.body.contains(box)||old.has(box))return reject('surface-old');
    const path=shortPath(box);
    if(dialog&&pin&&path){
      const proof=shortProof(box,path,samples);if(!proof.value)return proof;
      if(!dialogRoles(box,(_,w)=>!!path.focus&&w===path.focus).action)return {...proof,reason:'surface-controls',value:null};
      return proof;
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
    focusAllowed(box:Element,wrapper:Element){const path=shortPath(box);return !!path&&path.focus===wrapper&&!!shortProof(box,path,hits()).value;},
    read:(box:Element,dialog:boolean,samples:Array<Element|null>)=>inspect(box,dialog,samples),
    claim(box:Element){const v=inspect(box,false,hits()).value;if(!v)return false;pin=v;return true;},
    armed(box:Element){if(!pin||pin.dialog||pin.box!==box)return;const all=doc.body.querySelectorAll('*');
      if(all.length<=12000){menuAtEdit=pin;editBaseline=new WeakSet([...all]);expectDialog=true;
        const peers=children.get(pin.host),menuOuter=pin.layers[pin.layers.length-1];
        if(peers&&same([...pin.host.children].filter(e=>e!==menuOuter),peers))
          for(const e of peers)if(initial.has(e)&&quiet(e)&&initial.get(e)===shape(e))atEdit.add(e);
      }},
    bound(box:Element,dialog:boolean){if(!pin)return true;const v=inspect(box,dialog,hits()).value;if(!v)return false;pin=v;
      if(dialog){expectDialog=false;editBaseline=null;}return true;},
    mask:(box:Element,e:Element|null)=>!!e&&pin?.box===box&&(pin.short?e===pin.layers[0]:pin.layers.slice(1).includes(e)),
    transition(box:Element){const path=shortPath(box),shade=path?.shade,host=path?.host,baseline=pin?.editObjects??editBaseline;
      if(!menuAtEdit||!baseline||!shade||!host||host.parentElement!==doc.body)return null;
      const age=(e:Element)=>baseline.has(e)?'before-edit':'new-after-edit';
      return {host:host===menuAtEdit.host?'same-menu-host':age(host)==='before-edit'?'other-existing':'new-after-edit',surface:age(box),backdrop:age(shade),menuGone:!menuAtEdit.box.isConnected,layersGone:menuAtEdit.layers.every(v=>!v.isConnected)};},
    pinned:()=>!!pin
  };
}
