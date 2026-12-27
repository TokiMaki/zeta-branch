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

afterEach(()=>{vi.restoreAllMocks();vi.useRealTimers();vi.unstubAllGlobals();vi.resetModules();document.body.replaceChildren();});
it.each(['success','unchecked','ambiguous-opener','wrong-old','not-reflected','unsafe-menu','covered-menu','covered-replaced','stale-local','wrong-target'])('저장 한 번부터 실제 제목 쓰기·재검증: %s',async mode=>{
  const x=await setup(),v=(await x.panel()).value!,sender={id:'ext',url:'chrome-extension://ext/sidepanel.html'};
  const states:string[]=[],requests:string[]=[];vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT',true);
  const book=apply(parseBook(undefined),{kind:'root',name:'플롯',title:'출발',marks:evidence(v.capture).map((m,i)=>({...m,h:(500+i).toString(16).padStart(64,'0')}))});
  const db:Record<string,unknown>={[KEY]:book},get=async()=>db,events={addListener:vi.fn(),removeListener:vi.fn()};
  Object.assign(chrome.storage.local,{get,set:async(a:Record<string,unknown>)=>{Object.assign(db,a);}});
  Object.assign(chrome.storage,{onChanged:events});Object.assign(chrome.windows,{getCurrent:async()=>({id:1,focused:true})});
  Object.defineProperty(navigator,'locks',{configurable:true,value:{request:async(_k:string,fn:()=>unknown)=>fn()}});
  const style=document.createElement('style');style.textContent='* {opacity:1; visibility:visible}';document.head.append(style);
  const host=document.createElement('div'),root=createRoot(host),stage=document.createElement('div');document.body.append(stage);
  const click=async(t:string)=>{const b=[...host.querySelectorAll('button')].find(e=>e.textContent===t);expect(b).toBeTruthy();await act(async()=>b!.click());};
  const old=x.sent.getMockImplementation()!,tally={open:0,edit:0,input:0,done:0,remove:0,continue:0};let saved='기존',ordinal=0,run='';
  const bg=chrome.runtime.onMessage.addListener;let content!:(m:unknown,s:unknown,r:(v:{ok:boolean;value:unknown})=>void)=>boolean;
  chrome.runtime.onMessage.addListener=(f)=>{content=f as typeof content;};
  await import('../src/entrypoints/content/index');chrome.runtime.onMessage.addListener=bg;
  const deliver=(kind:string,extra={})=>new Promise<{ok:boolean;value:unknown}>(ok=>{const handled=content({protocol:'zeta-branch-runtime-1',kind,run,...extra},{id:'ext'},ok);if(!handled)ok({ok:false,value:null});});
  function list(){x.hide();x.setTop('saved-rooms');stage.innerHTML='<div data-testid="saved-room-list-scroll"><div><button><span></span><span>목록<span> · </span>정보</span></button><button aria-expanded="false">⋮</button></div></div>';
    const body=stage.querySelector('button')!;body.firstElementChild!.textContent=saved;body.onclick=()=>{ordinal++;preview();};}
  function preview(){x.show();x.setTop('main');x.replace(0,12);x.mapRows(r=>({...r,idHash:(mode==='wrong-target'?r.index+250:r.index).toString(16).padStart(64,'0')}));x.setScreen('preview');
    stage.innerHTML='<section><iframe></iframe><button aria-label="저장 대화 옵션" aria-haspopup="menu">⋮</button><button>대화 이어하기</button></section><aside></aside>';
    const [b,cont]=stage.querySelectorAll('button');cont.onclick=()=>{tally.continue++;};if(mode==='ambiguous-opener')b.after(b.cloneNode(true));
    b.onclick=()=>{tally.open++;if(mode==='covered-menu'||mode==='covered-replaced')x.hide();if(mode==='covered-replaced')x.replace();const box=stage.querySelector('aside')!;box.innerHTML='<button>제목 수정</button><button>대화 삭제</button>'+(mode==='unsafe-menu'?'<button>추가</button>':'');
      const [edit,rm]=box.querySelectorAll('button');rm.onclick=()=>{tally.remove++;};edit.onclick=()=>{tally.edit++;box.innerHTML='<p>저장된 대화의 제목을 입력해주세요</p><input><button>취소</button><button>완료</button>';
        const field=box.querySelector('input')!;field.value=mode==='wrong-old'?'다른 대상':saved;field.oninput=()=>{tally.input++;};box.querySelectorAll('button')[1].onclick=()=>{tally.done++;if(mode!=='not-reflected')saved=field.value;list();};};};}
  Object.defineProperty(document,'elementFromPoint',{configurable:true,value:(x:number)=>[...document.querySelectorAll('*')][Math.floor(x/5)-1]??null});
  vi.spyOn(HTMLElement.prototype,'getBoundingClientRect').mockImplementation(function(this:HTMLElement){const left=([...document.querySelectorAll('*')].indexOf(this)+1)*5;return {left,right:left+4,top:0,bottom:10,width:4,height:10} as DOMRect;});
  Object.assign(chrome.runtime,{sendMessage:async(m:{kind:string;run?:string})=>{if(m.kind==='saved-start'){run=m.run!;list();}requests.push(m.kind);const reply=await x.send(m,sender);if(reply.value&&'stage' in reply.value)states.push(String(reply.value.stage));return reply;}});
  x.sent.mockImplementation(async(id,m,target)=>{
    if(target.documentId!=='top-doc'&&m.kind==='saved-title-proof')return {ok:true,value:mode==='covered-menu'&&Array.isArray((m as {marks?:unknown[]}).marks)};
    if(target.documentId==='top-doc'){
      if(m.kind==='arm'){await deliver('arm',{tokens:m.tokens});const frame=document.querySelector('iframe');if(frame)window.dispatchEvent(new MessageEvent('message',{origin:'https://frame.pingpong.ai',source:frame.contentWindow,data:{zetaFrameProbe:m.tokens![0]}}));}
      if(['saved-begin','saved-next','saved-plan','saved-owned','saved-title-authorize','saved-title-apply','saved-title-closed','saved-title-overlay','saved-valid','saved-guard','saved-clear'].includes(m.kind))return deliver(m.kind,m);
    }return old(id,m,target);
  });
  try{
    await act(async()=>root.render(createElement(Product,{view:v,busy:false,refresh:()=>{},toggle:()=>{},diagnostics:()=>{},warning:''})));
    await click('현재 대화 수동 연결');const form=host.querySelector('[aria-label="등록 및 편집"]')!;
    const select=form.querySelector('select')!;await act(async()=>{select.value=book.plots[0].nodes[0].id;select.dispatchEvent(new Event('change',{bubbles:true}));});
    const check=form.querySelector<HTMLInputElement>('[type="checkbox"]')!;expect(check.checked).toBe(false);
    if(mode!=='unchecked')await act(async()=>check.click());
    await click('분기 등록');if(mode==='stale-local'){const b=parseBook(db[KEY]),p=b.plots[0],node=p.nodes.at(-1)!;db[KEY]=apply(b,{kind:'rename',plot:p.id,node:node.id,title:'다른 이름',titles:{pending:'다른 이름'}});}for(let i=0;i<19;i++)await act(async()=>{await vi.advanceTimersByTimeAsync(1200);});
    const node=parseBook(db[KEY]).plots[0].nodes.at(-1)!;
    expect(node.title).toBe(mode==='stale-local'?'다른 이름':'분기 1');expect(requests.filter(s=>s==='saved-start')).toHaveLength(mode==='unchecked'?0:1);
    expect(requests).not.toContain('saved-approve-title');expect(x.sent.mock.calls.some(([,m])=>m.kind==='saved-final')).toBe(false);
    if(mode==='success'||mode==='covered-menu'){expect(states,host.textContent??'').toContain('title-confirmed');expect(ordinal).toBe(2);expect(tally).toEqual({open:1,edit:1,input:1,done:1,remove:0,continue:0});expect(node.titles).toEqual({hint:'분기 1'});}
    else{expect(node.titles).toEqual(mode==='unchecked'?undefined:{pending:mode==='stale-local'?'다른 이름':'분기 1'});expect(tally.done).toBe(mode==='not-reflected'?1:0);expect(tally.remove+tally.continue).toBe(0);
      if(mode==='ambiguous-opener'){expect(tally.open).toBe(0);expect(host.textContent).toContain('title-opener-manual');}
      if(mode==='wrong-old')expect(host.textContent).toContain('title-old-title-mismatch');
      if(mode==='unsafe-menu')expect(host.textContent).toContain('title-actions-menu-unsafe');
      if(mode==='stale-local')expect(host.textContent).toContain('title-save-mismatch');
      if(mode==='not-reflected'){expect(host.textContent).toContain('title-not-reflected');await click('제출 결과만 다시 확인');for(let i=0;i<12;i++)await act(async()=>{await vi.advanceTimersByTimeAsync(1200);});expect(tally.done).toBe(1);}
      if(mode==='covered-replaced')expect(host.textContent).toContain('title-preview-identity');
      if(['wrong-old','not-reflected','unsafe-menu'].includes(mode))expect(states,host.textContent??'').toContain('stopped');}
  }finally{await act(async()=>root.unmount());style.remove();}
});