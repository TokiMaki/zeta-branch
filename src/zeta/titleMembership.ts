// 진단은 쓰기 판정에 전달하지 않는다. DOM에서 얻은 값을 출력하기 전에 작은 어휘로 다시 만든다.
const tags='div span aside section article header nav main button iframe body html dialog ul li svg other none';
const roles='none presentation menu menuitem dialog alertdialog alert button toolbar group navigation banner main list listitem other absent';
const relations='same contains inside adjacent sibling separate unknown';
const identities='empty frame menu shade-candidate verified-shade layer-candidate verified-layer other';
const nestedReasons='ok baseline-limit owner-moved surface-old layer-depth layer-kind layer-children host-origin competing-root surface-limit surface-controls competing-layer host-changed phase-change surface-reused layer-reused dialog-shape dialog-transition dialog-swapped dialog-reused dialog-host dialog-hits hit-count hit-empty hit-host hit-global hit-inner hit-surface hit-frame hit-old hit-other';
const checks='ok unknown missing disconnected moved limit old layout text children origin occupied handlers pointer position host-changed wrapper-changed shade-changed surface-changed';
const clean=(v:unknown,words:string,otherwise='unknown')=>typeof v==='string'&&words.split(' ').includes(v)?v:otherwise;
const dict=(v:unknown):Record<string,unknown>=>v&&typeof v==='object'&&!Array.isArray(v)?v as Record<string,unknown>:{};
const count=(n:unknown,cap=128)=>typeof n==='number'&&Number.isInteger(n)&&n>=0?Math.min(n,cap):null;
const bool=(v:unknown)=>typeof v==='boolean'?v:null;
const list=(v:unknown,n:number)=>Array.isArray(v)?v.slice(0,n):[];
export function safeMembership(v:unknown){
  const r=dict(v);if(r.version!==1)return null;
  const z=dict(r.transition),transition=r.transition&&typeof r.transition==='object'?{host:clean(z.host,'same-menu-host other-existing new-after-edit'),surface:clean(z.surface,'before-edit new-after-edit'),backdrop:clean(z.backdrop,'before-edit new-after-edit'),menuGone:bool(z.menuGone),layersGone:bool(z.layersGone)}:null;
  const gates=dict(r.gates);return {...(transition?{transition}:{}),version:1,newDepth:count(r.newDepth,7),screen:clean(r.screen,'actions-menu title-dialog unknown'),basis:clean(r.basis,'accepted-input frame-only unbound'),
    failedAt:clean(r.failedAt,'top-membership obstruction manual-menu-scope dialog-structure none'),pinned:bool(r.pinned),portalShape:clean(r.portalShape,'eligible rejected unknown'),claimHits:clean(r.claimHits,'matches differs unknown'),relation:clean(r.relation,relations),frameToCommon:count(r.frameToCommon,32),menuToFrameCommon:count(r.menuToFrameCommon,32),ownerToCommon:count(r.ownerToCommon,32),menuToCommon:count(r.menuToCommon,32),
    ownerConnected:bool(r.ownerConnected),buttonConnected:bool(r.buttonConnected),frameConnected:bool(r.frameConnected),
    ownerHasFrame:bool(r.ownerHasFrame),ownerHasButton:bool(r.ownerHasButton),buttonSlot:bool(r.buttonSlot),ownerParent:bool(r.ownerParent),
    parents:list(r.parents,6).map(raw=>{const p=dict(raw);return {tag:clean(p.tag,tags,'other'),role:clean(p.role,roles,'other'),children:count(p.children),age:clean(p.age,'before new unknown')};}),
    gates:{nested:clean(gates.nested,nestedReasons),baseline:clean(gates.baseline,checks),owner:clean(gates.owner,checks),wrapper:clean(gates.wrapper,checks),host:clean(gates.host,checks),shade:clean(gates.shade,checks),bound:clean(gates.bound,checks)},
    adjacentLocal:bool(r.adjacentLocal),menuToShade:clean(r.menuToShade,relations),parentToShade:clean(r.parentToShade,relations),
    hits:list(r.hits,5).map(raw=>{const h=dict(raw);return {layer:count(h.layer,7),tag:clean(h.tag,tags,'other'),role:clean(h.role,roles,'other'),member:clean(h.member,identities,'other'),menuParentToHit:clean(h.menuParentToHit,relations),shadeToHit:clean(h.shadeToHit,relations)};})};
}
export function safeMembershipPair(v:unknown){const r=dict(v);return {current:safeMembership(r.current),lastFailure:safeMembership(r.lastFailure)};}
function relation(a:Element|null,b:Element|null){return !a||!b?'unknown':a===b?'same':a.contains(b)?'contains':b.contains(a)?'inside':
  a.nextElementSibling===b||a.previousElementSibling===b?'adjacent':a.parentElement&&a.parentElement===b.parentElement?'sibling':'separate';}
function shared(a:Element|null,b:Element|null){
  const seen=new Map<Element,number>();for(let n=a,i=0;n&&i<=32;n=n.parentElement,i++)seen.set(n,i);
  for(let n=b,i=0;n&&i<=32;n=n.parentElement,i++){const d=seen.get(n);if(d!==undefined)return [d,i];}return [null,null];}
const tag=(e:Element|null)=>e?clean(e.localName,tags,'other'):'none';
const role=(e:Element|null)=>e?clean(e.getAttribute('role')??'absent',roles,'other'):'absent';
export type ProbeContext={owner:Element;button:Element;frame:HTMLIFrameElement;ownerParent:Element|null;slot:Element|null;old:WeakSet<Element>|null;
  transition?:unknown;nested?:string;layers?:Element[];shade:Element|null;verifiedShade:Element|null;pinned:boolean;gates:Record<string,string>;hits:()=>Array<Element|null>};
export function membershipSample(doc:Document,box:Element,screen:string,c?:ProbeContext,fr?:{frame:HTMLIFrameElement;hits:()=>Array<Element|null>}){
  const owner=c?.owner??null,frame=c?.frame??fr?.frame,shade=c?.shade??(box.parentElement?.childElementCount===2?[...box.parentElement.children].find(e=>e!==box)??null:null);const [frameToCommon,menuToFrameCommon]=shared(frame??null,box);const [ownerToCommon,menuToCommon]=shared(owner,box);const parents=[];
  for(let n=box.parentElement;n&&parents.length<6;n=n.parentElement)parents.push({tag:tag(n),role:role(n),children:n.childElementCount,
    age:!c||!c.old?'unknown':n===doc.documentElement||n===doc.body||c.old.has(n)?'before':'new'});
  const hits=(c??fr)?.hits()??[],shape=c?Object.values(c.gates).every(v=>v==='ok'):null;const nestedOK=c?.nested==='ok';const localHit=(e:Element|null)=>!!e&&(box.contains(e)||e===shade);
  return safeMembership({version:1,transition:c?.transition,failedAt:'none',pinned:c?.pinned,newDepth:c?.layers?.length,portalShape:nestedOK?'eligible':shape===null?'unknown':shape?'eligible':'rejected',claimHits:nestedOK?'matches':c?.nested?.startsWith('hit-')?'differs':!shape||hits.length!==5?'unknown':hits.some(localHit)&&hits.every(e=>e===frame||localHit(e))?'matches':'differs',basis:c?'accepted-input':fr?'frame-only':'unbound',screen,frameToCommon,menuToFrameCommon,relation:relation(owner,box),ownerToCommon,menuToCommon,
    ownerConnected:owner?.isConnected,buttonConnected:c?.button.isConnected,frameConnected:frame?.isConnected,ownerHasButton:c&&owner?.contains(c.button),
    ownerHasFrame:c&&owner?.contains(c.frame),ownerParent:c&&owner?.parentElement===c.ownerParent,buttonSlot:c&&c.button.parentElement===c.slot,parents,
    gates:{...c?.gates,nested:c?.nested},adjacentLocal:c&&c.ownerParent!==doc.body&&relation(owner,box)==='adjacent',menuToShade:relation(box,shade),parentToShade:relation(box.parentElement,shade),
    hits:hits.map(e=>({layer:c?.layers&&e&&c.layers.includes(e)?c.layers.indexOf(e)+1:null,tag:tag(e),role:role(e),member:!e?'empty':e===frame?'frame':box.contains(e)?'menu':e===c?.verifiedShade?'verified-shade':e===shade?'shade-candidate':c?.layers?.includes(e)?c.pinned&&nestedOK?'verified-layer':'layer-candidate':'other',menuParentToHit:relation(box.parentElement,e),shadeToHit:relation(shade,e)}))});
}
export type Membership=NonNullable<ReturnType<typeof safeMembership>>;
