import {sameCopiedAnswer} from '../domain/branch/answer';
import type {FrameCapture,Row} from '../domain/message/model';
import {digest} from './identity';

// 표시 전용. 실제 방 등록/현재 위치/이동의 근거로 사용하지 않는다.
// 같은 방에서 이어지는 행 ID와 활성 답변의 지문만 보관하며 원문·URL은 보관하지 않는다.
type Pair=[source:string,destination:string,text:string,length:number,slides:number,active:boolean];
export type Past={offset?:number;start:number;rows:Pair[]};
const LIMIT=48,integer=(v:unknown)=>Number.isSafeInteger(v)&&Number(v)>=0;
export function validPast(x:unknown,anchor:number):x is Past{
  if(!x||typeof x!=='object'||Array.isArray(x)||!['rows,start','offset,rows,start'].includes(Object.keys(x).sort().join()))return false;
  const {start,rows,offset}=x as Past;
  if('offset' in x&&(!Number.isSafeInteger(offset)||!offset||!integer(start+offset)||!integer(anchor+offset)))return false;
  return integer(start)&&Array.isArray(rows)&&rows.length>=3&&rows.length<=LIMIT&&start+rows.length-1===anchor&&
    rows.every(r=>Array.isArray(r)&&r.length===6&&r.slice(0,3).every(digest)&&integer(r[3])&&r[3]>0&&integer(r[4])&&typeof r[5]==='boolean')&&
    new Set(rows.flatMap(r=>[r[0],r[1]])).size===rows.length*2;
}
function indexRows(c:FrameCapture){const by=new Map<number,Row>();for(const r of c.rows){if(by.has(r.index))return null;by.set(r.index,r);}return by;}
export function capturePast(source:FrameCapture|null|undefined,dest:FrameCapture|null|undefined,anchor:number,offset=0):Past|undefined{
  if(!source||!dest)return;
  const a=indexRows(source),b=indexRows(dest);if(!a||!b)return;
  const rows:Pair[]=[];
  for(let i=anchor;i>=0&&rows.length<LIMIT;i--){
    const l=a.get(i),r=b.get(i+offset);
    if(!l||!r||l.special||r.special||!l.normalized||!r.normalized||!digest(l.idHash)||!digest(r.idHash)||!digest(l.textHash)||!sameCopiedAnswer(l,r))break;
    // 뒤 두 값은 목적지 재수집에만 쓴다. 분기점의 식별 정보에는 포함하지 않는다.
    rows.push([l.idHash,r.idHash,l.textHash,l.textLength,r.slideCount,r.activeSlide]);
  }
  const past={...(offset?{offset}:{}),start:anchor-rows.length+1,rows:rows.reverse()};return validPast(past,anchor)?past:undefined;
}
export function rereadPast(p:Past|undefined,c:FrameCapture,anchor:number){
  if(!validPast(p,anchor))return;
  const by=indexRows(c);
  if(by&&p.rows.every(([_,id,text,len,slides,active],i)=>{const r=by.get(p.start+i+(p.offset??0));return r&&!r.special&&r.normalized&&r.idHash===id&&r.textHash===text&&r.textLength===len&&r.slideCount===slides&&r.activeSlide===active;}))return p;
}
export const pairAt=(p:Past,i:number)=>p.rows[i-p.start];
// 인접한 두 실제 Edge의 동일 방에서 같은 기준 행과 선행 연속 행을 독립적으로 확인한다.
export function inheritsAt(older:Past,newer:Past,anchor:number){
  // 이전 목적지의 좌표 자체가 이동했다면 번호만으로 더 오래된 세대로 투영하지 않는다.
  if(older.offset)return false;
  const start=Math.max(older.start,newer.start),texts=new Set<string>();
  if(anchor-start<2||!pairAt(older,anchor)||!pairAt(newer,anchor))return false;
  for(let i=start;i<=anchor;i++){
    const a=pairAt(older,i),b=pairAt(newer,i);
    if(a[1]!==b[0]||a[2]!==b[2]||a[3]!==b[3])return false;
    texts.add(a[2]);
  }
  return texts.size>=3;
}
