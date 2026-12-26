// @vitest-environment jsdom
import {afterEach,expect,it,vi} from 'vitest';
import {webcrypto} from 'node:crypto';
import {ChatMenuOpener} from '../src/zeta/chatMenuOpener';
import {PreviewReturn} from '../src/zeta/previewReturn';
import {ContinueOnce,verifiedFinal} from '../src/zeta/continueGate';
import {NavGate} from '../src/zeta/nativeNavigation';

afterEach(()=>{vi.restoreAllMocks();vi.unstubAllGlobals();document.body.replaceChildren();});
function header(name:string){document.body.innerHTML='<header><div><button><svg></svg></button></div></header>';
  const b=document.querySelector('button')!;b.setAttribute('aria-label',name);const rect={left:1,right:61,top:1,bottom:31} as DOMRect;
  let target:Element|null=b;vi.spyOn(b,'getBoundingClientRect').mockReturnValue(rect);
  Object.defineProperty(document,'elementFromPoint',{configurable:true,value:()=>target});return {b,rect,hit:(v:Element|null)=>{target=v;}};}
const event=(b:Element)=>({isTrusted:true,type:'click',target:b} as unknown as Event);
it.each(['ok','unlabelled','unknown','unrelated-title','generic','covered','duplicate','no-icon','two-siblings','form','popup','no-chat','alert'])('상단 직접 자동 열기 조건: %s',kind=>{
  const {b,hit}=header('대화 메뉴 열기'),op=new ChatMenuOpener(document),gate=new NavGate(),click=vi.spyOn(b,'click');
  if(kind==='unlabelled')b.removeAttribute('aria-label');if(kind==='unknown')b.setAttribute('aria-label','구매');if(kind==='generic')b.setAttribute('aria-label','메뉴');
  if(kind==='unrelated-title')b.title='구매';if(kind==='covered')hit(document.body);if(kind==='duplicate')document.body.append(b.cloneNode(true));
  if(kind==='no-icon')b.replaceChildren();if(kind==='two-siblings')b.after(document.createElement('button'));if(kind==='form')b.setAttribute('form','x');
  if(kind==='popup')b.setAttribute('aria-haspopup','true');if(kind==='alert')document.body.insertAdjacentHTML('beforeend','<div role="alert">알림</div>');
  const live=()=>kind!=='no-chat';expect(gate.attempt(op.driver(live),null,live)).toBe(kind==='ok'?'started':'manual');
  gate.attempt(op.driver(live),null,live);expect(click).toHaveBeenCalledTimes(kind==='ok'?1:0);
});
it.each(['confirmed','no-outcome','different-request','intervened','late','untrusted','stale-source'])('일반 메뉴명은 직접 입력과 우측 메뉴 검증 결합: %s',kind=>{
  const {b}=header('메뉴'),op=new ChatMenuOpener(document,()=>now);let now=1234;
  op.manual('r',now+9000,()=>kind!=='stale-source');op.capture(kind==='untrusted'?{...event(b),isTrusted:false} as Event:event(b));
  if(kind==='late')now+=6000;if(kind==='intervened')op.intervened();op.confirm(kind==='different-request'?'q':'r',kind!=='no-outcome');
  expect(!!op.driver(()=>true)).toBe(kind==='confirmed');});
it.each(['ok','outside-bar','not-labelled','iconless','ambiguous','form','covered','frame','alert','cancelled'])('실측 의미 복귀는 새 DOM 객체도 재검증: %s',kind=>{
  const {b,hit}=header('뒤로가기'),x=new PreviewReturn(document,kind==='frame'?'frame':'top'),click=vi.spyOn(b,'click');
  if(kind==='outside-bar')document.body.append(b);if(kind==='not-labelled'){b.removeAttribute('aria-label');b.append('뒤로가기');}
  if(kind==='iconless')b.replaceChildren();if(kind==='ambiguous')document.body.insertAdjacentHTML('beforeend','<a href="#" aria-label="뒤로가기"></a>');
  if(kind==='form')b.setAttribute('form','f');if(kind==='covered')hit(document.body);if(kind==='alert')document.body.insertAdjacentHTML('beforeend','<div role="alert">다른 알림</div>');
  x.arm('r',2);expect(x.auto('r',2,()=>kind!=='cancelled')).toBe(kind==='ok');if(kind==='ok')expect(x.auto('r',2,()=>true)).toBe(false);
  expect(click).toHaveBeenCalledTimes(kind==='ok'?1:0);
});
it.each(['unknown','protected','saved','notice','stale','duplicate','label-conflict','inside-list','disabled','wrong-doc','changed-proof'])('최종 제어 식별과 보호 증거를 별개로 재검증: %s',kind=>{
  const {b,hit}=header('대화 이어하기');b.textContent='대화 이어하기';if(kind==='duplicate')b.after(b.cloneNode(true));
  if(kind==='inside-list')b.parentElement!.dataset.testid='saved-room-list-scroll';if(kind==='disabled')b.disabled=true;
  if(kind==='label-conflict')b.title='삭제';if(kind==='notice')document.body.insertAdjacentHTML('beforeend','<div role="alertdialog"><button>저장</button></div>');
  const click=vi.spyOn(b,'click'),gate=new ContinueOnce(),live=()=>kind!=='wrong-doc';
  let ok=kind==='saved'||kind==='changed-proof';const c=verifiedFinal(document,true,live,kind==='unknown'?undefined:{preserved:()=>ok,nativeSaveProtection:()=>kind==='protected'||kind==='stale'});
  if(kind==='stale')hit(document.body);if(kind==='changed-proof')ok=false;
  expect(gate.try(c.proof,()=>true,live)).toBe(['saved','protected'].includes(kind)?'started':'manual');
  expect(gate.try(c.proof,()=>true,live)).toBe('manual');expect(click).toHaveBeenCalledTimes(['saved','protected'].includes(kind)?1:0);
  if(kind==='unknown')expect(c.shape).toMatchObject({control:'verified-structure',reason:'preservation-unverified',preservation:'unverified'});
});
it('배포 top content 메시지: 결속한 실제 가시 채팅 프레임과 단일 의미 버튼만 열고 취소 후 재사용하지 않는다',async()=>{
  vi.resetModules();vi.stubGlobal('crypto',webcrypto);vi.stubGlobal('location',new URL('https://zeta-ai.io/'));
  type Handler=(msg:unknown,s:{id:string},respond:(v:{value:unknown})=>void)=>boolean;let handler!:Handler;
  vi.stubGlobal('chrome',{runtime:{id:'ext',onMessage:{addListener:(h:Handler)=>{handler=h;}},sendMessage:vi.fn(async()=>null)}});
  const {b}=header('대화 메뉴'),frame=document.createElement('iframe');frame.src='https://frame.pingpong.ai/';document.body.append(frame);
  for(const x of [document.documentElement,document.body,frame]){x.style.opacity='1';x.style.visibility='visible';}
  vi.spyOn(frame,'getBoundingClientRect').mockReturnValue({left:100,right:380,top:100,bottom:500} as DOMRect);
  Object.defineProperty(document,'elementFromPoint',{configurable:true,value:(x:number)=>x>=100?frame:b});
  const click=vi.spyOn(b,'click');await import('../src/entrypoints/content/index');
  const run=crypto.randomUUID(),until=Date.now()+60000,send=(kind:string,extras={})=>new Promise<unknown>(res=>handler({kind,protocol:'zeta-branch-runtime-1',run,...extras},{id:'ext'},v=>res(v.value)));
  await send('saved-surface',{until});await send('saved-guard',{since:Date.now(),until});
  expect(await send('saved-open',{back:null,sourceChat:true,originChecked:true})).toBe('manual');
  await send('arm',{tokens:['handshake']});window.dispatchEvent(new MessageEvent('message',{origin:'https://frame.pingpong.ai',source:frame.contentWindow,data:{zetaFrameProbe:'handshake'}}));
  expect(await send('saved-open',{back:null,sourceChat:true,originChecked:true})).toBe('started');expect(await send('saved-open',{back:null,sourceChat:true,originChecked:true})).toBe('waiting');
  await send('saved-clear');expect(await send('saved-open',{back:null,sourceChat:true})).toBe('manual');expect(click).toHaveBeenCalledTimes(1);
});

it('배포 content 경로: 다른 두 미리보기에서 새 상단 버튼으로 복귀하고 재생성 목록의 세 번째 후보에서 보존 불명 전환을 차단한다',async()=>{
  vi.resetModules();vi.useFakeTimers();const start=Date.now();vi.setSystemTime(start);
  vi.stubGlobal('crypto',webcrypto);vi.stubGlobal('location',new URL('https://zeta-ai.io/'));
  type Handler=(m:unknown,s:{id:string},cb:(r:{value:unknown})=>void)=>boolean;let handler!:Handler;
  vi.stubGlobal('chrome',{runtime:{id:'ext',onMessage:{addListener:(fn:Handler)=>{handler=fn;}},sendMessage:vi.fn(async()=>null)}});
  const run=crypto.randomUUID(),until=start+120000;let pointer:HTMLElement|null=null,frame:HTMLIFrameElement|null=null,backs=0;
  const visits:number[]=[];const rect={left:5,right:55,top:5,bottom:25} as DOMRect;
  const draw=()=>{document.body.innerHTML='<main data-testid="saved-room-list-scroll"></main>';frame=null;const list=document.querySelector('main')!;
    return [0,1,2].map(i=>{const row=document.createElement('div');row.innerHTML='<button><span>가상 대화</span><span><span>·</span> 표본 '+i+'</span></button><button aria-expanded="false">기타</button>';list.append(row);
      const b=row.firstElementChild as HTMLButtonElement;vi.spyOn(b,'getBoundingClientRect').mockReturnValue(rect);b.onclick=()=>{visits.push(i);};return b;});};
  const preview=()=>{document.body.replaceChildren();frame=document.createElement('iframe');frame.style.opacity='1';frame.style.visibility='visible';document.body.append(frame);
    vi.spyOn(frame,'getBoundingClientRect').mockReturnValue({left:100,right:380,top:100,bottom:500} as DOMRect);
    const bar=document.createElement('header');bar.innerHTML='<div><button aria-label="뒤로가기"><svg></svg></button></div>';document.body.append(bar);
    const b=bar.querySelector('button')!;vi.spyOn(b,'getBoundingClientRect').mockReturnValue(rect);b.onclick=()=>{backs++;};pointer=b;};
  const send=(kind:string,extra={})=>new Promise<unknown>(res=>handler({kind,protocol:'zeta-branch-runtime-1',run,...extra},{id:'ext'},x=>res(x.value)));
  try{
    let rows=draw();document.documentElement.style.opacity=document.body.style.opacity='1';document.documentElement.style.visibility=document.body.style.visibility='visible';
    Object.defineProperty(document,'elementFromPoint',{configurable:true,value:(x:number)=>x>=100?frame:pointer});
    await import('../src/entrypoints/content/index');expect(await send('saved-guard',{since:start,until})).toBe(true);expect(await send('saved-begin',{expanded:true})).toBe(true);
    for(let i=0;i<3;i++){
      vi.setSystemTime(start+2300*i);pointer=rows[i];expect(await send('saved-next',{ordinal:i})).toBe('picked');preview();
      await send('arm',{tokens:['p']});window.dispatchEvent(new MessageEvent('message',{origin:'https://frame.pingpong.ai',source:(document.querySelector('iframe')!).contentWindow,data:{zetaFrameProbe:'p'}}));
      if(i<2){expect(await send('saved-back-arm',{attempt:i+1})).toBe(true);expect(await send('saved-back-auto',{attempt:i+1})).toBe(true);
        expect(await send('saved-back-auto',{attempt:i+1})).toBe(false);rows=draw();expect(await send('saved-rebind',{attempt:i+1})).toBe('rebuilt-list');expect(await send('saved-back-done',{attempt:i+1,ok:true})).toBe(true);}
    }
    const b=document.createElement('button');b.textContent='대화 이어하기';document.body.append(b);vi.spyOn(b,'getBoundingClientRect').mockReturnValue(rect);pointer=b;
    const final=vi.spyOn(b,'click');expect(await send('saved-final',{detached:true,matched:true,preserved:true})).toMatchObject({decision:'manual',shape:{control:'verified-structure',reason:'preservation-unverified'}});
    expect(final).not.toHaveBeenCalled();expect(visits).toEqual([0,1,2]);expect(backs).toBe(2);await send('saved-clear');
  }finally{vi.useRealTimers();}
});
