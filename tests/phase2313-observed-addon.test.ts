// @vitest-environment jsdom
import {afterEach,expect,it} from 'vitest';
import {dialogNote,inspectDialog} from '../src/zeta/titleDialog';
import {observedTitleLabel} from './fixtures/observedTitleLabel';
import {observedFullTitleField} from './fixtures/observedFullTitleField';

function fixture(markup=observedTitleLabel){
  document.body.innerHTML='<div><p>저장된 대화의 제목을 입력해주세요</p>'+markup+'<button>취소</button><button>완료</button></div>';
  const label=document.querySelector('label')!,input=label.querySelector('input')!,button=label.querySelector('button')!;
  return {label,input,button,svg:button.querySelector('svg')!,path:button.querySelector('path')!};
}
afterEach(()=>document.body.replaceChildren());

it('이름 없는 요소는 의미를 부여하지 않고, 실제 조작 대상은 필드와 완료만 반환한다',()=>{
  const {input}=fixture();const r=inspectDialog(document);
  expect(r.field).toBe(input);expect(r.action).toBe(document.body.lastElementChild!.lastElementChild);
  expect(r.detail).toMatchObject({reason:'ready',helpers:0,layout:{extras:[{observedAddon:true,semantic:false,labelState:'unknown'}]}});
  const note=dialogNote(r.detail);for(const privatePart of ['dynamic-id','테스트','0 0 16 16','제목을 입력해 주세요'])expect(note).not.toContain(privatePart);
});
type Shape=ReturnType<typeof fixture>;
const cases:[string,(s:Shape)=>void][]=[
  ['for 누락',s=>s.label.removeAttribute('for')],
  ['id 미결속',s=>s.input.id='not-bound'],
  ['결속 ID 중복',s=>{const a=document.createElement('i');a.id=s.input.id;document.body.append(a);}],
  ['다른 label도 같은 필드에 연결',s=>{const l=document.createElement('label');l.htmlFor=s.input.id;document.body.append(l);}],
  ['label 대신 div',s=>{const div=document.createElement('div');s.label.after(div);div.append(...s.label.children);s.label.remove();}],
  ['버튼 순서 변경',s=>s.label.prepend(s.button)],
  ['필드 바깥의 버튼',s=>s.label.after(s.button)],
  ['maxlength 누락',s=>s.input.removeAttribute('maxlength')],
  ['maxlength 다른 값',s=>s.input.maxLength=31],
  ['placeholder 다른 값',s=>s.input.placeholder='다른 입력'],
  ['자동 완성 속성 없음',s=>s.input.removeAttribute('autocomplete')],
  ['폼의 연관 대상',s=>s.input.setAttribute('form','other')],
  ['버튼 submit 명시',s=>s.button.type='submit'],
  ['버튼의 팝업',s=>s.button.setAttribute('aria-haspopup','menu')],
  ['버튼의 임의 이름',s=>s.button.setAttribute('aria-label','예상하지 않은 동작')],
  ['버튼의 처리 속성',s=>s.button.setAttribute('onclick','')],
  ['SVG 참조 링크',s=>s.svg.setAttribute('href','#other')],
  ['SVG 초점 가능',s=>s.svg.setAttribute('focusable','true')],
  ['경로 애니메이션',s=>s.path.append(document.createElementNS(s.svg.namespaceURI,'animate'))],
  ['경로의 탭 순서',s=>s.path.setAttribute('tabindex','0')],
  ['SVG 대신 링크',s=>{s.button.innerHTML='<a href="#different">x</a>';}],
  ['SVG 형제 아이콘',s=>s.button.append(s.svg.cloneNode(true))],
  ['label에 추가 요소',s=>s.label.append(document.createElement('span'))],
  ['label에 추가 글',s=>s.label.append('unrelated')],
  ['label에 컨트롤 역할',s=>s.label.setAttribute('role','button')],
  ['보조 버튼 중복',s=>s.label.append(s.button.cloneNode(true))],
  ['입력 읽기 전용',s=>{s.input.readOnly=true;}],
  ['모호한 취소',s=>{document.body.firstElementChild!.append(document.body.querySelectorAll('button')[1].cloneNode(true));}]
];
it.each(cases)('%s: 보지 못한 구조로 확인/쓰기를 허가하지 않는다',(_name,mutate)=>{
  const s=fixture();mutate(s);expect(inspectDialog(document).action).toBeNull();
});

const xmlnsNS='http://www.w3.org/2000/xmlns/',svgNS='http://www.w3.org/2000/svg';
it('원본을 HTML로 파싱한 SVG의 기본 xmlns는 XMLNS 네임스페이스이고 부가 버튼은 반환되지 않는다',()=>{
  const {input,svg,button}=fixture(observedFullTitleField);
  expect(svg.getAttributeNode('xmlns')?.namespaceURI).toBe(xmlnsNS);
  expect(svg.namespaceURI).toBe(svgNS);
  const r=inspectDialog(document);
  expect(r.field).toBe(input);expect(r.action?.textContent).toBe('완료');expect(r.action).not.toBe(button);
  expect(r.detail.layout?.extras[0]).toMatchObject({observedAddon:true,semantic:false});
});
it('DOM API로 설정한 null namespace의 단일 기본 선언도 같은 SVG 값만 인정한다',()=>{
  const {svg}=fixture(observedFullTitleField);svg.removeAttributeNS(xmlnsNS,'xmlns');svg.setAttribute('xmlns',svgNS);
  expect(svg.getAttributeNode('xmlns')?.namespaceURI).toBeNull();expect(inspectDialog(document).action).not.toBeNull();
  svg.setAttribute('xmlns','urn:other');expect(inspectDialog(document).action).toBeNull();
});
it('메타데이터는 표식이 아니며 비식별 진단에 이름이나 값을 복사하지 않는다',()=>{
  const {label,input,button}=fixture(observedFullTitleField);
  const r=inspectDialog(document);const before=dialogNote(r.detail);expect(r.action).not.toBeNull();
  for(const el of [label,input,button,label.parentElement!])for(const a of [...el.attributes])
    if(a.name.startsWith('data-sentry-')||a.name==='bis_skin_checked')el.setAttribute(a.name,'not-a-room-identifier');
  const after=inspectDialog(document);expect(after.action).toBe(r.action);expect(dialogNote(after.detail)).toBe(before);
  for(const hidden of ['not-a-room-identifier','bis_skin_checked','data-sentry','CoreInput','Input.tsx','dynamic-id'])expect(before).not.toContain(hidden);
});
const metadataCases:[string,(s:Shape)=>void][]=[
  ['wrapper 임의 data 속성',s=>s.label.parentElement!.setAttribute('data-extra','x')],
  ['label의 미확인 sentry 속성',s=>s.label.setAttribute('data-sentry-other','x')],
  ['input의 다른 namespace 메타데이터',s=>s.input.setAttributeNS('urn:other','data-sentry-element','CoreInput')],
  ['button에 미관찰 metadata',s=>s.button.setAttribute('data-sentry-element','Button')],
  ['SVG 기본 선언의 다른 namespace',s=>{s.svg.removeAttributeNS(xmlnsNS,'xmlns');const a=document.createAttributeNS('urn:invalid','meta:xmlns');a.value=svgNS;s.svg.setAttributeNodeNS(a);}],
  ['다른 namespace에 중복된 기본 선언',s=>{const a=document.createAttribute('xmlns');a.value=svgNS;s.svg.setAttributeNodeNS(a);expect([...s.svg.attributes].filter(v=>v.name==='xmlns')).toHaveLength(2);}],
  ['추가 namespace prefix 선언',s=>s.svg.setAttributeNS(xmlnsNS,'xmlns:other','urn:other')],
  ['svg 외부 paint 참조',s=>s.svg.setAttribute('fill','url(#other)')],
  ['path 외부 paint 참조',s=>s.path.setAttribute('stroke','url(#other)')],
  ['관찰하지 않은 선 너비',s=>s.path.setAttribute('stroke-width','3')],
  ['관찰하지 않은 선 끝',s=>s.path.setAttribute('stroke-linecap','square')],
  ['관찰하지 않은 선 연결',s=>s.path.setAttribute('stroke-linejoin','miter')],
  ['다른 namespace path 속성',s=>s.path.setAttributeNS('urn:other','other:stroke','currentColor')],
  ['SVG 표현과 임의 style 혼합',s=>s.svg.setAttribute('style','opacity:1')],
  ['부가 요소의 form 연결',s=>s.button.setAttribute('form','other')],
  ['상위 입력 div의 handler',s=>s.label.parentElement!.setAttribute('onclick','')],
  ['연관 대상이 달라짐',s=>s.label.htmlFor='other'],
  ['표현 속성이 있는 다른 SVG 요소',s=>{s.path.replaceWith(document.createElementNS(svgNS,'g'));}]
];
it.each(metadataCases)('F12 속성이 있어도 %s이면 쓰기 대상이 없다',(_title,mutate)=>{
  const s=fixture(observedFullTitleField);mutate(s);const r=inspectDialog(document);
  expect(r.action).toBeNull();expect(r.field).toBeNull();
});
