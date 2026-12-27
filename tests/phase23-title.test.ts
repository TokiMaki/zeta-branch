// @vitest-environment jsdom
import {beforeEach,afterEach,expect,it,vi} from 'vitest';
import {webcrypto} from 'node:crypto';
import {searchTitles} from '../src/product/titleSync';
import {SavedPicker,titlePlan} from '../src/zeta/savedPicker';
import {inspectTitleSurface} from '../src/zeta/titleProbe';
import {apply,parseBook} from '../src/product/model';
const marks=[0,1,2].map(i=>({i,h:String(i).repeat(64)}));
beforeEach(()=>vi.stubGlobal('crypto',webcrypto));afterEach(()=>{vi.unstubAllGlobals();document.body.replaceChildren();});
it.each([['B',[1,3,0,2]],['A',[0,1,2,3]],['없음',[0,1,2,3]],['',[0,1,2,3]],['b',[0,1,2,3]]] as const)('정확한 제목 우선, 미일치와 미등록은 기존 순서: %s',(h,out)=>expect(titlePlan(['A','B','C','B'],h).order).toEqual(out));
it('긴 로컬 이름, UTF-16 제한 이름, 확인한 실제 제목, 수동 힌트, 나머지 순서를 중복 없이 보존한다',()=>{
  const long='가'.repeat(29)+'😀끝',cut='가'.repeat(29);
  const b=apply(parseBook(undefined),{kind:'root',title:long,name:'시험',marks});
  const names=searchTitles({...b.plots[0].nodes[0],firstSave:{status:'verified',name:'검증'},titles:{hint:'이전'}});
  expect(names).toEqual([long,cut,'검증','이전']);
  expect(titlePlan(['미일치','검증',cut,'이전',long,cut],names)).toEqual({order:[4,2,5,1,3,0],matches:5});
});
it('이전 v2 기록은 기본 해제, 등록·이름 편집과 독립적인 힌트/대기를 구분한다',()=>{
  const old=apply(parseBook(undefined),{kind:'root',title:'갈래',name:'플롯',marks}),p=old.plots[0],n=p.nodes[0];
  expect(parseBook(old)).toEqual(old);expect(n.titles).toBeUndefined();
  const b=apply(old,{kind:'rename',plot:p.id,node:n.id,title:'새 갈래',titles:{hint:'수동 연결',pending:'새 갈래'}});
  expect(n.title).toBe('갈래');expect(b.plots[0].nodes[0].titles).toEqual({hint:'수동 연결',pending:'새 갈래'});
  expect(()=>apply(b,{kind:'title-verified',plot:p.id,node:n.id,approved:'다름'})).toThrow();
  expect(apply(b,{kind:'rename',plot:p.id,node:n.id,title:'기존',titles:{}}).plots[0].nodes[0].titles).toBeUndefined();
  for(const bad of [{hint:''},{hint:'a'.repeat(121)},{pending:'a\nb'}])expect(()=>apply(old,{kind:'rename',plot:p.id,node:n.id,title:'갈래',titles:bad})).toThrow();
});
it('개발 진단은 개수와 고정 문구 여부만 반환하고 입력·삭제·완료를 실행하지 않는다',()=>{
 document.body.innerHTML='<div role="dialog">저장된 대화의 제목을 입력해주세요<input value="숨긴 샘플"><button>대화 삭제</button><button>취소</button><button>완료</button></div>';
 const click=vi.spyOn(HTMLElement.prototype,'click');try{const d=inspectTitleSurface(document);expect(d).toMatchObject({surfaces:1,promptSeen:true,fields:1,remove:1,complete:1,cancel:1});expect(JSON.stringify(d)).not.toContain('숨긴 샘플');expect(click).not.toHaveBeenCalled();}finally{click.mockRestore();}
});
it('실제 picker: 중복 제목의 첫 불일치 후 목록 재생성, 둘째 일치 및 순차 대조',async()=>{
 const titles=['A','B','C','B','E'];let t=0,hit:Element|null=null;
 Object.defineProperty(document,'elementFromPoint',{configurable:true,value:()=>hit});
 const draw=()=>{const list=document.createElement('div');list.dataset.testid='saved-room-list-scroll';
  titles.forEach((title,j)=>{const row=document.createElement('div');row.innerHTML='<button><span>'+title+'</span><span><span>·</span> 시각'+j+'</span></button><button aria-expanded="false">메뉴</button>';list.append(row);});
  document.body.replaceChildren(list);const buttons=[...list.querySelectorAll('div>button:first-child')];for(const b of buttons)vi.spyOn(b,'getBoundingClientRect').mockReturnValue({left:1,right:30,top:2,bottom:15} as DOMRect);return buttons;};
 const simulate=async(hint?:string)=>{t=0;let bs=draw(),count=0;const picker=new SavedPicker(document,()=>t),order=titlePlan(titles,hint).order;
  try{expect(picker.begin('run',true,hint)).toBe(true);for(const index of order){hit=bs[index];expect(picker.next('run',count++)).toBe('picked');expect(picker.summary('run')).toMatchObject({source:index});if(index===3)return [count,t];bs=draw();expect(await picker.returned('run')).toBe('rebuilt-list');t+=2000;}throw Error();}finally{picker.cancel();}};
 expect(await simulate()).toEqual([4,6000]);expect(await simulate('B')).toEqual([2,2000]);
});
