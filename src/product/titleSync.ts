import {siteTitle} from '../zeta/firstSave';
import type {Book,Node} from './model';
// 제목 자체는 판별 근거가 아니다. 호출자는 먼저 독립된 메시지 ID 표본으로 목적지를 확인한다.
export function searchTitles(n:Node):string[]{
  return [...new Set([n.title,siteTitle(n.title),n.firstSave?.name,n.titles?.hint].filter((s):s is string=>typeof s==='string'&&s.trim()===s&&s.length>0&&s.length<=120&&!/[\u0000-\u001f\u007f]/.test(s)))];
}
export function syncProposal(b:Book,n:Node,old:string){
  const next=siteTitle(n.title);
  return b.syncAllTitles&&old&&old.length<=120&&old.trim()===old&&!/[\u0000-\u001f\u007f]/.test(old)&&next&&old!==next&&!n.syncSubmission?next:null;
}

export function skippedSync(b:Book,n:Node,old:string|undefined){
  if(!b.syncAllTitles)return '자동 제목 동기화가 꺼져 있어 제목을 유지했어요.';
  if(!old)return '목록에서 목적지 제목을 확인할 수 없어 변경을 건너뛰었어요.';
  if(siteTitle(n.title)===old)return '목적지 제목이 이미 같아 변경하지 않았어요.';
  return n.syncSubmission?'이전 제목 제출이 미확인이라 다시 제출하지 않았어요.':'목적지의 제목 입력값을 검증할 수 없어 변경하지 않았어요.';
}
export function skippedOpener(value:unknown){
  const code=value&&typeof value==='object'&&'opener' in value?value.opener:null;
  const causes={duplicate:'후보가 여러 개예요',missing:'버튼을 찾지 못했어요',target:'목적지 연결을 확인하지 못했어요',occluded:'버튼이 가려졌어요',control:'버튼이 비활성 또는 예상 밖 구조예요',name:'이름과 헤더 구조가 맞지 않아요',conflict:'버튼 이름이 모순돼요',scope:'같은 미리보기 안의 버튼임을 확인하지 못했어요'};
  const why=typeof code==='string'&&Object.prototype.hasOwnProperty.call(causes,code)?causes[code as keyof typeof causes]:'안전한 버튼을 확인하지 못했어요';
  return '제목 변경을 건너뛰었어요. 미리보기 더보기: '+why+'.';
}
