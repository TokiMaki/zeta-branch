// @vitest-environment jsdom
import {beforeEach,afterEach,expect,it,vi} from 'vitest';
import {webcrypto} from 'node:crypto';
import {SavedPicker} from '../src/zeta/savedPicker';
import {PreviewReturn} from '../src/zeta/previewReturn';
beforeEach(()=>{vi.stubGlobal('crypto',webcrypto);document.body.innerHTML='<main></main>';});
afterEach(()=>{vi.useRealTimers();vi.unstubAllGlobals();document.body.replaceChildren();});
function setup(detail=['표본 A','표본 B','표본 C']){
  let t=1000,hit:Element|null=null;
  Object.defineProperty(document,'elementFromPoint',{configurable:true,value:()=>hit});
  const rect={left:1,right:100,top:1,bottom:20} as DOMRect;
  const draw=(values=detail)=>{const l=document.createElement('div');l.id='saved-list';l.dataset.testid='saved-room-list-scroll';
    for(const v of values){const row=document.createElement('div');row.innerHTML='<button><span>같은 제목</span><span><span>·</span> </span></button><button aria-expanded="false">기타</button>';
      row.firstElementChild!.lastElementChild!.append(document.createTextNode(v));l.append(row);}
    document.querySelector('main')!.replaceChildren(l);const bs=[...l.querySelectorAll('div>button:first-child')];for(const b of bs)vi.spyOn(b,'getBoundingClientRect').mockReturnValue(rect);return {l,bs};};
  const picker=new SavedPicker(document,()=>t),back=new PreviewReturn(document,'top'),start=draw();
  const button=document.createElement('button');button.setAttribute('aria-label','뒤로가기');document.body.append(button);vi.spyOn(button,'getBoundingClientRect').mockReturnValue(rect);
  return {picker,back,start,button,draw,hit:(b:Element)=>{hit=b;},time:(n:number)=>{t=n;},rect};
}
it('마운트가 교체된 목록으로 두 번 복귀해 같은 제목의 서로 다른 세 후보만 한 번씩 방문한다',async()=>{
  const x=setup();let current=x.start;expect(x.picker.begin('run',true)).toBe(true);
  const visits:string[]=[];for(let i=0;i<3;i++){x.time(1000+i*2000);current.bs.forEach((b,j)=>b.addEventListener('click',()=>visits.push(String(j)),{once:true}));
    x.hit(current.bs[i]);expect(x.picker.next('run',i)).toBe('picked');
    if(i!==2){current.l.remove();await Promise.resolve();expect(x.picker.owned('run')).toBe(true);
      current=x.draw();expect(await x.picker.returned('run')).toBe('rebuilt-list');}}
  expect(visits).toEqual(['0','1','2']);x.picker.cancel();
});
it.each(['reorder','duplicate','different','expire','wrong-token','cancel','alert'])('재생성 후 %s이면 다시 첫 항목부터 시작하지 않는다',async kind=>{
  const values=kind==='duplicate'?['a','a','c']:['a','b','c'],x=setup(values);expect(x.picker.begin('run',true)).toBe(true);
  x.hit(x.start.bs[0]);expect(x.picker.next('run',0)).toBe('picked');x.draw(kind==='reorder'?['c','a','b']:kind==='different'?['a','new','c']:values);
  if(kind==='cancel')x.picker.cancel();if(kind==='expire')x.time(123000);if(kind==='alert')document.body.insertAdjacentHTML('beforeend','<aside role="alert">중단</aside>');
  expect(await x.picker.returned(kind==='wrong-token'?'other':'run')).toBe(({reorder:'reordered-rows',duplicate:'ambiguous-rows',different:'changed-rows',expire:'return-expired','wrong-token':'return-expired',cancel:'return-expired',alert:'unsafe-list'})[kind]);
  expect(x.picker.next('run',0)).toBe('unsafe');x.picker.cancel();
});
it('상관없는 때 발생한 행 변경은 계속 차단한다',async()=>{const x=setup();x.picker.begin('run',true);x.start.bs[0].firstElementChild!.textContent='다른 항목';x.hit(x.start.bs[0]);expect(x.picker.next('run',0)).toBe('unsafe');expect(await x.picker.returned('run')).toBe('return-expired');x.picker.cancel();});
it('검증된 연결이나 같은 요청에서의 실제 수동 복귀가 없는 의미 버튼은 자동 호출하지 않는다',()=>{
  const x=setup(),click=vi.spyOn(x.button,'click');x.back.arm('run',1);x.hit(x.button);expect(x.back.auto('run',1,()=>true)).toBe(false);
  x.button.setAttribute('aria-controls','saved-list');expect(x.back.auto('run',1,()=>true,el=>el===x.start.l)).toBe(true);expect(x.back.auto('run',1,()=>true,()=>true)).toBe(false);
  expect(click).toHaveBeenCalledTimes(1);expect(x.back.historyReturn('run',1,'popstate')).toBe(true);expect(x.back.historyReturn('run',1,'popstate')).toBe(false);
});
it.each(['confirmed','failed','new-run','different-button','ambiguous','covered','danger','icon','cancel'])('직접 복귀 후 자동 재사용 조건: %s',mode=>{
  const x=setup();if(mode==='icon'){x.button.removeAttribute('aria-label');x.button.innerHTML='<svg></svg>';}
  x.back.arm('run',1);x.hit(x.button);
  const listen=(e:Event)=>{expect(x.back.observe(e,'run')).toBe(true);};x.button.addEventListener('click',listen,{once:true});x.button.click();
  expect(x.back.capture()).toMatchObject({native:true,semantic:mode!=='icon',scope:'top'});x.back.finished('run',1,mode!=='failed');
  if(mode==='different-button')x.button.replaceWith(x.button.cloneNode(true));if(mode==='ambiguous')document.body.append(x.button.cloneNode(true));
  if(mode==='covered')x.hit(x.start.l);if(mode==='danger')x.button.setAttribute('aria-label','저장');const run=mode==='new-run'?'new':'run';
  x.back.arm(run,2);expect(x.back.auto(run,2,()=>mode!=='cancel')).toBe(mode==='confirmed');expect(x.back.auto(run,2,()=>true)).toBe(mode==='cancel');
});

it('실제 top 콘텐츠 메시지에서 선택→목록 분리→미검증 자동 복귀 거부→목록 재생성→다음 후보를 이어 간다',async()=>{
  vi.resetModules();const x=setup(),token=crypto.randomUUID();type Reply={ok:boolean;value?:unknown};
  type Handler=(m:unknown,s:{id:string},reply:(r:Reply)=>void)=>boolean;let handle:Handler|undefined;
  vi.stubGlobal('location',new URL('https://zeta-ai.io/'));vi.stubGlobal('chrome',{runtime:{id:'ext',onMessage:{addListener:(fn:Handler)=>{handle=fn;}},sendMessage:vi.fn(async()=>null)}});
  const now=Date.now();vi.useFakeTimers();vi.setSystemTime(now);await import('../src/entrypoints/content/index');
  const send=async(kind:string,options={})=>(await new Promise<Reply>(res=>{if(!handle?.({kind,...options,protocol:'zeta-branch-runtime-1',run:token},{id:'ext'},res))res({ok:false});})).value;
  expect(await send('saved-guard',{since:now,until:now+60000})).toBe(true);
  expect(await send('saved-begin',{expanded:true})).toBe(true);x.hit(x.start.bs[0]);expect(await send('saved-next',{ordinal:0})).toBe('picked');
  x.start.l.remove();expect(await send('saved-owned')).toBe(true);expect(await send('saved-valid')).toBe(false);expect(await send('saved-back-arm',{attempt:1})).toBe(true);
  x.hit(x.button);expect(await send('saved-back-auto',{attempt:1})).toBe(false);
  const next=x.draw();expect(await send('saved-rebind',{attempt:1})).toBe('rebuilt-list');expect(await send('saved-back-done',{attempt:1,ok:true})).toBe(true);
  vi.setSystemTime(now+2200);x.hit(next.bs[1]);const yes=vi.spyOn(next.bs[1] as HTMLButtonElement,'click');expect(await send('saved-next',{ordinal:1})).toBe('picked');expect(yes).toHaveBeenCalledTimes(1);
  await send('saved-clear');expect(await send('saved-owned')).toBe(false);
});
it('이름 미확인 아이콘 직접 입력은 기록해도 다음 자동 복귀 권한은 얻지 않는다',()=>{
  const x=setup();x.button.setAttribute('aria-label','시험용 이전 화면 아이콘');x.button.innerHTML='<svg></svg>';x.hit(x.button);x.back.arm('r',1);
  x.button.addEventListener('click',e=>expect(x.back.observe(e,'r')).toBe(true),{once:true});x.button.click();
  expect(x.back.capture()).toMatchObject({icon:true,semantic:false,labelled:true});expect(JSON.stringify(x.back.capture())).not.toContain('시험용');
  x.back.finished('r',1,true);x.back.arm('r',2);expect(x.back.auto('r',2,()=>true)).toBe(false);
});
