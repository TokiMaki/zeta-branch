import {fingerprint} from '../domain/message/model';
import {digest,sameShortMarks,type Mark} from './identity';
import {locate,type Scene} from './scenes';

// 전체 문자열과 대조해 URL 정규화(점 경로, 인코딩, 빈 ?/#)가 미확인 경로를 허용하지 않게 한다.
export function roomUuid(url:unknown):string|null{
  if(typeof url!=='string')return null;
  const prefix='https://zeta-ai.io/ko/rooms/';
  if(!url.startsWith(prefix))return null;
  const value=url.slice(prefix.length);
  return value.length===36&&/^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/i.test(value)?value.toLowerCase():null;
}
export async function roomFingerprint(url:unknown){
  const uuid=roomUuid(url);
  return uuid?fingerprint('zeta-room:'+uuid):null;
}
type RoomPlot={nodes:{id:string;marks:Mark[];roomKey?:string;high?:number}[];scenes:Scene[]};
const conflict=()=>({id:null,ambiguous:true,insufficient:false});
// 미리보기에는 사용하지 않는다. UUID가 없는 기존 기록만 기존 다중 메시지/책갈피 경로로 연결한다.
export function activeRoom(plots:RoomPlot[],marks:Mark[],key?:string){
  if(!digest(key))return locate(plots,marks);
  const nodes=plots.flatMap(p=>p.nodes),owners=nodes.filter(n=>n.roomKey===key);
  if(owners.length>1)return conflict();
  const messages=locate(plots,marks);
  if(owners.length===1)return messages.id&&messages.id!==owners[0].id?conflict():{id:owners[0].id,ambiguous:false,insufficient:false};
  if(messages.ambiguous)return conflict();
  if(messages.id&&nodes.find(n=>n.id===messages.id)?.roomKey)return conflict();
  const legacy=plots.map(p=>({...p,nodes:p.nodes.filter(n=>!n.roomKey)})).filter(p=>p.nodes.length);
  if(!legacy.length)return {id:null,ambiguous:false,insufficient:false};
  const hit=locate(legacy,marks);
  if(hit.id&&messages.id!==hit.id)return conflict();
  return hit;
}

/** 별개 방의 명시적 등록과 기존 기록의 자동 연결은 다른 판단이다. */
export function rootRegistration(plots:RoomPlot[],marks:Mark[],key?:string){
  const match=activeRoom(plots,marks,key);
  const legacyUncertain=!!key&&!match.id&&!match.ambiguous&&match.insufficient;
  return {allowed:!match.id&&!match.ambiguous&&(digest(key)||!match.insufficient&&marks.length>=3),legacyUncertain};
}


// 이미 독립적으로 확인된 사용자 확정 분기에서만 관계없는 기록의 창 비교 부족을 구별한다.
// ID가 하나라도 겹치거나 기존 방 지문에 해당하면 신규 분기가 아니다. 일반 식별·원본 등록은 변경하지 않는다.
export type BranchTargetReason='new'|'unrelated-insufficient'|'legacy-insufficient'|'existing-room'|'existing-messages'|'collision'|'destination-unverified';
export function branchDestination(plots:RoomPlot[],marks:Mark[],policy:{confirmed?:boolean;roomKey?:string;requireRoom?:boolean;short?:boolean}={}){
  const match=locate(plots,marks),legacyInsufficient=locate(plots.map(p=>({...p,nodes:p.nodes.filter(n=>!n.roomKey)})),marks).insufficient;
  const room=policy.roomKey;
  const decide=(reason:BranchTargetReason,allowed=false)=>({allowed,reason,legacyInsufficient,roomVerified:digest(room)});
  if(room!==undefined&&!digest(room))return decide('destination-unverified');
  if(room&&plots.some(p=>p.nodes.some(n=>n.roomKey===room)))return decide('existing-room');
  if(match.ambiguous)return decide('collision');
  if(match.id)return decide('existing-messages');
  if(policy.short===true?policy.confirmed!==true||!digest(room)||!sameShortMarks(marks,marks):marks.length<3||policy.requireRoom&&!digest(room))return decide('destination-unverified');
  if(match.insufficient)return policy.confirmed===true?decide('unrelated-insufficient',true):decide('legacy-insufficient');
  return decide('new',true);
}


// 짧은 출발은 등록 UUID로 유일하게 확인되고 기존 행과 모순이 없어야 한다.
// 다른 기록 또는 책갈피의 ID 하나라도 겹치면 짧은 증거를 사용하지 않는다.
export function shortSourceNode(plots:RoomPlot[],m:Mark[],key?:string){
  if(!digest(key)||!sameShortMarks(m,m))return null;
  const owners=plots.flatMap(p=>p.nodes).filter(n=>n.roomKey===key);
  if(owners.length!==1)return null;
  const n=owners[0];
  if(n.marks.length>2||!n.marks.every(a=>m.some(b=>a.i===b.i&&a.h===b.h))||(n.high??0)>m.at(-1)!.i)return null;
  const others=plots.map(p=>({...p,nodes:p.nodes.filter(x=>x.id!==n.id)}));
  const collision=locate(others,m);
  return collision.id||collision.ambiguous?null:n.id;
}
