import {describe,it,expect} from 'vitest';
import {Observation,selectFrame,type FrameInfo,type Dashboard,emptyCounts} from '../src/application/observation';
import {snapshots} from '../src/storage/snapshots';
import {makeSafeExport} from '../src/application/panel';
import type {FrameCapture,Row} from '../src/domain/message/model';

const hash=(n:number)=>n.toString(16).padStart(64,'0');
const row=(i:number,id=i):Row=>({index:i,idHash:hash(id),textHash:hash(100+i),textLength:4,slideCount:0,activeSlide:false,normalized:true,special:false});
const capture=(rows:Row[],contextHash:string|null='alpha'):FrameCapture=>({contextHash,screen:'chat',rows,rooms:[],visible:true,collectedAt:1000,warnings:[]});
const frame=(frameId:number,screen:FrameInfo['screen'],visible:boolean):FrameInfo=>({frameId,screen,visible,documentId:'document-'+frameId});
function memoryArea(){
  const data:Record<string,unknown>={unrelated:1};
  return {data,get:async()=>({...data}),set:async(o:Record<string,unknown>)=>{Object.assign(data,JSON.parse(JSON.stringify(o)));},
    remove:async(keys:string|string[])=>{for(const k of [keys].flat()) delete data[k];}};
}

describe('활성 프레임 선정',()=>{
  it('숨은 채팅과 복수의 보이는 후보를 구분한다',()=>{
    const main=frame(0,'main',true),one=frame(1,'chat',true);
    expect(selectFrame([main,one,frame(2,'preview',false)])).toEqual(one);
    expect(selectFrame([main,one,frame(2,'preview',true)])).toBeNull();
    expect(selectFrame([frame(0,'main',false),one])).toBeNull();
  });
  it('목록 뒤의 채팅은 배제하고, 확인된 단일 미리보기만 표시한다',()=>{
    const list=frame(0,'saved-rooms',true), preview=frame(1,'preview',true);
    expect(selectFrame([list,frame(2,'chat',true)] )).toEqual(list);
    expect(selectFrame([list,preview])).toEqual(preview);
  });
});
describe('문서 안의 누적 관찰',()=>{
  it('동일한 캡처는 중복 이벤트를 만들지 않는다',()=>{
    const s=new Observation(),c=capture([row(1),row(2)]);
    s.accept(c);const length=s.events.length;s.accept(c);
    expect(s.events.length).toBe(length);expect(s.stats(2).unique).toBe(2);
  });
  it('겹치는 수동 스크롤에서 누적 인덱스·빠진 구간과 사라진 행을 구별한다',()=>{
    const s=new Observation();s.accept(capture([row(1),row(2)]));s.accept(capture([row(2),row(4)]));
    expect(s.stats(2)).toEqual({current:2,unique:3,min:1,max:4,gaps:[[3,3]]});
    expect(s.events.some(e=>e.type==='화면에서 행 사라짐' && e.count===1)).toBe(true);
  });
  it('같은 인덱스의 내용 변경과 단순 중복을 구분한다',()=>{
    const s=new Observation();s.accept(capture([row(2)]));s.accept(capture([{...row(2),textHash:hash(900)}]));
    expect(s.events.filter(e=>e.type==='메시지 내용 변경')).toHaveLength(1);
  });
  it('컨텍스트 변경, 근거가 사라진 대량 치환 및 미리보기 전환은 서로 섞지 않는다',()=>{
    const s=new Observation();s.accept(capture([row(1),row(2)],'A'));
    s.accept(capture([row(2),row(3)],'B'));expect(s.stats(2).min).toBe(2);
    s.accept(capture([row(99)],'B'));expect(s.stats(1).unique).toBe(1);
    s.accept({...capture([row(99),row(100)],'B'),screen:'preview'});
    expect(s.events.filter(e=>e.type==='관찰 범위 분리')).toHaveLength(3);
    s.clear();expect(s.stats(0)).toEqual(emptyCounts());
  });
});
describe('스냅샷 저장/내보내기 경계',()=>{
  it('복원·개별/전체 삭제가 다른 저장 키를 건드리지 않는다',async()=>{
    const area=memoryArea(),s=snapshots(area),c=capture([row(2)]);
    const a=await s.save('원본',c),b=await s.save('분기',c);
    expect((await snapshots(area).list()).map(v=>v.id)).toEqual(expect.arrayContaining([a.id,b.id]));
    expect((await s.list())[0].capture.contextHash).toBeNull();
    await s.remove(a.id);expect((await s.list()).map(v=>v.id)).toEqual([b.id]);
    await s.clear();expect(await s.list()).toEqual([]);expect(area.data.unrelated).toBe(1);
  });
  it('제목·문서 ID·자유문·원시 식별자를 내보내거나 자동 저장하지 않는다',async()=>{
    const s=snapshots(memoryArea()), c=capture([{...row(1),idHash:'SECRET-RAW-ID'}],'SECRET-CONTEXT');
    c.warnings=['SECRET-ERROR'];c.rooms=[{index:0,title:'SECRET-ROOM',titleDuplicate:false,previewHash:null,previewDuplicate:false,selectable:true}];
    const snapshot=await s.save('SECRET-NAME',c);
    const view:Dashboard={tabId:3,screen:'chat',frames:[{...frame(1,'chat',true),documentId:'SECRET-DOC'}],selectedFrameId:1,capture:c,observing:true,stats:emptyCounts(),events:[],warnings:c.warnings};
    expect(JSON.stringify((await s.list())[0].capture)).not.toContain('SECRET');
    expect(JSON.stringify(makeSafeExport(view,[snapshot]))).not.toContain('SECRET');
  });
});

describe('마지막 키 재발급과 관찰 경계',()=>{
  it('이웃 근거가 있는 동일 내용 마지막 행의 키 교체만 누적 중복에서 뺀다',()=>{
    const s=new Observation();s.accept(capture([row(2),row(3)]));
    const e=s.events.length;s.accept(capture([row(2),row(3,30)]));
    expect(s.stats(2).unique).toBe(2);expect(s.events).toHaveLength(e);
    s.accept(capture([row(2),row(3,30),{...row(4),textHash:row(3).textHash}]));
    expect(s.stats(3).unique).toBe(3);
  });
  it('마지막 내용이 바뀌거나 중간 메시지의 ID만 바뀐 경우는 합치지 않는다',()=>{
    const s=new Observation();s.accept(capture([row(1),row(2),row(3)]));
    s.accept(capture([row(1),row(2),{...row(3,33),textHash:hash(99)}]));
    expect(s.stats(3).unique).toBe(4);
    s.accept(capture([row(1),row(2,22),{...row(3,33),textHash:hash(99)}]));
    expect(s.stats(3).unique).toBe(5);
  });
  it('이웃 ID가 없는 경우 같은 마지막 내용이어도 관찰 범위를 분리한다',()=>{
    const s=new Observation();s.accept(capture([row(5)]));s.accept(capture([row(5,55)]));
    expect(s.events.some(e=>e.type==='관찰 범위 분리')).toBe(true);
    expect(s.stats(1).unique).toBe(1);
  });
});
