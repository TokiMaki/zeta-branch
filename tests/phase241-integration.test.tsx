import {RestartPopupReader} from '../src/zeta/restartPopup';
// @vitest-environment jsdom
// 동일한 Product와 실제 background 메시지 수신기를 유지한다. 브라우저 문서·행·저장소만 시험 대역이다.
import {act} from 'react';
import {createRoot} from 'react-dom/client';
import {afterEach,expect,it,vi} from 'vitest';
import {App} from '../src/ui/diagnostics/App';
import {Product} from '../src/ui/product/Product';
import {queryDashboard} from '../src/application/panel';
import {apply,KEY,parseBook} from '../src/product/model';
import {evidence} from '../src/product/identity';
import {setup} from './backgroundFixture';
import {BranchSignalReader} from '../src/zeta/branchSignals';

afterEach(()=>{vi.useRealTimers();vi.unstubAllGlobals();vi.resetModules();});
const popupHTML='<div data-sentry-component="Popup"><div><h5>여기서부터 새로 할까요?</h5><p>기존 대화는 \'이어하기\'에서 언제든 다시 할 수 있어요</p><div><button type="button">취소</button><button type="button">새로하기</button></div></div></div>';
it.each(['확인창 희소 중간','확인창 희소 말단','확인창 희소 충돌','희소 미확정','확인창 즉시','확인창 경쟁','확인창 말단 대기','확인창 취소','확인창 닫기','확인창 미확정 이동','메뉴 중간','메뉴 말단','메뉴 닫기','메뉴 미관측','메뉴 외부 이동','도착 신호 즉시 연속','빠른 입력 프레임 이탈','말단 교집합','미확인 활성 말단','빠른 연속 말단','빈 수집','검증 재시도','저장 경합','정상','패널 자동 조회','ID 정상화','범위 변화','지연 중 문서 교체','느린 전환','전환 문서 연속 커밋','임시 채팅 표본','다른 대화 경유','부분 표본 변경','방문 기록 이동','겹친 프레임','긴 메뉴 대기','장시간 창 이탈','탭 이탈','중지 후 복귀','미리보기 경유','연속 저장 실패'] as const)('같은 패널·탭에서 연속 및 형제 분기: %s',async mode=>{
  const x=await setup(),initial=(await x.panel()).value!,sender={id:'ext',url:'chrome-extension://ext/sidepanel.html'};
  let db=apply(parseBook(undefined),{kind:'root',name:'시험',title:'A',marks:evidence(initial.capture)},9000);
  let from=0,to=12,offset=0,clock=Date.now(),badForce=false,writeRace=false,readCount=0,holdNext=false;let gate:ReturnType<typeof x.holdCapture>|undefined;
  const tick=(n=10)=>{clock=Math.max(clock,Date.now())+n;vi.setSystemTime(clock);};
  const hash=(n:number)=>n.toString(16).padStart(64,'0');
  Object.assign(chrome.storage.local,{get:async()=>({[KEY]:db}),set:async(o:Record<string,unknown>)=>{db=parseBook(o[KEY]);}});
  Object.assign(chrome.storage,{onChanged:{addListener:vi.fn(),removeListener:vi.fn()}});
  Object.assign(chrome.windows,{getCurrent:async()=>({id:1,focused:true})});
  let menuReader:BranchSignalReader|undefined;
  let last=initial,mounted=false;
  Object.assign(chrome.runtime,{sendMessage:async(m:{kind:string;force?:boolean})=>{const reply=await x.send(m,sender);if(m.kind==='query'&&!m.force&&reply.value)last=reply.value;return reply;}});
  const pushed=mode==='도착 신호 즉시 연속';if(pushed)Object.assign(chrome.runtime,{connect:x.connect});
  const event={addListener:vi.fn(),removeListener:vi.fn()};Object.assign(chrome.tabs,{onUpdated:event});
  for(const target of [chrome.tabs.onRemoved,chrome.tabs.onActivated,chrome.windows.onFocusChanged])Object.assign(target,{removeListener:vi.fn()});
  Object.defineProperty(navigator,'locks',{configurable:true,value:{request:async(_k:string,fn:()=>unknown)=>{
    if(writeRace||mode==='연속 저장 실패'&&db.plots[0].edges.length===1){writeRace=false;db=apply(db,{kind:'rename',plot:db.plots[0].id,title:'다른 패널의 변경'});}return fn();}}});
  const orig=x.sent.getMockImplementation()!;
  x.sent.mockImplementation(async(id,m,target)=>{
    if(m.kind==='branch-menu-hold'){const value=menuReader?.menuHold(m.token)??null;if(value)menuReader!.arm(m.token!,8000);return {ok:true,value};}
    if(m.kind==='capture'&&m.force&&target.documentId!=='top-doc'){
      if(holdNext){holdNext=false;gate=x.holdCapture();}readCount++;tick();x.move(from,to);
      if(badForce){badForce=false;return {ok:false};}
    }return orig(id,m,target);
  });
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT',true);
  const copied=vi.fn().mockResolvedValue(undefined);Object.defineProperty(navigator,'clipboard',{configurable:true,value:{writeText:copied}});
  const host=document.createElement('div'),root=createRoot(host);
  const poll=async()=>{
    if(mode==='패널 자동 조회'||mode.startsWith('메뉴')||mode.startsWith('확인창')||pushed){
      if(!mounted){mounted=true;await act(async()=>root.render(<App product/>));}
      else if(!pushed)await act(async()=>{await vi.advanceTimersByTimeAsync(1810);});
      return last;
    }
    const view=await queryDashboard();await act(async()=>root.render(<Product view={view} busy={false} warning="" diagnostics={()=>{}} refresh={()=>{}} toggle={()=>{}}/>));return view;};
  const room=(seed:number,last:number,fresh:boolean)=>{tick();from=0;to=last;offset=seed;if(fresh)x.replace(0,last);else x.move(0,last);x.mapRows(r=>({...r,idHash:hash(offset+r.index)}));};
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
      let observed:ReturnType<typeof x.emit>|undefined;let response:ReturnType<typeof x.send>|undefined;
      const reader=new BranchSignalReader(document,'chat',s=>{observed=x.emit(s,sender);},{read:q=>q!==el?null:{row:{index:r.index,idHash:r.idHash,special:false,activeSlide:r.activeSlide},textHash:r.textHash!,contextHash:c.contextHash!,session:'s-'+sender.documentId},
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
        if(mode.startsWith('메뉴')){
          expect((await observed!).ok).toBe(true);menuReader=reader;x.hide();
          if(mode==='메뉴 미관측'){
            menuReader=undefined;await poll();await poll();
            const trace=host.querySelector('details pre')?.textContent??'';
            expect(trace).toContain('새로하기 명령: 대응 명령 미관측');expect(trace).not.toContain('시도 만료 또는 관찰 종료');
            expect(edges()).toHaveLength(i-1);return;
          }
          const initialGrant=msg.token,initialLive=host.querySelector('.node.live')?.getAttribute('aria-label'),moveCount=Array.from(host.querySelectorAll('button')).filter(b=>b.textContent==='이 대화로 이동').length;
          for(let k=0;k<5;k++){const held=await poll();expect(held.menuPending).toBe(true);expect(held.capture).toBeNull();expect(host.querySelector('.node.live')?.getAttribute('aria-label')).toBe(initialLive);const moves=Array.from(host.querySelectorAll('button')).filter(b=>b.textContent==='이 대화로 이동');expect(moves,'메뉴 중 현재 위치 유지').toHaveLength(moveCount);expect(moves.every(b=>b.disabled)).toBe(true);}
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
            if(mode==='확인창 즉시'&&ev.step==='confirm')forward=deliver;else replies.push(deliver());});
          const spy2=vi.spyOn(document,'addEventListener');detector.arm(watch.token,8000);
          const click=spy2.mock.calls.filter(c=>c[0]==='click').at(-1)![1] as EventListener;
          const cover=document.createElement('div'),confirm=()=>cover.querySelectorAll('button')[1]!;
          try{
            cover.innerHTML=popupHTML;document.body.append(cover);
            const choose=(el:Element)=>click({type:'click',button:0,isTrusted:true,composedPath:()=>[el,cover,document]} as unknown as Event);
            if(mode==='확인창 즉시'){choose(confirm());} // background 의도 응답보다 빠른 신뢰 입력도 보존
            expect(detector.bind(watch.token,watch.run,watch.since)).toBe(true);
            if(mode!=='확인창 즉시'){
              await Promise.all(replies);x.hide();const pending=await poll();expect(pending.menuPending).toBe(true);expect(pending.capture).toBeNull();
              for(let k=0;k<5;k++){const next=await poll();expect(next.branch?.attempt?.alias).toBe(pending.branch?.attempt?.alias);expect(next.capture).toBeNull();expect(next.productBinding).toBeUndefined();kept();}
              expect(pending.branchTrace?.steps['새로하기 확인창']).toBe('확인창 감지');expect(edges()).toHaveLength(i-1);
              if(mode==='확인창 말단 대기'){await act(async()=>x.focus(-1));tick(190000);await act(async()=>x.focus(1));expect((await poll()).menuPending).toBe(true);kept();}
              if(mode==='확인창 미확정 이동'){room(i*100,anchor,true);x.childCommit();x.show();await poll();tick(4000);await poll();expect((await x.send({protocol:'zeta-restart-popup-1',run:watch.run,at:Date.now(),step:'confirm'},{...from,tab:{...from.tab!,active:true}})).ok).toBe(false);expect(edges()).toHaveLength(0);return;}
              if(mode==='확인창 취소')choose(cover.querySelector('button')!);else if(mode==='확인창 닫기')cover.remove();else choose(confirm());
              await Promise.resolve();await Promise.all(replies);x.show();
              if(mode==='확인창 취소'||mode==='확인창 닫기'){expect((await poll()).branchTrace?.steps['사용자 확인']).toBe(mode==='확인창 취소'?'사용자 취소':'확인 없이 닫힘');expect(host.querySelector('.node.live')?.getAttribute('aria-label')).toBe(live);room(700,anchor,true);await poll();expect(edges()).toHaveLength(0);return;}
            }
            // 클릭 직후 제타가 버튼을 비활성화하고 닫기 애니메이션에서 내부 DOM을 다시 그린다.
            const panel=cover.querySelector('h5')!.parentElement!;confirm().disabled=true;
            panel.classList.add('closing');await Promise.resolve();
            panel.replaceChildren(...Array.from(panel.cloneNode(true).childNodes));await Promise.resolve();
            if(mode==='확인창 경쟁'){const other=document.createElement('div');other.innerHTML=popupHTML;cover.after(other);await Promise.resolve();await Promise.all(replies);
              const blocked=await poll();expect(blocked.branchTrace?.firstFailure).toContain('경쟁 확인창');expect(blocked.branchTrace?.terminal).toContain('경쟁 확인창');expect(blocked.branchTrace?.lastNormal).not.toBe('분기 판정');other.remove();room(700,anchor,true);await poll();expect(edges()).toHaveLength(0);return;}
            cover.remove();await Promise.resolve();
            expect(events).toEqual(['shown','confirm']);await Promise.all(replies);
            x.hide();room(i*100,anchor,true);x.childCommit();await poll();if(forward){const result=await forward() as {ok:boolean};expect(result.ok,'이미 발생한 확정 입력을 커밋 이후에도 같은 요청으로 수신').toBe(true);}kept();expect(edges()).toHaveLength(i-1);x.show();
          }finally{detector.clear();cover.remove();}
        }
        if(!pop&&mode!=='빠른 입력 프레임 이탈'){room(i*100,anchor,true);x.childCommit();}expect((await response!).ok,i+'번째 프레임 소멸 전 보낸 입력').toBe(true);
      }finally{reader.disarm();spy.mockRestore();focus.mockRestore();area.remove();}return;}
    expect((await x.emit({...msg,kind:'contextmenu',seq:1,command:false,row})).ok).toBe(true);
    if(mode==='긴 메뉴 대기'){for(let j=0;j<10;j++){tick(2100);await poll();}}
    tick();expect((await x.emit({...x.signal(),seq:2,row:null})).ok).toBe(true);
  };
  const edges=()=>db.plots[0].edges;
  try{
    await poll();
    for(let i=1;i<=5;i++){
      // A→B→C→D, A로 복귀 후 A→E 및 A→F. 같은 토큰에서 명령을 재생하지 않는다.
      if(i>=4){room(0,12,true);await poll();}
      const anchor=tail?12:i<=3?11-i:8;
      if(pushed){await act(async()=>{await fork(anchor,i);});expect(edges(),'폴링 타이머·새 메시지 없이 도착 처리').toHaveLength(i);
        expect(edges()[i-1]).toMatchObject({parent:db.plots[0].nodes[i-1].id,shape:'observed-tail',anchor});if(i===3)return;continue;}
      await fork(anchor,i);if(['확인창 경쟁','확인창 취소','확인창 닫기','확인창 미확정 이동','메뉴 닫기','메뉴 미관측','메뉴 외부 이동'].includes(mode))return;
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
      await poll();
      for(let k=0;k<3&&edges().length<i;k++){tick(900);await poll();}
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
      expect(edges(),i+'번째 분기').toHaveLength(i);
      expect(edges()[i-1]).toMatchObject({method:'auto',parent:db.plots[0].nodes[i<=3?i-1:0].id,anchor});
      if(pop){const dest=db.plots[0].nodes.find(n=>n.id===edges()[i-1].child)!;expect(host.querySelector('.node.live')?.getAttribute('aria-label')).toBe(dest.title+' · 현재');}
      expect(x.session['zeta.observe.1']).toBe(true);
    }
    expect(readCount).toBeGreaterThanOrEqual(5);expect(edges()).toHaveLength(5);
    if(mode==='빈 수집'||mode==='검증 재시도'||mode==='저장 경합'||mode==='ID 정상화'){x.setScreen('preview');await poll();const copy=host.querySelector<HTMLButtonElement>('button[aria-label="최근 자동 분기 진단 복사"]')!;await act(async()=>copy.click());const t=copied.mock.calls.at(-1)?.[0] as string;expect(t).not.toMatch(/replacement-|https?:|[a-f0-9]{64}/);expect(t).not.toContain('최근 실패: 없음');expect(t).toContain('자동 저장: 저장 확인');}
    if(mode==='저장 경합')expect(db.plots[0].name).toBe('다른 패널의 변경');
  }finally{await act(async()=>root.unmount());Reflect.deleteProperty(navigator,'clipboard');}
});
