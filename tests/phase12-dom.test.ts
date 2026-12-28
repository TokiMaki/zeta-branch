// @vitest-environment jsdom
import {afterEach,expect,it,vi} from 'vitest';
import {webcrypto} from 'node:crypto';
import {describeInteraction,BranchSignalReader} from '../src/zeta/branchSignals';
afterEach(()=>{document.body.replaceChildren();});
function fixture(html:string){document.body.innerHTML=html;return document.body.firstElementChild!;}
function path(el:Element){const p:Element[]=[];for(let n:Element|null=el;n;n=n.parentElement)p.push(n);return p;}
// 시험용 DOM 가정이다. 실제 제타 메뉴의 태그/위치 구조를 입증하지 않는다.
it('일반 대화 본문에 같은 문구가 나타나도 명령 후보가 아니다',async()=>{
  const el=fixture('<div data-index="10" data-key="abcde-fghij"><p>여기서부터 새로하기</p></div>').firstElementChild!;
  expect(await describeInteraction(path(el),'chat')).toMatchObject({command:false,row:{index:10,special:true}});
});
it('합성 제어 요소에 정확한 표시 문구가 있으면 후보로만 전달하며 실제 태그와 역할은 제한 분류한다',async()=>{
  const el=fixture('<div data-index="10" data-key="abcde-fghij"><button><span>여기서부터 새로하기</span></button></div>').querySelector('span')!;
  const shape=await describeInteraction(path(el),'chat');
  expect(shape).toMatchObject({command:true,tag:'button',row:{index:10,special:true}});
  expect(JSON.stringify(shape)).not.toMatch(/abcde|여기서부터/);
});
it('메뉴가 행 밖 또는 상위 문서에 있으면 이전 행을 추정하지 않는다',async()=>{
  const el=fixture('<div role="menuitem" aria-label="여기서부터 새로하기"></div>');
  expect(await describeInteraction(path(el),'chat')).toMatchObject({command:true,row:null});
  expect(await describeInteraction(path(el),'top')).toMatchObject({command:true,row:null,scope:'top'});
});
it('숨긴 제어 요소, 비활성 명령, 부분 문구, 임의 span 및 긴 입력은 명령으로 보지 않는다',async()=>{
  for(const html of ['<button hidden>여기서부터 새로하기</button>','<button disabled>여기서부터 새로하기</button>',
    '<button>문장 여기서부터 새로하기</button>','<span>여기서부터 새로하기</span>','<button>'+ '가'.repeat(100)+'</button>']){
    const el=fixture(html);expect((await describeInteraction(path(el),'chat'))?.command??false).toBe(false);
  }
});
it('사용자 동작 리스가 없거나 합성 click(isTrusted=false)이면 전송하지 않는다',()=>{
  const el=fixture('<button>여기서부터 새로하기</button>') as HTMLButtonElement;let sent=0;
  const listener=new BranchSignalReader(document,'top',()=>sent++);
  el.click();listener.arm('token',8000);el.click();listener.disarm();el.click();expect(sent).toBe(0);
});


it('여러 말풍선이 있는 일반 행 우클릭은 정확한 행·활성 슬라이드·제한된 분류만 반환한다',async()=>{
  vi.stubGlobal('crypto',webcrypto);
  try{
    const el=fixture('<div><div data-index="5" data-key="abcde-fghij"></div><div data-index="6" data-key="message-example-1700000000000-Ab12"><div class="swiper-wrapper"><div class="swiper-slide-active"><p>A</p><p><span role="PRIVATE-ROLE">PRIVATE-TEXT</span></p></div></div></div></div>').querySelector('span')!;
    const shape=await describeInteraction(path(el),'chat','contextmenu');
    expect(shape).toMatchObject({kind:'contextmenu',tag:'span',role:'other',scope:'chat',command:false,row:{index:6,idHash:expect.stringMatching(/^[0-9a-f]{64}$/),activeSlide:true,special:false}});
    expect(JSON.stringify(shape)).not.toMatch(/PRIVATE|message-example|swiper|<span|clientX/);
  }finally{vi.unstubAllGlobals();}
});
it('행 외부·특수 행·미확인 행 우클릭은 구분하고 메뉴 요소 우클릭도 명령이 아니다',async()=>{
  for(const [key,special] of [['abcde-fghij',true],['unknown',false]] as const){
    const el=fixture('<div data-index="7" data-key="'+key+'"><button>여기서부터 새로하기</button></div>').querySelector('button')!;
    expect(await describeInteraction(path(el),'chat','contextmenu')).toMatchObject({command:false,row:{index:7,idHash:null,special}});
  }
  const el=fixture('<button aria-label="여기서부터 새로하기"></button>');
  expect(await describeInteraction(path(el),'chat','contextmenu')).toMatchObject({command:false,row:null});
  expect(await describeInteraction(path(el),'top','contextmenu')).toMatchObject({scope:'top',command:false,row:null});
});
it('실제 리스 입력 핸들러는 두 이벤트를 passive capture로 관찰하고 기본 메뉴와 전파를 건드리지 않는다',async()=>{
  const el=fixture('<button>여기서부터 새로하기</button>'), send=vi.fn();
  const add=vi.spyOn(document,'addEventListener');const remove=vi.spyOn(document,'removeEventListener');
  const reader=new BranchSignalReader(document,'top',send);
  try{
    reader.arm('t',8000);
    const registered=(kind:string)=>add.mock.calls.find(c=>c[0]===kind)!;
    for(const kind of ['contextmenu','click']){
      const [,fn,opt]=registered(kind);expect(opt).toMatchObject({capture:true,passive:true});
      const testEvent={type:kind,isTrusted:true,composedPath:()=>path(el),preventDefault:vi.fn(),stopPropagation:vi.fn(),stopImmediatePropagation:vi.fn()};
      (fn as EventListener)(testEvent as unknown as Event);await Promise.resolve();
      expect(testEvent.preventDefault).not.toHaveBeenCalled();expect(testEvent.stopPropagation).not.toHaveBeenCalled();expect(testEvent.stopImmediatePropagation).not.toHaveBeenCalled();
      expect(send.mock.calls.at(-1)?.[0]).toMatchObject({kind,command:kind==='click'});
    }
    const other=vi.fn();document.addEventListener('contextmenu',other);
    const event=new MouseEvent('contextmenu',{bubbles:true,cancelable:true});expect(el.dispatchEvent(event)).toBe(true);expect(event.defaultPrevented).toBe(false);expect(other).toHaveBeenCalledOnce();
    document.removeEventListener('contextmenu',other);await Promise.resolve();expect(send).toHaveBeenCalledTimes(2);
    const [kind,fn]=registered('contextmenu');
    (fn as EventListener)({type:kind,isTrusted:true,composedPath:()=>path(el)} as unknown as Event);reader.disarm();await Promise.resolve();
    expect(send).toHaveBeenCalledTimes(2);expect(remove).toHaveBeenCalledWith('contextmenu',fn,true);
  }finally{reader.disarm();vi.restoreAllMocks();}
});


it('같은 목록의 실제 채팅 형제와 활성 답변 구조가 있는 누락 키 행만 진단한다',async()=>{
  const host=fixture('<div><div data-index="5" data-key="abcde-fghij"></div><div data-index="6"><div class="swiper-wrapper"><div class="swiper-slide-active"><p>A</p><p>B</p></div></div></div></div>');
  for(const bubble of host.querySelectorAll('p')){
    expect(await describeInteraction(path(bubble),'chat','contextmenu')).toMatchObject({row:{index:6,idHash:null,special:false,activeSlide:true},command:false});
  }
  host.firstElementChild!.remove();
  expect((await describeInteraction(path(host.querySelector('p')!),'chat','contextmenu'))?.row).toBeNull();
});


it('행 지문 계산이 느린 짧은 대화 fallback도 실제 우클릭 뒤 메뉴 입력 순서를 보존한다',async()=>{
  const host=fixture('<div><div data-index="0" data-key="message-example-1700000000000-Ab12"><span>A</span></div><button>여기서부터 새로하기</button></div>');
  let finish!:(digest:ArrayBuffer)=>void;
  vi.stubGlobal('crypto',{subtle:{digest:()=>new Promise<ArrayBuffer>(resolve=>{finish=resolve;})}});
  const sent=vi.fn(),pair=vi.fn(),add=vi.spyOn(document,'addEventListener'),reader=new BranchSignalReader(document,'chat',sent,{read:()=>null,pair});
  try{
    reader.arm('live',8000);
    const input=(kind:string,el:Element)=>(add.mock.calls.find(c=>c[0]===kind)![1] as EventListener)({type:kind,isTrusted:true,composedPath:()=>path(el)} as unknown as Event);
    input('contextmenu',host.querySelector('span')!);input('click',host.querySelector('button')!);
    await Promise.resolve();await Promise.resolve();expect(sent).not.toHaveBeenCalled();
    finish(new Uint8Array(32).buffer);
    await vi.waitFor(()=>expect(sent).toHaveBeenCalledTimes(2));
    expect(sent.mock.calls.map(([s])=>[s.kind,s.seq])).toEqual([['contextmenu',1],['click',2]]);
    expect(pair).not.toHaveBeenCalled(); // fallback이 감지하지 않은 신뢰 입력 쌍을 합성하지 않는다.
  }finally{reader.disarm();vi.restoreAllMocks();vi.unstubAllGlobals();}
});
