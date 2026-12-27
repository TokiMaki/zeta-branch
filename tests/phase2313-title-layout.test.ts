// @vitest-environment jsdom
import {afterEach,describe,expect,it} from 'vitest';
import {frameLayout,neutralFocus,safeLayout} from '../src/zeta/titleDialogLayout';
import {dialogNote,dialogRoles} from '../src/zeta/titleDialog';
import {safeTitle} from '../src/ui/diagnostics/safeProbe';

afterEach(()=>document.body.replaceChildren());
function fixture(){
  document.body.innerHTML='<div><aside><p>저장된 대화의 제목을 입력해주세요</p><div><input><button type="button" aria-label="입력값 지우기">×</button></div><button>취소</button><button>완료</button></aside></div>';
  return {box:document.querySelector('aside')!,h:document.querySelector('button')!,input:document.querySelector('input')!};
}
describe('제목창 독립 관찰과 포커스 경계',()=>{
  it('상위 위험과 보조 컨트롤 이름/관계를 동시에 보고하며 값과 속성 원문은 남기지 않는다',()=>{
    const {box,h,input}=fixture();box.tabIndex=-1;box.parentElement!.setAttribute('onclick','secretHandler()');input.value='secretInput';
    h.setAttribute('formaction','secretURL');h.id='secretId';h.title='secretTitle';
    const r=dialogRoles(box);expect(r.action).toBeNull();expect(r.detail.reason).toBe('control-conflict');const d=r.detail.layout!;
    expect(d.extras[0]).toMatchObject({native:true,parent:'div',fieldParent:'div',commonParent:'div',icon:'none',label:'aria',labelState:'conflicting',semantic:false,relation:'same-parent',up:1,down:1});expect(d.box.gate).toBe('focus-only');
    expect(d.ancestors[0]).toMatchObject({depth:1,flags:['handler'],gate:'reject'});expect(d.conflicts[0].flags).toContain('formaction');
    expect(dialogNote(r.detail)).not.toContain('secret');
  });
  it('독립적으로 판명된 입력 보조 버튼은 이른 표면 거부에도 집계한다',()=>{
    const {box}=fixture();box.tabIndex=0;const r=dialogRoles(box);
    expect(r.detail).toMatchObject({reason:'container-self',helpers:1,visible:4});expect(r.action).toBeNull();
  });
  it('위험이 겹쳐도 먼저 본 포커스 컨테이너에서 조상 검사를 끝내지 않는다',()=>{
    const {box}=fixture();box.parentElement!.tabIndex=-1;document.body.tabIndex=0;
    try{const a=frameLayout(box);expect(a.ancestors.map(v=>v.gate)).toEqual(['focus-only','reject']);expect(a.blocked).toBe(true);}finally{document.body.removeAttribute('tabindex');}
  });
  it.each([['tabindex','0'],['tabindex','2'],['tabindex','-2'],['onclick',''],['contenteditable','false'],['data-example','x'],['role','button'],['aria-controls','x'],['aria-label','x'],['hidden','']])('속성만 보고 포커스 예외를 발급하지 않는다 %s=%s',(k,v)=>{
    const {box}=fixture();box.tabIndex=-1;box.setAttribute(k,v);expect(neutralFocus(box)).toBe(false);
  });
  it('함수 속성으로 연결된 클릭 처리기 역시 포커스 전용이 아니다',()=>{
    const {box}=fixture();box.tabIndex=-1;box.onclick=()=>{};expect(neutralFocus(box)).toBe(false);
  });
  it('가짜 진단 IPC의 키·열거·숫자 및 긴 목록을 걸러낸다',()=>{
    const evil='sensitive-payload';const fake={box:{depth:99,tag:evil,tab:evil,flags:[evil],gate:evil},conflicts:Array(9).fill({tag:evil,flags:[evil]}),ancestors:Array(9).fill({tag:evil}),extras:Array(9).fill({label:evil,type:evil,native:evil,relation:evil,up:55,down:-1}),unknown:evil};
    const out=safeLayout(fake)!;expect(out.box.depth).toBeNull();expect(out.conflicts.length).toBe(6);expect(out.ancestors.length).toBe(6);expect(out.extras.length).toBe(6);expect(out.extras[0].up).toBeNull();
    expect(JSON.stringify(safeTitle({top:{layout:fake,evil},frame:null,frameReason:'no-visible-frame'}))).not.toContain(evil);
  });
  it('수집되지 않은 구조는 패널에서 덧붙이지 않는다',()=>{
    expect(safeTitle({top:{screen:'unknown'},frame:null,frameReason:'no-visible-frame'})).not.toHaveProperty('dialogContainer');
  });
  it('보조 버튼에 연결되지 않은 참조는 원문 대신 분류로 남는다',()=>{
    const {h,box}=fixture();h.removeAttribute('aria-label');h.setAttribute('aria-labelledby','nonexistent-secret');
    expect(dialogRoles(box).detail.layout?.extras[0]).toMatchObject({label:'reference',labelState:'invalid-reference',semantic:false});
  });
  it('서로 다른 래퍼의 같은 이름은 안전한 보조 컨트롤이 아니다',()=>{
    const {box,h}=fixture();box.append(h);const r=dialogRoles(box);expect(r.detail.layout?.extras[0]).toMatchObject({scope:false,relation:'separate',semantic:true});expect(r.detail.reason).toBe('helper-scope');
  });
});
