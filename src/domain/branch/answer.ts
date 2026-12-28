import type {Row} from '../message/model';

// 일반 말풍선 또는 수집기가 활성 답변 하나를 확인한 행만 비교한다.
// 복제된 방에서는 이전 답변 후보가 사라지거나 일반 말풍선으로 표시될 수 있다.
export function readableAnswer(r:Row){
  return !r.special&&!!r.textHash&&r.textLength>0&&Number.isSafeInteger(r.slideCount)&&
    (r.slideCount===0?r.activeSlide===false:r.slideCount>0&&r.activeSlide===true);
}

// 관찰하지 못한 행은 긍정·부정 증거 어느 쪽에도 넣지 않는다.
export function compareBody(a:Row,b:Row):boolean|null {
  if(!a.textHash||a.textLength<=0||!b.textHash||b.textLength<=0)return null;
  return a.textHash===b.textHash&&a.textLength===b.textLength;
}

export function sameCopiedAnswer(a:Row,b:Row){
  return readableAnswer(a)&&readableAnswer(b)&&compareBody(a,b)===true;
}

// 동일 문서의 독립 표본은 선택 상태와 후보 수까지 안정적이어야 한다.
export function sameLiveAnswer(a:Row,b:Row){
  return sameCopiedAnswer(a,b)&&a.activeSlide===b.activeSlide&&a.slideCount===b.slideCount;
}

// 부분 본문 관측을 나타내는 집계의 필요조건. 개별 행, 순서, 방, 앵커 검증을 대신하지 않는다.
export function partialBodyCounts(pairs:number,matches:number,idChanges:number,unknown:number){
  return [pairs,matches,idChanges,unknown].every(Number.isSafeInteger)&&matches>=3&&matches<pairs&&idChanges===pairs&&unknown===0;
}
