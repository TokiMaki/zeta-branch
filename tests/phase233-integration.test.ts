// @vitest-environment jsdom
// @vitest-environment-options {"url":"https://zeta-ai.io/"}
// 실제 Product → panel 메시지 → background → top content listener → DOM을 잇는다.
// Chrome 탭/문서 전달과 제타 목록·화면·자식 ID 표본만 합성한다.
import {act,createElement} from 'react';
import {createRoot} from 'react-dom/client';
import {afterEach,expect,it,vi} from 'vitest';
import {setup} from './backgroundFixture';
import {apply,parseBook,KEY} from '../src/product/model';
import {evidence} from '../src/product/identity';
import {Product} from '../src/ui/product/Product';
import {observedTitleLabel} from './fixtures/observedTitleLabel';
import {observedFullTitleField} from './fixtures/observedFullTitleField';

// jsdom 26에는 브라우저 PointerEvent 생성자가 없다. 네이티브 생성자가 있으면 사용하고, 없으면 기본값도 같은 제한된 시험 대역을 쓴다.
class FixturePointerEvent extends MouseEvent {
  readonly isPrimary:boolean;readonly pointerType:string;readonly pointerId:number;
  constructor(type:string,init:PointerEventInit={}){super(type,init);this.isPrimary=init.isPrimary??false;this.pointerType=init.pointerType??'';this.pointerId=init.pointerId??0;}
}
const PointerFixture=globalThis.PointerEvent??FixturePointerEvent;
afterEach(()=>{vi.restoreAllMocks();vi.useRealTimers();vi.unstubAllGlobals();vi.resetModules();document.body.replaceChildren();});
const labelModes=["full-f12","full-f12-focus","full-f12-focus-reuse","full-f12-focus-reuse-occupied","full-f12-focus-reuse-old-input","full-f12-focus-reuse-wrong-target","full-f12-focus-unmarked","full-f12-focus-risk","full-f12-focus-competing","full-f12-metadata","full-f12-no-metadata","full-f12-event","full-f12-extra-data","full-f12-form","full-f12-link","full-f12-namespace","full-f12-stroke","full-f12-action","exact","dynamic","wrong-for","duplicate-id","wrong-limit","foreign-placeholder","autocomplete","svg-target","handler","form","icon-link","extra-child","late-button","old-title","wrong-target"].map(s=>'edit2313-short-observed-'+s);
const containerModes=["box-focus","ancestor-focus","double-focus","helper-unknown-with-focus","box-focus-handler","ancestor-click","ancestor-positive","ancestor-zero","box-editable","unsafe-helper-formaction","combined-blockers","late-focus-handler","global-focus","focus-sibling","explicit-submit","focus-unknown-role","upper-focus-plus-handler","malformed-tab","helper-not-local","mixed-labels","short-reused","short-new","short-other-old","short-unnamed","short-unknown-label","short-old-cover","short-elsewhere","short-global-hit","short-competing","short-stale-menu","short-late-swap","short-duplicate","short-unverified-frame"].map(s=>'edit2313-'+s);
const dialogModes=["helper","role","label-ref","decorative","readonly","disabled","unknown-icon","outside","conflict","role-conflict","duplicate","tab-positive","nested","hidden","late-helper","late-ready","never-ready","ready-replaced","missing-complete-ready","missing-complete-timeout","duplicate-cancel","duplicate-complete","input-label","bad-type","unbound-ref","other-name","outer-extra","native-role","helper-disabled","competing","own-field-ref"].map(s=>'edit2312-'+s);
const nestedModes=["edit2311-success","edit2311-replace-chain","edit2311-same-surface","edit2311-mixed-levels","edit2311-old-layer","edit2311-host-hit","edit2311-body-hit","edit2311-wrong-hit","edit2311-one-foreign","edit2311-competing-layer","edit2311-second-menu","edit2311-extra-control","edit2311-extra-input","edit2311-old-menu","edit2311-dialog-old-wrapper","edit2311-dialog-competing","edit2311-dialog-host-changed","edit2311-dialog-alien-hit","edit2311-dialog-replaced-twice","edit2311-target-replaced","edit2311-id-mismatch","edit2311-wrong-title","edit2311-measured","edit2311-menu-hit","edit2311-inner-hit","edit2311-foreign-delta","edit2311-chain-deeper","edit2311-dead-button","edit2311-other-role","edit2311-foreign-surface","edit2311-dialog-late-competitor"];
it.each([...labelModes,...containerModes,...dialogModes,...nestedModes,'success','unchecked','ambiguous-opener','wrong-old','not-reflected','unsafe-menu','covered-menu','covered-replaced','stale-local','wrong-target','edit','edit-refresh','edit-manual-refresh','edit-old-pending','edit-stale','edit-cancel','edit-other-frame','edit-missing-top','edit-no-proof','edit-ambiguous-frame','edit-lost-intent','edit-mixed-runtime','edit-unbound-origin','edit-aux-manual','edit-aux-auto','edit-aux-labelref','edit-approved-unbound','edit-competing-bind','edit-browser-competitor','edit-foreign-cover','edit-src-changed','edit-forged-origin','edit-other-doc','edit236-header','edit236-nav-replaced','edit236-offtarget','edit236-modifier','edit236-duplicate','edit236-unknown','edit236-unsafe-menu','edit236-stale-frame','edit236-unpaired','edit236-wrong-slot','edit236-late','edit236-visible-before','edit236-foreign-menu','edit236-unpaired-post','edit237-layout','edit237-ascent','edit237-ancillary','edit237-specific-auto','edit237-duplicate-menu','edit237-back-target','edit237-wrong-control','edit237-duplicate-final','edit237-missing-final','edit237-foreign-target','edit237-unsafe-actions','edit237-other-preview','edit237-competing-icon','edit237-disjoint','edit237-limit','edit237-duplicate-back','edit237-role-menu','edit237-app-root','edit237-outside-region','edit238-mouse-false','edit238-mouse-true','edit238-pen-false','edit238-touch-false','edit238-absent-click','edit238-no-down','edit238-nonprimary-down','edit238-wrong-id','edit238-wrong-type','edit238-empty-type','edit238-unknown-type','edit238-right-down','edit238-right-click','edit238-ctrl-click','edit238-alt-click','edit238-meta-click','edit238-shift-click','edit238-repeat-down','edit238-late','edit238-wrong-target','edit238-untrusted','edit238-double-click','edit238-unsafe-menu','edit238-mouse-down-only','edit238-invalid-id','edit238-no-click-id','edit238-stale-frame','edit238-expired-request','edit239-portal','edit239-backdrop','edit239-empty-host','edit239-portal-inert-hit','edit239-duplicate','edit239-unexpected-dialog','edit239-alien-backdrop','edit239-unknown-backdrop','edit239-stale-backdrop','edit239-wrong-id','edit239-child-screen','edit239-child-timeout','edit239-signal-lost','edit239-stale-frame','edit239-mixed-hit','edit239-old-title','edit239-guard-after-proof','edit239-portal-replaced','edit239-live','edit239-unknown-child','edit239-unknown-top','edit239-moved-shade','edit239-replace-menu'])('저장 한 번부터 실제 제목 쓰기·재검증: %s',async mode=>{
  const x=await setup(),v=(await x.panel()).value!,sender={id:'ext',url:'chrome-extension://ext/sidepanel.html'};
  const states:string[]=[],requests:string[]=[];vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT',true);
  const editing=mode.startsWith('edit'),unchecked=mode==='unchecked'||mode==='edit-old-pending';
  let book=apply(parseBook(undefined),{kind:'root',name:'플롯',title:'출발',marks:evidence(v.capture).map((m,i)=>({...m,h:(500+i).toString(16).padStart(64,'0')}))});
  if(editing)book=apply(book,{kind:'branch',plot:book.plots[0].id,parent:book.plots[0].nodes[0].id,title:'편집 전',choice:'',marks:evidence(v.capture),titles:{pending:'지난 요청'}});
  const db:Record<string,unknown>={[KEY]:book},get=async()=>db,events={addListener:vi.fn(),removeListener:vi.fn()};
  Object.assign(chrome.storage.local,{get,set:async(a:Record<string,unknown>)=>{Object.assign(db,a);}});
  Object.assign(chrome.storage,{onChanged:events});Object.assign(chrome.windows,{getCurrent:async()=>({id:1,focused:true})});
  Object.defineProperty(navigator,'locks',{configurable:true,value:{request:async(_k:string,fn:()=>unknown)=>fn()}});
  const style=document.createElement('style');style.textContent='* {opacity:1; visibility:visible}';document.head.append(style);
  const host=document.createElement('div'),root=createRoot(host),stage=document.createElement('div');document.body.append(stage);
  const click=async(t:string)=>{const b=[...host.querySelectorAll('button')].find(e=>e.textContent===t);expect(b).toBeTruthy();await act(async()=>b!.click());};
  const labelCase=mode.startsWith('edit2313-short-observed-')?mode.slice('edit2313-short-observed-'.length):'';
  const measuredFocus=labelCase.startsWith('full-f12-focus'),retained=labelCase.startsWith('full-f12-focus-reuse');let priorFocus:HTMLElement|null=null,priorInput:HTMLInputElement|null=null;
  const old=x.sent.getMockImplementation()!,tally={open:0,edit:0,input:0,done:0,remove:0,continue:0};let saved=labelCase?'테스트':'기존',ordinal=0,run='',covered=false;const starts:{node?:string;saveTitle?:string;titleIntent?:string}[]=[];
  const bg=chrome.runtime.onMessage.addListener;let content!:(m:unknown,s:unknown,r:(v:{ok:boolean;value:unknown})=>void)=>boolean;
  chrome.runtime.onMessage.addListener=(f)=>{content=f as typeof content;};
  const listenerSpy=vi.spyOn(document,'addEventListener');
  await import('../src/entrypoints/content/index');chrome.runtime.onMessage.addListener=bg;
  const deliver=(kind:string,extra={})=>new Promise<{ok:boolean;value:unknown}>(ok=>{const handled=content({protocol:'zeta-branch-runtime-1',kind,run,...extra},{id:'ext'},ok);if(!handled)ok({ok:false,value:null});});
  const cx=(s:string)=>mode==='edit2313-'+s,dialogMode=mode.startsWith('edit2312-')||mode.startsWith('edit2313-'),ct=(s:string)=>mode==='edit2312-'+s;const short=mode.startsWith('edit2313-short-');let shortShade:HTMLElement|null=null,shortHost:HTMLElement|null=null;let helperClicks=0;let pendingRestore:(()=>void)|null=null;const nested=dialogMode||mode.startsWith('edit2311-'),p239=nested||mode.startsWith('edit239-'),p238=p239||mode.startsWith('edit238-'),p236=mode.startsWith('edit236-'),p237=p238||mode.startsWith('edit237-'),direct237=p237&&mode!=='edit237-specific-auto';
  const gestureOkay=['edit238-mouse-false','edit238-mouse-true','edit238-pen-false','edit238-touch-false','edit238-absent-click','edit236-header','edit236-nav-replaced','edit237-layout','edit237-ascent','edit237-ancillary','edit237-specific-auto'].includes(mode);let exercised=false;let layer:HTMLElement|null=null,shade:HTMLElement|null=null,relay:HTMLElement|null=null,alien:HTMLElement|null=null;
  let chain:HTMLElement[]=[],oldLayer:HTMLElement|null=null,oldMenu:HTMLElement|null=null;
  const is=(s:string)=>mode==='edit2311-'+s;
  function freshNested(host:HTMLElement,box:HTMLElement,old:HTMLElement|null=null){
    chain=[];let n:HTMLElement=box;for(let i=0;i<4;i++){const p=i===3&&old?old:document.createElement('div');p.append(n);n=p;chain.push(p);}host.append(n);layer=n;
  }
  const manual=p236||direct237||['edit-manual-refresh','edit-aux-manual'].includes(mode),aux=mode.startsWith('edit-aux-');
  const newModes=["edit-aux-manual","edit-aux-auto","edit-aux-labelref","edit-approved-unbound","edit-competing-bind","edit-browser-competitor","edit-foreign-cover","edit-src-changed","edit-forged-origin","edit-other-doc"];
  const getFrames=chrome.webNavigation.getAllFrames.bind(chrome.webNavigation);
  if(aux||mode==='edit-browser-competitor')vi.spyOn(chrome.webNavigation,'getAllFrames').mockImplementation(async d=>{
    const docs=await getFrames(d)??[];return aux?[...docs,{...docs[1],frameId:4,documentId:'aux',url:'https://static.invalid/widget'}]:
      covered?[...docs,{...docs[1],frameId:4,documentId:'other-active'}]:docs;});
  const bind=(frame:HTMLIFrameElement,token:string,origin='https://frame.pingpong.ai')=>window.dispatchEvent(new MessageEvent('message',{origin,source:frame.contentWindow,data:{zetaFrameProbe:token}}));
  const notes:string[]=[];
  function list(){layer?.remove();relay?.remove();alien?.remove();covered=false;x.hide();x.setTop('saved-rooms');stage.innerHTML='<div data-testid="saved-room-list-scroll"><div><button><span></span><span>목록<span> · </span>정보</span></button><button aria-expanded="false">⋮</button></div></div>';
    const body=stage.querySelector('button')!;body.firstElementChild!.textContent=saved;body.onclick=()=>{ordinal++;preview();};}
  function preview(){x.show();x.setTop('main');x.replace(0,12);x.mapRows(r=>({...r,idHash:(mode==='wrong-target'?r.index+250:r.index).toString(16).padStart(64,'0')}));x.setScreen('preview');
    stage.innerHTML='<section><iframe></iframe><button aria-label="저장 대화 옵션" aria-haspopup="menu">⋮</button><button>대화 이어하기</button></section><aside></aside>';
    const [b,cont]=stage.querySelectorAll('button');cont.onclick=()=>{tally.continue++;};if(manual)b.setAttribute('aria-label','더보기');if(mode==='ambiguous-opener')b.after(b.cloneNode(true));
    if(aux){const extra=document.createElement('iframe');extra.src='https://static.invalid/widget';b.before(extra);}
    if(mode==='edit-aux-auto'){b.removeAttribute('aria-label');b.removeAttribute('aria-haspopup');b.textContent='';b.title='저장 대화 옵션';}
    if(mode==='edit-aux-labelref'){b.removeAttribute('aria-label');b.removeAttribute('aria-haspopup');b.innerHTML='<span id="local-menu-name">저장 대화 옵션</span>';b.setAttribute('aria-labelledby','local-menu-name');}
    if(p236){
      const bar=document.createElement(mode==='edit236-nav-replaced'?'nav':'header');b.before(bar);bar.append(b);
      b.setAttribute('aria-label','fixture-private-alias');b.innerHTML='<svg><path></path></svg>';
      if(mode==='edit236-unknown')b.removeAttribute('aria-haspopup');
      if(mode==='edit236-duplicate')b.after(b.cloneNode(true));
    }
    // 실측된 역할·배치를 조합한 합성 화면이다. 실제 컨테이너 개수·태그는 아직 확인되지 않았다.
    if(p237){
      const shell=stage.querySelector('section')!,frame=shell.querySelector('iframe')!,bar=document.createElement('header'),body=document.createElement('div'),foot=document.createElement('footer');
      bar.innerHTML='<div><button aria-label="뒤로가기"><svg><path/></svg></button></div><div></div>';bar.lastElementChild!.append(b);
      b.removeAttribute('aria-haspopup');b.innerHTML='<svg><path/></svg>';body.append(frame);foot.append(cont);
      if(mode==='edit237-ascent'){const wrapper=document.createElement('div');wrapper.append(bar,body);shell.append(wrapper,foot);}else shell.append(bar,body,foot);
      if(['edit237-ancillary','edit237-wrong-control'].includes(mode))bar.firstElementChild!.insertAdjacentHTML('afterend','<button aria-label="도움말">도움말</button>');
      if(mode==='edit237-duplicate-menu')bar.lastElementChild!.append(b.cloneNode(true));
      if(mode==='edit237-competing-icon')bar.lastElementChild!.insertAdjacentHTML('beforeend','<button><svg><path/></svg></button>');
      if(mode==='edit237-duplicate-final')foot.append(cont.cloneNode(true));
      if(mode==='edit237-missing-final')cont.remove();
      if(mode==='edit237-foreign-target'){const foreign=b.cloneNode(true) as HTMLButtonElement;foreign.dataset.foreign='yes';document.body.append(foreign);}
      if(mode==='edit237-other-preview'){const other=document.createElement('section');other.append(bar);shell.after(other);}
      if(mode==='edit237-disjoint'){const other=document.createElement('section');other.append(bar,foot);shell.after(other);}
      if(mode==='edit237-app-root')shell.replaceWith(...shell.children);
      if(mode==='edit237-outside-region'){const local=document.createElement('div');shell.after(local);local.append(shell,bar,foot);}
      if(mode==='edit237-limit')body.insertAdjacentHTML('beforeend','<i></i>'.repeat(130));
      if(mode==='edit237-duplicate-back')bar.firstElementChild!.append(bar.querySelector('button')!.cloneNode(true));
      if(mode==='edit237-role-menu')bar.lastElementChild!.insertAdjacentHTML('beforeend','<span role="button" aria-label="더보기"></span>');
    }
    if(nested){const wrap=document.createElement('div'),outer=document.createElement('div');stage.replaceWith(outer);outer.append(wrap);wrap.append(stage);
      relay=document.createElement('div');relay.append(...[1,2,3].map(()=>document.createElement('div')));document.body.append(relay);
      if(is('old-layer')||is('dialog-old-wrapper')){oldLayer=document.createElement('div');relay.append(oldLayer);}
      if(is('old-menu')){oldMenu=document.createElement('aside');relay.children[0].append(oldMenu);}
      if(retained){shortHost=relay;priorFocus=relay.children[1] as HTMLElement;priorFocus.tabIndex=-1;priorFocus.style.display='block';priorFocus.setAttribute('bis_skin_checked','old');if(labelCase.endsWith('-occupied'))priorFocus.append(document.createElement('span'));if(labelCase.endsWith('-old-input')){priorInput=document.createElement('input');priorInput.hidden=true;relay.children[0].append(priorInput);}}else if(measuredFocus){shortHost=document.createElement('div');shortHost.id='fixture-title-root';shortHost.className='fixture-host';shortHost.style.display='block';shortHost.append(document.createElement('div'),document.createElement('div'));document.body.append(shortHost);}
      while(document.body.children.length<16)document.body.append(document.createElement('div'));}
    if(p239&&['edit239-empty-host','edit239-stale-backdrop'].includes(mode)){relay=document.createElement('div');document.body.append(relay);
      if(mode==='edit239-stale-backdrop'){layer=document.createElement('div');shade=document.createElement('div');shade.style.position='fixed';layer.append(shade);relay.append(layer);}}
    if(mode==='edit239-moved-shade'){shade=document.createElement('div');stage.append(shade);}
    b.onclick=()=>{tally.open++;if(p239||gestureOkay||['edit-refresh','edit-manual-refresh','edit-other-frame','edit-no-proof','edit-ambiguous-frame',...newModes].includes(mode)){covered=true;x.hide();}if(mode==='covered-menu'||mode==='covered-replaced')x.hide();if(mode==='covered-replaced')x.replace();const box=stage.querySelector('aside')!;
      if(nested){const fresh=oldMenu??document.createElement('aside');freshNested(relay!,fresh,is('old-layer')?oldLayer:null);box.remove();
        if(is('chain-deeper')){const p=document.createElement('div');layer!.before(p);p.append(layer!);}
        if(is('foreign-delta'))stage.append(document.createElement('div'));
        if(is('dead-button'))b.remove();if(is('other-role'))chain[2].setAttribute('role','presentation');
        if(is('extra-control'))chain[1].append(document.createElement('button'));if(is('wrong-hit')||is('one-foreign'))alien=relay!.children[0] as HTMLElement;
        if(is('competing-layer')){const unexpected=document.createElement('div');relay!.append(unexpected);}
        return install(fresh);}
      if(p239){layer??=document.createElement('div');(relay??document.body).append(layer);shade??=document.createElement('div');shade.style.position='fixed';
        if(mode==='edit239-unknown-backdrop')shade.append(document.createElement('button'));
        if(mode==='edit239-portal-inert-hit')shade.setAttribute('aria-hidden','true');
        if(mode!=='edit239-portal')layer.append(shade);
        if(mode==='edit239-alien-backdrop'||mode==='edit239-mixed-hit'){alien=document.createElement('div');document.body.append(alien);}
        // 원래 fixture aside를 이동하지 않고, 직접 클릭 뒤 나타나는 새 포털 컨테이너를 생성한다.
        const fresh=document.createElement('aside');layer.append(fresh);box.remove();return install(fresh);}
      install(box);function install(box:HTMLElement){box.innerHTML='<button>제목 수정</button><button>대화 삭제</button>'+(mode==='unsafe-menu'||mode==='edit236-unsafe-menu'||mode==='edit237-unsafe-actions'||mode==='edit238-unsafe-menu'?'<button>추가</button>':'');
      if(is('extra-input')){const inp=document.createElement('input');inp.type='hidden';box.append(inp);}
       if(is('foreign-surface')){const dialog=document.createElement('div');dialog.setAttribute('role','alertdialog');relay!.append(dialog);}
       if(is('second-menu'))relay!.append(box.cloneNode(true));
       if(mode==='edit239-duplicate')layer!.append(box.cloneNode(true));
      if(mode==='edit239-unexpected-dialog'){const prompt=document.createElement('div');prompt.setAttribute('role','alertdialog');layer!.append(prompt);}
      const [edit,rm]=box.querySelectorAll('button');rm.onclick=()=>{tally.remove++;};edit.onclick=()=>{tally.edit++;if(nested&&!is('same-surface')){const fresh=document.createElement(short?'div':'aside');
           if(short){
             if(!cx('short-stale-menu'))layer!.remove();
             shortHost=measuredFocus?shortHost!:cx('short-new')?document.createElement('div'):cx('short-other-old')?relay!.nextElementSibling as HTMLElement:relay!;
             if(cx('short-new'))document.body.append(shortHost);
             shortShade=cx('short-old-cover')?shortHost.children[0] as HTMLElement:document.createElement('div');
             if(retained)priorFocus!.replaceChildren(shortShade);else shortHost.append(shortShade);shortShade.append(fresh);
             if(measuredFocus){const focus=retained?priorFocus!:document.createElement('div');if(!retained){focus.tabIndex=-1;focus.style.display='block';shortShade.replaceWith(focus);focus.append(shortShade);}
               for(const e of [fresh,shortShade]){e.className='fixture-layout';e.style.display='block';e.setAttribute('data-sentry-element','fixture');e.setAttribute('data-sentry-source-file','fixture');}shortShade.setAttribute('data-sentry-component','fixture');
               if(labelCase!=='full-f12-focus-unmarked')for(const e of [fresh,shortShade,focus,shortHost])e.setAttribute('bis_skin_checked','untrusted');
               if(labelCase==='full-f12-focus-risk')focus.setAttribute('aria-controls','another-surface');if(labelCase==='full-f12-focus-competing')shortHost.append(document.createElement('div'));}
           }else if(is('replace-chain')||is('dialog-old-wrapper')||is('dialog-host-changed')){layer!.remove();const host=is('dialog-host-changed')?relay!.previousElementSibling as HTMLElement:relay!;freshNested(host,fresh,is('dialog-old-wrapper')?oldLayer:null);}
           else box.replaceWith(fresh);box=fresh;}
         box.innerHTML='<p>저장된 대화의 제목을 입력해주세요</p><input><button>취소</button><button>완료</button>';
        if(is('dialog-competing'))relay!.append(document.createElement('div'));
         const submit=box.querySelectorAll('button')[1];if(dialogMode){
           const f=box.querySelector('input')!,wrap=document.createElement('div');f.before(wrap);wrap.append(f);
           const h=document.createElement(ct('role')?'span':'button');h.setAttribute('aria-label','입력값 지우기');h.innerHTML='<svg aria-hidden="true"><path/></svg>';h.onclick=()=>{helperClicks++;};
           if(['box-focus','double-focus','helper-unknown-with-focus','box-focus-handler','late-focus-handler','combined-blockers'].some(cx))box.tabIndex=-1;
           if(['ancestor-focus','double-focus','ancestor-click','combined-blockers','focus-sibling'].some(cx))box.parentElement!.tabIndex=-1;
           if(cx('explicit-submit'))h.setAttribute('type','submit');if(cx('focus-unknown-role')){box.tabIndex=-1;box.setAttribute('role','checkbox');}
           if(cx('upper-focus-plus-handler')){box.parentElement!.tabIndex=-1;box.parentElement!.parentElement!.setAttribute('onclick','');}
           if(cx('malformed-tab'))box.setAttribute('tabindex','-5');if(cx('mixed-labels'))h.title='테스트 비공개 문구';
           if(cx('box-focus-handler'))box.setAttribute('onclick','');
           if(cx('ancestor-click')||cx('combined-blockers'))box.parentElement!.setAttribute('onclick','');
           if(cx('ancestor-positive'))box.parentElement!.tabIndex=2;if(cx('ancestor-zero'))box.parentElement!.tabIndex=0;
           if(cx('global-focus'))document.body.tabIndex=-1;if(cx('focus-sibling'))box.parentElement!.append(document.createElement('div'));
           if(cx('box-editable'))box.setAttribute('contenteditable','true');
           if(cx('unsafe-helper-formaction')||cx('combined-blockers'))h.setAttribute('formaction','private-fixture-value');
           if(cx('helper-unknown-with-focus')||cx('combined-blockers'))h.removeAttribute('aria-label');
           if(short){const p=box.querySelector('p')!,label=document.createElement('label');label.textContent=p.textContent;p.replaceWith(label);
             if(cx('short-unnamed')||cx('short-unknown-label'))h.removeAttribute('aria-label');if(cx('short-unknown-label')){wrap.replaceWith(label);label.append(wrap);wrap.replaceWith(...wrap.children);label.append(h);}
             if(cx('short-competing'))shortHost!.append(document.createElement('div'));if(cx('short-duplicate'))box.append(submit.cloneNode(true));
             if(cx('short-unverified-frame'))stage.querySelector('iframe')?.replaceWith(document.createElement('iframe'));
           }
           if(ct('role')){h.setAttribute('role','button');h.tabIndex=0;}
           if(ct('label-ref')){h.removeAttribute('aria-label');h.setAttribute('aria-labelledby','clear-fixture');h.insertAdjacentHTML('beforeend','<span id="clear-fixture">제목 지우기</span>');}
           if(ct('duplicate-cancel'))box.append(box.querySelector('button')!.cloneNode(true));
           if(ct('duplicate-complete'))box.append(submit.cloneNode(true));
           if(ct('input-label'))f.setAttribute('aria-label','테스트 비공개 문구');
           if(ct('bad-type'))f.type='password';if(ct('helper-disabled'))h.setAttribute('aria-disabled','true');
           if(ct('unbound-ref')){h.removeAttribute('aria-label');h.setAttribute('aria-labelledby','unknown-fixture');}
           if(ct('other-name'))h.setAttribute('aria-label','대화 삭제');
           if(ct('outer-extra'))box.insertAdjacentHTML('beforeend','<span tabindex="0"></span>');
           if(ct('native-role')){h.setAttribute('role','button');h.tabIndex=-1;}
           if(ct('own-field-ref')){const label=document.createElement('span');label.id='field-fixture';label.textContent='대화 제목';wrap.prepend(label);f.setAttribute('aria-labelledby',label.id);}
           if(ct('competing')){const alien=document.createElement('div');alien.setAttribute('role','alertdialog');document.body.append(alien);}
           if(ct('missing-complete-ready')||ct('missing-complete-timeout')){submit.remove();if(ct('missing-complete-ready'))pendingRestore=()=>box.append(submit);}
           if(ct('decorative'))wrap.insertAdjacentHTML('beforeend','<svg aria-hidden="true"><path/></svg>');else if(!cx('short-unknown-label'))wrap.append(h);
           if(cx('helper-not-local'))box.append(h);
           if(ct('readonly'))f.readOnly=true;if(ct('disabled'))f.disabled=true;
           if(ct('unknown-icon'))h.removeAttribute('aria-label');if(ct('outside'))box.append(h);
           if(ct('conflict'))h.setAttribute('title','삭제');if(ct('role-conflict'))h.setAttribute('role','checkbox');
           if(ct('duplicate'))wrap.append(h.cloneNode(true));if(ct('tab-positive'))h.tabIndex=1;
           if(ct('nested'))h.insertAdjacentHTML('beforeend','<span role="button" tabindex="0"></span>');
           if(ct('hidden')){const x=document.createElement('input');x.type='hidden';box.append(x);}
           if(ct('late-ready')||ct('never-ready')||ct('ready-replaced')){submit.disabled=true;}
           if(labelCase){
             const source=box.querySelector('input')!.parentElement!;
             source.outerHTML=labelCase.startsWith('full-f12')?observedFullTitleField:observedTitleLabel;const label=box.querySelector<HTMLLabelElement>('label[for]')!,addon=label.querySelector('button')!;let input=label.querySelector('input')!;if(priorInput){priorInput.removeAttribute('hidden');for(const a of input.attributes)priorInput.setAttribute(a.name,a.value);input.replaceWith(priorInput);input=priorInput;}
             if(measuredFocus){
               const actions=document.createElement('div'),cancel=submit.previousElementSibling!;cancel.before(actions);actions.append(cancel,submit);
               if(labelCase==='full-f12-focus-unmarked')for(const e of box.querySelectorAll('[bis_skin_checked]'))e.removeAttribute('bis_skin_checked');
               const focus=shortShade!.parentElement!;if(retained){expect(focus).toBe(priorFocus);expect(shortHost).toBe(relay);expect(relay!.children[1]).toBe(focus);}expect(focus.getAttribute('tabindex')).toBe('-1');expect(shortHost!.parentElement).toBe(document.body);
               expect([box,shortShade!,focus,shortHost!,document.body].map(e=>e.childElementCount)).toEqual([3,1,1,labelCase==='full-f12-focus-competing'?4:3,16]);
             }
             if(labelCase.startsWith('full-f12')){
               const svg=addon.querySelector('svg')!,path=svg.querySelector('path')!;
               if(labelCase==='full-f12-metadata'||labelCase==='full-f12-no-metadata'){
                 for(const e of [label.parentElement!,label,input,addon])for(const a of [...e.attributes])
                   if(a.name.startsWith('data-sentry-')||a.name==='bis_skin_checked'){
                     if(labelCase==='full-f12-no-metadata')e.removeAttribute(a.name);else e.setAttribute(a.name,'unrelated-test-tag');
                   }
               }
               if(labelCase==='full-f12-event')addon.setAttribute('onpointerdown','');
               if(labelCase==='full-f12-extra-data')label.setAttribute('data-sentry-unseen','x');
               if(labelCase==='full-f12-form')addon.setAttribute('form','other-form');
               if(labelCase==='full-f12-link')svg.setAttributeNS('http://www.w3.org/1999/xlink','xlink:href','#other');
               if(labelCase==='full-f12-namespace')svg.setAttributeNS('http://www.w3.org/2000/xmlns/','xmlns','urn:other');
               if(labelCase==='full-f12-stroke')path.setAttribute('stroke','url(#other)');
               if(labelCase==='full-f12-action')svg.append(document.createElementNS(svg.namespaceURI,'animate'));
             }
             if(labelCase==='dynamic'){input.id='new-fixture-id';label.htmlFor=input.id;}
             if(labelCase==='wrong-for')label.htmlFor='not-the-input';
             if(labelCase==='duplicate-id'){const other=document.createElement('span');other.id=input.id;box.append(other);}
             if(labelCase==='wrong-limit')input.maxLength=31;
             if(labelCase==='foreign-placeholder')input.placeholder='비교용 다른 입력';
             if(labelCase==='autocomplete')input.autocomplete='on';
             if(labelCase==='svg-target')addon.querySelector('path')!.setAttribute('tabindex','0');
             if(labelCase==='handler')addon.setAttribute('onclick','');
             if(labelCase==='form')addon.setAttribute('form','unbound-form');
             if(labelCase==='icon-link')addon.querySelector('svg')!.innerHTML='<a href="#unknown"><path/></a>';
             if(labelCase==='extra-child')addon.append(document.createElement('span'));
             for(const t of ['click','focus','input'])addon.addEventListener(t,()=>{helperClicks++;});
           }
         }
         const field=box.querySelector('input')!;field.value=(labelCase==='old-title'||is('wrong-title')||mode==='wrong-old'||mode==='edit239-old-title')?'다른 대상':saved;field.oninput=()=>{tally.input++;if(labelCase==='late-button')field.parentElement!.querySelector('button')!.setAttribute('formaction','#not-allowed');if(cx('short-late-swap'))shortShade?.replaceWith(shortShade.cloneNode(true));if(cx('late-focus-handler'))box.setAttribute('onclick','');if(ct('late-helper'))box.insertAdjacentHTML('beforeend','<button>추가</button>');if(is('dialog-late-competitor'))relay!.append(document.createElement('div'));if(is('dialog-replaced-twice'))box.replaceWith(box.cloneNode(true));};submit.onclick=()=>{tally.done++;if(short){if(measuredFocus&&!retained)shortShade?.parentElement?.remove();else shortShade?.remove();if(cx('short-new'))shortHost?.remove();}if(mode!=='not-reflected')saved=field.value;list();};};}};}
  Object.defineProperty(document,'elementFromPoint',{configurable:true,value:(x:number,y:number)=>{const el=[...document.querySelectorAll('*')][Math.floor(x/5)-1];return covered&&el?.tagName==='IFRAME'?(short&&tally.edit?(cx('short-global-hit')?document.body:cx('short-elsewhere')?shortHost:retained&&y===5?shortShade?.firstElementChild:shortShade):nested?(is('menu-hit')?chain[0]?.firstElementChild:is('inner-hit')?chain[0]:is('host-hit')?relay:is('body-hit')?document.body:is('wrong-hit')||is('one-foreign')&&y>5?alien:is('dialog-alien-hit')&&tally.edit?relay:chain[is('mixed-levels')&&y>5?1:2]):p239?(mode==='edit239-portal'?layer?.querySelector('aside'):mode==='edit239-alien-backdrop'||mode==='edit239-mixed-hit'&&y>5?alien:shade):mode==='edit-foreign-cover'?stage:stage.querySelector('aside')):el??null;}});
  vi.spyOn(HTMLElement.prototype,'getBoundingClientRect').mockImplementation(function(this:HTMLElement){const left=([...document.querySelectorAll('*')].indexOf(this)+1)*5;return {left,right:left+4,top:0,bottom:10,width:4,height:10} as DOMRect;});
  Object.assign(chrome.runtime,{sendMessage:async(m:{protocol?:string;kind:string;run?:string;node?:string;saveTitle?:string;titleIntent?:string})=>{if(m.protocol==='zeta-saved-interrupt-1'||m.protocol==='zeta-title-input-after-1')return x.send(m,x.sender('top'));if(m.kind==='saved-start'){run=m.run!;starts.push({...m});list();}requests.push(m.kind);const wire=JSON.parse(JSON.stringify(m));if(mode==='edit-lost-intent'&&m.kind==='saved-start')delete wire.saveTitle;
    if(mode==='edit-mixed-runtime'&&m.kind==='saved-start'){states.push('legacy-review');return {ok:true,value:{stage:'title-review',count:1,oldTitle:'기존',newTitle:'분기 1'}};}
    if(mode==='edit-unbound-origin'&&m.kind==='query')x.replace();
    const reply=await x.send(wire,sender);if(reply.value&&'stage' in reply.value)states.push(String(reply.value.stage));if(reply.value&&'reason' in reply.value&&typeof reply.value.reason==='string')notes.push(reply.value.reason);return reply;}});
  x.sent.mockImplementation(async(id,m,target)=>{
    if(target.documentId!=='top-doc'&&m.kind==='saved-title-proof'&&p239){
      if((labelCase==='wrong-target'||labelCase.endsWith('-reuse-wrong-target'))&&tally.edit||is('id-mismatch')||mode==='edit239-wrong-id')return {ok:true,value:'child-id-different'};
      if(mode==='edit239-child-screen')return {ok:true,value:'child-screen'};
      if(mode==='edit239-live')vi.setSystemTime(Date.now()+180000);
      if(mode==='edit239-unknown-child')return {ok:true,value:'private-impl-type'};
      if(mode==='edit239-child-timeout')return {ok:false,value:null};
      if(mode==='edit239-guard-after-proof')await deliver('saved-clear');
      return {ok:true,value:true};
    }
    if(target.documentId!=='top-doc'&&m.kind==='saved-title-proof')return {ok:true,value:mode!=='edit-no-proof'&&(mode==='covered-menu'||covered)&&Array.isArray((m as {marks?:unknown[]}).marks)};
    if(target.documentId==='top-doc'){
      if(pendingRestore&&m.kind==='saved-title-overlay'){setTimeout(pendingRestore,35);pendingRestore=null;}
      if((ct('late-ready')||ct('ready-replaced'))&&tally.edit&&m.kind==='saved-title-overlay'){
        const b=chain[0]?.querySelector('button:disabled') as HTMLButtonElement|null;
        if(b)setTimeout(()=>{b.disabled=false;if(ct('ready-replaced'))stage.querySelector('iframe')?.replaceWith(document.createElement('iframe'));},35);}
      if(p239&&m.kind==='saved-title-overlay'&&mode==='edit239-unknown-top')return {ok:true,value:'private-impl-type'};
      if(p239&&m.kind==='saved-title-overlay'&&mode==='edit239-signal-lost')return {ok:false,value:null};
      if(m.kind==='arm'){await deliver('arm',{...m,...(mode==='edit-other-doc'?{documents:['not-the-captured-doc']}:{})});const f=stage.querySelector('iframe');if(f)bind(f,m.tokens![0],mode==='edit-forged-origin'?'https://static.invalid':undefined);}
      if(aux&&m.kind==='bound'&&stage.querySelector('iframe'))return deliver('bound');
      if(is('measured')&&m.kind==='saved-title-overlay'&&covered&&!tally.edit){const q=await deliver('saved-title-membership');const d=(q.value as {current:import('../src/zeta/titleMembership').Membership}).current;
         expect(d).toMatchObject({basis:'accepted-input',relation:'separate',screen:'actions-menu',frameToCommon:6,menuToFrameCommon:6,ownerToCommon:4,menuToCommon:6,newDepth:4,gates:{nested:'ok'}});
         expect(d.parents.map(a=>[a.tag,a.children,a.age])).toEqual([['div',1,'new'],['div',1,'new'],['div',1,'new'],['div',1,'new'],['div',4,'before'],['body',16,'before']]);
         expect(d.hits).toHaveLength(5);expect(d.hits.every(a=>a.layer===3&&a.menuParentToHit==='inside')).toBe(true);}
       if(m.kind==='saved-title-apply'&&covered){await deliver('arm',{tokens:['refresh'],documents:['new-child']});
        if(is('target-replaced')||mode==='edit239-stale-frame')stage.querySelector('iframe')!.replaceWith(document.createElement('iframe'));
        if(mode==='edit239-replace-menu'){const box=layer!.querySelector('aside')!;box.replaceWith(box.cloneNode(true));}
        if(mode==='edit239-portal-replaced'&&shade){const other=document.createElement('div');shade.replaceWith(other);shade=other;}
        if(mode==='edit-ambiguous-frame')stage.append(document.createElement('iframe'));
        if(mode==='edit-approved-unbound'){const f=document.createElement('iframe');f.src='https://frame.pingpong.ai/preview';stage.append(f);}
        if(mode==='edit-competing-bind'){const f=document.createElement('iframe');f.src='https://static.invalid/redirect';stage.append(f);await deliver('arm',{tokens:['a','b'],documents:['new-child','other']});bind(stage.querySelector('iframe')!,'a');bind(f,'b');}
        if(mode==='edit-src-changed')stage.querySelector('iframe')!.setAttribute('src','https://static.invalid/changed');
        if(mode==='edit-other-frame')stage.querySelector('iframe')!.replaceWith(document.createElement('iframe'));}
      if(['saved-title-membership','saved-title-probe','saved-begin','saved-next','saved-plan','saved-owned','saved-title-authorize','saved-title-diagnostic','saved-title-apply','saved-title-closed','saved-title-overlay','saved-valid','saved-guard','saved-clear'].includes(m.kind))return deliver(m.kind,m);
    }return old(id,m,target);
  });
  try{
    const view=['edit-missing-top','edit-unbound-origin'].includes(mode)?{...v,frames:v.frames.filter(f=>f.frameId!==0)}:v;
    await act(async()=>root.render(createElement(Product,{view,busy:false,refresh:()=>{},toggle:()=>{},diagnostics:()=>{},warning:''})));
    await click(editing?'이름 및 메모 편집':'기존 대화 연결');const form=host.querySelector('[aria-label="등록 및 편집"]')!;
    if(editing){const field=form.querySelector('input')!;await act(async()=>{Object.getOwnPropertyDescriptor(HTMLInputElement.prototype,'value')!.set!.call(field,'분기 1');field.dispatchEvent(new Event('input',{bubbles:true}));});}else{const select=form.querySelector('select')!;await act(async()=>{select.value=book.plots[0].nodes[0].id;select.dispatchEvent(new Event('change',{bubbles:true}));});}
    const check=form.querySelector<HTMLInputElement>('[type="checkbox"]')!;expect(check.checked).toBe(false);
    if(!unchecked)await act(async()=>check.click());
    await click(editing?'저장':'분기 등록');if(mode==='stale-local'||mode==='edit-stale'){const b=parseBook(db[KEY]),p=b.plots[0],node=p.nodes.at(-1)!;db[KEY]=apply(b,{kind:'rename',plot:p.id,node:node.id,title:'다른 이름',titles:{pending:'다른 이름'}});}for(let i=0;i<19;i++){await act(async()=>{await vi.advanceTimersByTimeAsync(1200);});if(mode==='edit-cancel'&&states.includes('title-working')&&!requests.includes('saved-cancel'))await click('찾기 취소');if((p236||direct237)&&!exercised&&host.textContent?.includes('title-opener-manual')){
      exercised=true;let b=stage.querySelector<HTMLButtonElement>(p237?'header div:last-child button':'header button,nav button')!;
      const fire=(kind:'pointerdown'|'click',target:Element)=>{
        const isDown=kind==='pointerdown',physical=mode==='edit238-pen-false'?'pen':mode==='edit238-touch-false'?'touch':'mouse';
        const init:PointerEventInit={bubbles:true,button:mode===(isDown?'edit238-right-down':'edit238-right-click')?2:0,
          ctrlKey:mode==='edit236-modifier'||!isDown&&mode==='edit238-ctrl-click',altKey:!isDown&&mode==='edit238-alt-click',
          shiftKey:!isDown&&mode==='edit238-shift-click',metaKey:!isDown&&mode==='edit238-meta-click',
          pointerId:mode==='edit238-invalid-id'&&isDown||mode==='edit238-no-click-id'&&!isDown?-1:!isDown&&mode==='edit238-wrong-id'?8:7,pointerType:!isDown&&mode==='edit238-wrong-type'?'touch':!isDown&&mode==='edit238-empty-type'?'':mode==='edit238-unknown-type'?'private-impl-type':physical,
          isPrimary:isDown?mode!=='edit238-nonprimary-down':mode==='edit238-mouse-true'};
        const e=p238&&!(mode==='edit238-absent-click'&&!isDown||mode==='edit238-mouse-down-only'&&isDown)?new PointerFixture(kind,init):new MouseEvent(kind,init);Object.defineProperty(e,'target',{value:target});
        const trusted=new Proxy(e,{get(e,k){return k==='isTrusted'?!(mode==='edit238-untrusted'&&!isDown):Reflect.get(e,k,e);}});
        const ls=listenerSpy.mock.calls.filter(([name])=>name===kind);
        const cb=ls.at(-1)?.[1];if(typeof cb==='function')cb.call(document,trusted);
      };
      if(mode==='edit236-visible-before')stage.querySelector('aside')!.innerHTML='<button>제목 수정</button><button>대화 삭제</button>';
      const down=mode==='edit237-back-target'?stage.querySelector('header button path')!:mode==='edit237-wrong-control'?stage.querySelector('[aria-label="도움말"]')!:mode==='edit237-foreign-target'?document.querySelector('[data-foreign] path')!:mode==='edit236-offtarget'?stage.querySelector('section > button')!:b.querySelector('path')!;
      if(!['edit238-no-down','edit236-unpaired','edit236-unpaired-post'].includes(mode))fire('pointerdown',down);
      if(mode==='edit238-stale-frame'||mode==='edit236-stale-frame')stage.querySelector('iframe')!.replaceWith(document.createElement('iframe'));
      if(mode==='edit236-nav-replaced'||mode==='edit236-wrong-slot'){const next=b.cloneNode(true) as HTMLButtonElement;next.onclick=b.onclick;b.replaceWith(next);b=next;
        if(mode==='edit236-wrong-slot')b.before(document.createElement('span'));}
      if(mode==='edit238-repeat-down')fire('pointerdown',down);
      if(mode==='edit238-expired-request')vi.setSystemTime(Date.now()+180000);
      if(mode==='edit238-late'||mode==='edit236-late')vi.setSystemTime(Date.now()+1600);
      if(!p237&&!['edit236-offtarget','edit236-modifier','edit236-duplicate','edit236-unknown','edit236-visible-before'].includes(mode))fire('click',b.querySelector('path')!);
      if(direct237&&(gestureOkay||mode==='edit237-unsafe-actions'||p238))fire('click',mode==='edit238-wrong-target'?stage.querySelector('header button path')!:b.querySelector('path')!);
      if(mode==='edit238-double-click')fire('click',b.querySelector('path')!);
      if(p239||gestureOkay||['edit238-unsafe-menu','edit237-unsafe-actions','edit236-unsafe-menu','edit236-foreign-menu','edit236-unpaired-post'].includes(mode))b.click();
      if(mode==='edit236-foreign-menu'){const foreign=document.createElement('section');document.body.append(foreign);foreign.append(stage.querySelector('aside')!);}
    }else if(!p236&&manual&&!tally.open&&host.textContent?.includes('title-opener-manual')){const b=stage.querySelector<HTMLButtonElement>('button')!;for(const kind of ['pointerdown','click']){const listeners=listenerSpy.mock.calls.filter(([k])=>k===kind);for(const [,listener] of listeners.slice(-1))if(typeof listener==='function')listener.call(document,{type:kind,target:b,isTrusted:true} as unknown as Event);}b.click();}}
    const node=parseBook(db[KEY]).plots[0].nodes.at(-1)!;
    expect(node.title).toBe((mode==='stale-local'||mode==='edit-stale')?'다른 이름':'분기 1');expect(requests.filter(s=>s==='saved-start')).toHaveLength(unchecked||mode==='edit-unbound-origin'?0:1);
    if(editing&&!unchecked&&mode!=='edit-unbound-origin')expect(starts).toEqual([expect.objectContaining({node:node.id,saveTitle:'분기 1',titleIntent:'checked-save'})]);
    expect(states).not.toContain('title-review');expect(host.textContent).not.toContain('이 대화의 제목 변경 승인');
    expect(requests).not.toContain('saved-approve-title');expect(x.sent.mock.calls.some(([,m])=>m.kind==='saved-final')).toBe(false);
    if(mode==='edit-aux-manual')expect(notes.join(' ')).toMatch(/title-opener-name.*iframe=2.*유효 바인딩=1.*원본 연결=true/);
    if(p237)expect(exercised).toBe(direct237);
    expect(helperClicks).toBe(0);if(['exact','dynamic','full-f12','full-f12-focus','full-f12-focus-reuse','full-f12-focus-unmarked','full-f12-metadata','full-f12-no-metadata'].includes(labelCase)||['short-reused','short-new','short-other-old'].some(cx)||['helper','role','label-ref','decorative','late-ready','native-role','own-field-ref','missing-complete-ready'].some(ct)||is('measured')||is('success')||is('replace-chain')||is('same-surface')||is('mixed-levels')||['edit239-portal','edit239-backdrop','edit239-empty-host','edit239-portal-inert-hit'].includes(mode)||gestureOkay||aux||['success','covered-menu','edit','edit-refresh','edit-manual-refresh','edit-missing-top'].includes(mode)){expect(states,host.textContent??'').toContain('title-confirmed');expect(ordinal).toBe(2);expect(tally).toEqual({open:1,edit:1,input:1,done:1,remove:0,continue:0});expect(node.titles).toEqual({hint:'분기 1'});}
    else{expect(node.titles).toEqual(unchecked?undefined:{pending:(mode==='stale-local'||mode==='edit-stale')?'다른 이름':'분기 1'});expect(tally.done).toBe(mode==='not-reflected'?1:0);expect(tally.remove+tally.continue).toBe(0);
      if(retained&&labelCase.endsWith('-wrong-target'))expect(notes.join(' ')).toContain('child-id-different');else if(measuredFocus)expect(notes.join(' ')).toContain(labelCase==='full-f12-focus-risk'?'title-overlay-dialog-container-ancestor':'title-overlay-dialog-focus-unverified');
      if(dialogMode){expect(tally.open).toBe(1);expect(tally.edit).toBe(1);expect(tally.input).toBe(labelCase==='late-button'||ct('late-helper')||cx('short-late-swap')?1:0);expect(tally.done+tally.remove+tally.continue).toBe(0);if(!ct('ready-replaced')&&(!short||['short-unnamed','short-unknown-label','short-duplicate'].some(cx))){
        const log=notes.join(' ');if(mode.startsWith('edit2313-')){
          expect(log).toContain('[title-container');expect(log).not.toContain('private-fixture-value');
          if(cx('short-unnamed')||cx('short-unknown-label')){const before={...tally};const res=await chrome.runtime.sendMessage({protocol:'zeta-branch-panel-1',kind:'saved-title-probe',expectedTabId:1,windowId:1});const l=res.value.top.layout;expect(res.value.membership.current.transition).toMatchObject({host:'same-menu-host',surface:'new-after-edit',backdrop:'new-after-edit',menuGone:true,layersGone:true});expect(res.value.membership.lastFailure.failedAt).toBe('dialog-structure');expect(l.box).toMatchObject({tag:'div',tab:'absent',gate:'plain'});expect(l.ancestors).toEqual([]);expect(l.conflicts).toEqual([]);expect(l.extras[0]).toMatchObject({native:true,label:'glyph-or-absent',semantic:false});expect(log).toContain('reason=extra');expect(tally).toEqual(before);}
          if(cx('combined-blockers')){const before={...tally};const report=await chrome.runtime.sendMessage({protocol:'zeta-branch-panel-1',kind:'saved-title-probe',expectedTabId:1,windowId:1});const l=report.value.top.layout;expect(l.extras[0]).toMatchObject({native:true,relation:'same-parent',semantic:false,labelState:'unknown'});expect(l.box.gate).toBe('focus-only');expect(l.ancestors[0]).toMatchObject({depth:1,gate:'reject'});expect(l.conflicts[0].flags).toContain('formaction');expect(tally).toEqual(before);for(const part of ['formaction','handler','glyph-or-absent','same-parent'])expect(log).toContain(part);}
        }expect(log).toMatch(/\[title-dialog reason=[a-z-]+ visible=\d+ fields=\d+ cancel=\d+ complete=\d+ extras=\d+ extraButtons=\d+ helpers=\d+ nested=(true|false) type=[a-z]+ enabled=[a-z]+\]/);expect(log).not.toContain('테스트 비공개 문구');
        const reasons:Record<string,string>={readonly:'input-readonly',disabled:'inactive','unknown-icon':'extra',outside:'helper-scope',conflict:'label','role-conflict':'role',duplicate:'helper-count','tab-positive':'tabindex',nested:'nested',hidden:'hidden-control','never-ready':'mount-timeout','missing-complete-timeout':'mount-timeout','duplicate-cancel':'cancel-count','duplicate-complete':'complete-count','input-label':'label','bad-type':'input-type','unbound-ref':'label','other-name':'label','outer-extra':'role','helper-disabled':'inactive',competing:'competing'};const k=mode.slice('edit2312-'.length);if(reasons[k])expect(log).toContain('reason='+reasons[k]);}
        }
      else if(nested){expect(tally.open).toBe(1);const after=is('dialog-old-wrapper')||is('dialog-competing')||is('dialog-host-changed')||is('dialog-alien-hit')||is('dialog-replaced-twice')||is('wrong-title')||is('dialog-late-competitor');expect(tally.edit).toBe(after?1:0);expect(tally.input).toBe(is('dialog-replaced-twice')||is('dialog-late-competitor')?1:0);
        expect(tally.done+tally.remove+tally.continue).toBe(0);if(is('id-mismatch'))expect(notes.join(' ')).toContain('child-id-different');
        if(['host-hit','body-hit','wrong-hit','one-foreign','competing-layer','extra-control','old-layer','old-menu','menu-hit','inner-hit','foreign-delta','chain-deeper','other-role'].some(is)){
          const res=await chrome.runtime.sendMessage({protocol:'zeta-branch-panel-1',kind:'saved-title-probe',expectedTabId:1,windowId:1});
          const m=res.value.membership.lastFailure;expect(m).toBeTruthy();const why:Record<string,string>={'host-hit':'hit-host','body-hit':'hit-global','wrong-hit':'hit-old','one-foreign':'hit-old','competing-layer':'competing-root','extra-control':'layer-children','old-layer':'layer-depth','old-menu':'surface-old','menu-hit':'hit-surface','inner-hit':'hit-inner','foreign-delta':'competing-layer','chain-deeper':'layer-depth','other-role':'layer-kind'};expect(m.gates.nested).toBe(why[mode.slice('edit2311-'.length)]);
          if(is('host-hit')){expect(m.newDepth).toBe(4);expect(m.hits).toHaveLength(5);expect(m.hits.every((h:{layer:number|null})=>h.layer===null)).toBe(true);}}
      }else if(p239){
        if(['edit239-unknown-backdrop','edit239-stale-backdrop','edit239-alien-backdrop'].includes(mode)){
          // 기존 실패 fixture 그대로: 제품이 중단한 뒤 패널 질의가 원래 노드를 읽되 아무 동작도 재시작하지 않는다.
          const before={...tally};const query=async()=>{const res=await chrome.runtime.sendMessage({protocol:'zeta-branch-panel-1',kind:'saved-title-probe',expectedTabId:1,windowId:1});
            return res.value.membership;};const open=await query();expect(open.current).toEqual({...open.lastFailure,failedAt:'none'});expect(open.lastFailure.failedAt).toBe(mode==='edit239-alien-backdrop'?'obstruction':'top-membership');expect(open.lastFailure).toMatchObject({basis:'accepted-input',screen:'actions-menu',ownerConnected:true,buttonConnected:true,frameConnected:true,
              ownerHasFrame:true,ownerHasButton:true,buttonSlot:true,ownerParent:true,gates:mode==='edit239-unknown-backdrop'?{shade:'occupied'}:mode==='edit239-stale-backdrop'?{wrapper:'old'}:{shade:'ok'}});
          expect(open.lastFailure.pinned).toBe(false);expect(open.lastFailure.claimHits).toBe(mode==='edit239-alien-backdrop'?'differs':'unknown');expect(open.lastFailure.hits).toHaveLength(5);expect(open.lastFailure.hits[0].member).toBe(mode==='edit239-alien-backdrop'?'other':'shade-candidate');
          expect(open.lastFailure.parents.length).toBeLessThanOrEqual(6);layer!.remove();const closed=await query();
          expect(closed.current).toBeNull();expect(closed.lastFailure).toEqual(open.lastFailure);expect(tally).toEqual(before);
        }
        const log=notes.join(' ');if(!['edit239-guard-after-proof','edit239-live'].includes(mode))expect(log).toMatch(/reason=accepted-click.*post=(?:actions|unsafe-actions|multiple|unknown|other)/s);
        const codes:Record<string,string>={'duplicate':'overlay-top-competing','unexpected-dialog':'overlay-top-competing','alien-backdrop':'overlay-obstruction','unknown-backdrop':'overlay-top-membership','stale-backdrop':'overlay-top-membership','wrong-id':'overlay-child-id-different','child-screen':'overlay-child-screen','child-timeout':'overlay-child-response','signal-lost':'overlay-top-response','stale-frame':'frame-replaced','mixed-hit':'overlay-obstruction','old-title':'old-title-mismatch','guard-after-proof':'guard-lost','portal-replaced':'overlay-top-membership','live':'overlay-request-expired','unknown-child':'overlay-child-response','unknown-top':'overlay-top-response','moved-shade':'overlay-top-membership','replace-menu':'overlay-top-membership'};
        expect(log).toContain('title-'+codes[mode.slice(8)]);
        expect(tally.edit).toBe(mode==='edit239-old-title'?1:0);expect(tally.input).toBe(0);expect(log).not.toContain('private-impl-type');
      }else if(p238){
        expect(exercised).toBe(true);expect(tally.edit+tally.input+tally.done).toBe(0);const log=notes.join(' ');
        const reasons:Record<string,string>={'no-down':'primary-click-unpaired','nonprimary-down':'nonprimary-down','wrong-id':'pointer-id-mismatch','wrong-type':'pointer-type-mismatch','empty-type':'pointer-type-mismatch','unknown-type':'pointer-type-invalid','right-down':'button-not-left','right-click':'button-not-left','ctrl-click':'modifier-ctrl','alt-click':'modifier-alt','meta-click':'modifier-meta','shift-click':'modifier-shift','repeat-down':'pair','late':'expired','wrong-target':'back-target','double-click':'phase','mouse-down-only':'primary-click-unpaired','invalid-id':'pointer-id-invalid','no-click-id':'pointer-id-mismatch','stale-frame':'guard','expired-request':'guard'};
        if(mode==='edit238-expired-request'){expect(log).toContain('guard=run-expired');expect(tally.open).toBe(0);}else if(mode==='edit238-unsafe-menu')expect(log).toContain('title-actions-menu-unsafe');else if(mode==='edit238-untrusted'){expect(log).not.toContain('reason=accepted-click');expect(tally.open).toBe(0);}else expect(log).toContain('reason='+reasons[mode.slice(8)]);
        if(mode==='edit238-right-click')expect(log).toMatch(/mouseButton=right.*primary=no.*pointerType=mouse.*downApproved=yes/);
        if(mode==='edit238-nonprimary-down')expect(log).toMatch(/primary=no.*downApproved=no/);expect(log).not.toContain('private-impl-type');
      }else if(p237){expect(exercised).toBe(true);expect(tally.edit+tally.input+tally.done).toBe(0);expect(tally.open).toBe(mode==='edit237-unsafe-actions'?1:0);
        const log=notes.join(' ');if(mode==='edit237-unsafe-actions')expect(log).toContain('title-actions-menu-unsafe');else{
          const reason:Record<string,string>={'edit237-duplicate-menu':'opener-duplicate','edit237-back-target':'back-target','edit237-wrong-control':'control-name','edit237-duplicate-final':'continue-duplicate','edit237-missing-final':'continue-missing','edit237-foreign-target':'target-outside','edit237-other-preview':'target-outside','edit237-competing-icon':'opener-ambiguous','edit237-disjoint':'scope-boundary','edit237-limit':'scope-limit','edit237-duplicate-back':'back-duplicate','edit237-role-menu':'opener-duplicate','edit237-app-root':'scope-boundary','edit237-outside-region':'scope-boundary'};
          expect(log).toContain('reason='+reason[mode]);if(mode==='edit237-duplicate-menu')expect(log).toMatch(/controls=4 target=yes continues=1 menus=2/);
          if(mode==='edit237-duplicate-final')expect(log).toMatch(/controls=4 target=yes continues=2/);if(mode==='edit237-missing-final')expect(log).toMatch(/controls=2 target=yes continues=0/);
        }}
      if(p236){
        expect(exercised).toBe(true);expect(tally.edit+tally.input+tally.done).toBe(0);
        const log=notes.join(' ');expect(log).not.toMatch(/fixture-private-alias|<svg|<path|https:\/\//);
        if(mode==='edit236-foreign-menu')expect(log).toContain('title-manual-menu-scope');
        else if(mode==='edit236-unsafe-menu')expect(log).toMatch(/title-actions-menu-unsafe.*event=click.*reason=accepted-click.*pre=none.*post=unsafe-actions/s);
        else{
          expect(log).toMatch(/title-input-interrupted.*event=(pointerdown|click).*doc=top.*phase=opener.*button=native/s);
          const why:Record<string,string>={'edit236-offtarget':'control-name','edit236-duplicate':'opener-duplicate','edit236-unknown':'name-affordance','edit236-modifier':'modifier-ctrl','edit236-late':'expired','edit236-stale-frame':'guard','edit236-unpaired':'pair','edit236-unpaired-post':'pair','edit236-wrong-slot':'pair','edit236-visible-before':'pre-surface'};
          expect(log).toContain('reason='+(why[mode]??'scope'));
          if(mode==='edit236-unpaired-post')expect(log).toContain('post=actions');
          if(mode==='edit236-offtarget')expect(log).toContain('post=unobserved');
          if(mode!=='edit236-offtarget')expect(log).toMatch(/icon=svg.*header=yes.*name=other/s);
        }
      }
      if(mode==='ambiguous-opener'){expect(tally.open).toBe(0);expect(host.textContent).toContain('title-opener-manual');}
      if(mode==='wrong-old')expect(host.textContent).toContain('title-old-title-mismatch');
      if(mode==='unsafe-menu')expect(host.textContent).toContain('title-actions-menu-unsafe');
      if(mode==='stale-local')expect(host.textContent).toContain('title-save-mismatch');
      if(mode==='not-reflected'){expect(host.textContent).toContain('title-not-reflected');await click('제출 결과만 다시 확인');for(let i=0;i<12;i++)await act(async()=>{await vi.advanceTimersByTimeAsync(1200);});expect(tally.done).toBe(1);}
      if(mode==='edit-unbound-origin')expect(host.textContent).toContain('title-root-unverified');
      if(mode==='edit-lost-intent'||mode==='edit-mixed-runtime')expect(host.textContent).toContain('title-save-scope-lost');
      if(mode==='edit-no-proof')expect(host.textContent).toContain('title-overlay-child-response');
      if(['edit-ambiguous-frame','edit-approved-unbound','edit-competing-bind','edit-browser-competitor'].includes(mode))expect(host.textContent).toContain('title-frame-ambiguous');
      if(mode==='edit-competing-bind')expect(host.textContent).toMatch(/iframe=2.*대상 후보=2.*유효 바인딩=2.*원본 연결=true.*가림=true/);
      if(mode==='edit-src-changed')expect(host.textContent).toContain('title-frame-replaced');
      if(mode==='edit-foreign-cover')expect(host.textContent).toContain('title-overlay-obstruction');
      if(['edit-other-doc','edit-forged-origin'].includes(mode))expect(host.textContent).toContain('title-authorization-invalid');
      if(newModes.includes(mode)){expect(tally.edit+tally.input+tally.done).toBe(0);expect(notes.join(' ')).not.toMatch(/static\.invalid|frame\.pingpong|new-child|<iframe/);}
      if(mode==='edit-other-frame')expect(host.textContent).toContain('title-frame-replaced');
      if(mode==='edit-stale')expect(host.textContent).toContain('title-save-mismatch');
      if(mode==='covered-replaced')expect(host.textContent).toContain('title-preview-identity');
      if(['wrong-old','not-reflected','unsafe-menu'].includes(mode))expect(states,host.textContent??'').toContain('stopped');}
  }finally{if(cx('global-focus'))document.body.removeAttribute('tabindex');await act(async()=>root.unmount());style.remove();}
});