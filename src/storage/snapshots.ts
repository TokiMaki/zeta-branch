import type { FrameCapture, Row, Snapshot } from '../domain/message/model';

const stem='zeta.spike.v1.snapshot.';
const digest=(s:unknown):string|null=>typeof s==='string' && /^[0-9a-f]{64}$/.test(s)?s:null;
const n=(v:unknown)=>typeof v==='number' && Number.isSafeInteger(v) && v>=0?v:0;
const screens=new Set(['main','chat','saved-rooms','preview','loading','unknown','not-connected']);
export function sanitized(c:FrameCapture):FrameCapture {
  return {screen:screens.has(c.screen)?c.screen:'unknown',visible:c.visible===true,collectedAt:n(c.collectedAt),contextHash:null,warnings:[],
    rooms:c.rooms.map((r)=>({index:n(r.index),title:null,titleDuplicate:r.titleDuplicate===true,previewDuplicate:r.previewDuplicate===true,previewHash:digest(r.previewHash),selectable:r.selectable===true})),
    rows:c.rows.map((r):Row=>({index:n(r.index),idHash:digest(r.idHash),textHash:digest(r.textHash),textLength:n(r.textLength),slideCount:n(r.slideCount),activeSlide:r.activeSlide===true,special:r.special===true,normalized:r.normalized===true}))};
}
type Area={get(keys:null|string|string[]):Promise<Record<string,unknown>>;set(v:Record<string,unknown>):Promise<void>;remove(keys:string|string[]):Promise<void>};
function readable(v:unknown):v is Snapshot {
  if(!v || typeof v!=='object' || !('capture' in v) || !('name' in v) || typeof v.name!=='string' || !('id' in v) || typeof v.id!=='string' || !('createdAt' in v) || typeof v.createdAt!=='number') return false;
  const c=v.capture;return !!c && typeof c==='object' && 'rows' in c && Array.isArray(c.rows) && c.rows.every(r=>r && typeof r==='object') && 'rooms' in c && Array.isArray(c.rooms) && c.rooms.every(r=>r && typeof r==='object');
}
export function snapshots(area:Area) {
  return {
    async list():Promise<Snapshot[]> {
      const all=await area.get(null); const result:Snapshot[]=[];
      for(const [k,v] of Object.entries(all)) if(k.startsWith(stem) && readable(v) && k===stem+v.id) result.push({id:v.id,name:v.name,createdAt:v.createdAt,capture:sanitized(v.capture)});
      return result.sort((a,b)=>b.createdAt-a.createdAt);
    },
    async save(name:string,capture:FrameCapture):Promise<Snapshot> {
      if(!name.trim()) throw Error('스냅샷 이름을 입력하세요.');
      const id=crypto.randomUUID(), item={id,name:name.trim().slice(0,80),createdAt:Date.now(),capture:sanitized(capture)};
      await area.set({[stem+id]:item});return item;
    },
    async remove(id:string) {await area.remove(stem+id);},
    async clear() {const keys=Object.keys(await area.get(null)).filter(k=>k.startsWith(stem)); if(keys.length) await area.remove(keys);}
  };
}
