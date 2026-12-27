// @vitest-environment jsdom
import {afterEach,expect,it,vi} from 'vitest';
import {TitleApply,previewMenu,safeAutoMenu,manualPreviewControl} from '../src/zeta/titleApply';
const menu='<button>제목 수정</button><button>대화 삭제</button>';
const dialog='<p>저장된 대화의 제목을 입력해주세요</p><input value="이전"><button>취소</button><button>완료</button>';
afterEach(()=>{vi.restoreAllMocks();document.body.replaceChildren();});
it.each(['success','no-approval-click','wrong-opener','duplicate','form','mismatched-value','delete-only','replaced','denied','field-reverted','cancelled','disabled','extra-control','other-dialog'])('실측형 DOM 단발 편집 검증: %s',mode=>{
 document.body.innerHTML='<button id="owner">⋮</button><section></section>';const box=document.querySelector('section')!,owner=document.querySelector<HTMLButtonElement>('#owner')!;
 let live=true,hit:Element=owner,dels=0,saves=0;const t=new TitleApply(document,'이전','승인된 제목',()=>owner,()=>live);
 vi.spyOn(HTMLElement.prototype,'getBoundingClientRect').mockImplementation(function(this:HTMLElement){const n=Array.from(document.querySelectorAll('*')).indexOf(this)+1;return {left:n*4,right:n*4+3,top:0,bottom:10} as DOMRect;});
 Object.defineProperty(document,'elementFromPoint',{configurable:true,value:(x:number)=>{const el=Array.from(document.querySelectorAll('*'))[Math.floor(x/4)-1];return el??hit;}});
 const evt={isTrusted:true,type:'click',target:owner} as unknown as Event;
 expect(t.step()).toBe('manual-opener');if(mode==='no-approval-click'||mode==='wrong-opener'){expect(t.manual(mode==='wrong-opener'?{...evt,target:box} as unknown as Event:new MouseEvent('click'))).toBe(false);expect(t.step()).toBe('manual-opener');return;}
 expect(t.manual(evt)).toBe(true);box.innerHTML=mode==='delete-only'?'<button>대화 삭제</button>':menu;const rm=[...box.querySelectorAll('button')].find(e=>e.textContent==='대화 삭제')!;rm.onclick=()=>{dels++};
 if(mode==='extra-control')box.insertAdjacentHTML('beforeend','<button>공유</button>');if(mode==='other-dialog')document.body.insertAdjacentHTML('beforeend','<div role="alertdialog"><button>확인</button></div>');
 if(mode==='delete-only'||mode==='extra-control'||mode==='other-dialog'){expect(t.step()).toBe('stopped');expect(dels).toBe(0);return;}
 box.querySelector('button')!.onclick=()=>{box.innerHTML=mode==='form'?'<form>'+dialog+'</form>':dialog;};expect(t.step()).toBe('dialog');
 const input=box.querySelector('input')!,save=box.querySelectorAll('button')[1];save.onclick=()=>{saves++};
 if(mode==='duplicate')box.insertAdjacentHTML('beforeend','<button>완료</button>');if(mode==='disabled')save.disabled=true;
 if(mode==='mismatched-value')input.value='다른 제목';if(mode==='denied')live=false;
 if(['duplicate','disabled','form','mismatched-value','denied'].includes(mode)){expect(t.step()).toBe('stopped');expect(saves+dels).toBe(0);return;}
 expect(t.step()).toBe('populated');expect(input.value).toBe('승인된 제목');
 if(mode==='field-reverted')input.value='원래 값';if(mode==='replaced')save.replaceWith(save.cloneNode(true));if(mode==='cancelled')live=false;
 expect(t.step()).toBe(mode==='success'?'submitted':'stopped');t.step();expect(saves).toBe(mode==='success'?1:0);expect(dels).toBe(0);
});
it('다른 행과 전역 헤더의 ⋮는 현재 미리보기 버튼이 아니다',()=>{document.body.innerHTML='<header><button aria-haspopup="menu">⋮</button></header><section><iframe></iframe><button>대화 이어하기</button></section>';const frame=document.querySelector('iframe')!;expect(previewMenu(document,frame)).toBeNull();const b=document.createElement('button');b.textContent='더보기';frame.parentElement!.append(b);expect(previewMenu(document,frame)).toBe(b);frame.parentElement!.append(b.cloneNode(true));expect(previewMenu(document,frame)).toBeNull();});

it.each(['named','glyph','duplicate','other-header','conflicting-name','unlabelled-manual','dangerous-manual'])('2.3.3 미리보기 자동·수동 opener 증거: %s',mode=>{
  document.body.innerHTML='<header></header><section><iframe></iframe><button id="more"></button><button>대화 이어하기</button></section>';
  const b=document.querySelector<HTMLButtonElement>('#more')!,f=document.querySelector('iframe')!;
  if(mode!=='unlabelled-manual')b.textContent=mode==='dangerous-manual'?'대화 삭제':'⋮';
  if(['named','other-header','duplicate','conflicting-name'].includes(mode))b.setAttribute('aria-label','저장 대화 옵션');
  if(mode==='other-header')document.querySelector('header')!.append(b);
  if(mode==='duplicate')b.after(b.cloneNode(true));if(mode==='conflicting-name')b.title='대화 삭제';
  expect(safeAutoMenu(document,f)).toBe(mode==='named'?b:null);
  if(['unlabelled-manual','dangerous-manual','other-header'].includes(mode))expect(manualPreviewControl(document,f,b)).toBe(mode==='unlabelled-manual'?b:null);
});
