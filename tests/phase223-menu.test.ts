// @vitest-environment jsdom
import {afterEach,expect,it,vi} from 'vitest';
import {verifiedNavigation,SurfaceProbe,NavGate} from '../src/zeta/nativeNavigation';

const core=['새로하기','이어하기','대화 프로필','책갈피 목록','대화 삭제'];
const extra=['충전','비공개로 전환','신고 및 오류제보','대화 캡처','선택지','대화방 나가기'];
function fixture(){
  const bar=document.createElement('header'),wrap=document.createElement('div'),opener=document.createElement('button');
  opener.setAttribute('aria-label','비공개 트리거 이름');opener.innerHTML='<svg></svg>';wrap.append(opener);bar.append(wrap);document.body.append(bar);
  const p=new SurfaceProbe(document,()=>10);p.watch('r',100);
  p.capture({target:opener,type:'click',isTrusted:true} as unknown as Event);
  const box=document.createElement('div');box.setAttribute('role','dialog');document.body.append(box);
  const groups=Array.from({length:5},()=>box.appendChild(document.createElement('div')));
  // 한 그룹이 여러 control을 가진다. 실제 다섯 항목의 공통 컨테이너 직계 가지 수는 5보다 적을 수 있다.
  const bs=[...core,...extra].map((name,i)=>{
    const b=document.createElement('button'),span=document.createElement('span');span.textContent=name;b.append(span);
    if(i===0||i===2){const detail=document.createElement('span');detail.textContent=i===0?'자동 저장 안내':'개인 프로필 예시';b.append(detail);}
    groups[[0,0,1,2,3,3,1,2,3,4,4][i]].append(b);return b;
  });
  vi.spyOn(bs[1],'getBoundingClientRect').mockReturnValue({left:0,top:0,right:40,bottom:40} as DOMRect);
  Object.defineProperty(document,'elementFromPoint',{configurable:true,value:()=>bs[1].firstChild});
  return {p,bs,opener,box,groups};
}
afterEach(()=>{document.body.replaceChildren();vi.restoreAllMocks();});
it('2.2.2 Chrome 실측: 쪼개진 그룹과 부가 문구를 구별하고 오직 이어하기 목록을 단발 선택한다',()=>{
  const {p,bs}=fixture(),d=verifiedNavigation(document),s=p.read(d),gate=new NavGate(),clicks=bs.map(b=>vi.spyOn(b,'click'));
  expect(s).toMatchObject({notice:'clear',rightMenu:true,dialogs:1,menus:0,list:false,structure:{surface:'dialog',total:8,
    wholeCategories:[0,1,0,1,1],categories:[1,1,1,1,1],leafNames:[1,1,1,1,1],distinctParents:5,reason:'verified-leaf-menu'},
    clicks:[{before:{surface:'none'},native:true,hasLabel:true,landmark:true,icon:true,siblings:1,popup:false,hasControlRef:false}]});
  expect(gate.attempt(d,null,()=>true)).toBe('started');expect(gate.attempt(d,null,()=>true)).toBe('waiting');
  expect(clicks.map(c=>c.mock.calls.length)).toEqual(bs.map((_,i)=>i===1?1:0));
  for(const raw of ['개인 프로필 예시','비공개 트리거 이름','자동 저장 안내'])expect(JSON.stringify(s)).not.toContain(raw);
});
it('낯선 추가 메뉴명은 대상이 아니며 관찰된 메뉴 가족이 충분하면 목록 진입만 가능하다',()=>{
  const {box}=fixture();box.insertAdjacentHTML('beforeend','<div><button><span>기타 메뉴</span></button></div>');expect(verifiedNavigation(document)).not.toBeNull();
});
it.each(['save','overwrite','separate-alert','form','mimic','duplicate','mislabel','swapped-role','nested','mixed-action','duplicate-span','extra-alias'])('실측 주변에 거부 조건이 추가되면 클릭하지 않고 원문 없는 사유를 남긴다: %s',mode=>{
  const {p,box,bs}=fixture();
  if(mode==='save'||mode==='overwrite')box.insertAdjacentHTML('beforeend','<button><span>'+(mode==='save'?'저장':'덮어쓰기')+'</span></button>');
  if(mode==='separate-alert')box.insertAdjacentHTML('beforeend','<div role="alert">개인 알림</div>');
  if(mode==='form')box.insertAdjacentHTML('beforeend','<form><input></form>');
  if(mode==='mimic'){box.replaceChildren(...core.map(n=>{const s=document.createElement('span');s.textContent=n;return s;}),document.createTextNode('정말 저장하시겠습니까?'));}
  if(mode==='duplicate')box.append(bs[1].cloneNode(true));
  if(mode==='mislabel')bs[1].setAttribute('aria-label','삭제');
  if(mode==='swapped-role')bs[1].setAttribute('role','switch');
  if(mode==='nested')bs[1].insertAdjacentHTML('beforeend','<a href="#">이어하기</a>');
  if(mode==='mixed-action')bs[1].insertAdjacentHTML('beforeend','<span>결제</span>');
  if(mode==='duplicate-span')bs[1].append(bs[1].firstChild!.cloneNode(true));
  if(mode==='extra-alias')bs[6].setAttribute('aria-label','이어하기');
  const d=verifiedNavigation(document),s=p.read(d);
  expect(d).toBeNull();expect(s.notice).toBe('unclassified');expect(s.structure).toHaveProperty('reason');
  expect(s.manualMenuHint).toBe(false);
});
it('검증된 메뉴 가족이나 대상이 가려지면 직접 선택 대기이며 클릭하지 않는다',()=>{
  const {p,bs}=fixture(),d=verifiedNavigation(document),spy=vi.spyOn(bs[1],'click');
  Object.defineProperty(document,'elementFromPoint',{configurable:true,value:()=>bs[7]});
  expect(new NavGate().attempt(d,null,()=>true)).toBe('manual');expect(p.read(d).structure).toHaveProperty('reason','target-obscured');expect(spy).not.toHaveBeenCalled();
});
it('판정과 실행 사이에 확인창이 등장하면 이전 driver로는 실행하지 않는다',()=>{
  const {bs,box}=fixture(),d=verifiedNavigation(document),spy=vi.spyOn(bs[1],'click');expect(d).not.toBeNull();
  box.insertAdjacentHTML('afterend','<div role="alertdialog">확인</div>');expect(new NavGate().attempt(d,null,()=>true)).toBe('manual');expect(spy).not.toHaveBeenCalled();
});
it('레이블 값이나 연결 근거 없는 헤더 아이콘은 opener로 자동 선택하지 않는다',()=>{
  const {box,opener}=fixture();box.remove();const spy=vi.spyOn(opener,'click');expect(new NavGate().attempt(verifiedNavigation(document),null,()=>true)).toBe('manual');expect(spy).not.toHaveBeenCalled();
});

it('부가 메뉴 표식이 하나뿐이면 클릭하지 않고 확인된 직접 입력 뒤에만 같은 요청의 수동 이어하기를 안내한다',()=>{
  const {bs,p}=fixture();bs.slice(6).forEach(e=>e.remove());const d=verifiedNavigation(document);
  expect(d).toBeNull();expect(p.read(d)).toMatchObject({notice:'unclassified',manualMenuHint:true,structure:{reason:'menu-family-unconfirmed'}});
  expect(new SurfaceProbe(document).read(d).manualMenuHint).toBe(false);
});
it('실제 상위 content 메시지 진입점에서 살아있는 요청만 이어하기를 한 번 선택한다',async()=>{
  const {bs}=fixture(),clicked=bs.map(b=>vi.spyOn(b,'click')),id='ext',run='phase223-run';
  type Reply={ok:boolean;value?:unknown};let handler:((m:unknown,s:{id:string},respond:(r:Reply)=>void)=>boolean)|undefined;
  vi.stubGlobal('location',new URL('https://zeta-ai.io/'));vi.stubGlobal('chrome',{runtime:{id,onMessage:{addListener:(fn:typeof handler)=>{handler=fn;}},sendMessage:vi.fn(async()=>null)}});
  const send=(kind:string,extra={})=>new Promise<Reply>(res=>{if(!handler?.({protocol:'zeta-branch-runtime-1',kind,run,...extra},{id},res))res({ok:false});});
  try{await import('../src/entrypoints/content/index');const since=Date.now(),until=since+60000;
    expect((await send('saved-surface',{until})).value).toMatchObject({rightMenu:true,structure:{reason:'verified-leaf-menu'}});
    expect((await send('saved-open',{back:null})).value).toBe('manual');
    expect((await send('saved-guard',{since,until})).value).toBe(true);expect((await send('saved-open',{back:null})).value).toBe('started');
    expect((await send('saved-open',{back:null})).value).toBe('waiting');await send('saved-clear');
    expect(clicked.map(s=>s.mock.calls.length)).toEqual(bs.map((_,i)=>i===1?1:0));
  }finally{vi.unstubAllGlobals();}
});
