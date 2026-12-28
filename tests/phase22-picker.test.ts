// @vitest-environment jsdom
import {ContinueOnce,inspectContinue} from '../src/zeta/continueGate';
import {afterEach,expect,it,vi} from 'vitest';
import {SavedPicker} from '../src/zeta/savedPicker';
afterEach(()=>{vi.useRealTimers();document.body.innerHTML='';});
function fixture(n=2){
  vi.useFakeTimers();let now=100,hit:Element|null=null;
  document.body.innerHTML='<div role="dialog"><div data-testid="saved-room-list-scroll">'+Array.from({length:n},()=>'<div><button><span>같은 제목</span><span><span>표지</span> 같은 미리보기</span></button><button aria-expanded="false">메뉴</button></div>').join('')+'</div><button>대화 이어하기</button></div>';
  const all=[...document.querySelectorAll('button')],bodies=all.filter(b=>b.children.length===2),calls=all.map(b=>vi.spyOn(b,'click'));
  Object.defineProperty(document,'elementFromPoint',{configurable:true,value:()=>hit});
  bodies.forEach(b=>vi.spyOn(b,'getBoundingClientRect').mockReturnValue({left:5,top:5,right:50,bottom:40} as DOMRect));
  const picker=new SavedPicker(document,()=>now);
  return {picker,bodies,all,calls,hit:(e:Element|null)=>{hit=e;},time:(t:number)=>{now=t;}};
}
it('같은 표시의 두 저장 항목에서 본문만 한 번씩 선택하며 메뉴와 최종 이어하기는 호출하지 않는다',()=>{
  const x=fixture();expect(x.picker.begin('r')).toBe(true);x.hit(x.bodies[0].firstElementChild);expect(x.picker.next('r',0)).toBe('picked');
  expect(x.picker.next('r',0)).toBe('unsafe');x.hit(x.bodies[1]);expect(x.picker.next('r',1)).toBe('unsafe');
  x.time(2000);expect(x.picker.next('r',1)).toBe('picked');expect(x.calls.map(k=>k.mock.calls.length)).toEqual([1,0,1,0,0]);
});
it.each(['dialog','menu','duplicated','nested','overlap','changed','disabled','purchase','different-run','cancel','expiry','reorder'])('%s 상태에서는 안전 버튼 외엔 아무 것도 실행하지 않는다',kind=>{
  const x=fixture(),b=x.bodies[0];x.hit(b);expect(x.picker.begin('r')).toBe(true);
  if(kind==='dialog'||kind==='purchase')document.body.insertAdjacentHTML('beforeend','<aside role="alertdialog">확인</aside>');
  if(kind==='menu')x.all[1].setAttribute('aria-expanded','true');
  if(kind==='duplicated')b.parentElement!.appendChild(document.createElement('button'));
  if(kind==='nested')b.querySelector('span')!.appendChild(document.createElement('a'));
  if(kind==='changed')b.querySelector('span')!.textContent='새 항목';
  if(kind==='disabled')b.disabled=true;if(kind==='overlap')x.hit(x.all.at(-1)!);
  if(kind==='reorder')b.parentElement!.parentElement!.append(b.parentElement!);
  if(kind==='cancel')x.picker.cancel();if(kind==='expiry')x.time(65000);
  expect(x.picker.next(kind==='different-run'?'other':'r',0)).toBe('unsafe');expect(x.calls.every(k=>!k.mock.calls.length)).toBe(true);
});
it('한 번에 6개 이하이며 목록을 스크롤하거나 목록 밖 버튼을 열지 않는다',()=>{
  const x=fixture(7);expect(x.picker.begin('r')).toBe(true);
  for(let i=0;i<6;i++){x.time(2000+i*2000);x.hit(x.bodies[i]);expect(x.picker.next('r',i)).toBe('picked');}
  x.time(19000);x.hit(x.bodies[6]);expect(x.picker.next('r',6)).toBe('unsafe');
});

it('최종 버튼의 동명·역할·대화상자 여부만 진단하며 클릭하지 않고 사용자 기록은 내보내지 않는다',()=>{
  const x=fixture();let safe=inspectContinue(document);
  expect(safe).toMatchObject({labels:1,nativeButton:true,insideList:false,insideDialog:true,preservation:'unverified',control:'unverified'});
  document.body.insertAdjacentHTML('beforeend','<div role="alertdialog"><button>대화 이어하기</button></div>');
  safe=inspectContinue(document);expect(safe).toMatchObject({labels:2,unexpectedNotice:true});
  expect(JSON.stringify(safe)).not.toMatch(/제목|미리보기|메뉴|대화 이어하기/);expect(x.calls.every(c=>!c.mock.calls.length)).toBe(true);
});
it.each(['no-adapter','no-preservation','unverified-control','unclear-surface','expired','weak','ok'])('최종 조건 %s: 검증된 능력만 단 한 번 소비한다',mode=>{
  const g=new ContinueOnce(),invoke=vi.fn(),proof={preserved:()=>mode!=='no-preservation',identified:()=>mode!=='unverified-control',clearSurface:()=>mode!=='unclear-surface',invoke};
  const attempt=()=>g.try(mode==='no-adapter'?null:proof,()=>mode!=='weak',()=>mode!=='expired');
  expect(attempt()).toBe(mode==='ok'?'started':'manual');expect(attempt()).toBe('manual');expect(invoke).toHaveBeenCalledTimes(mode==='ok'?1:0);
});

it('확장 탐색은 제목이 같은 25개 본문을 각 한 번만 방문한다',()=>{
  const x=fixture(25);expect(x.picker.begin('r',true)).toBe(true);
  for(let i=0;i<24;i++){x.time(2000+i*2000);x.hit(x.bodies[i]);expect(x.picker.next('r',i)).toBe('picked');}
  x.time(52000);x.hit(x.bodies[24]);expect(x.picker.next('r',24)).toBe('picked');expect(x.calls.reduce((n,f)=>n+f.mock.calls.length,0)).toBe(25);
});
it('확인된 스크롤 컨테이너만 먼저 움직이고 다음 틱에 재검증할 때만 한 번 누른다',()=>{
  const x=fixture(1),el=x.bodies[0],list=el.parentElement!.parentElement!;list.style.overflowY='auto';
  Object.defineProperties(list,{clientHeight:{value:100},scrollHeight:{value:400}});
  vi.spyOn(list,'getBoundingClientRect').mockReturnValue({top:0,bottom:100,left:0,right:100,height:100} as DOMRect);
  vi.spyOn(el,'getBoundingClientRect').mockImplementation(()=>({left:3,right:65,top:142-list.scrollTop,bottom:150-list.scrollTop}) as DOMRect);
  expect(x.picker.begin('r',true)).toBe(true);x.hit(el);expect(x.picker.next('r',0)).toBe('scrolling');expect(list.scrollTop).toBeGreaterThan(50);expect(list.scrollTop).toBeLessThan(145);
  expect(x.calls[0]).not.toHaveBeenCalled();expect(x.picker.next('r',0)).toBe('waiting-gap');x.time(2500);expect(x.picker.next('r',0)).toBe('picked');expect(x.calls[0]).toHaveBeenCalledTimes(1);
});
it('원본 보존이 아직 안 됐어도 독립 검증된 제타 자체 저장 보호가 있으면 단발 게이트만 허용한다',()=>{
  const gate=new ContinueOnce(),invoke=vi.fn(),proof={preserved:()=>false,nativeSaveProtection:()=>true,identified:()=>true,clearSurface:()=>true,invoke};
  expect(gate.try(proof,()=>true,()=>true)).toBe('started');expect(gate.try(proof,()=>true,()=>true)).toBe('manual');expect(invoke).toHaveBeenCalledTimes(1);
});

it('128개 초과 직계 자식에서도 마지막 유효 제목을 처음에 찾고 보조 행은 세지 않는다',async()=>{
  const x=fixture(140),last=x.bodies[139],host=last.parentElement!.parentElement!;
  host.append(document.createElement('div'));last.children[0].textContent='고유 끝';
  expect(x.picker.begin('long',true,'고유 끝')).toBe(true);x.hit(last);
  expect(await x.picker.nextReady('long',0)).toBe('picked');
  expect(x.picker.summary('long')).toMatchObject({source:139,picked:1,matches:1});
  expect(x.picker.diagnostics('long')).toMatchObject({loaded:140,visited:1});
});
it('실제 위치 진행이 이어지면 한 후보당 4회 및 총 24회 이후에도 작업을 이어간다',async()=>{
  const x=fixture(1),body=x.bodies[0],host=body.parentElement!.parentElement!;host.style.overflowY='auto';let top=0;
  Object.defineProperties(host,{clientHeight:{value:100},scrollHeight:{value:1200},scrollTop:{get:()=>top,set:(to:number)=>{top+=Math.min(25,to-top);}}});
  vi.spyOn(host,'getBoundingClientRect').mockReturnValue({left:0,right:100,top:0,bottom:100,height:100} as DOMRect);
  vi.spyOn(body,'getBoundingClientRect').mockImplementation(()=>({left:3,right:65,top:800-top,bottom:850-top}) as DOMRect);
  expect(x.picker.begin('long',true)).toBe(true);x.hit(body);
  for(let i=0;i<40&&!x.calls[0].mock.calls.length;i++){x.time(2000+i*2100);expect(['scrolling','picked']).toContain(await x.picker.nextReady('long',0));}
  expect(x.calls[0]).toHaveBeenCalledTimes(1);expect(x.picker.diagnostics('long')!.scrolls).toBeGreaterThan(24);
});
