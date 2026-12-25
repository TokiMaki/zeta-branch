// @vitest-environment jsdom
import {expect,it,vi} from 'vitest';
import {webcrypto} from 'node:crypto';
import type {FrameCapture} from '../src/domain/message/model';

it('합성 iframe의 실제 콘텐츠 처리기가 현재 세션·문맥·행·리스 유효성을 다시 읽고 boolean만 반환한다',async()=>{
  const frame=document.createElement('iframe');document.body.append(frame);
  const doc=frame.contentDocument!, location=new URL('https://frame.pingpong.ai/synthetic#fixture');
  doc.body.innerHTML='<div data-index="6" data-key="message-example-1700000000000-Ab12"><span>synthetic</span></div>';
  const id='test-extension',protocol='zeta-branch-runtime-1';
  type Reply={ok:boolean;value?:unknown};
  type Handler=(m:Record<string,unknown>,sender:{id:string},cb:(r:Reply)=>void)=>boolean;
  let handler:Handler|undefined;
  vi.stubGlobal('window',doc.defaultView);vi.stubGlobal('document',doc);vi.stubGlobal('location',location);
  vi.stubGlobal('crypto',webcrypto);vi.stubGlobal('chrome',{runtime:{id,onMessage:{addListener:(f:Handler)=>{handler=f;}}}});
  const send=(kind:string,args:Record<string,unknown>={})=>new Promise<Reply>(r=>{if(!handler?.({protocol,kind,...args},{id},r))r({ok:false});});
  try{
    await import('../src/entrypoints/content/index');
    const reply=await send('capture',{observe:true,force:true});
    const {session,capture}=reply.value as {session:string;capture:FrameCapture};
    const row=capture.rows[0];expect(row.normalized).toBe(true);expect(capture.screen).toBe('chat');
    const args={token:'test-lease',session,contextHash:capture.contextHash,basis:{index:6,idHash:row.idHash,textHash:row.textHash}};
    expect((await send('branch-verify-row',args)).value).toBe(false);
    expect((await send('branch-arm',{token:args.token,scope:'chat'})).value).toBe(true);
    expect((await send('branch-verify-row',args)).value).toBe(true);
    for(const bad of [{...args,session:'old'},{...args,contextHash:'different'},{...args,token:'old'}]){
      expect((await send('branch-verify-row',bad)).value).toBe(false);
    }
    doc.querySelector('[data-index]')!.setAttribute('data-key','unknown');
    expect((await send('branch-verify-row',args)).value).toBe(false);
    await send('branch-disarm',{token:args.token});expect((await send('branch-verify-row',args)).value).toBe(false);
  }finally{if(handler)await send('stop');vi.unstubAllGlobals();frame.remove();}
});
