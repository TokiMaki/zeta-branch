import type {Row} from '../message/model';

// 일반 말풍선 또는 수집기가 활성 답변 하나를 확인한 행만 비교한다.
// 복제된 방에서는 이전 답변 후보가 사라지거나 일반 말풍선으로 표시될 수 있다.
export function readableAnswer(r:Row){
  return !r.special&&!!r.textHash&&r.textLength>0&&Number.isSafeInteger(r.slideCount)&&
    (r.slideCount===0?r.activeSlide===false:r.slideCount>0&&r.activeSlide===true);
}

export function sameCopiedAnswer(a:Row,b:Row){
  return readableAnswer(a)&&readableAnswer(b)&&a.textHash===b.textHash&&a.textLength===b.textLength;
}

// 동일 문서의 독립 표본은 선택 상태와 후보 수까지 안정적이어야 한다.
export function sameLiveAnswer(a:Row,b:Row){
  return sameCopiedAnswer(a,b)&&a.activeSlide===b.activeSlide&&a.slideCount===b.slideCount;
}
