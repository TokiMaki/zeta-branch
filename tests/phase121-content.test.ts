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
  let handler:Handler|undefined;const runtimeSend=vi.fn<(m:Record<string,unknown>)=>Promise<unknown>>().mockResolvedValue({ok:true});
  vi.stubGlobal('window',doc.defaultView);vi.stubGlobal('document',doc);vi.stubGlobal('location',location);
  vi.stubGlobal('crypto',webcrypto);vi.stubGlobal('chrome',{runtime:{id,sendMessage:runtimeSend,onMessage:{addListener:(f:Handler)=>{handler=f;}}}});
  const send=(kind:string,args:Record<string,unknown>={})=>new Promise<Reply>(r=>{if(!handler?.({protocol,kind,...args},{id},r))r({ok:false});});
  try{
    await import('../src/entrypoints/content/index');
    const reply=await send('capture',{observe:true,force:true});
    const {session,capture}=reply.value as {session:string;capture:FrameCapture};
    const row=capture.rows[0];expect(row.normalized).toBe(true);expect(capture.screen).toBe('chat');
    const args={token:'test-lease',session,contextHash:capture.contextHash,basis:{index:6,idHash:row.idHash,textHash:row.textHash}};
    expect((await send('branch-verify-row',args)).value).toBe(false);
    const listeners=vi.spyOn(doc,'addEventListener');vi.spyOn(doc,'hasFocus').mockReturnValue(true);
    expect((await send('branch-arm',{token:args.token,scope:'chat'})).value).toBe(true);
    expect((await send('branch-verify-row',args)).value).toBe(true);
    for(const bad of [{...args,session:'old'},{...args,contextHash:'different'},{...args,token:'old'}]){
      expect((await send('branch-verify-row',bad)).value).toBe(false);
    }
    const el=doc.querySelector('[data-index]')!,menu=doc.createElement('li');menu.innerHTML='<button type="button"><svg viewBox="0 0 24 24"><path d="M1 1 L2 2"/></svg><span class="body2 text-gray-200">여기서부터 새로하기</span></button>';doc.body.append(menu);
    const input=(type:string,target:Element)=>{const listener=listeners.mock.calls.find(c=>c[0]===type)![1] as EventListener;
      listener({type,isTrusted:true,composedPath:()=>{const path:EventTarget[]=[];for(let x:Element|null=target;x;x=x.parentElement)path.push(x);return [...path,doc];}} as unknown as Event);};
    const pairs=()=>runtimeSend.mock.calls.map(c=>c[0]).filter(m=>m.protocol==='zeta-branch-pair-1');
    const button=menu.querySelector('button')!;
    input('contextmenu',el);input('click',button);expect(pairs()).toHaveLength(1);
    expect(pairs()[0]).toMatchObject({session,contextHash:capture.contextHash,textHash:row.textHash,right:{row:{index:6,idHash:row.idHash}},command:{command:true,row:null}});
    expect(JSON.stringify(pairs()[0])).not.toMatch(/synthetic|message-example|여기서부터/);
    for(const target of [button.querySelector('span')!,button.querySelector('svg')!,button.querySelector('path')!]){
      const before=pairs().length;
      await send('capture',{observe:true,force:true});
      input('contextmenu',el);
      // 메뉴가 행 안에 생기면서 관련 DOM 캐시는 무효화된다.
      el.append(menu);vi.mocked(doc.hasFocus).mockReturnValue(false);
      const held=await send('branch-menu-hold',{token:args.token});
      expect(held.value).toMatchObject({index:6});
      // 메뉴가 생긴 뒤 별도 수집으로 캐시가 변경되어도 클릭 전 동일 행 증거를 유지한다.
      for(let i=0;i<2;i++){await send('capture',{observe:true,force:true});expect((await send('branch-menu-hold',{token:args.token})).value).toMatchObject({index:6});}
      input('click',target);expect(pairs()).toHaveLength(before+1);
      doc.body.append(menu);vi.mocked(doc.hasFocus).mockReturnValue(true);
    }
    await send('capture',{observe:true,force:true});const beforeChange=pairs().length;
    input('contextmenu',el);el.firstElementChild!.textContent='changed';input('click',button);expect(pairs()).toHaveLength(beforeChange); // 미배달 DOM 변경도 제외한다.
    expect(runtimeSend.mock.calls.map(c=>c[0]).at(-1)).toMatchObject({protocol:'zeta-branch-input-1',reason:'출발 표본 무효화'});
    await send('capture',{observe:true,force:true});input('contextmenu',el);input('click',doc.body);
    expect(runtimeSend.mock.calls.map(c=>c[0]).at(-1)).toMatchObject({protocol:'zeta-branch-input-1',reason:'버튼 인식 실패 또는 다른 클릭'});
    expect((await send('branch-menu-hold',{token:args.token})).value).toBeNull();
    input('click',button);expect(runtimeSend.mock.calls.map(c=>c[0]).at(-1)).toMatchObject({reason:'우클릭 연결 실패'});
    doc.querySelector('[data-index]')!.setAttribute('data-key','unknown');
    expect((await send('branch-verify-row',args)).value).toBe(false);
    await send('branch-disarm',{token:args.token});expect((await send('branch-verify-row',args)).value).toBe(false);
  }finally{if(handler)await send('stop');vi.restoreAllMocks();vi.unstubAllGlobals();frame.remove();}
});
