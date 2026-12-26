// @vitest-environment jsdom
import {expect,it,vi} from 'vitest';
import {webcrypto} from 'node:crypto';
import {evidence} from '../src/product/identity';
import {atRow} from '../src/product/scenes';
import type {FrameCapture} from '../src/domain/message/model';
it('실제 콘텐츠 진입점은 검증된 대상에만 단발 스크롤하며 관찰과 조회 자체는 움직이지 않는다',async()=>{
  const f=document.createElement('iframe');document.body.append(f);const doc=f.contentDocument!;
  doc.body.innerHTML=Array.from({length:5},(_,i)=>'<div data-index="'+i+'" data-key="message-example-170000000000'+i+'-Ab12">내용 '+i+'</div>').join('');
  const el=doc.querySelector('[data-index="4"]') as HTMLElement;el.scrollIntoView=vi.fn();
  type Res={ok:boolean;value?:unknown};type Handler=(m:Record<string,unknown>,s:{id:string},cb:(r:Res)=>void)=>boolean;
  let handler:Handler|undefined;const ext='fixture';
  vi.stubGlobal('window',doc.defaultView);vi.stubGlobal('document',doc);vi.stubGlobal('location',new URL('https://frame.pingpong.ai/test#f'));
  vi.stubGlobal('crypto',webcrypto);vi.stubGlobal('chrome',{runtime:{id:ext,onMessage:{addListener:(fn:Handler)=>{handler=fn;}}}});
  const send=(kind:string,args:Record<string,unknown>={},id=ext)=>new Promise<Res>(r=>{if(!handler?.({protocol:'zeta-branch-runtime-1',kind,...args},{id},r))r({ok:false});});
  try{await import('../src/entrypoints/content/index');const v=(await send('capture',{force:true})).value as {capture:FrameCapture};
    const args={marks:evidence(v.capture),proof:atRow(v.capture,4)};expect(el.scrollIntoView).not.toHaveBeenCalled();
    expect(await send('scene-jump',args,'other')).toEqual({ok:false});expect((await send('scene-jump',args)).value).toBe('moved');
    el.textContent='다른 답변';expect((await send('scene-jump',args)).value).toBe('changed');expect(el.scrollIntoView).toHaveBeenCalledTimes(1);
  }finally{await send('stop');vi.unstubAllGlobals();f.remove();}
});