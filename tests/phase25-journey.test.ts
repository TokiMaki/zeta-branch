// @vitest-environment jsdom
// @vitest-environment-options {"url":"https://zeta-ai.io/"}
// 브라우저 탭/자식 표본과 제타 응답을 합성하되, 탐색/저장 정책 및 상위 DOM 제어는 배포 코드 그대로 사용한다.
import {afterEach,expect,it,vi} from 'vitest';
import {setup} from './backgroundFixture';
import {apply,parseBook,KEY} from '../src/product/model';
import {evidence} from '../src/product/identity';
import {observedFullTitleField} from './fixtures/observedFullTitleField';
import {siteTitle} from '../src/zeta/firstSave';
import type {Status} from '../src/product/savedJourney';
afterEach(()=>{vi.restoreAllMocks();vi.useRealTimers();vi.unstubAllGlobals();vi.resetModules();document.body.replaceChildren();});
it.each(['first','saved','checkpoint','resume','wrong','quota','revisit','lost-submit','latched','stale-title'])('제품 이동/실측 DOM 경로: %s',async mode=>{
 const x=await setup(),v=(await x.panel()).value!,base=evidence(v.capture),rootTitle='긴 출발 '+'가'.repeat(24)+'😀마지막';
 let book=apply(parseBook(undefined),{kind:'root',marks:base,title:rootTitle,name:'시험'});
 const plot=book.plots[0],source=plot.nodes[0];
 const dst=base.map(m=>({...m,h:(m.i+100).toString(16).padStart(64,'0')}));
 book=apply(book,{kind:'branch',parent:source.id,plot:plot.id,title:'목적지',marks:dst,choice:'',titles:{hint:'동명'}});
 const dest=book.plots[0].nodes[1],scIndex=2;
 if(mode==='checkpoint'){book=apply(book,{kind:'scene',plot:plot.id,node:dest.id,title:'장면',memo:'',proof:{index:scIndex,idHash:(100+scIndex).toString(16).padStart(64,'0'),textHash:(1000+scIndex).toString(16).padStart(64,'0')},witness:dst.slice(0,4)});}
 Object.assign(chrome.storage.local,{get:async()=>({[KEY]:book}),set:async(a:Record<string,typeof book>)=>{if(a[KEY])book=a[KEY];}});
 Object.defineProperty(navigator,'locks',{configurable:true,value:{request:async(_k:string,fn:()=>unknown)=>fn()}});
 Object.assign(chrome.runtime,{sendMessage:async()=>({ok:true})});
 const style=document.createElement('style');style.textContent='*{opacity:1;visibility:visible}';document.head.append(style);
 const get=()=>[...document.querySelectorAll('*')];
 vi.spyOn(HTMLElement.prototype,'getBoundingClientRect').mockImplementation(function(this:HTMLElement){const left=(get().indexOf(this)+1)*5;return {left,right:left+4,top:0,bottom:10,width:4,height:10} as DOMRect;});
 Object.defineProperty(document,'elementFromPoint',{configurable:true,value:(x:number)=>get()[Math.floor(x/5)-1]??null});
 let content!:(m:unknown,s:unknown,r:(v:{ok:boolean;value:unknown})=>void)=>boolean;
 const bg=chrome.runtime.onMessage.addListener;chrome.runtime.onMessage.addListener=f=>{content=f as typeof content;};
 await import('../src/entrypoints/content/index');chrome.runtime.onMessage.addListener=bg;
 const wire=(m:{kind:string})=>new Promise<{ok:boolean;value:unknown}>(resolve=>content({protocol:'zeta-branch-runtime-1',...m},{id:'ext'},resolve));
 const buttons=(w:string)=>[...document.querySelectorAll('button')].find(b=>b.textContent===w)!;
 let pauses=0,run=crypto.randomUUID(),back=false,save=0,done=0,discard=0,final=0;
 function chat(){document.body.innerHTML='<main><header><div><button aria-label="대화 메뉴 열기"><svg/></button></div></header><iframe></iframe></main>';x.setScreen('chat');x.setTop('main');x.show();
   document.querySelector('button')!.onclick=()=>{x.setTop('main');document.body.insertAdjacentHTML('beforeend','<div role="dialog">'+['새로하기','이어하기','대화 프로필','책갈피 목록','대화 삭제'].map(w=>'<div><button><span>'+w+'</span></button></div>').join('')+'</div>');buttons('이어하기').onclick=list;};}
 function list(){x.setTop('saved-rooms');x.hide();document.body.innerHTML='<div data-testid="saved-room-list-scroll"><div><button><span></span><span>목록<span> · </span>정보</span></button><button aria-expanded="false">⋮</button></div></div>';const b=document.querySelector('button')!;b.firstElementChild!.textContent=back?siteTitle(rootTitle):'동명';b.onclick=preview;}
 function preview(){x.show();x.replace(0,12);x.setScreen('preview');x.setTop('main');const offset=back?0:mode==='wrong'?200:100;x.mapRows(r=>({...r,idHash:(r.index+offset).toString(16).padStart(64,'0')}));
   document.body.innerHTML='<main><div data-chat-room><iframe></iframe><div><button>대화 이어하기</button></div></div></main>';
   buttons('대화 이어하기').onclick=()=>{final++;if(back||mode==='saved'||mode==='checkpoint')return chat();
     if(mode==='quota'){document.body.insertAdjacentHTML('beforeend','<div role="alert">저장 공간 부족</div>');return;}
     const box=document.createElement('div');document.body.append(box);box.innerHTML='<h5>현재 대화를 저장하고 이어할까요?</h5><button type="button">저장 안함</button><button type="button">저장</button>';
     buttons('저장 안함').onclick=()=>{discard++};buttons('저장').onclick=()=>{save++;box.innerHTML='<h5>어떤 제목으로 저장할까요?</h5><p>한 번 저장한 대화는 이어하면 자동으로 저장돼요</p>'+observedFullTitleField+'<button type="button">취소</button><button type="button">완료</button>';box.querySelector('input')!.value='2026. 12. 28.';
      if(mode==='stale-title')box.querySelector('input')!.oninput=()=>box.querySelector('input')!.value='직접 변경';
      buttons('완료').onclick=()=>{done++;expect(box.querySelector('input')!.value).toBe(siteTitle(rootTitle));if(mode!=='latched')chat();};};};}
 const old=x.sent.getMockImplementation()!;
 x.sent.mockImplementation(async(id,m,t)=>{if(t.documentId==='top-doc'){
   if(m.kind==='arm'){await wire(m);const f=document.querySelector('iframe');if(f)window.dispatchEvent(new MessageEvent('message',{origin:'https://frame.pingpong.ai',source:f.contentWindow,data:{zetaFrameProbe:m.tokens![0]}}));}
   if(m.kind.startsWith('saved-')){const value=await wire(m);return mode==='lost-submit'&&m.kind==='saved-first-step'&&value.value==='submitted'?{ok:false,value:null}:value;}
 }return old(id,m,t);});
 const request=async(kind:string)=>{const reply=await x.send({protocol:'zeta-branch-panel-1',kind,run,node:back?source.id:dest.id,checkpoint:mode==='checkpoint'?book.plots[0].scenes[0].id:undefined,expectedTabId:1,expectedDoc:'top-doc',automatic:true,windowId:1},{id:'ext',url:'chrome-extension://ext/sidepanel.html'});return reply.value as unknown as Status;};
 const travel=async()=>{let out=await request('saved-start');for(let i=0;i<20;i++){
   if(['arrived','moved','stopped','manual-return'].includes(out.stage))break;
   if(mode==='resume'&&save===1&&!done&&!pauses){pauses++;x.focus(2);expect((await request('saved-step')).stage).toBe('waiting');x.focus(1);}
   vi.setSystemTime(Date.now()+1300);out=await request('saved-step');
 }return out;};
 chat();let out=await travel();
 if(mode==='wrong'){expect(final).toBe(0);return;}if(mode==='quota'){expect(out.stage).toBe('stopped');expect([final,save,done,discard]).toEqual([1,0,0,0]);return;}
 if(mode==='latched'||mode==='stale-title'){expect(done).toBe(mode==='latched'?1:0);expect([final,save,discard]).toEqual([1,1,0]);expect(book.plots[0].nodes[0].firstSave).toBeUndefined();return;}
 if(mode==='lost-submit'){expect(out.stage).toBe('arrived');expect([save,done,final,discard]).toEqual([1,1,1,0]);expect(book.plots[0].nodes[0].firstSave).toBeUndefined();return;}
 expect(out,JSON.stringify(out)).toMatchObject({stage:mode==='checkpoint'?'moved':'arrived'});expect(final).toBe(1);if(mode==='resume')expect(pauses).toBe(1);expect(discard).toBe(0);
 if(mode==='saved'||mode==='checkpoint'){expect([save,done]).toEqual([0,0]);return;}
 expect([save,done]).toEqual([1,1]);expect(book.plots[0].nodes[0]).toMatchObject({title:rootTitle,firstSave:{name:siteTitle(rootTitle),status:'submitted'}});
 if(mode==='revisit'){back=true;run=crypto.randomUUID();out=await travel();expect(out.stage).toBe('arrived');expect([save,done,discard,final]).toEqual([1,1,0,2]);
 expect(book.plots[0].nodes[0]).toMatchObject({firstSave:{status:'verified'},titles:{hint:siteTitle(rootTitle)}});}
});