import {expect,it} from 'vitest';
import {parseReview,REVIEW_TTL} from '../src/domain/branch/review';

const at=123456789,valid={id:'12345678-1234-4123-8123-123456789012',at,shape:'observed-tail',evidence:'indirect-contextmenu',
  anchor:18,before:[4,18],after:[4,18],common:[4,18],pairs:15,textMatches:15,idChanges:15,unknown:0,
  anchorIncluded:true,requiresConfirmation:true,reason:'indirect-tail-candidate'};
it('복원·내보내기의 허용 집계는 자체 일관성, 값 범위, 만료 경계와 키를 검증한다',()=>{
  expect(parseReview(valid,at+REVIEW_TTL-1)).toEqual(valid);
  expect(parseReview(valid,at+REVIEW_TTL)).toBeNull();expect(parseReview(valid,at-1)).toBeNull();
  for(const dirty of [{raw:'SECRET'},{id:'raw-doc-id'},{before:[18,4]},{common:[5,18]},{pairs:15.1},{pairs:200},
    {at:NaN},{requiresConfirmation:false},{anchorIncluded:false},{idChanges:14},{textMatches:2},{unknown:-1},
    {evidence:'direct'},{shape:'middle'},{reason:'other'}])expect(parseReview({...valid,...dirty},at)).toBeNull();
});
