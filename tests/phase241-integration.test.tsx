import {RestartPopupReader} from '../src/zeta/restartPopup';
// @vitest-environment jsdom
// 동일한 Product와 실제 background 메시지 수신기를 유지한다. 브라우저 문서·행·저장소만 시험 대역이다.
import {act} from 'react';
import {createRoot} from 'react-dom/client';
import {afterEach,expect,it,vi} from 'vitest';
import {App} from '../src/ui/diagnostics/App';
import {Product} from '../src/ui/product/Product';
import {queryDashboard,makeSafeExport} from '../src/application/panel';
import {apply,KEY,parseBook} from '../src/product/model';
import {storyPath,currentRoute} from '../src/product/path';
import {evidence} from '../src/product/identity';
import {autoEvidence} from '../src/product/autoBranch';
import {roomFingerprint} from '../src/product/room';
import {setup} from './backgroundFixture';
import {BranchSignalReader} from '../src/zeta/branchSignals';

afterEach(()=>{vi.useRealTimers();vi.unstubAllGlobals();vi.resetModules();});
const popupHTML='<div data-sentry-component="Popup"><div><h5>여기서부터 새로 할까요?</h5><p>기존 대화는 \'이어하기\'에서 언제든 다시 할 수 있어요</p><div><button type="button">취소</button><button type="button">새로하기</button></div></div></div>';
it.each(['확인창 UUID 부분본문 출발','확인창 UUID 부분본문 목적지','확인창 UUID 부분본문 충돌','확인창 UUID 부분본문 기준','확인창 UUID 부분본문 활성','확인창 UUID 부분본문 양측','확인창 UUID 부분본문 재수집 충돌','확인창 UUID 과거 대응 복수29','확인창 UUID 확정 복수지연','확인창 UUID 확정 복수공백','확인창 UUID 복수 경쟁','확인창 UUID 복수 취소','확인창 UUID 복수 다른탭','확인창 UUID 복수 다른대화','확인창 UUID 확정 통지지연','확인창 UUID 확정 이전목록','확인창 UUID 확정 빈목록','확인창 UUID 확정 문서선행','확인창 UUID 과거 대응29','확인창 UUID 과거 대응27','확인창 UUID 과거 대응 부분이동','확인창 UUID 과거 대응 부분모순','확인창 UUID 과거 대응20','확인창 UUID 과거 대응과도','확인창 UUID 과거 대응복구','확인창 UUID 과거 대응불일치','확인창 UUID 과거 대응중복','확인창 UUID 과거 대응뒤섞임','확인창 UUID 과거 대응활성','확인창 UUID 과거 30','확인창 UUID 과거 연속','확인창 UUID 과거 진행','확인창 UUID 과거 스크롤','확인창 UUID 신규 긴','확인창 UUID 신규 긴 기다림','확인창 UUID 신규 긴 재수집 경합','확인창 UUID 신규 긴 지연 신호','확인창 UUID 신규 짧음1','확인창 UUID 신규 짧음2','확인창 UUID 신규 짧음1 기다림','확인창 UUID 신규 짧음1 시작1','확인창 UUID 신규 짧음2 특수','확인창 UUID 신규 짧음2 중간','확인창 UUID 신규 짧음1 재수집 경합','확인창 UUID 신규 짧음2 취소','확인창 UUID 신규 짧음2 일반 이동','확인창 UUID 신규 짧음2 UUID 중복','확인창 UUID 신규 짧음2 ID 충돌','확인창 UUID 신규 짧음2 미확정 이동','확인창 UUID 신규 짧음2 같은 UUID','확인창 UUID 신규 짧음2 본문 충돌','확인창 UUID 신규 짧음1 명령만','확인창 UUID 신규 0행','확인창 UUID 신규 0행 첫 메시지','확인창 UUID 실측 혼합','확인창 UUID 실측 목록 지연','확인창 UUID 실측 미리보기 지연','확인창 UUID 실측 후보 전 목록','확인창 UUID 실측 독립 재수집 미리보기','확인창 UUID 실측 바인딩 누락 목록','확인창 UUID 실측 목록 경쟁','확인창 UUID 실측 미리보기 경쟁','확인창 UUID 실측 UUID 중복','확인창 UUID 실측 ID 충돌','확인창 UUID 실측 단일 ID 충돌','확인창 UUID','확인창 UUID 출발 범위','확인창 UUID 주소 선행','확인창 UUID 프레임 선행','확인창 UUID 수집 누락','확인창 UUID 확정 지연','확인창 UUID 포커스','확인창 UUID 취소','확인창 UUID 경쟁 프레임','확인창 UUID 부족','확인창 희소 중간','확인창 희소 말단','확인창 희소 충돌','희소 미확정','확인창 즉시','확인창 경쟁','확인창 말단 대기','확인창 취소','확인창 닫기','확인창 미확정 이동','메뉴 중간','메뉴 말단','메뉴 닫기','메뉴 미관측','메뉴 외부 이동','도착 신호 즉시 연속','빠른 입력 프레임 이탈','말단 교집합','미확인 활성 말단','빠른 연속 말단','빈 수집','검증 재시도','저장 경합','정상','패널 자동 조회','ID 정상화','범위 변화','지연 중 문서 교체','느린 전환','전환 문서 연속 커밋','임시 채팅 표본','다른 대화 경유','부분 표본 변경','방문 기록 이동','겹친 프레임','긴 메뉴 대기','장시간 창 이탈','탭 이탈','중지 후 복귀','미리보기 경유','연속 저장 실패'] as const)('같은 패널·탭에서 연속 및 형제 분기: %s',async mode=>{
  const mixed=mode.startsWith('확인창 UUID 실측'),newRoot=mode.startsWith('확인창 UUID 신규'),short=newRoot&&mode.includes('짧음'),special=mixed||newRoot&&mode.includes('특수'),zero=newRoot&&mode.includes('0행');
  const multi=mode.includes('복수');const gapOnly=mode==='확인창 UUID 확정 복수공백';
  const incomplete=mode.includes('부분본문');
  const sourceStart=incomplete?12:newRoot&&mode.includes('시작1')?1:0;
  const historic=mode.includes('UUID 과거'),mapped=mode.includes('과거 대응'),sequence=mapped?[31,mode.endsWith('20')?20:mode.endsWith('29')?29:27]:mode.endsWith('30')?[31,30]:mode.endsWith('진행')?[10,31,20]:[31,20,10];
  let sourceEnd=incomplete?26:historic?35:zero?-1:short?(mode.includes('짧음1')?0:1)+(special?1:0)+sourceStart:newRoot?14:mixed?14:12;
  const x=await setup(sourceStart,sourceEnd);if(multi)x.mixedFrames();if(incomplete){x.mixedFrames();x.dropFrame('auxiliary-88');if(mode.endsWith('출발')||mode.endsWith('양측'))x.mapRows(r=>r.index===16?{...r,textLength:0,textHash:null}:r);}if(newRoot)delete x.session['zeta.observe.1'];if(special)x.mapRows(r=>({...r,special:r.index===0}));const initial=(await x.panel()).value!,sender={id:'ext',url:'chrome-extension://ext/sidepanel.html'};
  const keyed=mode.startsWith('확인창 UUID'),delayConfirm=mode==='확인창 즉시'||mode.startsWith('확인창 UUID 확정 '),cancelPopup=mode==='확인창 UUID 복수 취소'||mode==='확인창 취소'||mode==='확인창 UUID 취소'||newRoot&&mode.includes('취소'),address=(seed:number)=>'https://zeta-ai.io/ko/rooms/00000000-0000-4000-8000-'+(seed+1).toString().padStart(12,'0');let roomAddress=address(0),delayAddress=false,missingBinding=false;
  if(keyed)x.address(roomAddress);
  let db=newRoot?parseBook(undefined):apply(parseBook(undefined),{kind:'root',name:'시험',title:'A',marks:mode==='확인창 UUID 출발 범위'?evidence(initial.capture).slice(0,3):evidence(initial.capture),...(keyed?{roomKey:(await roomFingerprint(roomAddress))!}:{})},9000);
  const hash=(n:number)=>n.toString(16).padStart(64,'0');
  if(mixed){
    const other=(kind:'legacy'|'key'|'collision'|'duplicate',seed:number)=>apply(parseBook(undefined),{kind:'root',name:'다른 모음',title:'다른 방',marks:[30,31,32,33].map((i,j)=>kind==='collision'?{i:j+1,h:hash(101+j)}:{i,h:hash(seed+i)}),...(kind==='key'||kind==='duplicate'?{roomKey:seed.toString(16).padStart(64,'0')}: {})},9000).plots[0];
    const legacy=other('legacy',4000),keyedOther=other('key',5000);
    if(mode==='확인창 UUID 실측 UUID 중복')keyedOther.nodes[0].roomKey=(await roomFingerprint(address(100)))!;
    if(mode==='확인창 UUID 실측 ID 충돌')legacy.nodes[0].marks=other('collision',5000).nodes[0].marks;
    if(mode==='확인창 UUID 실측 단일 ID 충돌')legacy.nodes[0].marks[0]={i:30,h:hash(101)};
    db=parseBook({...db,plots:[...db.plots,legacy,keyedOther]});
  }
  if(newRoot&&(mode.includes('UUID 중복')||mode.includes('ID 충돌'))){
    db=apply(db,{kind:'root',name:'다른 모음',title:'등록 방',roomKey:mode.includes('UUID 중복')?(await roomFingerprint(address(100)))!:hash(9000),marks:mode.includes('ID 충돌')?[{i:30,h:hash(100)}]:[{i:30,h:hash(9001)}]},9000);
  }
  const rootIndex=newRoot?db.plots.length:0,startingPlots=db.plots.length+(newRoot?1:0);
  let from=sourceStart,to=sourceEnd,offset=0,clock=Date.now(),badForce=false,writeRace=false,readCount=0,holdNext=false;let gate:ReturnType<typeof x.holdCapture>|undefined;
  if(mode==='확인창 UUID 출발 범위'){from=6;x.move(from,to);}
  const tick=(n=10)=>{clock=Math.max(clock,Date.now())+n;vi.setSystemTime(clock);};
  Object.assign(chrome.storage.local,{get:async()=>({[KEY]:db}),set:async(o:Record<string,unknown>)=>{db=parseBook(o[KEY]);}});
  Object.assign(chrome.storage,{onChanged:{addListener:vi.fn(),removeListener:vi.fn()}});
  Object.assign(chrome.windows,{getCurrent:async()=>({id:1,focused:true})});
  let menuReader:BranchSignalReader|undefined;
  let last=initial,mounted=false,rootPrepared=false;
  const queries=new Set<Promise<unknown>>();const travelTargets:string[]=[];
  Object.assign(chrome.runtime,{sendMessage:async(m:{kind:string;force?:boolean;node?:string})=>{
    if(historic&&m.kind==='saved-start'){travelTargets.push(m.node!);return {ok:true,value:{stage:'stopped',count:0}};}
    if(mode==='확인창 UUID 실측 독립 재수집 미리보기'&&m.kind==='query'&&m.force&&navReady&&!navIssued){navSample=true;navIssued=true;}
    const request=x.send(m,sender);
    if(keyed&&m.kind==='query'){queries.add(request);void request.then(()=>queries.delete(request),()=>queries.delete(request));}
    const reply=await request;if(newRoot&&m.kind==='query'&&m.force&&reply.value?.branchInputReady&&db.plots.length===startingPlots)rootPrepared=true;if(m.kind==='query'&&!m.force&&reply.value){last=reply.value;if(reply.value.productBinding)navReady=true;}return reply;}});
  const pushed=mode==='도착 신호 즉시 연속';if(pushed)Object.assign(chrome.runtime,{connect:x.connect});
  const event={addListener:vi.fn(),removeListener:vi.fn()};Object.assign(chrome.tabs,{onUpdated:event});
  for(const target of [chrome.tabs.onRemoved,chrome.tabs.onActivated,chrome.windows.onFocusChanged])Object.assign(target,{removeListener:vi.fn()});
  Object.defineProperty(navigator,'locks',{configurable:true,value:{request:async(_k:string,fn:()=>unknown)=>{
    if(writeRace||mode==='연속 저장 실패'&&db.plots[rootIndex].edges.length===1){writeRace=false;db=apply(db,{kind:'rename',plot:db.plots[rootIndex].id,title:'다른 패널의 변경'});}return fn();}}});
  const orig=x.sent.getMockImplementation()!;
  let navSample=false,navReads=0,navCapture=false,navIssued=false,navReady=false,bindingLost=false;
  let incompleteReady=false,lateConflictSeen=false;
  const navScreen=mode.includes('미리보기')?'preview':'saved-rooms';
  const navMode=['확인창 UUID 실측 목록 지연','확인창 UUID 실측 미리보기 지연','확인창 UUID 실측 목록 경쟁','확인창 UUID 실측 미리보기 경쟁','확인창 UUID 실측 바인딩 누락 목록'].includes(mode);
  x.sent.mockImplementation(async(id,m,target)=>{
    // 과거 분류의 늦은 응답은 독립적으로 강제 재분류하면 사라진다. 실제 경쟁 목록은 계속 유지한다.
    const navDoc=navScreen==='preview'?target.documentId!=='top-doc':target.documentId==='top-doc';
    if(navSample&&navDoc&&m.kind==='meta'){navReads++;
      if(navReads===1||mode==='확인창 UUID 실측 목록 경쟁'||mode==='확인창 UUID 실측 미리보기 경쟁'){navCapture=true;return {ok:true,value:{screen:navScreen,visible:true}};}
      navCapture=false;navSample=false;
    }
    if(navCapture&&navDoc&&m.kind==='capture'){navCapture=false;const r=await orig(id,m,target);return {...r,value:{...(r.value as {capture:object}),capture:{...(r.value as {capture:object}).capture,screen:navScreen}}};}
    if(m.kind==='bound'&&mode==='확인창 UUID 실측 바인딩 누락 목록'&&navSample&&!bindingLost){bindingLost=true;return {ok:false};}
    if(missingBinding&&m.kind==='bound')return {ok:false};
    if(keyed&&m.kind==='room-active-key')return {ok:true,value:await roomFingerprint(roomAddress)};
    if(keyed&&m.kind==='room-chat-clear')return {ok:true,value:true};
    if(m.kind==='branch-menu-hold'){const value=menuReader?.menuHold(m.token)??null;if(value)menuReader!.arm(m.token!,8000);return {ok:true,value};}
    if(m.kind==='capture'&&m.force&&target.documentId!=='top-doc'){
      if(holdNext){holdNext=false;gate=x.holdCapture();}readCount++;tick();x.move(from,to);
      if(incompleteReady&&mode.endsWith('재수집 충돌')){lateConflictSeen=true;x.mapRows(r=>({...r,idHash:hash(offset+r.index),...(r.index===16?{textHash:hash(98888)}:{})}));}
      if(badForce){badForce=false;return {ok:false};}
    }return orig(id,m,target);
  });
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT',true);
  const copied=vi.fn().mockResolvedValue(undefined);Object.defineProperty(navigator,'clipboard',{configurable:true,value:{writeText:copied}});
  const host=document.createElement('div'),root=createRoot(host);
  // 실제 WebCrypto 응답과 이에 연쇄된 제품 독립 조회를 기다린다. 가상 시간·제품 리스는 늘리지 않는다.
  const drainQueries=async()=>{if(keyed)for(let j=0;j<8&&queries.size;j++)await act(async()=>{await Promise.all([...queries]);});};
  const advanceSearch=async()=>{await act(async()=>{await vi.advanceTimersByTimeAsync(6010);});await drainQueries();};
  const poll=async()=>{
    if(mode==='패널 자동 조회'||mode.startsWith('메뉴')||mode.startsWith('확인창')||pushed){
      if(!mounted){mounted=true;await act(async()=>root.render(<App product/>));}
      else if(!pushed)await act(async()=>{await vi.advanceTimersByTimeAsync(1810);});
      // 가짜 타이머의 1.8초 진행은 실제 WebCrypto·메시지 Promise 완료가 아니다.
      // 시작된 조회와 그에 따른 독립 조회만 기다린다. 추가 제품 폴링·검증 완화 없음.
      await drainQueries();
      return last;
    }
    const view=await queryDashboard();await act(async()=>root.render(<Product view={view} busy={false} warning="" diagnostics={()=>{}} refresh={()=>{}} toggle={()=>{}}/>));return view;};
  const room=(seed:number,last:number,fresh:boolean)=>{tick();from=sourceStart;to=last;offset=seed;if(fresh){x.replace(sourceStart,last,multi&&seed===100?22:undefined);if(keyed&&!delayAddress){roomAddress=address(seed);x.address(roomAddress);}}else x.move(sourceStart,last);x.mapRows(r=>({...r,special:special&&r.index===0,idHash:hash(offset+r.index)}));};
  const pop=mode.startsWith('확인창');
  const sparse=mode.includes('희소');
  const tail=mode==='확인창 희소 말단'||mode==='확인창 말단 대기'||mode==='메뉴 말단'||pushed||['말단 교집합','미확인 활성 말단','빠른 연속 말단'].includes(mode);
  const quick=pop||mode.startsWith('메뉴')||pushed||['빠른 입력 프레임 이탈','미확인 활성 말단','빠른 연속 말단'].includes(mode);
  const fork=async(anchor:number,i:number)=>{
    tick();const msg=x.signal();const unknown=mode==='미확인 활성 말단'&&i>1&&i<4;const row={...msg.row!,index:anchor,idHash:unknown?null:hash(offset+anchor),activeSlide:unknown};
    if(quick){
      // 실제 content 입력 핸들러와 background 수신기 사이에서 프레임만 시험 대역으로 교체한다.
      const sender=x.sender(),c=x.capture(),r=c.rows.find(v=>v.index===anchor)!;
      const area=document.createElement('div');area.innerHTML='<div data-index="'+anchor+'" data-key="test-row"><span>시험</span></div><button>여기서부터 새로하기</button>';document.body.append(area);
      const el=area.firstElementChild!,button=area.querySelector('button')!,spy=vi.spyOn(document,'addEventListener'),focus=vi.spyOn(document,'hasFocus').mockReturnValue(true);
      let delayedRight:Parameters<typeof x.emit>[0]|undefined;
      let observed:ReturnType<typeof x.emit>|undefined;let response:ReturnType<typeof x.send>|undefined;
      const reader=new BranchSignalReader(document,'chat',s=>{if(newRoot&&mode.includes('지연 신호')&&i===1&&s.kind==='contextmenu')delayedRight=s;else observed=x.emit(s,sender);},{read:q=>q!==el?null:{row:{index:r.index,idHash:r.idHash,special:false,activeSlide:r.activeSlide},textHash:r.textHash!,contextHash:c.contextHash!,session:'s-'+sender.documentId},
        pair:payload=>{
          const packet={protocol:'zeta-branch-pair-1',...payload},owner={...sender,tab:{...sender.tab!,active:true}};
          const rejected=i===1?[x.send({...packet,session:'stale'},owner),x.send({...packet,contextHash:hash(88888)},owner),
            x.send({...packet,command:{...packet.command,seq:packet.command.seq+2}},owner),x.send(packet,{...owner,documentId:'other-doc'}),
            x.send(packet,{...owner,tab:{...owner.tab,active:false}})]:[];
          if(mode==='빠른 입력 프레임 이탈'){room(i*100,anchor,true);x.childCommit();tick();rejected.push(x.send({...packet,command:{...packet.command,at:Date.now()}},owner));}
          const first=x.send(packet,owner);rejected.push(x.send(packet,owner));
          response=Promise.all([first,...rejected]).then(([ok,...others])=>{expect(others.every(v=>!v.ok),'오래된 입력·중복 거부').toBe(true);return ok;});
        }});
      try{reader.arm(msg.token,8000);
        const input=(kind:string,target:Element)=>{const fn=spy.mock.calls.find(c=>c[0]===kind)![1] as EventListener;
          fn({type:kind,isTrusted:true,composedPath:()=>[target,area,document.body,document]} as unknown as Event);};
        input('contextmenu',el);
        if(newRoot&&i===1&&(mode.includes('재수집 경합')||mode.includes('지연 신호'))){
          if(observed)expect((await observed).ok).toBe(true);
          tick();let refreshed:Awaited<ReturnType<typeof queryDashboard>>|undefined;
          await act(async()=>{refreshed=await queryDashboard(true);if(delayedRight)expect((await x.emit(delayedRight,sender)).ok).toBe(true);});
          expect(refreshed?.capture?.collectedAt).toBeGreaterThan(c.collectedAt);
        }
        if(mode.startsWith('메뉴')||multi&&mapped){
          expect((await observed!).ok).toBe(true);menuReader=reader;x.hide();
          if(mode==='메뉴 미관측'){
            menuReader=undefined;await poll();await poll();
            const trace=host.querySelector('details pre')?.textContent??'';
            expect(trace).toContain('새로하기 명령: 대응 명령 미관측');expect(trace).not.toContain('시도 만료 또는 관찰 종료');
            expect(edges()).toHaveLength(i-1);return;
          }
          const initialGrant=msg.token,initialLive=host.querySelector('.node.live')?.getAttribute('aria-label'),moveCount=Array.from(host.querySelectorAll('button')).filter(b=>b.textContent==='이 대화로 이동').length;
          for(let k=0;k<5;k++){const held=await poll();expect(held.menuPending).toBe(true);expect(held.capture).toBeNull();expect(host.querySelector('.node.live')?.getAttribute('aria-label')).toBe(initialLive);const moves=Array.from(host.querySelectorAll('button')).filter(b=>b.textContent==='이 대화로 이동');expect(moves.length,'메뉴 중 이동 버튼 비노출').toBeLessThanOrEqual(moveCount);expect(moves.every(b=>b.disabled)).toBe(true);}
          expect(edges()).toHaveLength(i-1);expect(x.signal().token).toBe(initialGrant);
          x.show();menuReader=undefined;
          if(mode==='메뉴 외부 이동'){
            room(700,anchor,true);x.childCommit();await poll();
            expect(host.querySelector('.node.live')).toBeNull();
            input('click',button);expect((await response!).ok).toBe(false);await poll();expect(edges()).toHaveLength(i-1);return;
          }
          if(mode==='메뉴 닫기'){input('click',area);await poll();expect(edges()).toHaveLength(i-1);expect(host.querySelector('.node.live')).not.toBeNull();return;}
          focus.mockReturnValue(false);
        }
        input('click',button);expect(response,'같은 입력 스택에서 전송').toBeDefined();
        if(pop){
          const live=host.querySelector('.node.live')?.getAttribute('aria-label');expect(live).toBeTruthy();
          const kept=()=>{expect(host.querySelector('.node.live')?.getAttribute('aria-label'),'출발 위치 유지').toBe(live);
            expect(Array.from(host.querySelectorAll('button')).filter(b=>b.textContent==='이 대화로 이동').every(b=>b.disabled)).toBe(true);};
          expect((await response!).ok).toBe(true);
          const owner=i%2?'top':'chat',from=x.sender(owner),watch=x.sent.mock.calls.filter(c=>c[1].kind==='branch-popup-watch'&&c[2].documentId===from.documentId).at(-1)?.[1] as unknown as {run:string;token:string;since:number};
          expect(watch).toBeTruthy();const events:string[]=[],replies:Promise<unknown>[]=[];
          let forward:(()=>Promise<unknown>)|undefined;
          const detector=new RestartPopupReader(document,(run,ev)=>{events.push(ev.step);const deliver=()=>x.send({protocol:'zeta-restart-popup-1',run,...ev},{...from,tab:{...from.tab!,active:true}});
            if(delayConfirm&&ev.step==='confirm')forward=deliver;else replies.push(deliver());});
          const spy2=vi.spyOn(document,'addEventListener');detector.arm(watch.token,8000);
          const click=spy2.mock.calls.filter(c=>c[0]==='click').at(-1)![1] as EventListener;
          const cover=document.createElement('div'),confirm=()=>cover.querySelectorAll('button')[1]!;
          try{
            cover.innerHTML=popupHTML;document.body.append(cover);
            const choose=(el:Element)=>click({type:'click',button:0,isTrusted:true,composedPath:()=>[el,cover,document]} as unknown as Event);
            if(delayConfirm){choose(confirm());} // background 의도 응답보다 빠른 신뢰 입력도 보존
            expect(detector.bind(watch.token,watch.run,watch.since)).toBe(true);
            if(!delayConfirm){
              await Promise.all(replies);
              x.hide();const pending=await poll();expect(pending.menuPending,pending.branchTrace?.terminal).toBe(true);expect(pending.capture).toBeNull();
              for(let k=0;k<5;k++){const next=await poll();expect(next.branch?.attempt?.alias).toBe(pending.branch?.attempt?.alias);expect(next.capture).toBeNull();expect(next.productBinding).toBeUndefined();kept();}
              expect(pending.branchTrace?.steps['새로하기 확인창']).toBe('확인창 감지');expect(edges()).toHaveLength(i-1);
              if(mode==='확인창 말단 대기'){await act(async()=>x.focus(-1));tick(190000);await act(async()=>x.focus(1));expect((await poll()).menuPending).toBe(true);kept();}
              if(mode==='확인창 미확정 이동'||newRoot&&mode.includes('미확정 이동')){room(i*100,anchor,true);x.childCommit();x.show();await poll();tick(4000);await poll();expect((await x.send({protocol:'zeta-restart-popup-1',run:watch.run,at:Date.now(),step:'confirm'},{...from,tab:{...from.tab!,active:true}})).ok).toBe(false);expect(edges()).toHaveLength(0);return;}
              if(mode==='확인창 UUID 복수 다른탭'){
                const bad=await x.send({protocol:'zeta-restart-popup-1',run:watch.run,at:Date.now(),step:'confirm'},{...from,tab:{...from.tab!,id:2,active:true}});
                expect(bad.ok).toBe(false);
                // 실제 출발 탭에 확정 입력이 없었으므로 문서가 바뀌어도 저장하지 않는다.
                room(900,anchor,true);x.childCommit();x.show();await poll();tick(4000);await poll();
                expect(events).toEqual(['shown']);expect(edges()).toHaveLength(0);return;
              }
              if(cancelPopup)choose(cover.querySelector('button')!);else if(mode==='확인창 닫기')cover.remove();else choose(confirm());
              await Promise.resolve();await Promise.all(replies);x.show();
              if(cancelPopup||mode==='확인창 닫기'){expect((await poll()).branchTrace?.steps['사용자 확인']).toBe(cancelPopup?'사용자 취소':'확인 없이 닫힘');expect(host.querySelector('.node.live')?.getAttribute('aria-label')).toBe(live);if(keyed)expect(host.textContent).not.toContain('현재 대화 등록');room(700,anchor,true);await poll();expect(edges()).toHaveLength(0);return;}
            }
            // 클릭 직후 제타가 버튼을 비활성화하고 닫기 애니메이션에서 내부 DOM을 다시 그린다.
            const panel=cover.querySelector('h5')!.parentElement!;confirm().disabled=true;
            panel.classList.add('closing');await Promise.resolve();
            panel.replaceChildren(...Array.from(panel.cloneNode(true).childNodes));await Promise.resolve();
            if(mode==='확인창 경쟁'){const other=document.createElement('div');other.innerHTML=popupHTML;cover.after(other);await Promise.resolve();await Promise.all(replies);
              const blocked=await poll();expect(blocked.branchTrace?.firstFailure).toContain('경쟁 확인창');expect(blocked.branchTrace?.terminal).toContain('경쟁 확인창');expect(blocked.branchTrace?.lastNormal).not.toBe('분기 판정');other.remove();room(700,anchor,true);await poll();expect(edges()).toHaveLength(0);return;}
            cover.remove();await Promise.resolve();
            expect(events).toEqual(['shown','confirm']);await Promise.all(replies);
            if((mode==='확인창 UUID 주소 선행'||mixed||incomplete)&&i===1||mapped&&i===2){roomAddress=address(i*100);x.address(roomAddress);const first=await poll();expect(first.branchTrace?.roomOrder).toBe('url-first');kept();expect(host.textContent).not.toContain('현재 대화 등록');}
            if(mode==='확인창 UUID 포커스'&&i===1){await act(async()=>x.focus(-1));await poll();kept();await act(async()=>x.focus(1));}
            if((mode==='확인창 UUID 프레임 선행'||newRoot&&mode.includes('같은 UUID'))&&i===1)delayAddress=true;
            if((mode==='확인창 UUID 수집 누락'||mixed)&&i===1||mapped&&i===2)missingBinding=true;
            x.hide();
            const nav=chrome.webNavigation;
            if(i===1&&keyed&&delayConfirm){roomAddress=address(i*100);x.address(roomAddress);}
            const oldFrames=i===1&&delayConfirm?await nav.getAllFrames({tabId:1}):null;
            const oldDoc=x.sender().documentId!;
            if(multi&&i===1&&!gapOnly)x.keepCurrent(true);
            if(gapOnly&&i===1){
              // 원본이 떨어졌지만 승인 출처의 보조 두 개는 그대로다. 이들은 신규 목적지가 아니다.
              const noSource=oldFrames!.filter(f=>f.documentId!==oldDoc);
              const temporarilyAbsent=vi.spyOn(nav,'getAllFrames').mockResolvedValueOnce(noSource);
              try {const gap=await queryDashboard();expect(gap.menuPending,gap.branchTrace?.terminal).toBe(true);
                expect(gap.capture).toBeNull();expect(gap.productBinding).toBeUndefined();
                expect(gap.branchTrace?.frameState).toMatchObject({total:2,visible:0,sourceDocument:false,destinations:0,competing:0});
                expect(edges()).toHaveLength(0);}
              finally {temporarilyAbsent.mockRestore();}
            }
            room(i*100,anchor,true);
            if((mode==='확인창 UUID 확정 문서선행'||mode==='확인창 UUID 확정 통지지연')&&i===1){
              const gap=await queryDashboard();expect(gap.menuPending,gap.branchTrace?.terminal).toBe(true);
              expect(gap.capture).toBeNull();expect(edges()).toHaveLength(0);
              const late=await x.send({protocol:'zeta-restart-popup-1',run:watch.run,at:Date.now(),step:'confirm'},{...from,tab:{...from.tab!,active:true}});
              expect(late.ok,'새 문서를 관찰한 뒤의 클릭은 확정하지 않는다').toBe(false);
              if(mode.endsWith('통지지연')){
                expect((await forward!() as {ok:boolean}).ok).toBe(true);forward=undefined;
                const held=await queryDashboard();expect(held.menuPending).toBe(true);
                expect(held.branchTrace?.steps['사용자 확인']).not.toBe('사용자 새로하기 확정');expect(edges()).toHaveLength(0);
              }
            }
            if(multi&&i===1){
              x.show();
              if(mode==='확인창 UUID 복수 경쟁')x.addFrame(97,'second-destination',true);
            }
            x.childCommit();
            if(multi&&i===1&&!gapOnly){
              if(mode==='확인창 UUID 복수 경쟁')x.dropFrame(oldDoc);
              const overlap=await queryDashboard();expect(edges()).toHaveLength(0);
              const frame=overlap.branchTrace?.frameState;
              expect(frame).toMatchObject({total:4,visible:2,sourceDocument:mode!=='확인창 UUID 복수 경쟁',
                destinations:mode==='확인창 UUID 복수 경쟁'?2:1,hidden:2,competing:mode==='확인창 UUID 복수 경쟁'?2:0});
              expect(JSON.stringify(frame)).not.toMatch(/auxiliary-|second-destination|child-doc|https?:|[a-f0-9]{64}/);
              expect(overlap.productBinding).toBeUndefined();
              if(mode==='확인창 UUID 복수 경쟁'){
                expect(overlap.branchTrace?.terminal,'실제 가시 경쟁 채팅 둘을 거절해야 함').toContain('경쟁');
                x.dropFrame('second-destination');await poll();await poll();expect(edges()).toHaveLength(0);return;
              }
              if(mode==='확인창 UUID 확정 복수지연'){
                tick(4500);const gap=await queryDashboard();expect(gap.menuPending,gap.branchTrace?.terminal).toBe(true);
                const late=await x.send({protocol:'zeta-restart-popup-1',run:watch.run,at:Date.now(),step:'confirm'},{...from,tab:{...from.tab!,active:true}});
                expect(late.ok,'교체 후 새로 누른 입력').toBe(false);
              }
              x.dropFrame(oldDoc);x.hide();
              if(mode==='확인창 UUID 복수 다른대화'){
                x.changeRoot(address(900));room(900,anchor,true);x.childCommit();x.show();await poll();await poll();
                expect(edges()).toHaveLength(0);return;
              }
            }
            if(i===1&&(mode==='확인창 UUID 확정 이전목록'||mode==='확인창 UUID 확정 빈목록')){
              const stale=vi.spyOn(nav,'getAllFrames').mockResolvedValueOnce(mode.endsWith('빈목록')?oldFrames!.slice(0,1):oldFrames);
              try{const gap=await queryDashboard();expect(gap.menuPending,gap.branchTrace?.terminal).toBe(true);expect(gap.capture).toBeNull();}
              finally{stale.mockRestore();}
            }
            if(mode==='확인창 UUID 경쟁 프레임'){x.unbound(2);const blocked=await poll();expect(blocked.branchPending).toBe('recovery');expect(host.textContent).not.toContain('현재 대화 등록');kept();x.unbound(0);x.show();await poll();expect(edges()).toHaveLength(0);expect(host.textContent).toContain('분기 확인 종료');expect(host.textContent).not.toContain('현재 대화 등록');return;}
            await poll();missingBinding=false;if(forward){const result=await forward() as {ok:boolean};expect(result.ok,'이미 발생한 확정 입력을 커밋 이후에도 같은 요청으로 수신').toBe(true);}kept();expect(edges()).toHaveLength(i-1);if(keyed)expect(host.textContent).not.toContain('현재 대화 등록');x.show();
            if(mode==='확인창 UUID 실측 후보 전 목록'&&i===1){navSample=true;navIssued=true;}
            if(delayAddress&&!(newRoot&&mode.includes('같은 UUID'))){const first=await poll();expect(first.branchTrace?.roomOrder).toBe('frame-first');expect(host.textContent).not.toContain('현재 대화 등록');delayAddress=false;roomAddress=address(i*100);x.address(roomAddress);}
          }finally{detector.clear();cover.remove();}
        }
        if(!pop&&mode!=='빠른 입력 프레임 이탈'){room(i*100,anchor,true);x.childCommit();}expect((await response!).ok,i+'번째 프레임 소멸 전 보낸 입력').toBe(true);
      }finally{reader.disarm();spy.mockRestore();focus.mockRestore();area.remove();}return;}
    expect((await x.emit({...msg,kind:'contextmenu',seq:1,command:false,row})).ok).toBe(true);
    if(mode==='긴 메뉴 대기'){for(let j=0;j<10;j++){tick(2100);await poll();}}
    tick();expect((await x.emit({...x.signal(),seq:2,row:null})).ok).toBe(true);
  };
  const edges=()=>db.plots[rootIndex].edges;
  try{
    await poll();
    if(newRoot){
      const press=async(label:string)=>{const button=[...host.querySelectorAll('button')].find(b=>b.textContent===label);expect(button?.disabled,label).toBe(false);await act(async()=>button!.click());};
      await press('현재 대화 등록');await press('저장');
      // 암호화·저장 Promise의 완료만 기다린다. 1.8초 제품 폴링/사용자 대기는 사용하지 않는다.
      await act(async()=>{for(let n=0;n<100&&(db.plots.length!==startingPlots||host.querySelector('[aria-label="등록 및 편집"]'));n++)await vi.advanceTimersByTimeAsync(1);});
      expect(db.plots).toHaveLength(startingPlots);
      expect(db.plots[rootIndex].nodes[0].roomKey).toBe(await roomFingerprint(roomAddress));
      expect(db.plots[rootIndex].nodes[0].marks).toHaveLength(zero?0:sourceEnd-sourceStart+1-(special?1:0));
      // 등록 버튼이 완료된 직후, 추가 조회/대기 없이 현재 실제 리스의 첫 입력을 시작한다.
      expect(x.session['zeta.observe.1'],'원본 등록 후 관찰 시작').toBe(true);
      expect(x.signal().token,'원본 등록 완료 시 입력 리스 준비').toBeTruthy();if(!zero)expect(rootPrepared,'저장 이후 강제 재확인에서 실제 입력 준비 확인').toBe(true);
      if(mode.includes('기다림'))for(let j=0;j<13;j++)await poll();
      if(zero&&mode.includes('첫 메시지')){sourceEnd=0;from=0;to=0;tick();x.move(0,0);await poll();}
      else if(zero||mode.includes('일반 이동')||mode.includes('명령만')){
        if(mode.includes('명령만'))expect((await x.emit({...x.signal(),row:null})).ok).toBe(true);
        room(100,sourceEnd,true);x.childCommit();await poll();await poll();expect(edges()).toHaveLength(0);expect(db.plots).toHaveLength(startingPlots);return;}
    }
    for(let i=1;i<=5;i++){
      // A→B→C→D, A로 복귀 후 A→E 및 A→F. 같은 토큰에서 명령을 재생하지 않는다.
      if(historic&&i>sequence.length)break;
      if(mapped&&i===2){tick();from=17;to=31;x.move(from,to);
        if(mode.endsWith('29'))x.mapRows(r=>({...r,idHash:hash(offset+r.index),slideCount:r.index>=28?3:0,activeSlide:r.index>=28}));
        expect((await poll()).branchInputReady).toBe(true);}
      if(historic&&i===2&&mode.endsWith('진행')){room(offset,35,false);await poll();}
      if(historic&&i===2&&mode.endsWith('스크롤')){tick();from=12;to=23;x.move(from,to);const v=await poll();expect(v.branchInputReady,'저장된 도착의 옛 창에 새 출발 표본이 묶이면 안 됨').toBe(true);expect(v.capture?.rows.map(r=>r.index)).toContain(20);}
      if(i>=4){room(0,sourceEnd,true);await poll();}
      const anchor=incomplete?24:historic?sequence[i-1]:newRoot?short||zero?(mode.includes('중간')&&i===1?sourceEnd-1:to):i===1?14:i<=3?15-i:8:mixed?i===1?14:i<=3?15-i:8:tail?12:i<=3?11-i:8;
      if(pushed){await act(async()=>{await fork(anchor,i);});expect(edges(),'폴링 타이머·새 메시지 없이 도착 처리').toHaveLength(i);
        expect(edges()[i-1]).toMatchObject({parent:db.plots[rootIndex].nodes[i-1].id,shape:'observed-tail',anchor});if(i===3)return;continue;}
      await fork(anchor,i);if(multi&&['확인창 UUID 복수 경쟁','확인창 UUID 복수 다른탭','확인창 UUID 복수 다른대화'].includes(mode)||cancelPopup||newRoot&&mode.includes('미확정 이동')||['확인창 경쟁','확인창 취소','확인창 UUID 취소','확인창 UUID 경쟁 프레임','확인창 닫기','확인창 미확정 이동','메뉴 닫기','메뉴 미관측','메뉴 외부 이동'].includes(mode))return;
      if(incomplete){
        from=10;to=24;tick();x.move(from,to);
        x.mapRows(r=>({...r,idHash:hash(offset+r.index),...(r.index===(mode.endsWith('양측')?19:16)&&!mode.endsWith('출발')||r.index===anchor&&mode.endsWith('기준')?{textHash:null,textLength:0}:{}),
          ...(r.index===20&&mode.endsWith('충돌')&&!mode.endsWith('재수집 충돌')?{textHash:hash(9898)}:{}),...(r.index===anchor&&mode.endsWith('활성')?{slideCount:3,activeSlide:false}:{})}));
        const sampled=await queryDashboard(),c=sampled.branch?.attempt?.comparison;
        if(mode.endsWith('출발')||mode.endsWith('목적지')||mode.endsWith('재수집 충돌')||mode.endsWith('양측')){
          expect(c?.gapStats).toMatchObject({before:[12,26],after:[10,24],anchor:24,pairs:13,matches:mode.endsWith('양측')?11:12,replaced:13,unknown:0,missing:0,special:0});
          expect(sampled.branchTrace?.frameState).toMatchObject({total:2,visible:1,destinations:1,hidden:1,competing:0});
        }
        const reads=readCount;incompleteReady=true;for(let j=0;j<5;j++)await poll();
        const trace=host.querySelector('details pre')?.textContent??'';
        if(mode.endsWith('충돌')||mode.endsWith('기준')||mode.endsWith('활성')){if(mode.endsWith('재수집 충돌'))expect(lateConflictSeen,'독립 재수집 시 실제 본문 충돌').toBe(true);expect(edges(),trace).toHaveLength(0);return;}
        expect(edges(),trace).toHaveLength(1);
        expect(readCount,'동일 목적지 독립 강제 재수집').toBeGreaterThan(reads);
        const [p]=db.plots;expect(p.nodes).toHaveLength(2);expect(edges()[0]).toMatchObject({method:'auto',parent:p.nodes[0].id,child:p.nodes[1].id,anchor});
        expect(host.querySelector('.node.live')?.getAttribute('aria-label')).toBe(p.nodes[1].title+' · 현재');
        expect((await poll()).branchInputReady).toBe(true);return;
      }
      if(mapped&&i===2){
        const delta=31-anchor;
        const show=(stale=false)=>{tick();from=17;to=31;x.move(from,to);
          x.mapRows(r=>{
            // #29 → #31에서 일반 → 단일, 다중 → 단일, 다중 → 일반을 한 번에 확인한다.
            const single=mode.endsWith('29')&&[28,30].includes(r.index);
            const invalid=mode.endsWith('활성')&&r.index===30;
            const shift=mode.endsWith('중복')&&r.index===30?1:mode.endsWith('뒤섞임')&&r.index===30?-1:mode.endsWith('뒤섞임')&&r.index===29?1:0;
            return {...r,idHash:hash((stale?900:offset)+r.index),activeSlide:single,slideCount:single?1:invalid?2:0,
              textHash:mode.includes('대응 부분')&&r.index===23?null:hash(stale||mode.endsWith('불일치')||mode.endsWith('부분모순')&&r.index===26?9000+r.index:1000+r.index-delta+shift),textLength:mode.includes('대응 부분')&&r.index===23?0:r.textLength};
          });
        };
        const transient=mode.endsWith('과도')||mode.endsWith('복구');
        show(transient);const first=await queryDashboard();
        expect(first.branch?.attempt?.comparison?.gapStats).toMatchObject({before:[17,31],after:[17,31],anchor,pairs:anchor-16,matches:0,replaced:anchor-16,unknown:0,missing:0,special:0});
        if(transient){
          expect(first.branch?.attempt?.comparison?.waitingEvidence).toBe(true);expect(edges()).toHaveLength(1);
          if(mode.endsWith('복구')){tick();from=17;to=anchor;x.move(from,to);x.mapRows(r=>({...r,idHash:hash(offset+r.index)}));}else show();
        }else if(mode.endsWith('29')||mode.endsWith('27')||mode.endsWith('20')){
          expect(first.branch?.attempt?.comparison?.gapStats?.alignment).toMatchObject({hits:anchor-16,ordered:anchor-16,anchorHits:1,mapped:31,offset:delta,consistent:true,outcome:'matched'});
        }
        if(mode.endsWith('부분이동')){
          expect(first.branch?.attempt?.comparison).toMatchObject({candidate:true,partialText:true,mappedAnchor:31,commonPairs:11,commonTextMatches:10,commonIdChanges:11});
          expect(first.branch?.attempt?.comparison?.gapStats?.alignment).toMatchObject({hits:10,ordered:10,anchorHits:1,mapped:31,offset:4,consistent:true,outcome:'matched'});
        }
        if(mode.endsWith('부분모순')){
          expect(first.branch?.attempt?.comparison?.gapStats?.alignment?.outcome).toBe('contradiction');
          for(let k=0;k<5;k++)await poll();
          expect(edges()).toHaveLength(1);expect(db.plots).toHaveLength(1);
          const trace=host.querySelector('details pre')?.textContent??'';expect(trace).toContain('정렬 조건 contradiction');expect(trace).not.toMatch(/replacement-|https?:|[a-f0-9]{64}/);return;
        }
        if(mode.endsWith('불일치')||mode.endsWith('중복')||mode.endsWith('뒤섞임')||mode.endsWith('활성')){for(let k=0;k<5;k++)await poll();expect(edges()).toHaveLength(1);expect(db.plots).toHaveLength(1);expect(host.textContent).not.toContain('현재 대화 등록');
          const trace=host.querySelector('details pre')?.textContent??'';expect(trace).toContain('종료 원인: 분기 판정:');expect(trace).not.toMatch(/replacement-|https?:|[a-f0-9]{64}/);
          expect(trace).toContain(mode.endsWith('불일치')?'표본 변화 아니요':mode.endsWith('중복')?'정렬 조건 duplicate':mode.endsWith('활성')?'정렬 조건 answer':'정렬 조건 order');return;}
      }
      if(historic&&mode.endsWith('스크롤')&&i===1){from=24;to=31;x.move(from,to);}
      if(sparse){if(!quick)room(i*100,anchor,true);
        if(i===1&&pop){x.omit([3,7]);from=anchor-1;to=anchor;x.move(from,to);await poll();expect(edges()).toHaveLength(0);tick();}
        from=i%2?1:0;to=anchor;x.move(from,to);x.omit(i===5&&mode==='확인창 희소 중간'?[1,3,5,7]:[3,7]);x.mapRows(r=>({...r,special:r.index===5,idHash:hash(offset+r.index),textHash:mode==='확인창 희소 충돌'&&r.index===6?hash(9999):r.textHash}));}
      if(i===2&&mode==='전환 문서 연속 커밋'){
        room(700,-1,true);x.childCommit();x.connection(false);const blank=await poll();
        expect(blank.capture).toBeNull();expect(edges()).toHaveLength(1);x.unbound(1);
        expect((await poll()).branch?.attempt?.rightClickVerified).toBe(true);
        x.focus(-1);tick(190000);x.focus(1);x.connection(true);x.unbound(0);
      }
      if(i===2&&(mode==='임시 채팅 표본'||mode==='부분 표본 변경')){
        room(mode==='부분 표본 변경'?700:i*100,4,true);x.childCommit();const partial=await poll();
        expect(partial.productBinding).toBeUndefined();expect(edges()).toHaveLength(1);
      }
      if(i===2&&mode==='겹친 프레임'){x.unbound(2);await poll();x.unbound(0);}
      if(i===2&&mode==='다른 대화 경유'){room(700,anchor,true);x.childCommit();x.mapRows(r=>({...r,textHash:hash(5000+r.index)}));await poll();}
      if(!quick&&!sparse)room(i*100,anchor,true);
      if(tail&&!sparse){from=i%2?2:0;x.move(from,to);x.mapRows(r=>({...r,idHash:mode==='미확인 활성 말단'&&r.index===anchor?null:hash(offset+r.index),normalized:mode!=='미확인 활성 말단'||r.index!==anchor,activeSlide:mode==='미확인 활성 말단'&&r.index===anchor,slideCount:mode==='미확인 활성 말단'&&r.index===anchor?2:0}));}
      if(i===2&&['전환 문서 연속 커밋','임시 채팅 표본','부분 표본 변경','다른 대화 경유','방문 기록 이동'].includes(mode))x.childCommit(mode==='방문 기록 이동'?['forward_back']:[]);
      if(i===2&&(mode==='빈 수집'||mode==='패널 자동 조회')){x.connection(false);const gap=await poll();expect(gap.observing).toBe(false);x.connection(true);}
      if(i===2&&mode==='검증 재시도')badForce=true;
      if(i===2){
        if(mode==='저장 경합')writeRace=true;
        if(mode==='ID 정상화'||mode==='범위 변화'){x.mapRows(r=>({...r,idHash:r.index===3?null:hash(offset+r.index),normalized:r.index!==3}));await poll();expect(edges()).toHaveLength(1);
          if(mode==='범위 변화')from=2;tick();x.move(from,to);x.mapRows(r=>({...r,idHash:hash(offset+r.index)}));}
        if(mode==='지연 중 문서 교체'){holdNext=true;await poll();expect(gate).toBeDefined();await gate!.entered;room(800,anchor,true);await act(async()=>gate!.release());}
        if(mode==='느린 전환'){x.connection(false);for(let j=0;j<5;j++){tick(5500);await poll();}x.connection(true);tick(120000);}
        if(mode==='장시간 창 이탈'||mode==='탭 이탈'||mode==='중지 후 복귀'){
          const captures=()=>x.sent.mock.calls.filter(c=>c[1].kind==='capture').length;
          if(mode==='탭 이탈')x.activate(2);else x.focus(-1);
          const count=captures();if(mode!=='탭 이탈'){const paused=await poll();expect(paused.branchTrace?.steps['출발 이야기']).toBe('등록 이야기 한 개 확인');expect(captures()).toBe(count);}
          if(mode==='중지 후 복귀')await x.panel('toggle',false);
          tick(190000);x.activate(1);x.focus(1);
          if(mode==='중지 후 복귀'){const stopped=await poll();expect(stopped.observationIntent).toBe(false);expect(edges()).toHaveLength(1);return;}
        }
        if(mode==='미리보기 경유'){x.setScreen('preview');await poll();x.setScreen('chat');}
      }
      if(mode==='확인창 UUID 부족'){from=anchor-1;to=anchor;x.move(from,to);await poll();await poll();expect(edges()).toHaveLength(0);expect(host.querySelector('.node.live')?.getAttribute('aria-label')).toBe('A · 현재');expect(host.textContent).not.toContain('현재 대화 등록');return;}
      const readsBefore=readCount;
      if(mixed&&i===1&&navMode){
        // 제품의 첫 정상 후보 뒤 이어지는 독립 검증 또는 다음 수집에 지연 분류 삽입.
        const base=await queryDashboard();expect(base.branch?.attempt?.comparison?.candidate).toBe(true);
        expect(base.branch?.attempt?.comparison?.decision).toBe('indirect-tail-candidate');
        expect(base.branch?.attempt?.comparison?.gapStats).toMatchObject({before:[0,14],after:[0,14],pairs:14,matches:14,replaced:14,unknown:0,missing:0,special:1,anchor:14});
        if(!mode.includes('경쟁'))expect(base.branchRoomKey).toBe(await roomFingerprint(roomAddress));
        expect(JSON.stringify(makeSafeExport(base,[]))).not.toContain(await roomFingerprint(roomAddress));
        expect(autoEvidence(base),'독립 재검증 진입 필요').toBeTruthy();
        navSample=true;navIssued=true;
      }
      if(newRoot&&i===1&&mode.includes('본문 충돌'))x.mapRows(r=>({...r,idHash:hash(offset+r.index),textHash:hash(987+r.index)}));
      await poll();
      if(newRoot&&i===1&&(mode.includes('중복')||mode.includes('충돌')||mode.includes('같은 UUID'))){for(let k=0;k<3;k++)await poll();expect(edges()).toHaveLength(0);expect(db.plots).toHaveLength(startingPlots);return;}
      if(mixed&&i===1){
        const blocked=mode.includes('경쟁')||mode.includes('중복')||mode.includes('충돌');
        if(mode.includes('경쟁')){expect(navReads).toBeGreaterThanOrEqual(2);}
        if(mode==='확인창 UUID 실측 바인딩 누락 목록')expect(bindingLost).toBe(true);
        if(blocked){for(let k=0;k<2;k++)await poll();expect(edges()).toHaveLength(0);expect(db.plots).toHaveLength(startingPlots);
          const trace=host.querySelector('details pre')?.textContent??'';
          expect(trace).toContain(mode.includes('경쟁')?'확인된 경유':mode.includes('중복')?'등록 UUID 중복':mode.includes('단일')?'기존 메시지 식별 충돌':'기존 등록 대화');
          expect(trace).not.toMatch(/https?:|[a-f0-9]{64}/);return;}
        for(let k=0;k<6&&!edges().length;k++){expect(host.textContent).not.toContain('현재 대화 등록');await advanceSearch();}
        if(!edges().length){const trace=host.querySelector('details pre')?.textContent??'';expect(edges(),trace).toHaveLength(1);}
        expect(readCount).toBeGreaterThan(readsBefore);
        if(mode.includes('독립 재수집')||mode.includes('후보 전')||navMode)expect(navIssued).toBe(true);
        if(navIssued){expect(navReads).toBeGreaterThan(0);const trace=host.querySelector('details pre')?.textContent??'';expect(trace).not.toContain('종료 원인: 대화 전환: 목록 또는 미리보기 경유');}
        expect(host.textContent).not.toContain('현재 대화 등록');
      }
      for(let k=0;k<(newRoot||mixed?6:3)&&edges().length<i;k++){
        if(newRoot||mixed){expect(host.textContent).not.toContain('현재 대화 등록');await advanceSearch();}
        else{tick(900);await poll();}
      }
      if(i===2&&['범위 변화','지연 중 문서 교체','미리보기 경유','연속 저장 실패','다른 대화 경유','부분 표본 변경','방문 기록 이동','겹친 프레임'].includes(mode)){
        const reads=readCount;for(let j=0;j<3;j++){tick(400);await poll();}expect(edges(),mode).toHaveLength(1);
        expect(readCount).toBe(reads);const trace=host.querySelector('details pre')?.textContent??'';
        const expected:Record<string,string>={'부분 표본 변경':'부분 표본의 메시지 불일치','방문 기록 이동':'검증된 채팅에서 방문 기록 이동','겹친 프레임':'활성 프레임 바인딩 불명확','다른 대화 경유':'anchor-text'};if(expected[mode])expect(trace.split('종료 원인: ')[1]?.split('\n')[0]).toContain(expected[mode]);
        expect(trace).not.toContain('최근 실패: 없음');expect(trace).not.toMatch(/top-doc|replacement-|https?:|[a-f0-9]{64}/);return;
      }
      if(sparse){const diag=host.querySelector('details pre')?.textContent??'';
        expect(diag).toContain('출발/목적지 범위:');expect(diag).toContain('기준 #'+anchor);if(i!==5||mode!=='확인창 희소 중간')expect(diag).toContain('누락 2 (최대 12개: 3,7) · 특수 1');
        expect(diag).not.toMatch(/replacement-|https?:|[a-f0-9]{64}/);
        if(mode==='희소 미확정'||mode==='확인창 희소 충돌'){expect(edges()).toHaveLength(0);expect(diag).toContain(mode==='희소 미확정'?'분기 판정: gap':'불일치 1');return;}
        if(i===1)expect(diag).toContain('불완전 표본 재검증 예');
      }
      if(mapped&&i===2&&(mode.endsWith('과도')||mode.endsWith('복구'))){
        const trace=host.querySelector('details pre')?.textContent??'';expect(trace).toContain('독립 재수집 범위 17~31 → 17~'+(mode.endsWith('복구')?anchor:31));
        expect(trace).toContain('표본 변화 예');expect(trace).not.toMatch(/replacement-|https?:|[a-f0-9]{64}/);
      }
      expect(edges(),i+'번째 분기 '+(host.querySelector('details pre')?.textContent??'')).toHaveLength(i);
      expect(edges()[i-1]).toMatchObject({method:'auto',parent:db.plots[rootIndex].nodes[i<=3?i-1:0].id,anchor});
      if(multi){
        expect(new Set(edges().map(e=>e.child)).size).toBe(i);
        expect(readCount,'같은 도착 문서의 독립 강제 재수집').toBeGreaterThan(readsBefore);
        expect(x.sent.mock.calls.filter(c=>c[1].kind==='capture'&&c[2].documentId?.startsWith('auxiliary-'))).toHaveLength(0);
      }
      if(keyed){for(let n=0;n<(historic&&mode.endsWith('스크롤')&&i===1?0:3);n++){expect(host.textContent).not.toContain('현재 대화 등록');await poll();}expect(db.plots).toHaveLength(startingPlots);const dest=db.plots[rootIndex].nodes.find(n=>n.id===edges()[i-1].child)!;expect(dest.roomKey).toBe(await roomFingerprint(roomAddress));}
      if(pop&&!(historic&&mode.endsWith('스크롤')&&i===1)){const dest=db.plots[rootIndex].nodes.find(n=>n.id===edges()[i-1].child)!;expect(host.querySelector('.node.live')?.getAttribute('aria-label')).toBe(dest.title+' · 현재');}
      expect(x.session['zeta.observe.1']).toBe(true);
      if(mapped&&i===2&&mode.endsWith('부분이동')){
        expect(readCount,'같은 목적지에서 독립 강제 재수집').toBeGreaterThan(readsBefore);
        expect(db.plots[rootIndex].nodes).toHaveLength(3);
        expect((await poll()).branchInputReady,'재분기 후 입력 준비').toBe(true);
        return;
      }
      if(multi){
        const after=await poll(),trace=host.querySelector('details pre')?.textContent??'';
        expect(after.branchInputReady,'다음 분기 입력 준비').toBe(true);
        expect(trace).toContain('채팅 iframe 전체');expect(trace).toContain('원본 프레임 연결');expect(trace).toContain('새로하기 확인창');
        expect(trace).toContain(delayConfirm?'전환 전 입력 · 전환 관측 후 수신':'전환 전 입력·수신');
        expect(trace).not.toMatch(/auxiliary-|top-doc|child-doc|new-child|replacement-|https?:|[a-f0-9]{64}/);
        if(mode==='확인창 UUID 확정 복수지연'||gapOnly)return;
      }
    }
    if(historic){
      const p=parseBook(structuredClone(db)).plots[rootIndex],g=storyPath(p),nodes=p.nodes;
      const scroll=mode.endsWith('스크롤'),advanced=mode.endsWith('진행');
      const expected=advanced?[0,1,1]:scroll?[0,1,2]:sequence.map(()=>0);
      expect(p.edges.map(e=>e.parent)).toEqual(nodes.slice(0,-1).map(n=>n.id));
      expect(p.edges.map(e=>e.child)).toEqual(nodes.slice(1).map(n=>n.id));
      expect(g.forks.map(f=>f.a.lane)).toEqual(expected.map(i=>nodes[i].id));
      expect(g.forks.map(f=>f.a.index)).toEqual(sequence);
      if(!scroll){
        const end=g.forks.at(-1)!;expect(currentRoute(p,g,nodes.at(-1)!.id).edges.has(end.e.id)).toBe(true);
        if(advanced)expect(g.forks[0].a.y).toBeLessThan(end.a.y);
        expect(end.a.y).toBeLessThan(g.forks[advanced?1:0].a.y);
        // 바뀐 중간 방의 행 ID나 활성 답변, 증거 없는 구 데이터는 번호만으로 합치지 않는다.
        for(const field of [1,2,'legacy'] as const){
          const j=advanced?2:1,stale=structuredClone(p),older=stale.edges[j-1],boundary=sequence[j];
          if(field==='legacy')delete older.past;
          else older.past!.rows[boundary-older.past!.start][field]=hash(80001);
          expect(storyPath(stale).forks[j].a.lane).toBe(nodes[j].id);
        }
      }
      expect(nodes[0].high).toBeGreaterThanOrEqual(35);expect(nodes.length).toBe(sequence.length+1);
      // 실제 App 재마운트 뒤 실제 노드 선택 → 이동 시작 패킷의 대상은 투영 위치가 아니다.
      await act(async()=>root.render(null));await act(async()=>root.render(<App product/>));await poll();
      expect(host.querySelector('.node.live')?.getAttribute('aria-label')).toBe(nodes.at(-1)!.title+' · 현재');
      const target=nodes[1],card=[...host.querySelectorAll('.node')].find(n=>n.getAttribute('aria-label')===target.title)!;
      await act(async()=>card.dispatchEvent(new MouseEvent('click',{bubbles:true})));
      expect(card.getAttribute('aria-pressed')).toBe('true');expect(travelTargets).toHaveLength(0);
      const move=[...host.querySelectorAll('button')].find(b=>b.textContent==='이 대화로 이동')!;
      await act(async()=>move.click());await act(async()=>vi.advanceTimersByTimeAsync(20));expect(travelTargets).toEqual([target.id]);
      return;
    }
    expect(readCount).toBeGreaterThanOrEqual(5);expect(edges()).toHaveLength(5);
    if(newRoot){const first=db.plots[rootIndex].nodes[1];room(100,newRoot&&short&&mode.includes('중간')?sourceEnd-1:sourceEnd,true);await poll();await poll();expect(host.querySelector('.node.live')?.getAttribute('aria-label')).toBe(first.title+' · 현재');expect(edges()).toHaveLength(5);}
    if(mode==='빈 수집'||mode==='검증 재시도'||mode==='저장 경합'||mode==='ID 정상화'){x.setScreen('preview');await poll();const copy=host.querySelector<HTMLButtonElement>('button[aria-label="최근 자동 분기 진단 복사"]')!;await act(async()=>copy.click());const t=copied.mock.calls.at(-1)?.[0] as string;expect(t).not.toMatch(/replacement-|https?:|[a-f0-9]{64}/);expect(t).not.toContain('최근 실패: 없음');expect(t).toContain('자동 저장: 저장 확인');}
    if(mode==='저장 경합')expect(db.plots[rootIndex].name).toBe('다른 패널의 변경');
  }finally{await act(async()=>root.unmount());Reflect.deleteProperty(navigator,'clipboard');}
});
