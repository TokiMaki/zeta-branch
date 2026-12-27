// @vitest-environment jsdom
import {afterEach,describe,expect,it,vi} from 'vitest';
import {inspectTitleSurface} from '../src/zeta/titleProbe';
import {ProtectionTrace,protectionShape} from '../src/zeta/protectionTrace';
const body='<p>저장된 대화의 제목을 입력해주세요</p><input value="PRIVATE-VALUE"><div><button>취소</button><button>완료</button></div>';
afterEach(()=>{document.body.innerHTML='';vi.useRealTimers();});
describe('현재 화면 읽기 전용 진단',()=>{
 it.each(['<dialog open>','<div role="dialog">','<div>'])('표준 또는 비표준 %s의 공통 구조',tag=>{
  document.body.innerHTML='<main><textarea>PRIVATE-CHAT</textarea></main><div id="portal-private">'+tag+body;
  const d=inspectTitleSurface(document);expect(d).toMatchObject({screen:'title-dialog',reason:'structure-observed',fields:1,fieldType:'text-input',unique:true});
  expect(JSON.stringify(d)).not.toMatch(/PRIVATE|portal-private|제목을 입력/);
 });
 it('표시되지 않은 행/버튼은 제외한다',()=>{
  document.body.innerHTML='<div>'+body+'<button hidden>완료</button></div><div hidden>'+body+'</div>';expect(inspectTitleSurface(document)).toMatchObject({unique:true,surfaces:1,complete:1});
 });
 it('중복 완료, 비활성/폼',()=>{document.body.innerHTML='<div role="dialog"><form>'+body+'<button disabled>완료</button></form></div>';expect(inspectTitleSurface(document)).toMatchObject({unique:false,form:true,disabled:true,reason:'ambiguous-or-missing-controls'});});
 it('채팅 행의 단어와 채팅 입력창을 합치지 않는다',()=>{document.body.innerHTML='<main><div data-index="22">'+body+'</div><textarea></textarea></main>';expect(inspectTitleSurface(document).surfaces).toBe(0);});
 it('복수 포털은 하나로 추정하지 않는다',()=>{document.body.innerHTML='<div>'+body+'</div><section>'+body+'</section>';expect(inspectTitleSurface(document).reason).toBe('ambiguous-containers');});
 it('수정과 삭제를 별도 분류하며 클릭하지 않는다',()=>{document.body.innerHTML='<div><div><span>제목 수정</span></div><div><span>대화 삭제</span></div></div>';expect(inspectTitleSurface(document)).toMatchObject({edit:1,remove:1,menu:true,fields:0,native:false});});
 it('메뉴의 단일 삭제 버튼은 제목 변경 후보가 아니다',()=>{document.body.innerHTML='<div role="menu"><button>대화 삭제</button></div>';expect(inspectTitleSurface(document).menu).toBe(false);});
 it('확인용 표면이 겹치면 구분한다',()=>{document.body.innerHTML='<div>'+body+'</div><div role="alertdialog"><button>저장</button></div>';expect(inspectTitleSurface(document).reason).toBe('competing-surface');});
});
describe('직접 이어하기 시간순 관측',()=>{
 function setup(){vi.useFakeTimers();document.body.innerHTML='<button>대화 이어하기</button>';const t=new ProtectionTrace(document);t.arm('r');const e={isTrusted:true,type:'click',target:document.querySelector('button')} as unknown as Event;return {t,e};}
 it('다른 요청·미검증·합성 클릭을 수집하지 않는다',()=>{const {t,e}=setup();t.capture(e,'q',true);t.capture(e,'r',false);t.capture(new MouseEvent('click'),'r',true);expect(t.read()).toBeNull();});
 it.each(['section','dialog open'])('저장 표면을 닫은 뒤에도 분류를 보존한다: %s',tag=>{const {t,e}=setup();t.capture(e,'r',true);document.body.innerHTML='<'+tag+'><input value="SECRET"><button>저장</button><button>취소</button>';t.sample();document.body.innerHTML='';t.sample();t.landed('r');const d=t.read();expect(d).toMatchObject({outcome:'save-prompt-candidate',promptClosedObserved:true,destinationVerified:true,after:{fields:1,save:1,cancel:1},preservation:'unverified'});expect(JSON.stringify(d)).not.toContain('SECRET');});
 it('도착 검증 전에는 즉시 전환이라고 하지 않는다',()=>{const {t,e}=setup();t.capture(e,'r',true);t.landed('q');expect(t.read()?.outcome).toBe('transition-unconfirmed');t.landed('r');expect(t.read()?.outcome).toBe('arrival-without-observed-prompt');});
 it('무관 다이얼로그는 저장 보호가 아니다',()=>{const {t,e}=setup();t.capture(e,'r',true);document.body.innerHTML='<div role="dialog"><button>확인</button></div>';t.sample();expect(t.read()?.outcome).toBe('other-prompt');});
 it('채팅 본문에는 저장 프롬프트를 귀속하지 않는다',()=>{document.body.innerHTML='<div data-index="7"><button>저장</button><button>취소</button></div>';expect(protectionShape(document).candidate).toBe(false);});
});
