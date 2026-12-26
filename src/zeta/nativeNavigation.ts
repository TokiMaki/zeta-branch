// 도메인 버튼 추측 금지: 표준 접근성 정보는 진단 전용이며 실행 선택자로 사용하지 않는다.
import type {NativeProof} from './continueGate';
export type Step='menu'|'list'|'back';
export type NativeNav={where:()=> 'chat'|'menu'|'preview'|'other';safe:(step:Step)=>boolean;invoke:(step:Step)=>void;
  savePrompt:()=>boolean;finalProof?:()=>NativeProof|null};
// 검증된 버전이 없으면 자동 선택하지 않는다. 실측 뒤 좁은 어댑터를 이 경계에서만 공급한다.
// 실제 사용자가 확인한 다섯 동작이 한 그룹 안에 모두 있을 때에만 읽기용 목록 진입을 허용한다.
export function verifiedNavigation(doc:Document):NativeNav|null{
  const first=inspectMenu(doc).proof;if(!first)return null;
  const current=()=>{const next=inspectMenu(doc).proof;return !!next&&next.box===first.box&&next.button===first.button;};
  const safe=(step:Step)=>step==='list'&&current()&&uncovered(first.button);
  return {where:()=>current()?'menu':'other',safe,savePrompt:()=>false,invoke:step=>{
    if(!safe(step))throw Error('menu changed');first.button.click();
  }};
}
export class NavGate{
  private done=new Set<string>();
  attempt(driver:NativeNav|null,back:number|null,live:()=>boolean):'manual'|'started'|'waiting'{
    if(!driver||!live())return 'manual';
    const where=driver.where(),step=back===null?(where==='chat'?'menu':where==='menu'?'list':null):where==='preview'?'back':null;
    if(!step||!driver.safe(step)||driver.savePrompt()||!live())return 'manual';
    const key=step==='back'?step+back:step;if(this.done.has(key))return 'waiting';
    this.done.add(key);driver.invoke(step);return 'started';
  }
}
const modal='dialog[open],[role="dialog"],[role="alertdialog"],[aria-modal="true"]';
const attention=modal+',[role="alert"]';
const list='[data-testid="saved-room-list-scroll"]';
function shown(e:Element){for(let n:Element|null=e;n;n=n.parentElement){const s=n.ownerDocument.defaultView?.getComputedStyle(n);
  if(n.matches('[inert],[hidden],[aria-hidden="true"]')||s?.display==='none'||s?.visibility==='hidden'||s?.visibility==='collapse'||s?.opacity==='0')return false;}return true;}
const controls='button,[role="button"],[role="menuitem"]';
const names=['새로하기','이어하기','대화 프로필','책갈피 목록','대화 삭제'] as const;
const cap=(n:number,limit=8)=>Math.min(n,limit);
function wholeCategory(e:Element){
  const aria=e.getAttribute('aria-label')?.trim(),body=e.textContent?.trim();
  if(aria&&body&&aria!==body)return -1;
  return names.findIndex(x=>x===(aria||body));
}
function uncovered(b:Element){
  const d=b.ownerDocument,w=d.defaultView;if(!b.isConnected||!w||typeof d.elementFromPoint!=='function')return false;
  const rect=b.getBoundingClientRect(),l=Math.max(0,rect.left),r=Math.min(w.innerWidth,rect.right),t=Math.max(0,rect.top),bt=Math.min(w.innerHeight,rect.bottom);
  if(r-l<2||bt-t<2)return false;const hit=d.elementFromPoint((l+r)/2,(t+bt)/2);return !!hit&&b.contains(hit);
}
// 큰 메뉴에서 자동화 근거가 되는 것은 항목 수/위치가 아니라 다섯 개의 독립 native button과 고유한 말단 span이다.
const companionNames=new Set(['충전','비공개로 전환','신고 및 오류제보','대화 캡처','선택지','대화방 나가기']);
const confirmations=new Set(['저장','저장하기','대화 저장','저장 후 이어하기','저장하지 않고 이어하기','덮어쓰기','덮어쓰기 확인','확인','취소','예','아니오','삭제 확인','대화 이어하기','저장 안 함','저장하지 않기']);
function category(e:Element){
  const whole=wholeCategory(e);if(whole>=0)return whole;
  if(e.localName!=='button')return -1;
  const leaves=[...e.children].filter(x=>x.localName==='span'&&!x.childElementCount&&shown(x));
  const ids=leaves.map(x=>names.findIndex(n=>n===x.textContent?.trim())).filter(i=>i>=0);
  return ids.length===1?ids[0]:-1;
}
type Proof={box:Element;button:HTMLElement};
type MenuDecision={reason:string;proof?:Proof;manual?:boolean};
function inspectMenu(d:Document):MenuDecision{
  const no=(reason:string,manual=false):MenuDecision=>({reason,manual});
  if(d.hidden)return no('hidden-document');
  if([...d.querySelectorAll(list)].some(shown))return no('saved-list-open');
  const overlays=[...d.querySelectorAll(attention+',[role="menu"]')].filter(shown);
  if(!overlays.length)return no('no-surface');if(overlays.length!==1)return no('multiple-surfaces');const box=overlays[0];
  if(!box.matches('dialog[open],[role="dialog"],[role="menu"],[aria-modal="true"]')||box.matches('[role="alert"],[role="alertdialog"]'))return no('alert-surface');
  if(box.closest('form,[contenteditable="true"],[aria-busy="true"]')||
     [...box.querySelectorAll('form,input,textarea,select,a[href],[contenteditable="true"],[role="alert"],[role="alertdialog"]')].some(shown))return no('interactive-or-prompt');
  const actions=[...box.querySelectorAll(controls)].filter(shown);
  if(actions.length>128||box.querySelectorAll('*').length>2048)return no('inspection-limit');
  // 확인/저장 의미가 있는 별도 동작이나 제목은 메뉴로 면제하지 않는다. 필수 항목의 부연 설명은 이름으로 사용하지 않는다.
  const promptParts=[...actions,...box.querySelectorAll('h1,h2,h3,[role="heading"]')];
  if(promptParts.some(e=>[e.getAttribute('aria-label'),e.textContent,...Array.from(e.children,x=>x.childElementCount?null:x.textContent)]
      .some(s=>confirmations.has(s?.trim()??''))))return no('confirmation-control');
  const required=names.map(n=>[...box.querySelectorAll('span')].filter(e=>!e.childElementCount&&e.textContent?.trim()===n&&shown(e)));
  if(required.some(a=>a.length>1))return no('duplicate-marker');
  const unsafe=(e:Element)=>e.matches('[aria-haspopup],[form],[formaction]')||e.closest('form,a,[contenteditable="true"],[aria-busy="true"]')||
     !!e.querySelector('a,button,input,textarea,select,[role="button"],[role="menuitem"]')||!!e.parentElement?.closest(controls);
  if(required.every(a=>a.length===1)){
    const group:Element[]=required.map(a=>a[0].parentElement!);
    if(group.some(e=>e.localName!=='button'||!actions.includes(e)||e.parentElement?.localName!=='div'||
       !!e.getAttribute('role')&&e.getAttribute('role')!=='button')||new Set(group).size!==5)return no('marker-owner');
    if(group.some(unsafe))return no('unsafe-control');
    const b=group[1];if(!(b instanceof HTMLElement))return no('target-type');
    const aliases=actions.filter(e=>wholeCategory(e)===1||e.getAttribute('aria-label')?.trim()===names[1]||
      e.textContent?.trim()===names[1]||e.getAttribute('aria-labelledby')?.trim().split(/\s+/).some(id=>d.getElementById(id)?.textContent?.trim()===names[1]));
    if(aliases.some(e=>e!==b))return no('ambiguous-target');
    // 이어하기 자체는 부연 문구·별칭·다른 동작이 없던 실측 대상이다. 이름+보조 설명은 비대상 표식에서만 허용한다.
    if(wholeCategory(b)!==1||b.textContent?.trim()!==names[1]||b.hasAttribute('aria-labelledby')||b.hasAttribute('aria-pressed')||b.hasAttribute('aria-expanded'))return no('target-label-conflict');
    const extras=actions.filter(e=>!group.includes(e));
    const companions=new Set(extras.flatMap(e=>[e.textContent,...Array.from(e.children,x=>!x.childElementCount?x.textContent:null)]
      .map(s=>s?.trim()??'').filter(s=>companionNames.has(s))));
    // 새 그룹 모양에서 추가 버튼의 수나 전체 순서를 제한하지 않는다. 부가 메뉴의 실제 독립 표식 두 개로 종류를 교차 확인한다.
    if(extras.length&&companions.size<2&&extras.some(e=>(e.getAttribute('aria-label')||e.textContent||'').trim()!=='닫기'))return no('menu-family-unconfirmed',companions.size===1);
    if(group.some(e=>e.matches(':disabled,[aria-disabled="true"]')||e.closest('[aria-disabled="true"]')))return no('disabled-control',true);
    return {reason:'verified-leaf-menu',proof:{box,button:b}};
  }
  // 기존의 정확한 5항목만 있는 간단한 표면은 이전 기준 그대로 검증한다. 불완전한 실측형 메뉴를 이 경로로 승격하지 않는다.
  if(required.some(a=>a.length))return no('missing-marker');
  if(actions.length<5||actions.length>6)return no('missing-controls');
  const ordered=names.map((_,i)=>actions.filter(e=>wholeCategory(e)===i));
  if(ordered.some(a=>a.length!==1))return no('missing-or-ambiguous-control');
  const group=ordered.map(a=>a[0]),button=group[1];
  const extra=actions.filter(e=>!group.includes(e));
  if(extra.some(e=>(e.getAttribute('aria-label')||e.textContent||'').trim()!=='닫기'))return no('unknown-compact-control');
  if(group.some(e=>unsafe(e)||e.matches(':disabled,[aria-disabled="true"]')))return no('unsafe-control');
  let parent=button.parentElement;while(parent&&box.contains(parent)&&!group.every(b=>parent!.contains(b)))parent=parent.parentElement;
  if(!parent||!box.contains(parent)||group.some(b=>{let branch=b;while(branch.parentElement!==parent&&branch.parentElement)branch=branch.parentElement;
    return group.filter(el=>branch.contains(el)).length!==1;}))return no('compact-group-mismatch');
  return button instanceof HTMLElement?{reason:'verified-compact-menu',proof:{box,button}}:no('target-type');
}
function structural(e:Element|null){return !e?'none':e.localName==='svg'?'icon':e.matches(controls)?'control':e.matches('header,nav,[role="toolbar"],[role="navigation"]')?'bar':e.localName==='span'?'span':e.localName==='div'?'div':'other';}
function outline(doc:Document,decision=inspectMenu(doc)){
  const overlays=[...doc.querySelectorAll(attention+',[role="menu"]')].filter(shown),box=overlays.length===1?overlays[0]:null;
  const actions=box?[...box.querySelectorAll(controls)].filter(shown):[];
  const categories=names.map((_,i)=>cap(actions.filter(b=>category(b)===i).length,2));
  // 비표준 div 메뉴도 진단할 수 있도록 직계 텍스트 노드의 허용 목록 일치만 센다. 원문은 내보내지 않는다.
  const leaves=Array.from(box?.querySelectorAll('*')??[]).slice(0,192).filter(e=>e.childElementCount===0&&shown(e));
  const leafNames=names.map(n=>cap(leaves.filter(e=>e.textContent?.trim()===n).length,2));
  const items=names.map(n=>{const hits=leaves.filter(e=>e.textContent?.trim()===n),el=hits.length===1?hits[0]:null,control=el?.closest(controls);
    return el?{tag:structural(el),parent:structural(el.parentElement),grandparent:structural(el.parentElement?.parentElement??null),inControl:!!control,
      native:control?.localName==='button',menuitem:control?.getAttribute('role')==='menuitem',tabbable:!!el.closest('[tabindex="0"]')}:null;});
  return {items,wholeCategories:names.map((_,i)=>cap(actions.filter(b=>wholeCategory(b)===i).length,2)),reason:decision.proof&&!uncovered(decision.proof.button)?'target-obscured':decision.reason,surface:box?box.matches('[role="alert"],[role="alertdialog"]')?'alert':box.matches('[role="menu"]')?'menu':'dialog':overlays.length?'multiple':'none',
    total:cap(actions.length),categories,leafNames,distinctParents:cap(new Set(actions.map(b=>b.parentElement)).size),verified:!!decision.proof};
}
export type HitShape={native:boolean;role:'button'|'menuitem'|'other';name:'list'|'final'|'other';popup:boolean;expanded:boolean;inMenu:boolean;inList:boolean;inDialog:boolean;form:boolean;target?:string;parent?:string;icon?:boolean;siblings?:number;landmark?:boolean;hasControlRef?:boolean;controlsOpenSurface?:boolean;hasTitle?:boolean;hasLabel?:boolean;before?:ReturnType<typeof outline>};
function hitShape(target:EventTarget|null):HitShape|null{
  if(!(target instanceof Element))return null;
  const b=target.closest('button,[role="button"],[role="menuitem"]');if(!b||!shown(b))return null;
  // 비교한 이름은 메모리에 보관하거나 출력하지 않는다.
  const label=(b.getAttribute('aria-label')||b.textContent||'').trim(),role=b.getAttribute('role');
  return {native:b.localName==='button',role:role==='button'||role==='menuitem'?role:'other',name:label==='이어하기'?'list':label==='대화 이어하기'?'final':'other',
    hasTitle:b.hasAttribute('title'),hasLabel:b.hasAttribute('aria-label'),hasControlRef:b.hasAttribute('aria-controls'),landmark:!!b.closest('header,nav,[role="toolbar"],[role="navigation"]'),target:structural(target),parent:structural(b.parentElement),icon:!!b.querySelector('svg,img'),siblings:cap(b.parentElement?.querySelectorAll(':scope > button,:scope > [role="button"]').length??0),popup:b.hasAttribute('aria-haspopup'),expanded:b.getAttribute('aria-expanded')==='true',inMenu:!!b.closest('[role="menu"]'),inDialog:!!b.closest(modal),inList:!!b.closest(list),form:!!b.closest('form')||b.hasAttribute('form')};
}
export type SafeSurface={notice:'clear'|'unclassified'|'save';dialogs:0|1|2;actions:0|1|2|3;menus:0|1|2;list:boolean;rightMenu?:boolean;manualMenuHint?:boolean;structure?:ReturnType<typeof outline>;clicks:HitShape[];child?:Omit<SafeSurface,'child'>};
export class SurfaceProbe{
  private run='';private until=0;private events:HitShape[]=[];private refs=new WeakMap<HitShape,Element>();
  constructor(private doc:Document,private now=Date.now){}
  watch(run:string,until:number){if(this.run!==run){this.events=[];this.run=run;}this.until=until;}
  capture(e:Event){if(this.run&&this.now()<this.until&&e.isTrusted&&e.type==='click'){const hit=hitShape(e.target);if(hit){const item={...hit,before:outline(this.doc)};const el=(e.target as Element).closest(controls);if(el)this.refs.set(item,el);this.events.push(item);if(this.events.length>6)this.events.shift();}}}
  clear(run:string){if(this.run===run){this.run='';this.events=[];this.until=0;}}
  expectedManual(e:Event):boolean{
    const target=e.target;if(!(target instanceof Element)||!['pointerdown','touchstart','click','keydown','input','submit'].includes(e.type))return false;
    const box=target.closest(attention),lists=[...this.doc.querySelectorAll(list)].filter(shown);
    if(box&&shown(box)&&!lists.some(l=>l.closest(modal)===box))return true;
    const control=target.closest('button,[role="button"]');if(lists.length!==1||!control||control.closest(list)||control.closest('form'))return false;
    const candidates=[...this.doc.querySelectorAll('button,[role="button"]')].filter(b=>shown(b)&&hitShape(b)?.name==='final');
    return candidates.length===1&&candidates[0]===control;
  }
  read(driver:NativeNav|null):SafeSurface{
    const lists=[...this.doc.querySelectorAll(list)].filter(shown),host=lists.length===1?lists[0].closest(modal):null;
    const dialogs=[...this.doc.querySelectorAll(attention)].filter(e=>e!==host&&shown(e)),menus=[...this.doc.querySelectorAll('[role="menu"]')].filter(shown);
    const cap=(n:number):0|1|2=>n>1?2:n===1?1:0;
    const decision=inspectMenu(this.doc),proof=decision.proof,rightMenu=!!proof&&driver?.where()==='menu';
    const shape=outline(this.doc,decision),box=dialogs[0];
    const priorClick=this.now()<this.until&&this.events.some(h=>h.before?.surface==='none'&&!h.form&&!h.inList&&!h.inDialog&&h.native);
    // 비표준 텍스트만 있는 이전 힌트는 본문에 별도의 질문/설명이 끼어 있으면 신뢰하지 않는다.
    const legacyHint=()=>{if(!box||shape.total!==0||!shape.leafNames.every(n=>n===1)||box.querySelectorAll('*').length>192||
      box.querySelector('input,textarea,select,form,a[href],[contenteditable="true"]'))return false;
      const walker=this.doc.createTreeWalker(box,NodeFilter.SHOW_TEXT);let node:Node|null;
      while((node=walker.nextNode())){const v=node.textContent?.trim();if(v&&node.parentElement&&shown(node.parentElement)&&v!=='닫기'&&!names.some(n=>n===v))return false;}
      return true;
    };
    const manualMenuHint=!rightMenu&&dialogs.length===1&&shape.surface==='dialog'&&priorClick&&(decision.manual===true||legacyHint());
    return {rightMenu,manualMenuHint,structure:shape,notice:driver?.savePrompt()?'save':dialogs.some(b=>!rightMenu||b!==proof?.box)?'unclassified':'clear',dialogs:cap(dialogs.length),menus:cap(menus.length),
      actions:Math.min(3,dialogs.flatMap(d=>[...d.querySelectorAll('button,[role="button"]')].filter(shown)).length) as 0|1|2|3,
      list:lists.length===1,clicks:this.now()<this.until?this.events.map(h=>{const el=this.refs.get(h),ref=el?.getAttribute('aria-controls'),target=ref&&!/\s/.test(ref)?this.doc.getElementById(ref):null;
        return {...h,controlsOpenSurface:!!el?.isConnected&&!!target&&dialogs.includes(target)};}):[]};
  }
}
