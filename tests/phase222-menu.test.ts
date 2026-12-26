// @vitest-environment jsdom
import {afterEach,expect,it,vi} from 'vitest';
import {verifiedNavigation,SurfaceProbe,NavGate} from '../src/zeta/nativeNavigation';
const titles=['새로하기','이어하기','대화 프로필','책갈피 목록','대화 삭제'];
function fixture(){
  const opener=document.createElement('button');opener.setAttribute('aria-controls','private-id');opener.innerHTML='<svg></svg>';document.body.append(opener);
  const box=document.createElement('div');box.setAttribute('role','dialog');box.id='private-id';
  const list=document.createElement('div');box.append(list);const buttons=titles.map(t=>{const b=document.createElement('button'),row=document.createElement('div');
    b.textContent=t;row.append(b);list.append(row);return b;});
  vi.spyOn(buttons[1],'getBoundingClientRect').mockReturnValue({left:0,top:0,right:40,bottom:40} as DOMRect);
  Object.defineProperty(document,'elementFromPoint',{configurable:true,value:()=>buttons[1]});
  return {opener,box,list,buttons,open:()=>document.body.append(box)};
}
afterEach(()=>{document.body.replaceChildren();vi.restoreAllMocks();});
it('menus=0, dialogs=1, actions=3(상한)이어도 다섯 동작이 확인된 경우 검증된 목록 진입만 한 번 한다',()=>{
  const {opener,buttons,open}=fixture(),p=new SurfaceProbe(document,()=>10);p.watch('r',20);
  p.capture({target:opener,isTrusted:true,type:'click'} as unknown as Event);expect(verifiedNavigation(document)).toBeNull();open();
  const seen=buttons.map(b=>vi.spyOn(b,'click')),driver=verifiedNavigation(document),s=p.read(driver);
  expect(s).toMatchObject({notice:'clear',rightMenu:true,dialogs:1,menus:0,actions:3,list:false,structure:{categories:[1,1,1,1,1],total:5},clicks:[{before:{surface:'none'},controlsOpenSurface:true}]});
  const nav=new NavGate();expect(nav.attempt(driver,null,()=>true)).toBe('started');expect(nav.attempt(driver,null,()=>true)).toBe('waiting');
  expect(seen.map(x=>x.mock.calls.length)).toEqual([0,1,0,0,0]);expect(JSON.stringify(s)).not.toContain('private-id');
});
it.each(['missing','duplicate','confirm','form','alert','second','hidden','nonsemantic','ambiguous-name','disabled','nested'])('부분 일치·다른 확인창과 위험한 컨트롤은 허용하지 않는다: %s',mode=>{
  const {box,list,buttons,open}=fixture();open();
  if(mode==='missing')buttons[4].remove();if(mode==='duplicate')list.append(buttons[1].cloneNode(true));
  if(mode==='confirm')list.insertAdjacentHTML('beforeend','<button>저장</button>');
  if(mode==='form')list.insertAdjacentHTML('afterbegin','<form></form>');if(mode==='alert')box.setAttribute('role','alertdialog');
  if(mode==='second')document.body.insertAdjacentHTML('beforeend','<div role="alert">확인</div>');
  if(mode==='hidden')buttons[2].hidden=true;if(mode==='nonsemantic')list.innerHTML=titles.map(t=>'<div>'+t+'</div>').join('');
  if(mode==='ambiguous-name')buttons[1].setAttribute('aria-label','다른 항목');if(mode==='disabled')buttons[1].disabled=true;
  if(mode==='nested')buttons[0].append(buttons[1]);
  const d=verifiedNavigation(document);expect(d).toBeNull();const s=new SurfaceProbe(document).read(d);expect(s.notice).toBe('unclassified');
  if(mode==='nonsemantic')expect(s.structure).toMatchObject({leafNames:[1,1,1,1,1],categories:[0,0,0,0,0]});
});
it.each(['swap','covered','cancelled'])('판정 후 버튼 교체·가림·취소면 단 한 번도 선택하지 않는다: %s',mode=>{
  const f=fixture();f.open();const d=verifiedNavigation(document),clicked=vi.spyOn(f.buttons[1],'click');expect(d).toBeTruthy();
  if(mode==='swap')f.buttons[1].replaceWith(f.buttons[1].cloneNode(true));
  if(mode==='covered')Object.defineProperty(document,'elementFromPoint',{configurable:true,value:()=>f.buttons[4]});
  expect(new NavGate().attempt(d,null,()=>mode!=='cancelled')).toBe('manual');expect(clicked).not.toHaveBeenCalled();
});
it('비표준 말단 다섯 항목은 직접 ☰ 전후에만 수동 힌트이고 자동 클릭이나 일반 확인창 면제가 아니다',()=>{
  const {opener,open,list}=fixture(),p=new SurfaceProbe(document,()=>5);p.watch('r',10);
  p.capture({target:opener,isTrusted:true,type:'click'} as unknown as Event);open();
  list.innerHTML=titles.map(t=>'<div>'+t+'</div>').join('');
  expect(p.read(null)).toMatchObject({rightMenu:false,manualMenuHint:true,notice:'unclassified'});expect(verifiedNavigation(document)).toBeNull();
  list.insertAdjacentHTML('beforeend','<div>저장할까요?</div>');expect(p.read(null).manualMenuHint).toBe(false);
});