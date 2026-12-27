import {describe,expect,it} from 'vitest';
import {dialogCode,dialogNote} from '../src/zeta/titleDialog';

const good={reason:'helper-scope',visible:4,fields:1,cancel:1,complete:1,extras:1,extraButtons:1,helpers:0,nested:false,type:'text',enabled:'yes'} as const;
describe('제목창 진단 경계',()=>{
  it('고정 수치와 분류만 복사한다',()=>{
    expect(dialogNote({...good,private:'hidden-secret'})).toBe(' [title-dialog reason=helper-scope visible=4 fields=1 cancel=1 complete=1 extras=1 extraButtons=1 helpers=0 nested=false type=text enabled=yes]');
  });
  it.each([{reason:'hidden-secret'},{visible:-1},{fields:129},{cancel:'1'},{complete:1.5},{extras:NaN},{helpers:null},{nested:'no'},{type:['text']},{enabled:'hidden-secret'},{extraButtons:undefined}])('알 수 없는 값은 진단에서 제외: %o',bad=>{
    expect(dialogNote({...good,...bad})).toBe('');
  });
  it('최종 오류 코드는 열거된 사유만 쓴다',()=>{
    expect(dialogCode('dialog-mount-timeout')).toBe(true);expect(dialogCode('dialog-unknown-value')).toBe(false);expect(dialogCode({reason:'dialog-extra'})).toBe(false);
  });
});