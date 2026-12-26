// @vitest-environment jsdom
import {expect,it,vi} from 'vitest';
import {webcrypto} from 'node:crypto';
it('실제 top content 처리기는 허가된 본문 외에는 누르지 않고 명칭 일치도 실행 증거와 구분한다',async()=>{
  document.body.innerHTML='<div role="dialog"><section data-testid="saved-room-list-scroll"><div><button><span>가명</span><span><span>·</span> 예시</span></button><button aria-expanded="false">메뉴</button></div></section><button>대화 이어하기</button></div>';
  const [body,menu,final]=[...document.querySelectorAll('button')],clicks=[body,menu,final].map(el=>vi.spyOn(el,'click'));
  Object.defineProperty(document,'elementFromPoint',{configurable:true,value:()=>body});
  vi.spyOn(body,'getBoundingClientRect').mockReturnValue({left:1,top:1,right:30,bottom:30} as DOMRect);
  type Reply={ok:boolean;value?:unknown};type Handler=(m:unknown,s:{id:string},respond:(r:Reply)=>void)=>boolean;
  let handler:Handler|undefined;
  vi.stubGlobal('crypto',webcrypto);vi.stubGlobal('location',new URL('https://zeta-ai.io/'));vi.stubGlobal('chrome',{runtime:{id:'ext',onMessage:{addListener:(f:Handler)=>{handler=f;}},sendMessage:vi.fn(async()=>null)}});
  const run=crypto.randomUUID(),send=(kind:string,extra={},id='ext')=>new Promise<Reply>(res=>{if(!handler?.({protocol:'zeta-branch-runtime-1',kind,run,...extra},{id},res))res({ok:false});});
  try{await import('../src/entrypoints/content/index');
    expect((await send('saved-next',{ordinal:0})).value).toBe('unsafe');expect((await send('saved-guard',{since:Date.now(),until:Date.now()+60000},'other')).ok).toBe(false);
    expect((await send('saved-guard',{since:Date.now(),until:Date.now()+60000})).value).toBe(true);expect((await send('saved-begin')).value).toBe(true);
    expect((await send('saved-next',{ordinal:0})).value).toBe('picked');expect((await send('saved-next',{ordinal:0})).value).toBe('unsafe');
    expect((await send('saved-final',{matched:true})).value).toMatchObject({decision:'manual',shape:{labels:1,nativeButton:true,control:'unverified',preservation:'unverified'}});
    expect(clicks.map(fn=>fn.mock.calls.length)).toEqual([1,0,0]);await send('saved-clear');expect((await send('saved-valid')).value).toBe(false);
  }finally{vi.unstubAllGlobals();document.body.innerHTML='';}
});
