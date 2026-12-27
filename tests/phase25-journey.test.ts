// @vitest-environment jsdom
// @vitest-environment-options {"url":"https://zeta-ai.io/"}
// 브라우저 탭/자식 표본과 제타 응답을 합성하되, 탐색/저장 정책 및 상위 DOM 제어는 배포 코드 그대로 사용한다.
import {afterEach,expect,it,vi} from 'vitest';
import {productRoundtrip} from './fixtures/productRoundtrip';
import {setup} from './backgroundFixture';
import {apply,parseBook,KEY} from '../src/product/model';
import {evidence} from '../src/product/identity';
import {observedFullTitleField} from './fixtures/observedFullTitleField';
import {siteTitle} from '../src/zeta/firstSave';
import type {Status} from '../src/product/savedJourney';
afterEach(()=>{vi.restoreAllMocks();vi.useRealTimers();vi.unstubAllGlobals();vi.resetModules();document.body.replaceChildren();});
it.each(['product','first','saved','checkpoint','resume','wrong','quota','revisit','lost-submit','latched','stale-title','sync-date','sync-same','sync-personal','sync-wrong','sync-no-opener','sync-arbitrary','sync-off','sync-cycle','sync-unconfirmed','sync-migrated','sync-not-reflected','sync-long','sync-auto-name','sync-other','sync-row','sync-duplicate','sync-covered','sync-back-outside','sync-foreign-editor','sync-no-header','sync-stay-refresh','sync-stay-delay','sync-stay-transient','sync-stay-conflict','sync-priority','sync-fallback','sync-return-title','sync-list-skip'])('제품 이동/실측 DOM 경로: %s',async mode=>{
 const x=await setup();if(mode==='product')delete x.session['zeta.observe.1'];const v=(await x.panel()).value!,base=evidence(v.capture),rootTitle='긴 출발 '+'가'.repeat(24)+'😀마지막';
 let book=apply(parseBook(undefined),{kind:'root',marks:base,title:rootTitle,name:'시험'});
 const plot=book.plots[0],source=plot.nodes[0];
 const dst=base.map(m=>({...m,h:(m.i+100).toString(16).padStart(64,'0')}));
 if(mode==='sync-auto-name'){
   const slot=crypto.randomUUID();book=apply(book,{kind:'reserve',plot:plot.id,node:source.id,plan:{slot,name:'',link:true}});
   book=apply(book,{kind:'sync-options',enabled:true});
   book=apply(book,{kind:'branch',parent:source.id,plot:plot.id,title:'',marks:dst,choice:'',autoSlot:slot,binding:{id:crypto.randomUUID(),sourceAt:Date.now(),source:base,dest:dst,anchor:4,shape:'middle',basis:'direct'}});
   expect(book.plots[0].nodes[1].title).toBe('분기 1');expect(book.plots[0].nodes[1].titles?.pending).toBeUndefined();
 }else book=apply(book,{kind:'branch',parent:source.id,plot:plot.id,title:mode==='sync-long'?'가'.repeat(29)+'😀마지막':'목적지',marks:dst,choice:'',titles:mode.startsWith('sync-priority')||mode==='sync-fallback'?{}:{hint:mode==='sync-wrong'?'2026. 12. 28.':'동명'}});
 const sync=mode.startsWith('sync-');let zetaName=['sync-personal','sync-off','sync-migrated'].includes(mode)?'직접 지은 제목':mode==='sync-arbitrary'?'임의 문자열 (!!!) '+ '가'.repeat(30):mode==='sync-same'?'목적지':'2026. 12. 28.'; let recoverButton:(()=>void)|undefined,delay=0,selectedOffset=100;const visited:number[]=[];let menus=0,edits=0,inputs=0,submits=0,previews=0;const hints:unknown[]=[];
 if(sync){
   if(mode==='sync-migrated')book=parseBook({...book,syncNames:true,syncDatePattern:true});
   else book=apply(book,{kind:'sync-options',enabled:!['sync-off','sync-priority','sync-fallback'].includes(mode)});
 }
 const dest=book.plots[0].nodes[1],scIndex=2;
 if(mode==='checkpoint'){book=apply(book,{kind:'scene',plot:plot.id,node:dest.id,title:'장면',memo:'',proof:{index:scIndex,idHash:(100+scIndex).toString(16).padStart(64,'0'),textHash:(1000+scIndex).toString(16).padStart(64,'0')},witness:dst.slice(0,4)});}
 let trip={offset:0,title:'원본',source:'',first:false};if(mode==='product')book=parseBook(undefined);
 Object.assign(chrome.storage.local,{get:async()=>({[KEY]:book}),set:async(a:Record<string,typeof book>)=>{if(a[KEY])book=a[KEY];}});
 Object.defineProperty(navigator,'locks',{configurable:true,value:{request:async(_k:string,fn:()=>unknown)=>fn()}});
 Object.assign(chrome.runtime,{sendMessage:async()=>({ok:true})});
 const style=document.createElement('style');style.textContent='*{opacity:1;visibility:visible}';document.head.append(style);
 const get=()=>[...document.querySelectorAll('*')];
 vi.spyOn(HTMLElement.prototype,'getBoundingClientRect').mockImplementation(function(this:HTMLElement){const left=(get().indexOf(this)+1)*5;return {left,right:left+4,top:0,bottom:10,width:4,height:10} as DOMRect;});
 Object.defineProperty(document,'elementFromPoint',{configurable:true,value:(x:number)=>{const el=get()[Math.floor(x/5)-1];return mode==='sync-covered'&&el?.getAttribute('aria-label')==='더보기'?document.body:el??null;}});
 let content!:(m:unknown,s:unknown,r:(v:{ok:boolean;value:unknown})=>void)=>boolean;
 const bg=chrome.runtime.onMessage.addListener;chrome.runtime.onMessage.addListener=f=>{content=f as typeof content;};
 await import('../src/entrypoints/content/index');chrome.runtime.onMessage.addListener=bg;
 const wire=(m:{kind:string})=>new Promise<{ok:boolean;value:unknown}>(resolve=>content({protocol:'zeta-branch-runtime-1',...m},{id:'ext'},resolve));
 const buttons=(w:string)=>[...document.querySelectorAll('button')].find(b=>b.textContent===w)!;
 let pauses=0,run=crypto.randomUUID(),back=false,save=0,done=0,discard=0,final=0;
 function chat(){document.body.innerHTML='<main><header><div><button aria-label="대화 메뉴 열기"><svg/></button></div></header><iframe></iframe></main>';x.setScreen('chat');x.setTop('main');x.show();
   document.querySelector('button')!.onclick=()=>{x.setTop('main');document.body.insertAdjacentHTML('beforeend','<div role="dialog">'+['새로하기','이어하기','대화 프로필','책갈피 목록','대화 삭제'].map(w=>'<div><button><span>'+w+'</span></button></div>').join('')+'</div>');buttons('이어하기').onclick=list;};}
 function list(){x.setTop('saved-rooms');x.hide();document.body.innerHTML='<div data-testid="saved-room-list-scroll"><div><button><span></span><span>목록<span> · </span>정보</span></button><button aria-expanded="false">⋮</button></div></div>';const b=document.querySelector('button')!;b.firstElementChild!.textContent=mode==='product'?trip.title:back?siteTitle(rootTitle):sync?zetaName:'동명';b.onclick=preview;if(mode==='sync-list-skip'){const other=b.parentElement!.cloneNode(true) as HTMLElement;b.parentElement!.before(other);const wrong=other.querySelector('button')!;wrong.firstElementChild!.textContent='목적지';wrong.children[1].append('1');wrong.onclick=()=>{visited.push(0);selectedOffset=300;preview();};b.onclick=()=>{visited.push(1);selectedOffset=100;preview();};}if(['sync-priority','sync-fallback','sync-return-title'].includes(mode)&&(!back&&(mode!=='sync-return-title'||submits>0))){const row=b.parentElement!,host=row.parentElement!;host.replaceChildren();const names=mode==='sync-return-title'?['다른 방',zetaName]:['다른 방','목적지','연습','목적지'];names.forEach((name,i)=>{const clone=row.cloneNode(true) as HTMLElement,button=clone.querySelector('button')!;button.firstElementChild!.textContent=name;button.children[1].append(String(i));button.onclick=()=>{visited.push(i);selectedOffset=i===(mode==='sync-fallback'?0:mode==='sync-return-title'?1:3)?100:300+i*30;preview();};host.append(clone);});}if(mode==='sync-wrong'){const row=b.parentElement!,other=row.cloneNode(true) as HTMLElement;row.after(other);other.querySelector('button')!.onclick=preview;}}
 function preview(){previews++;x.show();x.replace(0,12);x.setScreen('preview');x.setTop('main');const offset=mode==='product'?trip.offset:back?0:(mode==='wrong'||mode==='sync-wrong')?200:selectedOffset;x.mapRows(r=>({...r,idHash:(r.index+offset).toString(16).padStart(64,'0')}));
   document.body.innerHTML='<main><div data-chat-room><iframe></iframe><div><button>대화 이어하기</button></div></div></main>';
   if(sync&&mode!=='sync-no-opener'){const pane=document.querySelector('[data-chat-room]')!;// 실측 헤더. 클래스/Sentry 값과 경로 좌표는 권한이 아니다.
   // depth 1..6의 자식/버튼 수를 실측대로 둔다. testid 값은 임의의 시험값이다.
   const markup='<div><div data-testid="fixture-wrapper"><header><div><div><button type="button" aria-label="뒤로가기"></button><span></span><div class="absolute right-0"><button type="button" aria-label="더보기" aria-expanded="false" data-sentry-element="IconButton" data-sentry-source-file="index.tsx" data-sentry-component="Button"><svg viewBox="0 0 24 24"><path fill="currentColor" stroke="currentColor" d="M12 4h1 M12 12h1 M12 20h1"/></svg></button></div></div></div></header></div></div>';
   pane.insertAdjacentHTML('afterbegin',markup);const header=pane.querySelector('header')!,more=header.querySelector<HTMLButtonElement>('button[aria-label="더보기"]')!;
   if(['sync-priority','sync-fallback','sync-list-skip'].includes(mode)){const b=header.querySelector<HTMLButtonElement>('[aria-label="뒤로가기"]')!;b.innerHTML='<svg/>';b.onclick=list;}
   if(mode==='sync-other'){const other=document.createElement('section');other.setAttribute('data-chat-room','');pane.after(other);other.append(header);}
   // 서로 다른 레이아웃에서도 같은 방/같은 역할만 본다. 추가된 보조 제어는 실행하지 않는다.
   if(mode==='sync-personal'){header.append(more);pane.insertAdjacentHTML('beforeend','<button type="button">시험 정보</button>');}
   if(mode==='sync-no-header')header.replaceWith(...header.childNodes);
   if(mode==='sync-back-outside')pane.append(header.querySelector('[aria-label="뒤로가기"]')!);
   if(mode==='sync-row')more.parentElement!.setAttribute('role','listitem');
   if(mode==='sync-duplicate'){const copy=more.cloneNode(true) as HTMLButtonElement;more.parentElement!.after(copy);copy.onclick=()=>{menus++};}
   if(mode==='sync-return-title')header.querySelector('span')!.textContent=zetaName;const host=mode==='sync-foreign-editor'?document.body:pane;host.insertAdjacentHTML('beforeend','<aside></aside>');const box=host.querySelector('aside')!;more.onclick=()=>{menus++;box.innerHTML='<button>제목 수정</button><button>대화 삭제</button>';box.querySelector('button')!.onclick=()=>{edits++;box.innerHTML='<p>저장된 대화의 제목을 입력해주세요</p><input><button>취소</button><button>완료</button>';const field=box.querySelector('input')!;field.value=zetaName;field.oninput=()=>{inputs++};buttons('완료').onclick=()=>{submits++;if(mode!=='sync-not-reflected')zetaName=field.value;if(mode.startsWith('sync-stay-')||mode==='sync-return-title'){box.remove();if(mode==='sync-return-title')header.querySelector('span')!.textContent=zetaName;if(mode==='sync-stay-refresh'||mode==='sync-stay-conflict'){x.replace(0,12);const f=pane.querySelector('iframe')!;f.replaceWith(document.createElement('iframe'));if(mode==='sync-stay-conflict')x.mapRows(r=>({...r,idHash:(r.index+300).toString(16).padStart(64,'0')}));}if(mode==='sync-stay-transient'){x.hide();recoverButton=()=>{x.show();x.replace(0,12);};}if(mode==='sync-stay-delay'){const b=buttons('대화 이어하기'),p=b.parentElement!;b.remove();recoverButton=()=>{p.append(b)};}}else if(mode==='sync-unconfirmed')box.remove();else list();};};};}
   buttons('대화 이어하기').onclick=()=>{final++;if((mode==='product'&&!trip.first)||back||mode==='saved'||mode==='checkpoint')return chat();
     if(mode==='quota'){document.body.insertAdjacentHTML('beforeend','<div role="alert">저장 공간 부족</div>');return;}
     const box=document.createElement('div');document.body.append(box);box.innerHTML='<h5>현재 대화를 저장하고 이어할까요?</h5><button type="button">저장 안함</button><button type="button">저장</button>';
     buttons('저장 안함').onclick=()=>{discard++};buttons('저장').onclick=()=>{save++;box.innerHTML='<h5>어떤 제목으로 저장할까요?</h5><p>한 번 저장한 대화는 이어하면 자동으로 저장돼요</p>'+observedFullTitleField+'<button type="button">취소</button><button type="button">완료</button>';box.querySelector('input')!.value='2026. 12. 28.';
      if(mode==='stale-title')box.querySelector('input')!.oninput=()=>box.querySelector('input')!.value='직접 변경';
      buttons('완료').onclick=()=>{done++;expect(box.querySelector('input')!.value).toBe(siteTitle(mode==='product'?trip.source:rootTitle));if(mode!=='latched')chat();};};};}
 const old=x.sent.getMockImplementation()!;
 x.sent.mockImplementation(async(id,m,t)=>{if(t.documentId==='top-doc'){
   if(m.kind==='arm'){await wire(m);const f=document.querySelector('iframe');if(f)window.dispatchEvent(new MessageEvent('message',{origin:'https://frame.pingpong.ai',source:f.contentWindow,data:{zetaFrameProbe:m.tokens![0]}}));}
   if(m.kind==='saved-begin')hints.push((m as {hints?:string[];hint?:string}).hints??[(m as {hint?:string}).hint]);
   if(m.kind.startsWith('saved-')){const value=await wire(m);return mode==='lost-submit'&&m.kind==='saved-first-step'&&value.value==='submitted'?{ok:false,value:null}:value;}
 }if(sync&&t.documentId!=='top-doc'&&m.kind==='saved-title-frame-clear')return {ok:true,value:true};if(mode==='product'&&m.kind==='capture'&&m.force&&t.documentId!=='top-doc'){const rows=x.capture().rows;if(rows.length)x.move(rows[0].index,rows.at(-1)!.index);}return old(id,m,t);});
 if(mode==='product'){chat();await productRoundtrip(x,()=>book,(value)=>{trip=value;},()=>({save,done,discard,final}));return;}
 const request=async(kind:string)=>{const reply=await x.send({protocol:'zeta-branch-panel-1',kind,run,node:back?source.id:dest.id,checkpoint:mode==='checkpoint'?book.plots[0].scenes[0].id:undefined,expectedTabId:1,expectedDoc:'top-doc',automatic:true,windowId:1},{id:'ext',url:'chrome-extension://ext/sidepanel.html'});return reply.value as unknown as Status;};
 const travel=async()=>{let out=await request('saved-start');for(let i=0;i<38;i++){
   if(['arrived','moved','stopped','manual-return'].includes(out.stage))break;
   if(mode==='resume'&&save===1&&!done&&!pauses){pauses++;x.focus(2);expect((await request('saved-step')).stage).toBe('waiting');x.focus(1);}
   if(recoverButton&&++delay===3){recoverButton();recoverButton=undefined;}vi.setSystemTime(Date.now()+1300);out=await request('saved-step');
 }return out;};
 chat();let out=await travel();
 if(sync){if(mode==='sync-list-skip'){expect(out.stage,out.reason).toBe('arrived');expect(visited).toEqual([0,1,1]);expect([submits,final,save,discard]).toEqual([1,1,1,0]);return;}if(mode==='sync-stay-conflict'){expect([submits,final,save]).toEqual([1,0,0]);expect(out.stage).toBe('stopped');return;}if(['sync-priority','sync-fallback'].includes(mode)){expect(out.stage,JSON.stringify({out,visited})).toBe('arrived');expect(visited).toEqual(mode==='sync-priority'?[1,3]:[1,3,0]);expect([menus,submits,final,save]).toEqual([0,0,1,1]);return;}if(mode.startsWith('sync-stay-')||mode==='sync-return-title'){expect({stage:out.stage,submits,previews,final,save,done,discard}).toEqual({stage:'arrived',submits:1,previews:1,final:1,save:1,done:1,discard:0});if(mode==='sync-return-title'){expect(book.plots[0].nodes[1]).toMatchObject({titles:{hint:zetaName},firstSave:{status:'verified',name:zetaName}});back=true;run=crypto.randomUUID();expect((await travel()).stage).toBe('arrived');book=parseBook(structuredClone(book));back=false;run=crypto.randomUUID();expect((await travel()).stage).toBe('arrived');expect(visited).toEqual([1]);expect(book.plots[0].nodes[1].titles?.hint).toBe(zetaName);expect(submits).toBe(1);}return;}if(mode==='sync-foreign-editor'){expect(out.stage).toBe('stopped');expect(out.reason).toMatch(/수정|제목/);expect([menus,edits,inputs,submits,final]).toEqual([1,0,0,0,0]);return;}if(mode==='sync-wrong'){expect([menus,submits,save,final]).toEqual([0,0,0,0]);return;}expect(out,JSON.stringify({out,menus,submits,previews})).toMatchObject({stage:'arrived'});const edit=['sync-date','sync-personal','sync-arbitrary','sync-cycle','sync-unconfirmed','sync-not-reflected','sync-long','sync-auto-name','sync-back-outside'].includes(mode);expect([menus,edits,inputs,submits]).toEqual(edit?[1,1,1,1]:[0,0,0,0]);expect([save,done,discard,final]).toEqual([1,1,0,1]);
   const reason:Record<string,RegExp>={'sync-no-header':/헤더/,'sync-no-opener':/더보기/,'sync-other':/헤더|미리보기/,'sync-row':/헤더|미리보기/,'sync-duplicate':/여러 개/,'sync-covered':/가려/,'sync-same':/이미 같/,'sync-off':/꺼져/,'sync-migrated':/꺼져/,'sync-not-reflected':/이전 제목/,'sync-unconfirmed':/반영됐는지/};
   if(reason[mode]){expect(out.reason).toMatch(reason[mode]);const cached=await request('saved-result');expect(cached.reason).toBe(out.reason);}
   expect(book.plots[0].nodes[0].firstSave?.name).toBe(siteTitle(rootTitle));if(mode==='sync-not-reflected'||mode==='sync-unconfirmed'){expect(book.plots[0].nodes[1].syncSubmission?.next).toBe('목적지');expect(book.plots[0].nodes[1].titles?.hint).not.toBe('목적지');return;}if(edit){expect(zetaName).toBe(siteTitle(dest.title));expect(book.plots[0].nodes[1]).toMatchObject({firstSave:{name:zetaName,status:'verified'},titles:{hint:zetaName}});}if(mode==='sync-cycle'){back=true;run=crypto.randomUUID();expect((await travel()).stage).toBe('arrived');book=apply(book,{kind:'rename',plot:plot.id,node:dest.id,title:'새 목적지😀'});back=false;run=crypto.randomUUID();hints.length=0;expect((await travel()).stage).toBe('arrived');expect(hints[0]).toEqual(['새 목적지😀','목적지']);expect([menus,submits,zetaName]).toEqual([2,2,'새 목적지😀']);expect(book.plots[0].nodes[1].titles?.hint).toBe(zetaName);}return;}
 if(mode==='wrong'){expect(final).toBe(0);return;}if(mode==='quota'){expect(out.stage).toBe('stopped');expect([final,save,done,discard]).toEqual([1,0,0,0]);return;}
 if(mode==='latched'||mode==='stale-title'){expect(done).toBe(mode==='latched'?1:0);expect([final,save,discard]).toEqual([1,1,0]);expect(book.plots[0].nodes[0].firstSave).toBeUndefined();return;}
 if(mode==='lost-submit'){expect(out.stage).toBe('arrived');expect([save,done,final,discard]).toEqual([1,1,1,0]);expect(book.plots[0].nodes[0].firstSave).toBeUndefined();return;}
 expect(out,JSON.stringify(out)).toMatchObject({stage:mode==='checkpoint'?'moved':'arrived'});expect(final).toBe(1);if(mode==='resume')expect(pauses).toBe(1);expect(discard).toBe(0);
 if(mode==='saved'||mode==='checkpoint'){expect([save,done]).toEqual([0,0]);return;}
 expect([save,done]).toEqual([1,1]);expect(book.plots[0].nodes[0]).toMatchObject({title:rootTitle,firstSave:{name:siteTitle(rootTitle),status:'submitted'}});
 if(mode==='revisit'){back=true;run=crypto.randomUUID();out=await travel();expect(out.stage).toBe('arrived');expect([save,done,discard,final]).toEqual([1,1,0,2]);
 expect(book.plots[0].nodes[0]).toMatchObject({firstSave:{status:'verified'},titles:{hint:siteTitle(rootTitle)}});}
});