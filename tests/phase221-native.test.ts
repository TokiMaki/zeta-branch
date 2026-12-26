// @vitest-environment jsdom
import {afterEach,expect,it,vi} from 'vitest';
import {NavGate,SurfaceProbe,verifiedNavigation,type NativeNav} from '../src/zeta/nativeNavigation';
import {webcrypto} from 'node:crypto';
afterEach(()=>{vi.unstubAllGlobals();document.body.innerHTML='';vi.doUnmock('../src/zeta/nativeNavigation');});
it.each(['cancel','unsafe','notice','absent','ok'])('검증된 제어 단계만 메뉴/이어하기/복귀마다 한 번 호출: %s',mode=>{
  const gate=new NavGate(),invoke=vi.fn();let where:ReturnType<NativeNav['where']>='chat';
  const d:NativeNav={where:()=>where,safe:()=>mode!=='unsafe',invoke,savePrompt:()=>mode==='notice'};
  const step=(back:number|null)=>gate.attempt(mode==='absent'?null:d,back,()=>mode!=='cancel');
  expect(step(null)).toBe(mode==='ok'?'started':'manual');step(null);where='menu';step(null);step(null);
  where='preview';step(3);step(3);step(4);expect(invoke.mock.calls.flat()).toEqual(mode==='ok'?['menu','list','back','back']:[]);
});
it('내장 공급자는 비어 있고 진단에는 미확인 창의 제한된 구조만 남는다',()=>{
  expect(verifiedNavigation(document)).toBeNull();
  document.body.innerHTML='<div role="alertdialog" data-private-id="raw-secret"><button aria-label="private person">원문 텍스트</button><button>비밀</button><button>더</button><button>더</button></div>';
  let now=1000;const probe=new SurfaceProbe(document,()=>now),b=document.querySelector('button')!;
  probe.watch('run-a',2000);probe.capture({isTrusted:false,type:'click',target:b} as unknown as Event);expect(probe.read(null).clicks).toEqual([]);
  for(let i=0;i<9;i++)probe.capture({isTrusted:true,type:'click',target:b} as unknown as Event);
  expect(probe.read(null)).toMatchObject({notice:'unclassified',dialogs:1,actions:3});expect(probe.read(null).clicks).toHaveLength(6);
  expect(JSON.stringify(probe.read(null))).not.toMatch(/raw-secret|원문|private person|비밀|run-a/);
  now=2001;expect(probe.read(null).clicks).toEqual([]);
});
it('실제 콘텐츠 메시지 경로에서 합성 검증기를 주입해 메뉴→목록→미리보기→최종 동작 단발과 보호창 읽기 전용을 검증',async()=>{
  vi.resetModules();let where:ReturnType<NativeNav['where']>='chat',notice=false,invoked=0;
  const action=vi.fn(),d:NativeNav={where:()=>where,safe:()=>true,invoke:action,savePrompt:()=>notice,
    finalProof:()=>({preserved:()=>false,nativeSaveProtection:()=>true,identified:()=>true,clearSurface:()=>!notice,invoke:()=>{invoked++;notice=true;}})};
  vi.doMock('../src/zeta/nativeNavigation',async original=>({...await original<typeof import('../src/zeta/nativeNavigation')>(),verifiedNavigation:()=>d}));
  vi.stubGlobal('crypto',webcrypto);vi.stubGlobal('location',new URL('https://zeta-ai.io/'));
  type Handler=(msg:unknown,s:{id:string},cb:(v:{value:unknown})=>void)=>boolean;let handler!:Handler;
  vi.stubGlobal('chrome',{runtime:{id:'ext',onMessage:{addListener:(h:Handler)=>{handler=h;}},sendMessage:vi.fn(async()=>null)}});
  await import('../src/entrypoints/content/index');const run=crypto.randomUUID(),until=Date.now()+60000;
  const send=(kind:string,extra={})=>new Promise<unknown>(resolve=>handler({protocol:'zeta-branch-runtime-1',kind,run,...extra},{id:'ext'},r=>resolve(r.value)));
  await send('saved-surface',{until});await send('saved-guard',{since:Date.now(),until});expect(await send('saved-open',{back:null})).toBe('started');expect(await send('saved-open',{back:null})).toBe('waiting');
  where='menu';expect(await send('saved-open',{back:null})).toBe('started');expect(action.mock.calls.flat()).toEqual(['menu','list']);
  document.body.innerHTML='<div role="dialog"><div data-testid="saved-room-list-scroll"><div><button><span>가상</span><span><span>·</span> 예시</span></button><button aria-expanded="false">메뉴</button></div></div><button>대화 이어하기</button></div>';
  where='preview';expect(await send('saved-begin',{expanded:true})).toBe(true);
  expect(await send('saved-final',{matched:false})).toMatchObject({decision:'manual'});expect(await send('saved-final',{matched:true})).toMatchObject({decision:'started'});
  expect(await send('saved-final',{matched:true})).toMatchObject({decision:'manual'});expect(invoked).toBe(1);expect(await send('saved-surface',{until})).toMatchObject({notice:'save'});
  expect(action.mock.calls.flat()).toEqual(['menu','list']);await send('saved-clear');
});
