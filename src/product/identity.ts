import type {FrameCapture} from '../domain/message/model';

// 채팅 원문과 원본 ID는 경계 밖으로 가져가지 않는다.
export type Mark={i:number;h:string};
export const MAX_MARKS=24;
export const digest=(s:unknown):s is string=>typeof s==='string' && /^[a-f0-9]{64}$/.test(s);
export function evidence(c:FrameCapture|null|undefined,limit=MAX_MARKS):Mark[]{
  if(!c?.visible || (c.screen!=='chat' && c.screen!=='preview'))return [];
  const rows=c.rows.filter(r=>!r.special && r.normalized && digest(r.idHash) && Number.isSafeInteger(r.index) && r.index>=0);
  const hs=new Set<string>(),ix=new Set<number>();
  for(const r of rows){if(hs.has(r.idHash!) || ix.has(r.index))return [];hs.add(r.idHash!);ix.add(r.index);}
  return rows.slice(-limit).map(r=>({i:r.index,h:r.idHash!})).sort((a,b)=>a.i-b.i);
}
export type Match='same'|'different'|'uncertain';
export function compareMarks(a:Mark[],b:Mark[],preview=false):Match{
  if(a.length<3 || b.length<3)return 'uncertain';
  // 같은 채팅에서 같은 위치의 전체 정상 ID 집합이 그대로라면 가상 목록의 빈 칸은 반증이 아니다.
  // 일부 겹침·미리보기에는 기존 인접 행/오프셋 정책을 유지한다.
  if(!preview&&a.length===b.length&&new Set(a.map(m=>m.i)).size===a.length&&new Set(a.map(m=>m.h)).size===a.length&&
    a.every((m,j)=>digest(m.h)&&m.i===b[j].i&&m.h===b[j].h))return 'same';
  const byId=new Map(a.map(m=>[m.h,m.i])), offsets=b.filter(m=>byId.has(m.h)).map(m=>m.i-byId.get(m.h)!);
  if(offsets.length<3 || !offsets.every(x=>x===offsets[0]) || (!preview && offsets[0]!==0) || Math.abs(offsets[0])>1){
    const shared=b.filter(m=>a.some(n=>m.i===n.i)).length;
    return !offsets.length && shared>=3?'different':'uncertain';
  }
  const shift=offsets[0],common=b.flatMap(m=>{const n=a.find(n=>n.i===m.i-shift);return n?[{i:m.i,ok:m.h===n.h}]:[];});
  const bad=common.filter(x=>!x.ok),lastA=a.at(-1)!.i,lastB=b.at(-1)!.i;
  if(bad.some(x=>x.i!==lastA+shift || x.i!==lastB))return 'uncertain';
  return common.some((x,j)=>x.ok && common[j+1]?.ok && common[j+1].i===x.i+1)?'same':'uncertain';
}
export function identify(nodes:{id:string;marks:Mark[]}[],m:Mark[],preview=false){
  const same=nodes.filter(n=>compareMarks(n.marks,m,preview)==='same');
  const weak=nodes.some(n=>!same.includes(n) && n.marks.some(a=>m.some(b=>a.h===b.h)));
  return {id:same.length===1&&!weak?same[0].id:null,ambiguous:same.length>1||weak,insufficient:m.length<3||(!same.length&&nodes.some(n=>compareMarks(n.marks,m,preview)==='uncertain'))};
}
export function enrich(old:Mark[],current:Mark[]){
  if(compareMarks(old,current)!=='same')return old;
  const rows=new Map(old.map(m=>[m.i,m]));current.forEach(m=>rows.set(m.i,m));
  const all=[...rows.values()].sort((a,b)=>a.i-b.i);
  if(all.length<=MAX_MARKS)return all;
  // 최신 구간과 이전 구간 일부를 함께 남겨 짧은 가상 스크롤에 대비한다.
  const live=new Set(current.map(m=>m.i));return [...all.filter(m=>!live.has(m.i)).slice(0,6),...current.slice(-18)].sort((a,b)=>a.i-b.i);
}


// 짧은 방의 일반 동일성 판정이 아니다. 이미 방/문서가 검증된 분기의 두 동일한 행 표본만 대조한다.
export function sameShortMarks(a:Mark[],b:Mark[]){
  return a.length>=1&&a.length<=2&&a.length===b.length&&new Set(a.map(m=>m.i)).size===a.length&&new Set(a.map(m=>m.h)).size===a.length&&
    a.every((m,i)=>Number.isSafeInteger(m.i)&&m.i>=0&&digest(m.h)&&m.i===b[i].i&&m.h===b[i].h);
}
