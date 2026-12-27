// @vitest-environment jsdom
import {expect,it} from 'vitest';
import {eventTrace,safeInputNote,safePost} from '../src/zeta/titleInput';
it.each(['redacted','bad-enum','wrong-doc','bad-post','post-only'])('제목 입력 분류의 경계: %s',mode=>{
  document.body.innerHTML='<header><button aria-label="private-fixture-alias"><svg><path></path></svg></button></header>';
  const e=new MouseEvent('pointerdown');Object.defineProperty(e,'target',{value:document.querySelector('path')});
  const d=eventTrace(e,'top','opener','valid',true,'none');
  if(mode==='redacted'){const n=safeInputNote({...d,extra:'private-fixture-extra'},'top');expect(n).toContain('header=yes');expect(n).toContain('name=other');expect(n).not.toContain('private-fixture');}
  if(mode==='bad-enum')expect(safeInputNote({...d,reason:'private-fixture-injected'})).toBe('');
  if(mode==='wrong-doc')expect(safeInputNote(d,'frame')).toBe('');
  if(mode==='bad-post')expect(safePost('arbitrary-private-data')).toBeUndefined();
  if(mode==='post-only'){expect(safePost('pending')).toBeUndefined();expect(safePost('actions')).toBe('actions');}
});

it.each(['integers','negative','unbounded','not-enum','raw-extra'])('미리보기 컨트롤 수치 화이트리스트: %s',mode=>{
  const d=eventTrace(new Event('click'),'top','opener','valid',true,'none');
  const counts={controls:4,target:'yes',continues:1,menus:1,backs:1,depth:2,secret:'private-note'};
  const note=safeInputNote({...d,counts:{...counts,...(mode==='negative'?{depth:-1}:mode==='unbounded'?{controls:129}:mode==='not-enum'?{target:'private-value'}:{})}});
  if(mode==='integers'||mode==='raw-extra'){expect(note).toContain('controls=4 target=yes continues=1 menus=1 backs=1 depth=2');expect(note).not.toContain('private');}
  else expect(note).toBe('');
});

it.each(['primary','mouseButton','pointerType','alt','ctrl','meta','shift','downApproved'])('포인터 진단은 각 필드를 닫힌 분류로 제한한다: %s',key=>{
  const d=eventTrace(new MouseEvent('click',{button:2,altKey:true}),'top','opener','valid',true,'none');
  expect(safeInputNote(d)).toContain('mouseButton=right primary=absent pointerType=absent alt=yes ctrl=no meta=no shift=no downApproved=no');
  expect(safeInputNote({...d,[key]:'private-unfiltered'})).toBe('');
});
