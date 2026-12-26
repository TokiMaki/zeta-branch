// @vitest-environment jsdom
// @vitest-environment-options {"url":"https://zeta-ai.io/"}
import {expect,it,vi} from 'vitest';
import type {FrameCapture} from '../src/domain/message/model';

it('실제 content 메시지 처리기에서 자동 조회는 캐시를 쓰고 수동 조회는 현재 DOM을 읽는다',async()=>{
  type Reply={ok:boolean;value?:{session:string;capture:FrameCapture;forced:boolean}};
  type Handler=(m:Record<string,unknown>,sender:{id:string},cb:(v:Reply)=>void)=>boolean;
  let handler!:Handler;
  vi.stubGlobal('chrome',{runtime:{id:'test-extension',onMessage:{addListener:(f:Handler)=>{handler=f;}}}});
  // 관찰자가 변경을 알리지 않은 상황을 재현한다. 페이지 새로고침이나 권한은 필요 없다.
  vi.stubGlobal('MutationObserver',class {observe(){} disconnect(){}});
  const send=(kind:string,force=false,extra:Record<string,unknown>={})=>new Promise<Reply>(done=>handler({kind,observe:true,force,...extra,protocol:'zeta-branch-runtime-1'},{id:'test-extension'},done));
  try{
    await import('../src/entrypoints/content/index');
    document.body.innerHTML='<div data-testid="saved-room-list-scroll"><div><button><span>one</span><span><span>·</span> recap</span></button></div></div>';
    const original=await send('capture');expect(original.value?.capture.rooms[0].title).toBe('one');
    document.querySelector('button span')!.textContent='two';
    expect((await send('capture')).value?.capture.rooms[0].title).toBe('one');
    const forced=await send('capture',true);
    expect(forced.value?.capture.rooms[0].title).toBe('two');expect(forced.value?.forced).toBe(true);
    expect(forced.value?.session).toBe(original.value?.session);
    expect((await send('capture')).value?.capture.rooms[0].title).toBe('two');
    // 같은 documentId로 돌아온 새 세션에 이전 세대의 늦은 중지 명령이 도착하는 순서.
    const first=await send('capture',true,{owner:'old',restart:true}),second=await send('capture',true,{owner:'new',restart:true});
    expect(first.value?.session).not.toBe(second.value?.session);await send('stop',false,{owner:'old'});
    expect((await send('capture',false,{owner:'new'})).value?.session).toBe(second.value?.session);
    await send('stop',false,{owner:'new'});expect((await send('capture',true,{owner:'third'})).value?.session).not.toBe(second.value?.session);
  }finally{await send('stop');document.body.replaceChildren();vi.unstubAllGlobals();}
});
