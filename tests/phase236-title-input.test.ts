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