// @vitest-environment jsdom
// @vitest-environment-options {"url":"https://zeta-ai.io/"}
// 브라우저 탭/자식 표본과 제타 응답을 합성하되, 탐색/저장 정책 및 상위 DOM 제어는 배포 코드 그대로 사용한다.
import {afterEach,expect,it,vi} from 'vitest';
import {productRoundtrip,checkLandingHighlight,type Trip} from './fixtures/productRoundtrip';
import {landingModes,preview2910,measuredPreview,measuredFinal,verifiedLanding} from './fixtures/arrival2910';
import {evolutionModes,registration,previewRows} from './fixtures/evolvingPreview297';
import {measuredList,measuredModes} from './fixtures/measuredList295';
import {setup} from './backgroundFixture';
import {apply,parseBook,KEY} from '../src/product/model';
import {evidence} from '../src/product/identity';
import {observedFullTitleField} from './fixtures/observedFullTitleField';
import {roomFingerprint} from '../src/product/room';
import {siteTitle} from '../src/zeta/firstSave';
import type {Status} from '../src/product/savedJourney';
afterEach(()=>{vi.restoreAllMocks();vi.useRealTimers();vi.unstubAllGlobals();vi.resetModules();document.body.replaceChildren();});
const subsetModes=[...landingModes.map(v=>'evolved-arrival-2910-'+v),...evolutionModes.map(v=>'evolved-'+v),'exact','shift','special','missing','bookmark','wide','shifted-extension','shifted-mixed','node-clash','scene-clash','mixed','reorder','duplicate','reread'].map(v=>'sync-subset-'+v);
const finalFrames=['hidden','detached','stale','duplicate','miss','pending','active','replaced','renavigated','repeat','stuck','hidden-binding','outside-chat','same-frame-conflict'].map(v=>'final-frame-'+v);
const titlePairs=['sync-pair-frame-title-only','sync-pair-hidden','sync-pair-no-opener','sync-pair-stage-competitor','sync-pair-uncertain','sync-pair-menu-absent','sync-pair-skip-popup'];
it.each([...titlePairs,...finalFrames,...subsetModes,'sync-mix-control','sync-mix-uncertain','sync-mix-one','sync-mix-two','sync-mix-all','sync-mix-partial','sync-mix-duplicate','final-aux','sync-stay-aux','final-type','final-unknown','menu-gap','menu-aux','menu-replaced','menu-competition','short-wrong','short-product','short-one','short-two','short-collision','product','product-progress','product-departure-history','product-departure-history-slot','product-departure-history-moved','product-departure-roundtrip','product-departure-short','product-departure-lock-busy','product-departure-lock-once','product-departure-revision','product-departure-reject-foreign','product-departure-reject-duplicate','product-departure-reject-replaced','product-departure-reject-address','product-departure-reject-legacy','product-departure-reject-changed','product-departure-reject-answer','product-departure-reject-rename','product-departure-transient','first','uuid-first','saved','checkpoint','resume','wrong','quota','revisit','lost-submit','latched','stale-title','sync-date','sync-same','sync-personal','sync-wrong','sync-no-opener','sync-arbitrary','sync-off','sync-cycle','sync-unconfirmed','sync-migrated','sync-not-reflected','sync-long','sync-auto-name','sync-other','sync-row','sync-duplicate','sync-covered','sync-back-outside','sync-foreign-editor','sync-no-header','sync-stay-refresh','sync-stay-delay','sync-stay-transient','sync-stay-conflict','sync-priority','sync-fallback','sync-return-title','sync-list-skip'])('제품 이동/실측 DOM 경로: %s',journey);
it.each(measuredModes.map(v=>'sync-measured-'+v))('제품 이동/실측 DOM 경로: %s',{timeout:120000},journey);
async function journey(mode:string){
 const subset=mode.startsWith('sync-subset-')?mode.slice(12):'',hash=(n:number)=>n.toString(16).padStart(64,'0');
 const evolved=subset.startsWith('evolved-')?subset.slice(8):'';
 const arrival=evolved.startsWith('arrival-2910-')?evolved.slice('arrival-2910-'.length):'', landing=!!arrival||evolved.startsWith('landing-');
 const large=mode.startsWith('sync-measured-')?mode.slice('sync-measured-'.length):'',ml=large?measuredList(large):null;
 const titleSync=large==='title'||large==='race';
 const departure=mode.startsWith('product-departure-'),departureMode=departure?mode.slice('product-departure-'.length):'';
 const product=large==='ui'||mode==='product'||mode==='product-progress'||departure||mode==='short-product',short=mode.startsWith('short-')||departureMode==='short', end=short?(mode==='short-two'?1:0):12; const x=await setup();if(product)delete x.session['zeta.observe.1'];const v=(await x.panel()).value!,base=evidence(v.capture),rootTitle='긴 출발 '+'가'.repeat(24)+'😀마지막';
 let book=apply(mode==='sync-auto-name'?parseBook(undefined):parseBook({version:2,revision:0,plots:[]}),{kind:'root',marks:base,title:rootTitle,name:'시험'});
 const roomAddress='https://zeta-ai.io/ko/rooms/00000000-0000-4000-8000-00000000000a',roomKey=await roomFingerprint(roomAddress);
 if((mode==='uuid-first'||mode==='menu-competition')){x.address(roomAddress);book=apply(book,{kind:'bind-room',plot:book.plots[0].id,node:book.plots[0].nodes[0].id,marks:base,roomKey:roomKey!});}
 const plot=book.plots[0],source=plot.nodes[0];
 const dst=evolved?registration(evolved).map(r=>({i:arrival?10+r.index+(r.index>=11?1:0):r.index,h:hash(r.token)})):subset?Array.from({length:15},(_,i)=>({i,h:hash(i+100)})):base.map(m=>({...m,h:(m.i+100).toString(16).padStart(64,'0')}));
 if(mode==='sync-auto-name'){
   const slot=crypto.randomUUID();book=apply(book,{kind:'reserve',plot:plot.id,node:source.id,plan:{slot,name:'',link:true}});
   expect(book.syncAllTitles).toBe(true);
   book=apply(book,{kind:'branch',parent:source.id,plot:plot.id,title:'',marks:dst,choice:'',autoSlot:slot,binding:{id:crypto.randomUUID(),sourceAt:Date.now(),source:base,dest:dst,anchor:4,shape:'middle',basis:'direct'}});
   expect(book.plots[0].nodes[1].title).toBe('분기 1');expect(book.plots[0].nodes[1].titles?.pending).toBeUndefined();
 }else book=apply(book,{kind:'branch',parent:source.id,plot:plot.id,title:mode==='sync-long'?'가'.repeat(29)+'😀마지막':'목적지',marks:dst,choice:'',titles:mode.startsWith('sync-priority')||mode==='sync-fallback'?{}:{hint:mode==='sync-wrong'?'2026. 12. 28.':'동명'}});
 const sync=mode.startsWith('sync-');let zetaName=['sync-personal','sync-off','sync-migrated'].includes(mode)?'직접 지은 제목':mode==='sync-arbitrary'?'임의 문자열 (!!!) '+ '가'.repeat(30):mode==='sync-same'?'목적지':'2026. 12. 28.'; let recoverButton:(()=>void)|undefined,delay=0,selectedOffset=100;const visited:number[]=[];let menus=0,edits=0,inputs=0,submits=0,previews=0;const hints:unknown[]=[];
 if(sync){
   if(mode==='sync-migrated')book=parseBook({...book,syncNames:true,syncDatePattern:true});
   else book=apply(book,{kind:'sync-options',enabled:(!ml||titleSync)&&!['sync-off','sync-priority','sync-fallback'].includes(mode)});
 }
 if(arrival&&arrival!=='rename')zetaName='목적지';
 if(titleSync){zetaName='기존 제목';book.plots[0].nodes[1].titles={hint:zetaName};}
 const otherKey=await roomFingerprint(roomAddress.replace(/a$/,'b'));if(short){x.move(0,end);x.address(roomAddress);book=parseBook({...book,plots:[{...book.plots[0],nodes:book.plots[0].nodes.map((n,j)=>({...n,high:end,marks:n.marks.slice(0,end+1),roomKey:j===0?roomKey:otherKey}))}]});}
 const dest=book.plots[0].nodes[1],scIndex=2;
 if(landing){x.address(roomAddress);book=apply(book,{kind:'bind-room',plot:plot.id,node:source.id,marks:base,roomKey:roomKey!});if(arrival!=='legacy')book=apply(book,{kind:'bind-room',plot:plot.id,node:dest.id,marks:dst,roomKey:otherKey!});}
 const mixed=mode.startsWith('sync-mix-'),aux=mode==='final-aux'||mode==='sync-stay-aux'||mode==='final-unknown';
 if(mixed){
   book=apply(book,{kind:'sync-options',enabled:false});
   const marks=(offset:number,n:number,start=0)=>base.slice(0,n).map((q,i)=>({i:i+start,h:(i+offset).toString(16).padStart(64,'0')}));
   if(mode!=='sync-mix-control'){
     const more=(m:typeof base,key?:string)=>{book=apply(book,{kind:'root',marks:m,title:'별도 방',name:'다른 모음',roomKey:key});};
     if(mode==='sync-mix-all'){
       x.address(roomAddress);book=apply(book,{kind:'bind-room',plot:plot.id,node:source.id,marks:base,roomKey:roomKey!});
       book=apply(book,{kind:'bind-room',plot:plot.id,node:dest.id,marks:dst,roomKey:otherKey!});
       more(marks(670,4));book.plots.at(-1)!.nodes[0].marks=marks(670,4,40);
       more(marks(300,base.length),'c'.repeat(64));
       book=apply(book,{kind:'scene',plot:plot.id,node:dest.id,title:'장면',memo:'',proof:{index:2,idHash:dst[2].h,textHash:'1'.repeat(64)},witness:dst.slice(0,4)});
     }
     more(marks(610,mode==='sync-mix-two'?2:1),'e'.repeat(64));const p=book.plots.at(-1)!;
     if(mode==='sync-mix-all'){
       book=apply(book,{kind:'root',marks:marks(640,2),roomKey:'d'.repeat(64),title:'두 행',name:'추가'});
       const extra=book.plots.pop()!;const owner=book.plots.at(-1)!;owner.nodes.push(extra.nodes[0]);owner.edges.push({...book.plots[0].edges[0],id:crypto.randomUUID(),parent:owner.nodes[0].id,child:extra.nodes[0].id,method:'manual',origin:null,candidate:null});
     }
     if(mode==='sync-mix-partial')p.nodes[0].marks=[dst[0]];
     if(mode==='sync-mix-duplicate')p.nodes[0].marks=[...dst];
   }
 }
 if(subset){
   for(const [off,n] of (arrival?[[950,1],[970,2]]:[[900,5],[950,1],[970,2]]))book=apply(book,{kind:'root',marks:Array.from({length:n},(_,j)=>({i:j,h:hash(off+j)})),roomKey:n<3?hash(off):undefined,title:'다른 이야기',name:'다른 모음'});
   if(evolved==='outside-owner')book.plots.at(-1)!.nodes[0].marks[0]={i:0,h:hash(700)};
   if(evolved==='scene-owner')book=apply(book,{kind:'scene',plot:plot.id,node:source.id,title:'다른 장면',memo:'',proof:{index:3,idHash:hash(700),textHash:hash(1000)},witness:base.slice(0,4)});
   if(subset==='node-clash')book.plots.at(-1)!.nodes[0].marks[0]={i:0,h:dst[3].h};
   if(subset==='scene-clash')book=apply(book,{kind:'scene',plot:plot.id,node:source.id,title:'기존 장면',memo:'',proof:{index:3,idHash:dst[3].h,textHash:hash(900)},witness:base.slice(0,4)});
   if(subset==='bookmark'){book=apply(book,{kind:'scene',plot:plot.id,node:dest.id,title:'대상 장면',memo:'',proof:{index:12,idHash:hash(112),textHash:hash(700)},witness:dst.slice(9,13)});book.plots[0].nodes[1].marks=dst.map(m=>m.i>=9&&m.i<=12?{...m,i:m.i+7,h:hash(m.i+510)}:m).sort((a,b)=>a.i-b.i);}
 }
 if(mode==='checkpoint'){book=apply(book,{kind:'scene',plot:plot.id,node:dest.id,title:'장면',memo:'',proof:{index:scIndex,idHash:(100+scIndex).toString(16).padStart(64,'0'),textHash:(1000+scIndex).toString(16).padStart(64,'0')},witness:dst.slice(0,4)});}
 let trip:Trip={offset:0,title:'원본',source:'',first:false};if(product)book=parseBook(undefined);
 Object.assign(chrome.storage.local,{get:async()=>({[KEY]:book}),set:async(a:Record<string,typeof book>)=>{if(a[KEY])book=a[KEY];}});
 let armed='',injected=0,dispatched=false,sourceForces=0;
 Object.defineProperty(navigator,'locks',{configurable:true,value:{request:async(k:string,options:unknown,fn?:((lock:unknown)=>unknown))=>{
   if(typeof options==='function')return options({name:k,mode:'exclusive'});
   if((armed==='revision'||armed==='reject-rename')&&!injected){injected++;book=apply(book,{kind:'rename',plot:book.plots[0].id,node:book.plots[0].nodes[0].id,title:armed==='reject-rename'?'다시 지은 이름':book.plots[0].nodes[0].title,memo:'병렬 패널 메모'});}
   if(armed==='lock-busy'||armed==='lock-once'&&!injected){injected++;return fn?.(null);}return fn?.({name:k,mode:'exclusive'});
 }}});
 Object.assign(chrome.runtime,{sendMessage:async()=>({ok:true})});
 const style=document.createElement('style');style.textContent='*{opacity:1;visibility:visible}';document.head.append(style);
 const get=()=>[...document.querySelectorAll('*')];
 vi.spyOn(HTMLElement.prototype,'getBoundingClientRect').mockImplementation(function(this:HTMLElement){const box=ml?.bounds(this);if(box)return box;const left=(get().indexOf(this)+1)*5;return {left,right:left+4,top:0,bottom:10,width:4,height:10} as DOMRect;});
 Object.defineProperty(document,'elementFromPoint',{configurable:true,value:(x:number,y:number)=>{const h=ml?.hit(x,y);if(h)return h;const el=get()[Math.floor(x/5)-1];return mode==='sync-covered'&&el?.getAttribute('aria-label')==='더보기'?document.body:el??null;}});
 if(ml) {vi.stubGlobal('innerHeight',960);const original=window.getComputedStyle.bind(window);vi.spyOn(window,'getComputedStyle').mockImplementation((el,...rest)=>ml.live()?{opacity:'1',visibility:'visible',display:'block',overflowY:'auto'} as CSSStyleDeclaration:original(el,...rest));}
 let content!:(m:unknown,s:unknown,r:(v:{ok:boolean;value:unknown})=>void)=>boolean;
 const bg=chrome.runtime.onMessage.addListener;chrome.runtime.onMessage.addListener=f=>{content=f as typeof content;};
 await import('../src/entrypoints/content/index');chrome.runtime.onMessage.addListener=bg;
 const wire=(m:{kind:string})=>new Promise<{ok:boolean;value:unknown}>(resolve=>content({protocol:'zeta-branch-runtime-1',...m},{id:'ext'},resolve));
 const buttons=(w:string)=>[...document.querySelectorAll('button')].find(b=>b.textContent===w)!;
 let pauses=0,run=crypto.randomUUID(),back=false,save=0,done=0,discard=0,final=0;
 const restoreSource=x.rememberChild();let waitedForChat=0;
 function chat(){if(departure&&trip.window&&final){const [from,to,salt]=trip.window;x.move(from,to);x.mapRows(r=>({...r,idHash:hash(trip.tokens?.[r.index-from]??salt+r.index)}));}else if(arrival&&final){
     const start=arrival==='less'?41:29;x.replace(start,start+(arrival==='less'?4:14));if(arrival==='stale-doc')restoreSource();
     x.mapRows(r=>({...r,idHash:arrival==='foreign'&&r.index===start?base[0].h:hash(arrival==='less'&&r.index<start+2?preview2910[r.index-start]:800+r.index)}));
     shortRoom(arrival==='wrong'?0:100);if(arrival==='duplicate')book.plots.at(-1)!.nodes[0].roomKey=otherKey!;
   }else if(landing&&final){const known=previewRows('tail').filter((n):n is number=>n!==null);x.move(30,40);x.mapRows(r=>({...r,idHash:hash(known[r.index-30])}));shortRoom(100);if(evolved==='landing-wrong')x.address(roomAddress.replace(/a$/,'c'));}else if(mode==='product-progress'&&trip.offset===100&&final){x.move(6,16);x.mapRows(r=>({...r,idHash:hash(r.index<=13?100+r.index:700+r.index-14)}));}else if(evolved&&final){x.move(0,16);x.omit(evolved==='gap'?[8]:[]);x.mapRows(r=>({...r,idHash:hash(evolved==='gap'&&r.index>=9?r.index+99:r.index+100)}));}else if(subset&&final){x.move(0,14);x.omit([]);x.mapRows(r=>({...r,idHash:hash(r.index+100)}));}if(short||departure||mode==='sync-mix-all')shortRoom(product?trip.offset:previews>0&&!back?100:0);document.body.innerHTML='<main><header><div><button aria-label="대화 메뉴 열기"><svg/></button></div></header><iframe></iframe></main>';x.setScreen('chat');x.setTop('main');x.show();
   if(final&&arrival==='popup')document.body.insertAdjacentHTML('beforeend','<div role="dialog"><button>취소</button></div>');
   if(final&&arrival==='loading'){x.setScreen('unknown');x.hide();}
   document.querySelector('button')!.onclick=()=>{x.setTop('main');if(mode.startsWith('menu-'))x.hide();if(mode==='menu-replaced')x.replace();if(mode==='menu-competition')x.address(roomAddress.replace(/a$/,'c'));const render=()=>{document.body.insertAdjacentHTML('beforeend','<div role="dialog">'+['새로하기','이어하기','대화 프로필','책갈피 목록','대화 삭제'].map(w=>'<div><button><span>'+w+'</span></button></div>').join('')+'</div>');buttons('이어하기').onclick=list;};if(mode==='menu-gap')recoverButton=render;else render();};}
 function measuredPick(n:number){selectedOffset=n===ml!.target?100:500+n*30;preview();}
 function list(){x.setTop('saved-rooms');x.hide();if(ml){ml.open(measuredPick,product?trip.title:undefined);return;}document.body.innerHTML='<div data-testid="saved-room-list-scroll"><div><button><span></span><span>목록<span> · </span>정보</span></button><button aria-expanded="false">⋮</button></div></div>';const b=document.querySelector('button')!;b.firstElementChild!.textContent=product?trip.title:back?siteTitle(rootTitle):sync?zetaName:'동명';b.onclick=preview;if(mixed){const row=b.parentElement!,host=row.parentElement!;host.replaceChildren();
   const offsets=mode==='sync-mix-all'?[300,350,100]:[350,100];offsets.forEach((off,i)=>{const clone=row.cloneNode(true) as HTMLElement,bt=clone.querySelector('button')!;bt.firstElementChild!.textContent='목적지';bt.children[1].append(String(i));bt.onclick=()=>{visited.push(i);selectedOffset=off;preview();};host.append(clone);});}if(mode==='sync-list-skip'){const other=b.parentElement!.cloneNode(true) as HTMLElement;b.parentElement!.before(other);const wrong=other.querySelector('button')!;wrong.firstElementChild!.textContent='목적지';wrong.children[1].append('1');wrong.onclick=()=>{visited.push(0);selectedOffset=300;preview();};b.onclick=()=>{visited.push(1);selectedOffset=100;preview();};}if(['sync-priority','sync-fallback','sync-return-title'].includes(mode)&&(!back&&(mode!=='sync-return-title'||submits>0))){const row=b.parentElement!,host=row.parentElement!;host.replaceChildren();const names=mode==='sync-return-title'?['다른 방',zetaName]:['다른 방','목적지','연습','목적지'];names.forEach((name,i)=>{const clone=row.cloneNode(true) as HTMLElement,button=clone.querySelector('button')!;button.firstElementChild!.textContent=name;button.children[1].append(String(i));button.onclick=()=>{visited.push(i);selectedOffset=i===(mode==='sync-fallback'?0:mode==='sync-return-title'?1:3)?100:300+i*30;preview();};host.append(clone);});}if(mode==='sync-wrong'){const row=b.parentElement!,other=row.cloneNode(true) as HTMLElement;row.after(other);other.querySelector('button')!.onclick=preview;}}
 function preview(){previews++;x.show();const start=mode==='sync-mix-uncertain'&&selectedOffset!==100?40:0;x.replace(start,start+end);x.setScreen('preview');x.setTop('main');const offset=product?trip.offset:back?0:(mode==='wrong'||mode==='sync-wrong'||mode==='short-wrong')?200:selectedOffset;x.mapRows(r=>({...r,idHash:(r.index+offset).toString(16).padStart(64,'0')}));
   if(subset){
     const shiftedBoundary=subset==='shifted-extension'||subset==='shifted-mixed',start=shiftedBoundary?1:subset==='exact'?2:0;
     x.move(start,start+(subset==='special'?11:subset==='wide'?31:subset==='shifted-extension'?15:subset==='shifted-mixed'?14:10));
     x.mapRows(r=>{const j=r.index-start,special=subset==='special'&&j===5,k=j-(subset==='special'&&j>5?1:0),
       idx=subset==='shifted-mixed'&&k===14?600:shiftedBoundary||subset==='wide'?k:subset==='missing'?[0,1,3,4,5,6,7,9,10,13,14][k]:subset==='reorder'&&k===4?7:subset==='reorder'&&k===5?6:subset==='duplicate'&&k===4?5:subset==='mixed'&&k===6?600:k+2;
       return {...r,special,idHash:hash(100+idx)};});
   }
   if(departure&&trip.window){const [from,to,salt]=trip.window;x.move(from,to);x.mapRows(r=>({...r,idHash:hash(trip.tokens?.[r.index-from]??salt+r.index)}));}
   if(evolved||mode==='product-progress'&&trip.offset===100){const rows=arrival?preview2910:previewRows(evolved||'tail');
     const off=arrival?9:0;x.move(off,off+rows.length-1);x.omit([]);x.mapRows(r=>({...r,special:rows[r.index-off]===null,idHash:hash(rows[r.index-off]??9000)}));}
   document.body.innerHTML='<main><div data-chat-room><iframe></iframe><div><button>대화 이어하기</button></div></div></main>';
   if(titlePairs.includes(mode)){const primary=document.querySelector('iframe')!;primary.src='https://frame.pingpong.ai/';const other=document.createElement('iframe');other.src='https://frame.pingpong.ai/';other.hidden=true;document.body.append(other);if(mode==='sync-pair-frame-title-only'){const unbound=document.createElement('iframe');unbound.hidden=true;document.body.append(unbound);}}
   if(mode==='final-type')buttons('대화 이어하기').type='button';
   if(mode.startsWith('final-frame-hidden')||mode==='final-frame-outside-chat'){const other=document.createElement('iframe');other.hidden=mode!=='final-frame-outside-chat';document.body.append(other);}
   if(mode==='final-frame-active'){const other=document.createElement('iframe');document.querySelector('[data-chat-room]')!.append(other);}
   if(aux){const extra=document.createElement('iframe');if(mode!=='final-unknown')extra.src='https://example.invalid/fixture';document.body.append(extra);}
   if(sync&&mode!=='sync-no-opener'&&mode!=='sync-pair-no-opener'&&mode!=='sync-pair-skip-popup'){const pane=document.querySelector('[data-chat-room]')!;// 실측 헤더. 클래스/Sentry 값과 경로 좌표는 권한이 아니다.
   // depth 1..6의 자식/버튼 수를 실측대로 둔다. testid 값은 임의의 시험값이다.
   const markup='<div><div data-testid="fixture-wrapper"><header><div><div><button type="button" aria-label="뒤로가기"></button><span></span><div class="absolute right-0"><button type="button" aria-label="더보기" aria-expanded="false" data-sentry-element="IconButton" data-sentry-source-file="index.tsx" data-sentry-component="Button"><svg viewBox="0 0 24 24"><path fill="currentColor" stroke="currentColor" d="M12 4h1 M12 12h1 M12 20h1"/></svg></button></div></div></div></header></div></div>';
   pane.insertAdjacentHTML('afterbegin',markup);const header=pane.querySelector('header')!,more=header.querySelector<HTMLButtonElement>('button[aria-label="더보기"]')!;
   if(ml||mixed||['sync-priority','sync-fallback','sync-list-skip'].includes(mode)){const b=header.querySelector<HTMLButtonElement>('[aria-label="뒤로가기"]')!;b.innerHTML='<svg/>';b.onclick=list;}
   if(mode==='sync-other'){const other=document.createElement('section');other.setAttribute('data-chat-room','');pane.after(other);other.append(header);}
   // 서로 다른 레이아웃에서도 같은 방/같은 역할만 본다. 추가된 보조 제어는 실행하지 않는다.
   if(mode==='sync-personal'){header.append(more);pane.insertAdjacentHTML('beforeend','<button type="button">시험 정보</button>');}
   if(mode==='sync-no-header')header.replaceWith(...header.childNodes);
   if(mode==='sync-back-outside')pane.append(header.querySelector('[aria-label="뒤로가기"]')!);
   if(mode==='sync-row')more.parentElement!.setAttribute('role','listitem');
   if(mode==='sync-duplicate'){const copy=more.cloneNode(true) as HTMLButtonElement;more.parentElement!.after(copy);copy.onclick=()=>{menus++};}
   if(titleSync||mode==='sync-return-title')header.querySelector('span')!.textContent=zetaName;const host=mode==='sync-foreign-editor'?document.body:pane;host.insertAdjacentHTML('beforeend','<aside></aside>');const box=host.querySelector('aside')!;more.onclick=()=>{menus++;if(mode==='sync-pair-menu-absent')return;box.innerHTML='<button>제목 수정</button><button>대화 삭제</button>';box.querySelector('button')!.onclick=()=>{edits++;box.innerHTML='<p>저장된 대화의 제목을 입력해주세요</p><input><button>취소</button><button>완료</button>';const field=box.querySelector('input')!;field.value=zetaName;field.oninput=()=>{inputs++};buttons('완료').onclick=()=>{submits++;if(mode!=='sync-not-reflected')zetaName=field.value;if(titleSync||subset||mode.startsWith('sync-pair-')||mode.startsWith('sync-stay-')||mode==='sync-return-title'){box.remove();if(titleSync||mode==='sync-return-title')header.querySelector('span')!.textContent=zetaName;if(mode==='sync-stay-refresh'||mode==='sync-stay-conflict'){x.replace(0,12);const f=pane.querySelector('iframe')!;f.replaceWith(document.createElement('iframe'));if(mode==='sync-stay-conflict')x.mapRows(r=>({...r,idHash:(r.index+300).toString(16).padStart(64,'0')}));}if(mode==='sync-stay-transient'){x.hide();recoverButton=()=>{x.show();x.replace(0,12);};}if(mode==='sync-stay-delay'){const b=buttons('대화 이어하기'),p=b.parentElement!;b.remove();recoverButton=()=>{p.append(b)};}}else if(mode==='sync-unconfirmed')box.remove();else list();};};};}
   buttons('대화 이어하기').onclick=()=>{final++;if((!!arrival&&arrival!=='first-save')||(product&&!trip.first)||back||mode==='saved'||mode==='checkpoint')return chat();
     if(mode==='quota'){document.body.insertAdjacentHTML('beforeend','<div role="alert">저장 공간 부족</div>');return;}
     const box=document.createElement('div');document.body.append(box);box.innerHTML='<h5>현재 대화를 저장하고 이어할까요?</h5><button type="button">저장 안함</button><button type="button">저장</button>';
     buttons('저장 안함').onclick=()=>{discard++};buttons('저장').onclick=()=>{save++;box.innerHTML='<h5>어떤 제목으로 저장할까요?</h5><p>한 번 저장한 대화는 이어하면 자동으로 저장돼요</p>'+observedFullTitleField+'<button type="button">취소</button><button type="button">완료</button>';box.querySelector('input')!.value='2026. 12. 28.';
      if(mode==='stale-title')box.querySelector('input')!.oninput=()=>box.querySelector('input')!.value='직접 변경';
      buttons('완료').onclick=()=>{done++;expect(box.querySelector('input')!.value).toBe(siteTitle(product?trip.source:rootTitle));if(mode!=='latched')chat();};};};}
 let finalChecks=0,oldToken='',lateWindow:Window|null=null;
 let lastActiveForce=-1,lastPreviewForce=-1;let roomKeyForTrip=roomKey; const shortRoom=(offset:number)=>{const next=offset===0?roomAddress:roomAddress.replace(/a$/,'b');x.address(next);roomKeyForTrip=offset===0?roomKey:otherKey;}; const old=x.sent.getMockImplementation()!;
 x.sent.mockImplementation(async(id,m,t)=>{
   if(armed&&m.kind==='capture'&&m.force&&t.documentId!=='top-doc'){
     sourceForces++;if(armed==='transient'&&sourceForces===1){injected++;return {ok:false};}
     if(armed==='reject-changed'&&sourceForces===2)x.mapRows(r=>({...r,idHash:hash((r.index===108?2300:2000)+r.index)}));
     if(armed==='reject-answer'&&sourceForces===2)x.mapRows(r=>({...r,idHash:hash(2000+r.index),...(r.index===108?{textHash:hash(9801),activeSlide:true,slideCount:2}:{})}));
   }
   if(((mode==='uuid-first'||mode==='menu-competition')||short||landing||departure||mode==='sync-mix-all')&&m.kind==='room-active-key')return {ok:true,value:roomKeyForTrip};if(((mode==='uuid-first'||mode==='menu-competition')||short||landing||departure||mode==='sync-mix-all')&&m.kind==='room-chat-clear')return {ok:true,value:true};if(t.documentId==='top-doc'){
   if(m.kind==='arm'){
     const f=document.querySelector('iframe'),pm=m as typeof m & {documents:string[]},token=m.tokens?.[0],inPreview=!!f?.closest('[data-chat-room]');
     const respond=(t:string,w:Window|null)=>window.dispatchEvent(new MessageEvent('message',{origin:'https://frame.pingpong.ai',source:w,data:{zetaFrameProbe:t}}));
     const dup=inPreview&&mode==='final-frame-duplicate',pend=inPreview&&(mode==='final-frame-pending'&&finalChecks===0||mode==='final-frame-stuck'),removed=inPreview&&mode==='final-frame-detached',currentMiss=inPreview&&mode==='final-frame-miss'&&finalChecks===0;
     const otherDoc=inPreview&&['final-frame-hidden-binding','final-frame-outside-chat','final-frame-active','final-frame-same-frame-conflict'].includes(mode);
     if((dup||pend||removed||otherDoc)&&token){await wire({...pm,tokens:[...m.tokens!,token+'x'],documents:[...pm.documents,dup?pm.documents[0]:'previous']} as typeof pm);}
     else await wire(m);
     if(f&&token&&!currentMiss)respond(token,f.contentWindow);
     if(titlePairs.includes(mode)&&inPreview&&m.tokens?.[1])respond(m.tokens[1],document.querySelectorAll('iframe')[1].contentWindow);
     if(f&&inPreview&&mode==='final-frame-repeat'&&token)respond(token,f.contentWindow);
     if(f&&dup&&token)respond(token+'x',f.contentWindow);
     if(otherDoc&&f&&token)respond(token+'x',(mode==='final-frame-same-frame-conflict'?f:document.querySelectorAll('iframe')[1]).contentWindow);
     if(removed&&token){const d=document.createElement('iframe');document.body.append(d);respond(token+'x',d.contentWindow);d.remove();}
     if(mode==='final-frame-stale'&&f&&token){if(inPreview&&oldToken)respond(oldToken,lateWindow);else if(!inPreview){oldToken=token;lateWindow=f.contentWindow;}}
   }
   if(m.kind==='saved-final-binding')finalChecks++;
   if(mode==='sync-pair-skip-popup'&&m.kind==='saved-final'){document.body.insertAdjacentHTML('beforeend','<div role="dialog"><input/></div>');}
   if(m.kind==='saved-final'&&mode==='final-frame-renavigated'){document.querySelector('iframe')!.dispatchEvent(new Event('load'));}
   if(m.kind==='saved-final'&&mode==='final-frame-replaced'){const f=document.querySelector('iframe')!;f.replaceWith(document.createElement('iframe'));}
   if(m.kind==='saved-begin')hints.push((m as {hints?:string[];hint?:string}).hints??[(m as {hint?:string}).hint]);
   if(mode==='sync-pair-stage-competitor'&&m.kind==='saved-title-authorize'){const other=document.querySelectorAll('iframe')[1];other.hidden=false;document.querySelector('[data-chat-room]')!.append(other);}
   if(m.kind.startsWith('saved-')){const value=await wire(m);if(mode==='sync-pair-uncertain'&&m.kind==='saved-title-apply'&&value.value==='submitted')return {ok:false,value:null};return mode==='lost-submit'&&m.kind==='saved-first-step'&&value.value==='submitted'?{ok:false,value:null}:value;}
 }if(arrival==='unstable'&&final&&m.kind==='capture'&&m.force&&t.documentId!=='top-doc'){if(lastActiveForce===Date.now())x.mapRows(r=>({...r,idHash:hash((r.index===43?900:800)+r.index)}));lastActiveForce=Date.now();}
 if(evolved==='landing-changed'&&final&&m.kind==='capture'&&m.force&&t.documentId!=='top-doc'&&x.capture().screen==='chat'){if(lastActiveForce===Date.now()){const known=previewRows('tail').filter((n):n is number=>n!==null);x.mapRows(r=>({...r,idHash:hash(r.index===40?820:known[r.index-30])}));}lastActiveForce=Date.now();}
 if(sync&&t.documentId!=='top-doc'&&m.kind==='saved-title-frame-clear')return {ok:true,value:true};if((subset==='reread'||evolved==='reread')&&m.kind==='capture'&&m.force&&t.documentId!=='top-doc'&&document.querySelector('[data-chat-room]')){if(lastPreviewForce===Date.now())x.mapRows(r=>({...r,idHash:hash(r.index+103)}));lastPreviewForce=Date.now();}if(product&&m.kind==='capture'&&m.force&&t.documentId!=='top-doc'){const rows=x.capture().rows;if(rows.length)x.move(rows[0].index,rows.at(-1)!.index);}return old(id,m,t);});
 if(titlePairs.includes(mode)){const get=chrome.webNavigation.getAllFrames.bind(chrome.webNavigation);vi.spyOn(chrome.webNavigation,'getAllFrames').mockImplementation(async(args)=>{const fs=await get(args);return fs&&document.querySelector('[data-chat-room]')?[...fs,{...fs[1],frameId:9,documentId:'aux-doc'}]:fs;});}
 if(mode==='menu-aux'){const get=chrome.webNavigation.getAllFrames.bind(chrome.webNavigation);vi.spyOn(chrome.webNavigation,'getAllFrames').mockImplementation(async(args)=>{const fs=await get(args);return fs&&document.querySelector('[role=dialog]')?[...fs,{...fs[1],frameId:9,documentId:'aux'}]:fs;});}
 if(product){chat();await productRoundtrip(x,()=>book,(value)=>{trip=value;},()=>({save,done,discard,final}),short?shortRoom:undefined,mode==='product-progress',departure?shortRoom:undefined,departureMode,()=>{
      armed=trip.scenario??'';
      if(!armed||dispatched)return;dispatched=true;
      if(armed==='reject-foreign'){const foreign=book.plots[0].nodes[1].marks[0];x.mapRows(r=>({...r,idHash:r.index===108?foreign.h:hash(2000+r.index)}));}
      if(armed==='reject-duplicate')book={...book,plots:book.plots.map((p,i)=>i?p:{...p,nodes:p.nodes.map(n=>({...n,roomKey:roomKey!}))})};
      if(armed==='reject-address')x.address(roomAddress.replace(/a$/,'c'));
      if(armed==='reject-legacy')book={...book,plots:book.plots.map((p,i)=>i?p:{...p,nodes:p.nodes.map((n,k)=>k?n:{...n,roomKey:undefined})})};
      if(armed==='reject-replaced'){x.replace(108,120);x.mapRows(r=>({...r,idHash:hash(2000+r.index)}));}
    });if(['revision','reject-rename','lock-busy','lock-once','transient'].includes(departureMode))expect(injected).toBeGreaterThan(0);if(ml)expect(ml.visits).toEqual([27,27]);return;}
 const request=async(kind:string)=>{const reply=await x.send({protocol:'zeta-branch-panel-1',kind,run,node:back?source.id:dest.id,checkpoint:mode==='checkpoint'?book.plots[0].scenes[0].id:undefined,expectedTabId:1,expectedDoc:'top-doc',automatic:true,windowId:1},{id:'ext',url:'chrome-extension://ext/sidepanel.html'});return reply.value as unknown as Status;};
 const candidateHistory:NonNullable<Status['candidateTrace']>[]=[];
 const gapFrames:{stage:Status['stage'];trace:NonNullable<Status['listTrace']>;previews:number}[]=[];
 const travel=async()=>{let out=await request('saved-start');for(let i=0;i<(ml?450:38);i++){
   if(out.candidateTrace)candidateHistory.push(out.candidateTrace);
   if(arrival==='loading'&&final&&!document.querySelector('[data-chat-room]')&&++waitedForChat===3){x.setScreen('chat');x.show();}
   if(large==='race'&&out.listTrace?.appended&&!ml!.visits.length)gapFrames.push({stage:out.stage,trace:out.listTrace,previews});
   if(['arrived','moved','stopped','manual-return'].includes(out.stage))break;
   if(ml){ml.update(measuredPick);if(!pauses&&ml.scrolls.length&&(large==='cancel'||large==='pause')){pauses++;const at=ml.visits.length;
     if(large==='cancel'){await request('saved-cancel');await request('saved-step');expect(ml.visits).toHaveLength(at);return {...out,stage:'stopped' as const};}
     x.focus(2);vi.setSystemTime(Date.now()+90000);expect((await request('saved-step')).stage).toBe('waiting');expect(ml.visits).toHaveLength(at);x.focus(1);}}
   if(mode==='resume'&&save===1&&!done&&!pauses){pauses++;x.focus(2);expect((await request('saved-step')).stage).toBe('waiting');x.focus(1);}
   if(recoverButton&&++delay===3){recoverButton();recoverButton=undefined;}vi.setSystemTime(Date.now()+(large==='race'&&ml?.scrolls.length&&!ml.visits.length?100:1300));out=await request('saved-step');
 }return out;};
 chat();if(mode==='short-collision')book.plots[0].nodes[1].marks=[...book.plots[0].nodes[0].marks];let out=await travel();if(mode==='menu-replaced'||mode==='menu-competition'||mode==='short-wrong'||mode==='short-collision'){expect([out.stage,final,save]).toEqual(['stopped',0,0]);return;}
 if(ml){const summary=JSON.stringify({stage:out.stage,reason:out.reason,listTrace:out.listTrace,visits:ml.visits,scrolls:ml.scrolls,returns:ml.returns});
   if(large==='conflict'){expect(ml.visits).toEqual([27]);expect([out.stage,final,save]).toEqual(['stopped',0,0]);return;}
   if(large==='cancel'||large==='stuck'||large==='busy-stuck'){expect([out.stage,ml.visits.length,final,save,discard],summary).toEqual(['stopped',0,0,0,0]);if(large==='cancel')expect(pauses).toBe(1);if(large==='busy-stuck')expect(out.reason).toMatch(/로딩.*변화.*추가/);return;}
   const seq=(n:number)=>Array.from({length:n},(_,i)=>i+1);
   if(large==='missing'){expect(ml.visits,summary).toEqual(seq(30));expect(out.reason).toMatch(/현재 불러온.*추가/);expect(out.listTrace).toMatchObject({loaded:30,visited:30,remaining:0,busy:false});expect([out.stage,final,save,done,discard]).toEqual(['stopped',0,0,0,0]);return;}
   expect([out.stage,final,save,done,discard],summary).toEqual(['arrived',1,1,1,0]);
   if(large==='race'){
     expect(gapFrames.length).toBeGreaterThan(0);for(const f of gapFrames)expect(f).toMatchObject({stage:'finding',previews:0,trace:{loaded:29,visible:14,visited:0,cursor:18,titleMatches:1,scrolls:1,scrollTop:544,scrollHeight:2028,clientHeight:867,remaining:617,previousRows:20,currentRows:29,busy:false,appended:true,rebuilt:false,retained:null,candidateScroll:'candidate',reason:'waiting-for-layout'}});
     expect([ml.scrolls,ml.clickTop,ml.returns,previews]).toEqual([[544],[544],[],1]);expect(candidateHistory).toContainEqual(expect.objectContaining({target:'same',decision:'target'}));
   }
   expect(ml.visits,summary).toEqual(large==='append'?seq(31):large==='sequential'?seq(30):['retain','reset','remount'].includes(large)?[27,29]:[ml.target]);
   expect(ml.scrolls.length).toBeGreaterThan(0);if(['retain','reset','remount'].includes(large))expect(ml.returns[0]).toBeGreaterThan(0); if(large==='append')expect(out.listTrace).toMatchObject({visited:31,appended:true});
   if(large==='pause')expect(pauses).toBe(1);if(titleSync)expect([menus,edits,inputs,submits,zetaName]).toEqual([1,1,1,1,dest.title]);return;}
 if(titlePairs.includes(mode)){if(mode==='sync-pair-stage-competitor'||mode==='sync-pair-skip-popup'){expect([final,save,done,submits]).toEqual([0,0,0,0]);return;}if(mode==='sync-pair-uncertain'){expect([final,save,done,submits]).toEqual([0,0,0,1]);return;}
    if(mode==='sync-pair-frame-title-only')expect(out.titleTrace).toMatchObject({reason:'title-authorization-invalid',targetBound:true,competing:false});
    expect(out.titleTrace).toMatchObject({skip:mode!=='sync-pair-hidden',submitted:mode==='sync-pair-hidden',recheck:'verified',stop:'none'});expect([out.stage,submits,final,save,done,discard],JSON.stringify(out)).toEqual(['arrived',mode==='sync-pair-hidden'?1:0,1,1,1,0]);return;}
 if(evolved){
   const trace=out.candidateTrace as (NonNullable<Status['candidateTrace']>&{commonOrdered?:boolean|null;inversions?:number|null;evidenceReason?:string;independentRecheck?:string});
   const details=JSON.stringify({out,menus,edits,inputs,submits,final,save,done,discard});
   if(arrival){
      if(arrival==='popup'){
        expect(candidateHistory).toContainEqual(expect.objectContaining(measuredPreview));expect(out.stage).toBe('save-check');expect(out.reason).toMatch(/미검증|직접 확인/);
        document.querySelector('[role="dialog"]')?.remove();const after=await request('saved-step');expect(after.stage).not.toBe('arrived');
        expect([previews,final,menus,edits,inputs,submits,save,done,discard]).toEqual([1,1,0,0,0,0,0,0,0]);return;}
      expect(trace,details).toMatchObject(measuredPreview);expect(out.finalTrace,details).toMatchObject(measuredFinal);
      const edited=arrival==='rename'?1:0,stored=arrival==='first-save'?1:0;
      expect([previews,final,menus,edits,inputs,submits,save,done,discard],details).toEqual([1,1,edited,edited,edited,edited,stored,stored,0]);
      if(verifiedLanding(arrival)){
        expect([out.stage,roomKeyForTrip===otherKey],details).toEqual(['arrived',true]);expect(out.reason).not.toMatch(/수동 찾기|근거가 부족/);
        await checkLandingHighlight(x,dest.title);
        if(!edited)expect(out.reason).toMatch(/이미 같/);
        if(stored)expect(book.plots[0].nodes[0].firstSave).toMatchObject({name:siteTitle(rootTitle),status:'submitted'});
        expect(out.arrivalTrace).toMatchObject({previewCount:11,currentCount:arrival==='less'?5:15,commonIds:arrival==='less'?2:0,keyStored:true,keyMatched:true,keyUnique:true,chat:true,independent:'unchanged',foreignOwner:false,decision:'arrived'});
        if(arrival==='loading')expect(waitedForChat).toBeGreaterThan(0);
      }else{
        expect(out.stage,details).toBe('stopped');
        if(arrival==='wrong')expect(out.arrivalTrace?.keyMatched).toBe(false);
        if(arrival==='duplicate')expect(out.arrivalTrace?.keyUnique).toBe(false);
        if(arrival==='foreign')expect(out.arrivalTrace?.foreignOwner).toBe(true);
        if(arrival==='unstable')expect(out.arrivalTrace?.independent).toBe('changed');
      }
      return;}
    if(landing){expect([out.stage,submits,final,save,done,discard],details).toEqual([evolved==='landing-bound'?'arrived':'stopped',1,1,1,1,0]);expect(trace.independentRecheck).toBe('unchanged');}
   else if(['tail','head','gap'].includes(evolved)){
     expect([out.stage,menus,edits,inputs,submits,final,save,done,discard],details).toEqual(['arrived',1,1,1,1,1,1,1,0]);
     expect(trace).toMatchObject({ordinal:1,targetCount:14,previewCount:11,commonIds:8,ownNodeIds:8,ownSceneIds:0,otherCommonIds:0,unknownIds:3,allIncluded:false,commonOrdered:true,inversions:0,unknownBefore:evolved==='head'?3:0,unknownInside:evolved==='gap'?1:0,unknownAfter:evolved==='gap'?2:evolved==='head'?0:3,foreignCollision:false,decision:'target',independentRecheck:'unchanged'});
     if(evolved==='tail'){expect(trace).toMatchObject({uniformOffset:false,offsetBeyondOne:true,targetRange:[0,13],previewRange:[0,11]});}
   }else{
     expect([out.stage,menus,edits,inputs,submits,final,save,done,discard],details).toEqual(['stopped',0,0,0,0,0,0,0,0]);
     if(evolved==='inversion')expect(trace).toMatchObject({allIncluded:false,commonOrdered:false,inversions:1,evidenceReason:'order-inversion'});
     if(evolved==='replacement')expect(trace).toMatchObject({unknownInside:1,commonOrdered:true,evidenceReason:'registered-position-conflict'});
     if(evolved.endsWith('owner'))expect(trace).toMatchObject({otherCommonIds:1,foreignCollision:true,decision:'collision'});
     if(evolved==='duplicate')expect(trace).toMatchObject({duplicateIds:true});
     if(evolved==='reread')expect(trace).toMatchObject({independentRecheck:'changed'});
   }
   return;}
 if(subset==='wide'||subset==='shifted-extension'){expect([out.stage,submits,final,save,done]).toEqual(['arrived',1,1,1,1]);return;}
 if(subset){const positive=['exact','shift','special','missing','bookmark'].includes(subset);
   if(positive){expect([out.stage,submits,final,save,done,discard],JSON.stringify({out,trace:candidateHistory.at(-1)})).toEqual(['arrived',1,1,1,1,0]);expect(candidateHistory).toContainEqual(expect.objectContaining({ordinal:1,targetCount:15,previewCount:11,commonIds:11,target:'same',decision:'target',partialCollision:false,foreignCollision:false,allIncluded:true,ordered:true,ownNodeIds:subset==='bookmark'?7:11,ownSceneIds:subset==='bookmark'?4:0,otherNodeIds:0,otherSceneIds:0}));if(subset==='shift')expect(out.candidateTrace).toMatchObject({initialReason:'offset-limit',uniformOffset:true,offsetBeyondOne:true});}
   else {expect([submits,final,save,done]).toEqual([0,0,0,0]);if(subset.endsWith('clash'))expect(out.candidateTrace).toMatchObject({decision:'collision',partialCollision:true,foreignCollision:true,otherNodeIds:subset==='node-clash'?1:0,otherSceneIds:subset==='scene-clash'?1:0});if(subset==='mixed'||subset==='shifted-mixed'||subset==='reorder')expect(out.candidateTrace).toMatchObject({foreignCollision:false,partialCollision:false,initialReason:subset==='reorder'?'order-conflict':'mixed-ids'});}
   return;}
 if(mixed){if(mode==='sync-mix-partial'||mode==='sync-mix-duplicate'){expect([out.stage,final,submits,save]).toEqual(['stopped',0,0,0]);return;}
   expect(out.stage,JSON.stringify({out,visited})).toBe('arrived');expect(out.candidateTrace).toMatchObject({ordinal:visited.length,target:'same',decision:'target'});if(mode==='sync-mix-uncertain')expect(candidateHistory).toContainEqual(expect.objectContaining({target:'uncertain',decision:'unverified-skip',ordinal:1}));expect(visited).toEqual(mode==='sync-mix-all'?[0,1,2]:[0,1]);expect([final,save,done,discard]).toEqual([1,1,1,0]);return;}
 if(mode.startsWith('final-frame-')){
   if(mode.endsWith('active')||mode.endsWith('replaced')||mode.endsWith('renavigated')||mode.endsWith('stuck')||mode.endsWith('outside-chat')||mode.endsWith('same-frame-conflict')){
     expect(out.finalTrace).toMatchObject({automatic:false,frameDecision:mode.endsWith('outside-chat')?'outside-unknown':mode.endsWith('same-frame-conflict')?'destination-document-conflict':mode.endsWith('active')?'room-competitor':mode.endsWith('stuck')?'pending-other':mode.endsWith('renavigated')?'destination-replaced':'destination-not-bound'});
     expect([final,save,done,discard]).toEqual([0,0,0,0]);return;}
   expect(out.finalTrace).toMatchObject({automatic:true,finalFramesBound:true,frameDecision:'ready'});
   if(mode.endsWith('duplicate')||mode.endsWith('repeat'))expect(out.finalTrace?.duplicateDestination).toBe(true);
   if(mode.endsWith('miss')||mode.endsWith('pending'))expect(out.finalTrace?.initialFrameDecision).toBe(mode.endsWith('miss')?'destination-not-bound':'pending-other');
   if(mode.endsWith('hidden-binding'))expect(out.finalTrace).toMatchObject({otherDocumentBindings:1,auxiliaryFrames:1,competingFrame:false});
   if(mode.endsWith('hidden'))expect(out.finalTrace).toMatchObject({iframeCount:2,visibleIframes:1,auxiliaryFrames:1,roomCompetitors:0,competingFrame:false,titleFramesBound:false});
   expect([out.stage,final,save,done,discard],JSON.stringify(out.finalTrace)).toEqual(['arrived',1,1,1,0]);return;
 }
 if(mode==='final-aux'||mode==='sync-stay-aux'){expect(out.finalTrace).toMatchObject({sourceNode:true,frameBound:true,frameConnected:true,roomContainsFrame:true,competingFrame:false,titleFramesBound:true,preservationReady:true,automatic:true,reason:'started'});}
 if(mode==='final-type'||mode==='final-unknown'){expect(out.finalTrace).toMatchObject({sourceNode:true,sourceTitle:true,destinationVerified:true,automatic:false,reason:mode==='final-type'?'native-button':'competing-frame'});if(mode==='final-type')expect(out.shape?.control).toBe('verified-structure');expect([final,save,done]).toEqual([0,0,0]);return;}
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
 if(mode==='revisit'||short){if(short){x.address(roomAddress.replace(/a$/,'b'));roomKeyForTrip=otherKey;}back=true;run=crypto.randomUUID();out=await travel();expect(out.stage).toBe('arrived');expect([save,done,discard,final]).toEqual([1,1,0,2]);
 expect(book.plots[0].nodes[0]).toMatchObject({firstSave:{status:'verified'},titles:{hint:siteTitle(rootTitle)}});}
}